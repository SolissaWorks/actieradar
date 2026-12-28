// voor: zoekt of maakt de database en de fotomap in Cloudflare en schrijft adverteren/wrangler.nu.toml.
// na:   zet de geheimen (als ze er zijn) en controleert de server. Met APP=aan of APP=uit past hij ook app/config.json aan.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const T = process.env.CLOUDFLARE_API_TOKEN, NAAM = 'actieradar-adverteren', MAP = 'actieradar-advertenties', APP = process.env.APP || '';
if (!T) throw new Error('Het geheim CLOUDFLARE_ADV_TOKEN ontbreekt in GitHub');
async function cf(pad, body, method = body ? 'POST' : 'GET') {
  const r = await fetch('https://api.cloudflare.com/client/v4' + pad, { method, headers: { Authorization: 'Bearer ' + T, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }), v = await r.json().catch(() => ({}));
  return { ok: r.ok && v.success, v: v.result, fout: (v.errors || []).map(e => e.message).join('; ') || String(r.status) };
}
const moet = (r, wat) => { if (!r.ok) throw new Error(`${wat}: ${r.fout}`); return r.v };
const acc = moet(await cf('/accounts'), 'Geen Cloudflare-account gevonden');
if (acc.length !== 1) throw new Error('Deze sleutel hoort bij ' + acc.length + ' accounts. Maak een sleutel voor precies één account.');
const A = '/accounts/' + acc[0].id;
let sub = await cf(A + '/workers/subdomain');

if (process.argv[2] === 'voor') {
  if (!sub.ok || !sub.v?.subdomain) throw new Error('Je account heeft nog geen workers.dev-adres. Open in Cloudflare één keer Workers & Pages en kies een naam.');
  let db = moet(await cf(`${A}/d1/database?name=${NAAM}`), 'Database zoeken').find(d => d.name === NAAM);
  if (!db) { db = moet(await cf(A + '/d1/database', { name: NAAM, jurisdiction: 'eu' }), 'Database maken'); console.log('Database gemaakt') }
  if (!(await cf(`${A}/r2/buckets/${MAP}`)).ok) { moet(await cf(A + '/r2/buckets', { name: MAP, locationHint: 'weur' }), 'Fotomap maken (staat R2 aan?)'); console.log('Fotomap gemaakt') }
  const t = fs.readFileSync('adverteren/wrangler.toml', 'utf8'), nu = t.replace('wordt-ingevuld-door-klaar.mjs', db.uuid);
  if (nu === t) throw new Error('Plek voor het database-nummer niet gevonden');
  fs.writeFileSync('adverteren/wrangler.nu.toml', nu);
  if (process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, 'CLOUDFLARE_ACCOUNT_ID=' + acc[0].id + '\n');
  process.exit(0);
}

const geheim = { BEHEERDER: process.env.ADV_BEHEERDER, TEAM: process.env.ADV_TEAM, AUD: process.env.ADV_AUD }, mist = Object.keys(geheim).filter(k => !geheim[k]);
if (mist.length) console.log('Nog niet ingesteld: ' + mist.map(k => 'ADV_' + k).join(', ') + '. Het beheer blijft dicht.');
else execFileSync('npx', ['--yes', 'wrangler@4', 'secret', 'bulk', '--config', 'adverteren/wrangler.nu.toml'], { input: JSON.stringify(geheim), stdio: ['pipe', 'inherit', 'inherit'] });

const U = `https://${NAAM}.${sub.v.subdomain}.workers.dev`;
const haal = pad => fetch(U + pad, { redirect: 'manual' });
let goed = false;
for (let k = 0; k < 12 && !goed; k++) { // een nieuw adres is soms pas na een minuut bereikbaar
  try { const r = await haal('/advertenties'), v = r.ok ? await r.json() : null; goed = Array.isArray(v?.advertenties) } catch (e) { console.log(e.message) }
  if (!goed) await new Promise(r => setTimeout(r, 10000));
}
if (!goed) throw new Error('De server geeft nog geen advertenties');
for (const pad of ['/beheer', '/beheer/', '/beheer/api/ik', '/beheer/api/logboek']) if ((await haal(pad)).ok) throw new Error('Niet goed afgeschermd: ' + pad);
const deur = await haal('/beheer/'), access = deur.status === 302 && /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com\//.test(deur.headers.get('location') || '');
console.log('Server werkt: ' + U + '\nBeheer: ' + U + '/beheer/\nInloggen via Access: ' + (access ? 'aan' : 'nog niet aan'));

if (APP === 'aan' || APP === 'uit') {
  if (APP === 'aan' && (mist.length || !access)) throw new Error('Stel eerst Access en de drie geheimen in. De app is niet aangepast.');
  const c = JSON.parse(fs.readFileSync('app/config.json', 'utf8'));
  if (APP === 'aan') c.advUrl = U; else delete c.advUrl;
  fs.writeFileSync('app/config.json', JSON.stringify(c) + '\n');
  console.log('Advertenties van de server in de app: ' + APP);
}
