// Haalt voor de dagelijkse check het hele bestand van de afgeschermde server (alleen met de sleutel).
import fs from 'node:fs';
import crypto from 'node:crypto';
const U = JSON.parse(fs.readFileSync('app/config.json', 'utf8')).bonusUrl, T = process.env.CLOUDFLARE_API_TOKEN;
if (!U || !T) { console.log('Nog geen server'); process.exit(0) }
const r = await fetch(U + '/alles', { method: 'POST', headers: { 'x-sleutel': crypto.createHash('sha256').update('check|' + T).digest('hex') } });
if (!r.ok) throw new Error('Server: ' + r.status);
fs.writeFileSync('app/bonus-pp.json', await r.text());
