// Afgeschermde server voor de aanbiedingen van PrijsProfeet (Cloudflare Worker).
// Geeft alleen aanbiedingen die passen bij de gevraagde woorden, plus een korte lijst met de beste aanbiedingen.
// Het hele bestand is niet op te vragen. data.json wordt elke dag door GitHub Actions gemaakt en staat niet in de repository.
import D from './data.json';
const SITES = ['https://actieradar.online', 'https://www.actieradar.online'];
const MAX = 25; // woorden per vraag
const stem = w => w.replace(/(tjes|jes|en|s|e)$/, '');
const TXT = '\n' + D.woorden.join('\n') + '\n';               // alle woorden onder elkaar: snel zoeken
const NR = new Map(D.woorden.map((w, i) => [w, i]));
const BEGIN = []; { let p = 1; for (const w of D.woorden) { BEGIN.push(p); p += w.length + 1 } }
const welk = pos => { let a = 0, b = BEGIN.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (BEGIN[m] <= pos) a = m; else b = m - 1 } return a };
function lev(a, b) { if (Math.abs(a.length - b.length) > 2) return 9; const d = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t } } return d[b.length] }
export function zoek(woorden) {
  const ids = new Set(), pak = i => { for (const k of D.waar[i]) ids.add(k) };
  for (const w of woorden) {
    const s = stem(w), t = s.length >= 3 ? s : w.length >= 3 ? w : '';
    let n = 0;
    if (t) for (let p = TXT.indexOf(t); p >= 0; p = TXT.indexOf('\n', p) < 0 ? -1 : TXT.indexOf(t, TXT.indexOf('\n', p))) { pak(welk(p)); n++ }
    if (s.length === 2) for (let p = TXT.indexOf(s + '\n'); p >= 0; p = TXT.indexOf(s + '\n', p + 1)) { pak(welk(p)); n++ } // rode ui, zilverui
    for (const x of [w, s]) if (NR.has(x)) { pak(NR.get(x)); n++ }
    for (let l = 4; l < w.length; l++) for (const x of [w.slice(0, l), w.slice(-l)]) if (NR.has(x)) { pak(NR.get(x)); n++ }
    // typfout: woorden met dezelfde eerste letter die er bijna op lijken
    if (!n && s.length >= 5) { let p = TXT.indexOf('\n' + s[0]); while (p >= 0) { const e = TXT.indexOf('\n', p + 1); if (e < 0) break; const k = stem(TXT.slice(p + 1, e)); if (lev(s, k) <= (s.length >= 7 ? 2 : 1)) pak(NR.get(TXT.slice(p + 1, e))); p = TXT.indexOf('\n' + s[0], e) } }
  }
  return [...ids].sort((a, b) => a - b).map(i => D.producten[i]);
}
export const schoon = t => [...new Set(String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(w => w.length > 1 && w.length < 40))].slice(0, MAX);
const gelijk = (a, b) => { if (!a || !b || a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0 };
export default {
  async fetch(req, env) {
    const u = new URL(req.url), o = req.headers.get('origin') || '';
    const kop = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', vary: 'Origin' };
    const geef = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: kop });
    if (req.method !== 'POST') return geef({ fout: 'Niet gevonden' }, 404);
    // alleen de eigen dagelijkse check mag alles lezen, met een sleutel
    if (u.pathname === '/alles') return gelijk(req.headers.get('x-sleutel'), D.sleutel) ? geef({ bijgewerkt: D.bijgewerkt, tijd: D.tijd, winkels: D.winkels, bron: D.bron, producten: D.producten }) : geef({ fout: 'Geen toegang' }, 403);
    const sites = env && env.EXTRA_SITE ? [...SITES, env.EXTRA_SITE] : SITES;
    if (!sites.includes(o)) return geef({ fout: 'Geen toegang' }, 403);
    kop['access-control-allow-origin'] = o;
    if (env && env.REM) { const { success } = await env.REM.limit({ key: req.headers.get('cf-connecting-ip') || 'x' }); if (!success) return geef({ fout: 'Even rustig aan' }, 429) }
    const uit = { bijgewerkt: D.bijgewerkt, tijd: D.tijd, bron: D.bron, totaal: D.producten.length };
    if (u.pathname === '/tips') return geef({ ...uit, producten: D.tips.map(i => D.producten[i]) });
    if (u.pathname === '/zoek') { const t = (await req.text()).slice(0, 1500); return geef({ ...uit, producten: zoek(schoon(t)) }) }
    return geef({ fout: 'Niet gevonden' }, 404);
  }
};
