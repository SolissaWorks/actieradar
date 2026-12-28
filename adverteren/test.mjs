// Test de advertentieserver en het advertentieblok in de app, helemaal op deze computer (zonder Cloudflare).
//   npm install --no-save --no-package-lock miniflare@4 playwright-core
//   CHROME=/pad/naar/chrome node adverteren/test.mjs      (zonder CHROME: de gewone Chrome)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { Miniflare, Response as MfResponse } from 'miniflare';
import { chromium } from 'playwright-core';
const lees = f => fs.readFileSync(f), TEAM = 'testteam', AUD = 'a'.repeat(64), BAAS = 'baas@voorbeeld.test', ISS = `https://${TEAM}.cloudflareaccess.com`, FOTOS = process.env.PLAATJES || '';
const paar = () => crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), echt = paar(), vals = paar();
let certsAan = true;
const opties = bind => ({
  modules: [{ type: 'ESModule', path: 'worker.js', contents: lees('adverteren/worker.js') }, { type: 'Text', path: 'beheer.html', contents: lees('adverteren/beheer.html') }],
  compatibilityDate: '2026-08-01', host: 'localhost', port: 0, d1Databases: ['DB'], r2Buckets: ['FOTOS'], bindings: bind,
  outboundService: r => certsAan && r.url === ISS + '/cdn-cgi/access/certs' ? MfResponse.json({ keys: [{ ...echt.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' }] }) : new MfResponse('nee', { status: 500 })
});
const mf = new Miniflare(opties({ BEHEERDER: BAAS, TEAM, AUD })), U = String(await mf.ready).replace(/\/$/, '').replace('127.0.0.1', 'localhost');
const db = await mf.getD1Database('DB'), r2 = await mf.getR2Bucket('FOTOS');
const sql = String(lees('adverteren/migrations/0001_begin.sql')).replace(/--.*$/gm, '').split(/;\s*\n/).map(x => x.trim()).filter(Boolean);
for (const s of sql) await db.prepare(s).run();
for (const [a, b] of [['start-dushisnackbox.jpg', 'app/ad-dushisnackbox.jpg'], ['start-ingatdulu.jpg', 'app/ad-ingatdulu.jpg']]) await r2.put(a, lees(b));

const deel = x => Buffer.from(JSON.stringify(x)).toString('base64url'), T = Math.floor(Date.now() / 1000);
const token = (email, { sleutel = echt, kop = {}, ...inh } = {}) => { const s = deel({ alg: 'RS256', kid: 'k1', ...kop }) + '.' + deel({ iss: ISS, aud: [AUD], email, iat: T, nbf: T, exp: T + 3600, ...inh }); return s + '.' + crypto.sign('sha256', Buffer.from(s), sleutel.privateKey).toString('base64url') };
const vraag = async (wie, pad, { body, method = body ? 'POST' : 'GET', kop = {} } = {}) => {
  const vorm = body instanceof FormData;
  const r = await fetch(U + pad, { method, redirect: 'manual', body: vorm || !body ? body : JSON.stringify(body), headers: { ...(wie ? { 'cf-access-jwt-assertion': wie.includes('@') ? token(wie) : wie } : {}), ...(method === 'POST' ? { origin: U } : {}), ...kop } });
  const b = Buffer.from(await r.arrayBuffer()); let v = null; try { v = JSON.parse(b) } catch (e) { } return { s: r.status, v, b, h: r.headers };
};
const dag = n => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date(Date.now() + n * 864e5));
const JPG = lees('app/ad-dushisnackbox.jpg'), PNG = lees('favicon-192.png');
const vorm = (o = {}, foto) => { const f = new FormData(); for (const [k, v] of Object.entries({ titel: 'Titel', tekst: 'Tekst', link: 'https://voorbeeld.test/', begin: dag(0), eind: dag(7), basis: '0', ...o })) f.append(k, v); if (foto) f.append('foto', new Blob([foto]), 'x.jpg'); return f };
const lijst = async () => (await vraag('', '/advertenties')).v.advertenties, titels = async () => (await lijst()).map(x => x.titel);
let n = 0; const test = async (naam, f) => { await f(); n++; console.log('goed  ' + naam) };
const A = 'a@voorbeeld.test', B = 'b@voorbeeld.test';

await test('de twee huidige advertenties staan klaar', async () => { const L = await lijst(); assert.deepEqual(L.map(x => x.titel), ['Dushi Snackbox', 'ingat.dulu']); const f = await vraag('', L[0].foto); assert.equal(f.s, 200); assert.ok(f.b.equals(JPG)); assert.equal(f.h.get('content-type'), 'image/jpeg') });
await test('zonder geldig token komt niemand binnen', async () => {
  const slecht = ['', 'x.y.z', token(BAAS, { sleutel: vals }), token(BAAS, { exp: T - 5 }), token(BAAS, { nbf: T + 999 }), token(BAAS, { aud: ['b'.repeat(64)] }), token(BAAS, { iss: 'https://ander.cloudflareaccess.com' }), token(BAAS, { kop: { kid: 'k2' } }), token(BAAS, { kop: { alg: 'HS256' } }), deel({ alg: 'none', kid: 'k1' }) + '.' + deel({ iss: ISS, aud: [AUD], email: BAAS, exp: T + 99 }) + '.', token(undefined)];
  const p = token(A).split('.'); p[1] = deel({ iss: ISS, aud: [AUD], email: BAAS, exp: T + 99 }); slecht.push(p.join('.'));
  for (const t of slecht) for (const pad of ['/beheer', '/beheer/', '/beheer/api/ik', '/beheer/foto/start-ingatdulu.jpg']) assert.equal((await vraag(t, pad)).s, 401, t + pad);
  assert.equal((await vraag('', '/beheer/api/ik', { kop: { 'cf-access-authenticated-user-email': BAAS, cookie: 'CF_Authorization=' + token(BAAS) } })).s, 401);
  assert.equal((await vraag('vreemd@voorbeeld.test', '/beheer/api/ik')).s, 403);
});
await test('zonder instellingen is het beheer dicht', async () => { const m = new Miniflare(opties({ TEAM, AUD })); const r = await m.dispatchFetch('http://x/beheer/', { headers: { 'cf-access-jwt-assertion': token(BAAS) } }); assert.equal(r.status, 503); await r.text(); await m.dispose() });
let a, b;
await test('beheerder koppelt en voegt adverteerders toe', async () => {
  a = (await vraag(BAAS, '/beheer/api/adverteerder', { body: { naam: 'A', email: 'A@voorbeeld.test ' } })).v; b = (await vraag(BAAS, '/beheer/api/adverteerder', { body: { naam: 'B', email: B } })).v; assert.equal(a.email, A);
  assert.equal((await vraag(BAAS, '/beheer/api/adverteerder', { body: { naam: 'C', email: B } })).s, 409);
  assert.equal((await vraag(BAAS, '/beheer/api/adverteerder/1', { body: { naam: 'Dushi Snackbox', email: '' } })).s, 200);
});
const stuur = (wie, id, o, foto) => vraag(wie, `/beheer/api/adverteerder/${id}/wijziging`, { body: vorm(o, foto) });
let va, vb;
await test('een wijziging is pas zichtbaar na goedkeuring', async () => {
  let r = await stuur(A, a.id, { titel: 'A1' }, JPG); assert.equal(r.s, 200, JSON.stringify(r.v)); va = r.v.versies[0]; assert.equal(va.status, 'wacht');
  assert.ok(!(await titels()).includes('A1')); assert.equal((await vraag('', '/foto/' + va.foto)).s, 404); assert.equal((await vraag(A, '/beheer/foto/' + va.foto)).s, 200);
  assert.equal((await vraag(BAAS, `/beheer/api/versie/${va.id}/goed`, { body: {} })).s, 200); assert.ok((await titels()).includes('A1')); assert.equal((await vraag('', '/foto/' + va.foto)).s, 200);
  r = await stuur(A, a.id, { titel: 'A2', basis: va.id }); assert.equal(r.s, 200); assert.ok((await titels()).includes('A1') && !(await titels()).includes('A2'));
  const oud = r.v.versies[0].id; r = await stuur(A, a.id, { titel: 'A3', basis: oud }); // nieuwere wijziging vervangt de vorige
  assert.equal((await vraag(BAAS, `/beheer/api/versie/${oud}/goed`, { body: {} })).s, 409); assert.ok(!(await titels()).includes('A2'));
  assert.equal((await vraag(BAAS, `/beheer/api/versie/${r.v.versies[0].id}/af`, { body: { reden: 'Te vaag' } })).s, 200); assert.ok((await titels()).includes('A1'));
  assert.equal((await vraag(A, '/beheer/api/ik')).v.adverteerder.versies[0].reden, 'Te vaag');
});
await test('A kan de advertentie van B niet zien of wijzigen, ook niet rechtstreeks', async () => {
  let r = await stuur(B, b.id, { titel: 'B1' }, PNG); vb = r.v.versies[0]; assert.match(vb.foto, /\.png$/);
  const voor = JSON.stringify((await db.prepare('SELECT * FROM adverteerder JOIN versie v ON v.adverteerder = adverteerder.id ORDER BY v.id').all()).results);
  assert.equal((await vraag(A, `/beheer/api/adverteerder/${b.id}`)).s, 404); assert.equal((await stuur(A, b.id, { titel: 'kwaad' }, JPG)).s, 404); assert.equal((await vraag(A, '/beheer/foto/' + vb.foto)).s, 404);
  assert.equal((await stuur(A, a.id, { basis: vb.id })).s, 400); // foto van B lenen
  for (const [p, body] of [[`adverteerder/${b.id}`, { naam: 'x', email: A }], [`adverteerder/${b.id}/blokkeren`, { aan: true }], ['adverteerder', { naam: 'x', email: 'x@y.test' }], [`versie/${vb.id}/goed`, {}], [`versie/${vb.id}/af`, { reden: 'x' }], [`versie/${va.id}/terug`, {}], [`adverteerder/${a.id}`, { naam: 'x', email: BAAS }]]) assert.equal((await vraag(A, '/beheer/api/' + p, { body })).s, 403, p);
  assert.equal((await vraag(A, '/beheer/api/logboek')).s, 403); const ik = (await vraag(A, '/beheer/api/ik')).b.toString(); assert.ok(!ik.includes(B) && !ik.includes('B1') && !ik.includes(BAAS));
  assert.equal(JSON.stringify((await db.prepare('SELECT * FROM adverteerder JOIN versie v ON v.adverteerder = adverteerder.id ORDER BY v.id').all()).results), voor);
});
await test('verzoeken vanaf een andere site worden geweigerd', async () => { for (const o of ['https://kwaad.test', 'null', '']) assert.equal((await vraag(BAAS, `/beheer/api/versie/${vb.id}/goed`, { body: {}, kop: { origin: o } })).s, 403) });
await test('foute invoer wordt geweigerd', async () => {
  for (const o of [{ link: 'http://voorbeeld.test' }, { link: 'javascript:alert(1)' }, { link: 'data:text/html,x' }, { link: 'https://a:b@voorbeeld.test' }, { link: 'https://localhost' }, { titel: ' ' }, { titel: 'x'.repeat(41) }, { tekst: 'x'.repeat(101) }, { begin: '2026-02-31' }, { begin: dag(5), eind: dag(4) }, { begin: dag(-9), eind: dag(-1) }, { eind: '' }]) assert.equal((await stuur(B, b.id, o, JPG)).s, 400, JSON.stringify(o));
  for (const f of ['<svg xmlns="http://www.w3.org/2000/svg"/>', 'GIF89a......', '<html>']) assert.equal((await stuur(B, b.id, {}, Buffer.from(f))).s, 400);
  assert.equal((await stuur(B, b.id, {}, Buffer.concat([JPG, Buffer.alloc(2 * 1024 * 1024)]))).s, 413); assert.equal((await stuur(B, b.id, {})).s, 400);
  const zonder = await fetch(U + `/beheer/api/adverteerder/${b.id}/wijziging`, { method: 'POST', duplex: 'half', headers: { origin: U, 'content-type': 'multipart/form-data; boundary=x', 'cf-access-jwt-assertion': token(B) }, body: new ReadableStream({ start(c) { for (let i = 0; i < 40; i++) c.enqueue(new Uint8Array(1e5)); c.close() } }) }); assert.equal(zonder.status, 413);
});
await test('een verlopen of toekomstige advertentie is niet zichtbaar', async () => {
  const zet = (x, y) => db.prepare('UPDATE versie SET begin = ?, eind = ? WHERE id = ?').bind(x, y, va.id).run();
  await zet(dag(-3), dag(0)); assert.ok((await titels()).includes('A1')); await zet(dag(-3), dag(-1)); assert.ok(!(await titels()).includes('A1')); assert.equal((await vraag('', '/foto/' + va.foto)).s, 404);
  await zet(dag(1), dag(3)); assert.ok(!(await titels()).includes('A1')); await zet(dag(0), dag(3)); assert.ok((await titels()).includes('A1'));
});
await test('blokkeren werkt meteen en is op te heffen', async () => {
  await vraag(BAAS, `/beheer/api/adverteerder/${a.id}/blokkeren`, { body: { aan: true } }); assert.equal((await vraag(A, '/beheer/api/ik')).s, 403); assert.equal((await stuur(A, a.id, {}, JPG)).s, 403); assert.ok(!(await titels()).includes('A1')); assert.equal((await vraag('', '/foto/' + va.foto)).s, 404);
  await vraag(BAAS, `/beheer/api/adverteerder/${a.id}/blokkeren`, { body: { aan: false } }); assert.ok((await titels()).includes('A1'));
});
await test('een vorige versie terugzetten; een afgekeurde niet', async () => {
  const r = await stuur(A, a.id, { titel: 'A4' }, PNG), id = r.v.versies[0].id; await vraag(BAAS, `/beheer/api/versie/${id}/goed`, { body: {} }); assert.ok((await titels()).includes('A4') && !(await titels()).includes('A1'));
  assert.equal((await vraag(BAAS, `/beheer/api/versie/${va.id}/terug`, { body: {} })).s, 200); assert.ok((await titels()).includes('A1') && !(await titels()).includes('A4'));
  const af = r.v.versies.find(v => v.status === 'af').id; assert.equal((await vraag(BAAS, `/beheer/api/versie/${af}/terug`, { body: {} })).s, 409);
});
await test('het logboek zegt wie wat wanneer deed', async () => { const { regels } = (await vraag(BAAS, '/beheer/api/logboek')).v; for (const w of ['wijziging ingestuurd', 'goedgekeurd', 'afgekeurd', 'geblokkeerd', 'blokkade opgeheven', 'vorige versie teruggezet', 'adverteerder toegevoegd', 'gegevens gewijzigd']) assert.ok(regels.some(r => r.wat === w && r.tijd && r.door.includes('@')), w); assert.ok(regels.some(r => r.door === A && /titel: A1 → A2/.test(r.details))) });
await test('hooguit 20 wijzigingen per dag', async () => { let s; for (let i = 0; i < 25; i++) s = (await stuur(B, b.id, { basis: 0 }, JPG)).s; assert.equal(s, 429) });

// ---- in de browser: de beheerpagina en de app
const chr = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
let stand = { advUrl: U };
const srv = http.createServer((q, r) => { const u = path.posix.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (u === '/config.json') return r.end(JSON.stringify(stand)); fs.readFile(path.join('app', u), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2' }[path.extname(u)] || 'application/octet-stream' }); r.end(d) }) });
await new Promise(k => srv.listen(0, 'localhost', k)); const APP = 'http://localhost:' + srv.address().port;
const mobiel = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const plaat = async (p, naam, o) => { if (FOTOS) await p.screenshot({ path: path.join(FOTOS, naam + '.png'), ...o }) };
const beheer = async wie => { const c = await chr.newContext({ ...mobiel, extraHTTPHeaders: { 'cf-access-jwt-assertion': token(wie) } }), p = await c.newPage(); p.fouten = []; p.on('pageerror', e => p.fouten.push(e.message)); p.on('dialog', d => d.accept()); await p.route('https://actieradar.online/**', r => r.abort()); await p.goto(U + '/beheer/'); await p.waitForSelector('h1'); return p };
const appOpen = async (o = {}) => { const c = await chr.newContext({ ...mobiel, serviceWorkers: 'block' }), p = await c.newPage(); p.fouten = []; p.on('pageerror', e => p.fouten.push(e.message)); await p.route('**/*', r => { const u = r.request().url(); if (!u.startsWith(APP) && !u.startsWith(U)) return r.abort(); if (o.stuk && u.startsWith(U)) return o.stuk(r); return r.continue() }); await p.goto(APP + '/index.html'); await p.waitForTimeout(o.wacht || 2500); await p.evaluate(() => { document.querySelectorAll('.view').forEach(v => v.hidden = v.id !== 'v-kaarten'); document.querySelectorAll('dialog[open]').forEach(d => d.close()) }); return p };
const blok = p => p.evaluate(() => { const b = document.getElementById('advc'); return { weg: b.hidden, label: b.querySelector('.advl').textContent, t: [...b.querySelectorAll('.advs:not([aria-hidden]) b')].map(x => x.textContent), stip: b.querySelectorAll('.advd i').length, html: b.querySelectorAll('.advs b *, .advs span *').length, l: [...b.querySelectorAll('.advs:not([aria-hidden])')].map(x => x.href) } });
const VAST = ['Dushi Snackbox', 'ingat.dulu'];
await test('adverteerder stuurt op de telefoon een wijziging in; HTML blijft tekst', async () => {
  const p = await beheer(A); await p.fill('[name=titel]', '<img src=x onerror=1>'); await p.fill('[name=tekst]', 'Vers & lekker <b>nu</b>'); await p.fill('[name=eind]', dag(10));
  await p.setInputFiles('input[type=file]', { name: 'groot.png', mimeType: 'image/png', buffer: PNG }); await p.waitForFunction(() => document.querySelector('form .advimg').src.startsWith('blob:'));
  assert.equal(await p.textContent('form .adv b'), '<img src=x onerror=1>'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await plaat(p, 'adverteerder', { fullPage: true });
  await p.click('button[type=submit]'); await p.waitForSelector('text=wacht op goedkeuring'); assert.deepEqual(p.fouten, []); assert.ok((await titels()).includes('A1')); await p.context().close();
});
await test('beheerder keurt goed op de telefoon', async () => {
  const p = await beheer(BAAS); const v = p.locator('section.vak', { has: p.locator('h2', { hasText: /^A$/ }) }); await v.waitFor(); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await p.waitForTimeout(400); await plaat(p, 'keuren'); await v.getByRole('button', { name: 'Goedkeuren', exact: true }).click(); await p.waitForSelector('text=Goedgekeurd.');
  assert.ok((await titels()).includes('<img src=x onerror=1>'));
  await p.click('nav button:has-text("Adverteerders")'); await p.waitForSelector('.regel'); await p.waitForTimeout(300); await plaat(p, 'adverteerders', { fullPage: true });
  await p.click('.regel:has-text("Online tot")'); await p.waitForSelector('text=Goedgekeurde versies'); await p.click('details.vak:has-text("A1") summary'); await p.click('text=Deze versie terugzetten >> visible=true'); await p.waitForSelector('text=Deze versie is teruggezet.'); assert.ok((await titels()).includes('A1')); await plaat(p, 'detail', { fullPage: true });
  await p.click('nav button:has-text("Logboek")'); await p.waitForSelector('.log li'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await plaat(p, 'logboek'); assert.deepEqual(p.fouten, []); await p.context().close();
});
await test('de app toont de goedgekeurde advertenties, met label', async () => {
  await db.prepare('UPDATE versie SET titel = ? WHERE id = ?').bind('<i>A1</i>', va.id).run(); const p = await appOpen(), x = await blok(p); assert.deepEqual(x.t, [...VAST, '<i>A1</i>']); assert.equal(x.label, 'Advertentie'); assert.equal(x.html, 0); assert.equal(x.stip, 3); assert.ok(x.l.every(l => l.startsWith('https://')));
  await p.evaluate(() => document.getElementById('advc').scrollIntoView()); await p.waitForTimeout(300); await plaat(p, 'app-server'); const t = () => p.evaluate(() => document.getElementById('advt').style.transform), een = await t(); await p.waitForTimeout(5800); assert.notEqual(await t(), een); assert.deepEqual(p.fouten, []); await p.context().close();
});
await test('serverstoring: de app werkt door met de twee vaste advertenties', async () => {
  for (const [naam, stuk] of Object.entries({ weg: r => r.abort(), fout: r => r.fulfill({ status: 500, body: 'x' }), onzin: r => r.fulfill({ status: 200, body: '<html>' }), fotosweg: r => r.request().url().includes('/foto/') ? r.abort() : r.continue() })) { const p = await appOpen({ stuk }), x = await blok(p); assert.deepEqual(x.t, VAST, naam); assert.equal(x.stip, 2); assert.ok(!x.weg); assert.deepEqual(p.fouten, [], naam); if (naam === 'weg') { await p.evaluate(() => document.getElementById('advc').scrollIntoView()); await p.waitForTimeout(300); await plaat(p, 'app-vast') } await p.context().close() }
  const p = await appOpen({ stuk: () => { }, wacht: 9500 }); assert.deepEqual((await blok(p)).t, VAST, 'hangt'); await p.context().close();
  stand = { receptenUrl: '' }; const q = await appOpen({ stuk: r => { throw new Error('zonder adres mag er geen verzoek zijn') } }); assert.deepEqual((await blok(q)).t, VAST); await q.context().close(); stand = { advUrl: U };
});
await test('één of geen geldige advertentie', async () => {
  await db.prepare('UPDATE versie SET eind = ? WHERE id IN (1,2)').bind(dag(-1)).run(); let p = await appOpen(), x = await blok(p); assert.deepEqual(x.t, ['<i>A1</i>']); assert.equal(x.stip, 0); await p.context().close();
  await db.prepare('UPDATE versie SET eind = ?').bind(dag(-1)).run(); p = await appOpen(); x = await blok(p); assert.ok(x.weg); assert.deepEqual(p.fouten, []); await p.context().close();
});
await chr.close(); srv.close(); await mf.dispose(); console.log(n + ' tests goed');
