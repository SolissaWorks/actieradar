// Maakt server/data.json uit app/bonus-pp.json: producten, woordenlijst en de beste aanbiedingen per winkel.
import fs from 'node:fs';
import crypto from 'node:crypto';
const d = JSON.parse(fs.readFileSync('app/bonus-pp.json', 'utf8'));
if (!Array.isArray(d.producten) || d.producten.length < 50) throw new Error('Te weinig aanbiedingen');
const W = new Map();
d.producten.forEach((p, i) => { for (const w of new Set(String(p[0]).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(Boolean))) { if (!W.has(w)) W.set(w, []); W.get(w).push(i) } });
const woorden = [...W.keys()].sort(), tips = [], per = {};
d.producten.map((p, i) => ({ i, c: p[4][0][0], k: p[3] > 0 ? 1 - p[4][0][2] / p[3] : 0 })).filter(x => x.k > .1 && x.k <= .75).sort((a, b) => b.k - a.k).forEach(x => { if ((per[x.c] = (per[x.c] || 0) + 1) <= 30) tips.push(x.i) });
const t = process.env.CLOUDFLARE_API_TOKEN || '';
if (!t && !process.env.TEST) throw new Error('CLOUDFLARE_API_TOKEN ontbreekt');
fs.writeFileSync('server/data.json', JSON.stringify({ bijgewerkt: d.bijgewerkt, tijd: d.tijd, winkels: d.winkels, bron: d.bron, sleutel: crypto.createHash('sha256').update('check|' + (t || 'test')).digest('hex'), producten: d.producten, woorden, waar: woorden.map(w => W.get(w)), tips }));
console.log(d.producten.length + ' aanbiedingen, ' + woorden.length + ' woorden, ' + tips.length + ' tips');
