// voor: zorgt dat het account een workers.dev-adres heeft. na: controleert de server en zet het adres in app/config.json.
import fs from 'node:fs';
const T = process.env.CLOUDFLARE_API_TOKEN, CF = 'https://api.cloudflare.com/client/v4';
async function cf(pad, o = {}) { const r = await fetch(CF + pad, { ...o, headers: { Authorization: 'Bearer ' + T, 'content-type': 'application/json' } }); const v = await r.json().catch(() => ({})); return { ok: r.ok && v.success, v: v.result, fout: (v.errors || []).map(e => e.message).join('; ') || r.status } }
const acc = await cf('/accounts'); if (!acc.ok || !acc.v.length) throw new Error('Geen Cloudflare-account gevonden met deze sleutel: ' + acc.fout);
if (acc.v.length > 1) console.log('Let op: meer accounts, de eerste wordt gebruikt');
const A = acc.v[0].id;
let sub = await cf(`/accounts/${A}/workers/subdomain`);
if (process.argv[2] === 'voor') {
  if (!sub.ok || !sub.v || !sub.v.subdomain) { let ok = false; for (const n of ['actieradar', 'solissaworks', 'actieradar-' + A.slice(0, 6)]) { const x = await cf(`/accounts/${A}/workers/subdomain`, { method: 'PUT', body: JSON.stringify({ subdomain: n }) }); if (x.ok) { ok = true; break } console.log(n + ': ' + x.fout) } if (!ok) throw new Error('Geen workers.dev-adres') }
  process.exit(0);
}
const U = `https://actieradar-bonus.${sub.v.subdomain}.workers.dev`, vraag = (pad, h) => fetch(U + pad, { method: 'POST', body: 'melk', headers: h });
let goed = false;
for (let k = 0; k < 48 && !goed; k++) { // een nieuw adres is soms pas na een minuut bereikbaar
  try { const r = await vraag('/zoek', { origin: 'https://actieradar.online' }), v = r.ok ? await r.json() : null; goed = !!v && v.producten.length > 3 && Date.now() - new Date(v.tijd) < 36e5 } catch (e) { console.log(e.message, e.cause && (e.cause.code || e.cause.message) || "") }
  if (!goed) await new Promise(r => setTimeout(r, 10000));
}
if (!goed) throw new Error('De server geeft nog geen goede aanbiedingen');
for (const [pad, h] of [['/alles', {}], ['/zoek', {}], ['/data.json', { origin: 'https://actieradar.online' }]]) { const r = await vraag(pad, h); if (r.ok) throw new Error('Niet goed afgeschermd: ' + pad) }
const c = JSON.parse(fs.readFileSync('app/config.json', 'utf8')); c.bonusUrl = U; fs.writeFileSync('app/config.json', JSON.stringify(c) + '\n');
console.log('Server werkt: ' + U);
