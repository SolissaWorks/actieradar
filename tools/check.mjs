// Dagelijkse check zonder AI. Opent de app zelf in Chrome en kijkt welk product elke winkel krijgt bij gewone woorden.
// Vreemde gevallen gaan in app/check.json (de app slaat ze over) en in een bericht op GitHub, met een vakje om goed te keuren.
//   node tools/check.mjs            de check
//   node tools/check.mjs vinkjes    aangevinkte vakjes verwerken
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
const APP = process.env.CHECK_APP || 'app', STAND = process.env.CHECK_STAND || 'tools/check-stand.json', UIT = APP + '/check.json';
const REPO = process.env.GITHUB_REPOSITORY || '', TOKEN = process.env.GITHUB_TOKEN || '', BAAS = REPO.split('/')[0];
const lees = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch (e) { return d } };
// goed = goedgekeurd (met prijs), fout = afgekeurd (blijft altijd overgeslagen), open = wacht op jou, laatst = laatste gewone prijs, meld = waarschuwing al gegeven
const st = Object.assign({ goed: {}, fout: {}, open: {}, laatst: {}, meld: {}, aantal: {}, test: false }, lees(STAND, {}));
const NU = new Date(process.env.CHECK_NU || Date.now()), dag = NU.toISOString().slice(0, 10), DAG = 864e5;
const euro = n => '€' + Number(n).toFixed(2).replace('.', ',');
const WINKEL = { ah: 'Albert Heijn', jumbo: 'Jumbo', lidl: 'Lidl', aldi: 'Aldi', plus: 'PLUS', dirk: 'Dirk', coop: 'Coop', vomar: 'Vomar', hoog: 'Hoogvliet', deka: 'DekaMarkt', poiesz: 'Poiesz', spar: 'SPAR' };
// productnamen komen van buiten: geen opmaak, links of @namen in het bericht
const schoon = t => String(t).replace(/https?:\S*/g, ' ').replace(/[\u0000-\u001f<>\[\]()`*_#|\\~@]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
function bewaar() {
  // na 60 dagen zonder antwoord vraagt de check het opnieuw, als het dan nog speelt
  for (const id in st.open) if (NU - new Date(st.open[id].dag) > 60 * DAG) delete st.open[id];
  fs.writeFileSync(STAND, JSON.stringify(st).replace(/,"(fout|open|laatst|meld|aantal|test|versie)":/g, ',\n"$1":') + '\n');
  fs.writeFileSync(UIT, JSON.stringify({ blok: Object.values(st.open).flatMap(x => x.w.map(w => [w, x.c, x.pn])).concat(Object.values(st.fout)) }) + '\n');
}
async function gh(m, pad, b) {
  const r = await fetch('https://api.github.com/repos/' + REPO + pad, { method: m, headers: { Authorization: 'Bearer ' + TOKEN, Accept: 'application/vnd.github+json' }, body: b && JSON.stringify(b) });
  if (!r.ok) throw new Error('GitHub ' + m + ' ' + pad + ' ' + r.status);
  return r.json();
}

if (process.argv[2] === 'vinkjes') {
  const ev = lees(process.env.GITHUB_EVENT_PATH, {}), txt = String(ev.issue && ev.issue.body || '');
  let n = 0;
  for (const m of txt.matchAll(/^- \[[xX]\].*<!-- id:([0-9a-f]{10}) -->/gm)) {
    const x = st.open[m[1]]; if (!x) continue;
    for (const w of x.w) st.goed[w + '|' + x.c + '|' + x.pn] = x.p;
    delete st.open[m[1]]; n++;
  }
  console.log(n + ' goedgekeurd');
  if (n) bewaar();
  const nog = /^- \[ \].*<!-- id:/m.test(txt), wel = /^- \[[xX]\].*<!-- id:/m.test(txt);
  if (wel && !nog && TOKEN) await gh('PATCH', '/issues/' + Number(ev.issue.number), { state: 'closed' });
  process.exit(0);
}

// ---- de app openen, zonder internet: alleen onze eigen bestanden
const { chromium } = await import('playwright-core');
const PAG = fs.existsSync(APP + '/proef2.html') ? 'proef2.html' : 'index.html';
const MT = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript' };
const srv = http.createServer((q, r) => {
  const u = path.posix.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (u === '/config.json') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end('{}') } // hier lezen we het bestand zelf
  if (u === '/check.json') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end('{"blok":[]}') }
  fs.readFile(path.join(APP, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end() }
    // alleen in deze check: een ingang om de functies van de app zelf te gebruiken
    if (u === '/' + PAG) d = String(d).replace('function renderChains()', () => 'window.__app=t=>eval("("+t+")");\nfunction renderChains()');
    r.writeHead(200, { 'content-type': MT[path.extname(u)] || 'application/octet-stream' }); r.end(d);
  });
});
await new Promise(k => srv.listen(0, '127.0.0.1', k));
const P = 'http://127.0.0.1:' + srv.address().port;
const br = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
const ctx = await br.newContext({ serviceWorkers: 'block', bypassCSP: true }), pg = await ctx.newPage();
await pg.route('**/*', r => r.request().url().startsWith(P) ? r.continue() : r.abort());
await pg.goto(P + '/' + PAG);
await pg.waitForFunction(() => window.__app && window.__app('()=>typeof PREG')() === 'object');
await pg.evaluate(() => { window.__app('()=>loadAS()')() });
await pg.waitForFunction(() => window.__app('()=>!!AS&&AS.length>1000&&P.length>100')(), null, { timeout: 90000 });
await pg.waitForTimeout(3000);
const lezen = blok => {
  pBlok = new Set(blok); mcache.clear(); asCache.clear(); pC.clear();
  const B = Array.isArray(BASIS) ? BASIS : String(BASIS).split(','), NG = 'Niet geclassificeerd', uit = [];
  const W = [...new Set([...B.map(x => norm(x.n || x)), ...Object.keys(PREG), ...Object.keys(KREG)])];
  for (const w of W) {
    const R = pRegel(w); if (!R) continue;
    for (const c of on) {
      if (!CH[c] || CH[c].drog) continue;
      const z = pKr({ id: 'x', n: w, done: false }, c);
      if (!z || !z.x || z.x.src === 'schatting' || z.vv || !z.x.pn) continue;
      const cp = catOf(z.x.pn), q = qty(z.x.pn);
      uit.push({ w, c, pn: z.x.pn, nm: pBlNm(z.x.pn), p: z.x.p, bo: z.x.src === 'bonus', u: pMeet(R, z.x.pn), breed: R.u > 3, cat: cp !== NG && R.cat !== NG && cp !== R.cat, pk: q && q.v ? z.k / q.v : 0, eh: q ? q.u : '' });
    }
  }
  return uit;
};
const haal = blok => pg.evaluate(([t, b]) => window.__app(t)(b), [String(lezen), blok]);

const med = a => { a = [...a].sort((x, y) => x - y); return a[Math.floor(a.length / 2)] };
const sprong = (a, b) => a > 0 && (b >= a * 3 || b <= a / 2), sl = x => x.w + '|' + x.c + '|' + x.nm;
// aanbiedingen van PrijsProfeet niet leesbaar bewaren: deze map is openbaar
const lk = x => x.bo ? 'h' + crypto.createHash('sha256').update(sl(x)).digest('hex').slice(0, 12) : sl(x);
// een nieuwe versie van de app kiest zelf andere producten: die eerste keer telt als nieuw begin
const versie = crypto.createHash('sha256').update(fs.readFileSync(APP + '/' + PAG)).digest('hex').slice(0, 10);
const eerste = !Object.keys(st.laatst).length || st.versie !== versie, nieuw = [];
let R = [];
// na elk twijfelgeval kiest de app het volgende product: ook dat wordt weer bekeken
for (let ronde = 0; ronde < 6; ronde++) {
  R = await haal(Object.values(st.open).flatMap(x => x.w.map(w => w + '|' + x.c + '|' + x.pn)).concat(Object.keys(st.fout)));
  if (R.length < 500) throw new Error('Te weinig producten gelezen: ' + R.length);
  const pw = {}; R.forEach(x => { if (x.pk > 0) (pw[x.w + x.eh] = pw[x.w + x.eh] || []).push(x.pk) });
  let n = 0;
  for (const x of R) {
    const k = sl(x), oud = st.laatst[lk(x)], ok = st.goed[k], groep = pw[x.w + x.eh] || [], m = groep.length >= 4 ? med(groep) : 0;
    let waarom = '';
    if (x.p < .15) waarom = 'heel lage prijs';
    else if (!eerste && !x.bo && oud != null && sprong(oud, x.p)) waarom = 'was ' + euro(oud);
    else if (!x.bo && m && x.pk > 0 && x.pk < m / 10) waarom = 'veel goedkoper dan bij andere winkels';
    // een nieuwe naam alleen is geen reden: elke week zijn er andere aanbiedingen. Pas vragen als ook de prijs niet past
    else if (!eerste && oud == null && !x.breed && (x.u >= 1 || x.cat) && m && x.pk > 0 && (x.pk < m / 3 || x.pk > m * 3)) waarom = 'nieuw, naam en prijs wijken af';
    if (!waarom || (ok != null && !sprong(ok, x.p))) continue;
    const id = crypto.createHash('sha256').update(x.c + '|' + x.nm + '|' + x.p).digest('hex').slice(0, 10);
    // hetzelfde product bij twee woorden (wraps en tortilla wraps) is één vraag
    if (st.open[id]) { if (!st.open[id].w.includes(x.w)) { st.open[id].w.push(x.w); n++ } continue }
    st.open[id] = { w: [x.w], c: x.c, pn: x.nm, p: x.p, dag };
    nieuw.push({ id, ...x, waarom }); n++;
  }
  if (!n) break;
}
await br.close(); srv.close();
for (const x of R) st.laatst[lk(x)] = x.bo ? 1 : x.p;
st.versie = versie;

// ---- zijn de prijzen vers? elke waarschuwing komt één keer, tot het weer goed is
const letop = [], als = (naam, fout, tekst) => { if (!fout) { delete st.meld[naam]; return } if (st.meld[naam]) return; st.meld[naam] = dag; letop.push(tekst) };
const oud = f => { const t = lees(APP + '/' + f, {}).tijd; return t ? (NU - new Date(t)) / DAG : 99 };
als('pp', oud('bonus-pp.json') > 2, 'De aanbiedingen van PrijsProfeet zijn al meer dan 2 dagen niet bijgewerkt.');
try {
  const r = await fetch('https://api.github.com/repos/supermarkt/checkjebon/commits?path=data/supermarkets.json&per_page=1', { headers: TOKEN ? { Authorization: 'Bearer ' + TOKEN } : {} });
  if (r.ok) { const t = new Date((await r.json())[0].commit.committer.date); als('normaal', (NU - t) / DAG > 7, 'De normale prijzen zijn oud. De bron (Checkjebon) is niet bijgewerkt sinds ' + t.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' }) + '.') }
} catch (e) { console.log('bron niet gecontroleerd: ' + e.message) }
const mt = lees(APP + '/assort/meta.json', {});
for (const c in mt) { const v = st.aantal[c]; als('min-' + c, v && mt[c] < v * .7, `${WINKEL[c] || c} heeft ineens veel minder producten: ${mt[c]} in plaats van ${v}.`) }
if (!Object.keys(st.meld).some(x => x.startsWith('min-'))) st.aantal = mt;

// ---- het bericht (alleen als er iets is)
const test = !st.test; st.test = true;
console.log(`${R.length} keuzes bekeken, ${nieuw.length} vreemd, ${letop.length} waarschuwingen, ${Object.keys(st.open).length} wachten`);
if (nieuw.length || letop.length || test) {
  const een = nieuw.length === 1;
  const body = (BAAS ? '@' + BAAS + ' ' : '') + (test ? 'Dit is de eerste melding van de dagelijkse check. Komt deze mail aan, dan werkt het.' : 'De dagelijkse check heeft iets gevonden.') + '\n\n'
    + (letop.length ? '**Let op**\n\n' + letop.map(x => '- ' + x).join('\n') + '\n\n' : '')
    + (nieuw.length ? `**${een ? '1 product is vreemd en staat' : nieuw.length + ' producten zijn vreemd en staan'} nu niet in de app**\n\nKlopt het toch? Zet dan een vinkje. Klopt het niet? Dan hoef je niets te doen.\n\n`
      + nieuw.slice(0, 200).map(x => `- [ ] **${schoon(st.open[x.id].w.join(' / '))}** bij ${WINKEL[x.c] || x.c}: ${schoon(x.pn)}, ${euro(x.p)} (${x.waarom}) <!-- id:${x.id} -->`).join('\n') + '\n' : '')
    + (!nieuw.length && !letop.length ? 'Alles is goed. Je hoeft niets te doen.\n' : '');
  const titel = 'Actieradar check: ' + (nieuw.length ? nieuw.length + ' om te bekijken' : letop.length ? 'let op' : 'test') + ' (' + NU.toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', timeZone: 'Europe/Amsterdam' }) + ')';
  console.log(titel + '\n' + body);
  if (REPO && TOKEN) await gh('POST', '/issues', { title: titel, body, assignees: [BAAS] });
}
bewaar();
