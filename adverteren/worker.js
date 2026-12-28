// Advertenties van Actieradar (Cloudflare Worker met D1 en R2).
// Openbaar:  /advertenties en /foto/...   alleen goedgekeurd, vandaag geldig en niet geblokkeerd.
// Besloten:  /beheer/...                  achter Cloudflare Access; token en rechten worden hier bij elk verzoek opnieuw gecontroleerd.
// Geheimen in Cloudflare: BEHEERDER (e-mailadres), TEAM (naam van het Zero Trust-team), AUD (code van de Access-applicatie).
// Ontbreekt er een, dan is /beheer dicht.
import PAGINA from './beheer.html';

const MAX_FOTO = 2 * 1024 * 1024, MAX_PER_DAG = 20;
const SOORT = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const FOTO = /^[a-z0-9-]{8,60}\.(jpg|png|webp)$/;
class Fout extends Error { constructor(status, tekst) { super(tekst); this.status = status } }

export const vandaag = (nu = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(nu);
const nuIso = () => new Date().toISOString();

// ---- inloggen: het Access-token controleren (RS256, uitgever, applicatie, geldigheid)
const b64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const alsJson = s => JSON.parse(new TextDecoder().decode(b64(s)));
let certs = { van: '', tijd: 0, keys: new Map() };
async function sleutel(uitgever, kid) {
  const oud = Date.now() - certs.tijd;
  // onbekende sleutel: opnieuw ophalen (Access wisselt ze), maar hooguit eens per 10 seconden
  if (certs.van !== uitgever || oud > 36e5 || (!certs.keys.has(kid) && oud > 1e4)) {
    const r = await fetch(uitgever + '/cdn-cgi/access/certs');
    if (!r.ok) throw new Fout(503, 'Inloggen kan nu even niet. Probeer het zo opnieuw.');
    const keys = new Map();
    for (const k of (await r.json()).keys || []) if (k.kty === 'RSA') keys.set(k.kid, await crypto.subtle.importKey('jwk', { kty: k.kty, n: k.n, e: k.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
    certs = { van: uitgever, tijd: Date.now(), keys };
  }
  return certs.keys.get(kid);
}
async function email(req, env) {
  const team = String(env.TEAM || '').trim().toLowerCase().replace(/^https:\/\//, '').replace(/\.cloudflareaccess\.com\/?$/, '');
  const aud = String(env.AUD || '').trim();
  if (!/^[a-z0-9-]+$/.test(team) || aud.length < 20 || !String(env.BEHEERDER || '').includes('@')) throw new Fout(503, 'Het beheer is nog niet ingesteld.');
  const dicht = new Fout(401, 'Je bent niet ingelogd.');
  const deel = String(req.headers.get('cf-access-jwt-assertion') || '').split('.');
  if (deel.length !== 3) throw dicht;
  let kop, inh, hand;
  try { kop = alsJson(deel[0]); inh = alsJson(deel[1]); hand = b64(deel[2]) } catch (e) { throw dicht }
  if (!kop || !inh || kop.alg !== 'RS256' || typeof kop.kid !== 'string') throw dicht;
  const uitgever = `https://${team}.cloudflareaccess.com`, k = await sleutel(uitgever, kop.kid);
  if (!k || !await crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, hand, new TextEncoder().encode(deel[0] + '.' + deel[1]))) throw dicht;
  const t = Date.now() / 1000;
  if (inh.iss !== uitgever || ![].concat(inh.aud).includes(aud) || typeof inh.exp !== 'number' || inh.exp <= t || (inh.nbf && inh.nbf > t + 30)) throw dicht;
  if (typeof inh.email !== 'string' || !inh.email.includes('@')) throw dicht;
  return inh.email.trim().toLowerCase();
}
async function wieBenIk(req, env) {
  const e = await email(req, env);
  if (String(env.BEHEERDER).toLowerCase().split(',').map(x => x.trim()).includes(e)) return { email: e, baas: true };
  const a = await env.DB.prepare('SELECT id, geblokkeerd FROM adverteerder WHERE email = ?').bind(e).first();
  if (!a) throw new Fout(403, 'Dit e-mailadres heeft geen toegang.');
  if (a.geblokkeerd) throw new Fout(403, 'Je account is geblokkeerd. Neem contact op met Actieradar.');
  return { email: e, baas: false, id: a.id };
}
const alleenBaas = ik => { if (!ik.baas) throw new Fout(403, 'Alleen de beheerder kan dit.') };
// een ander bestaat voor een adverteerder gewoon niet
const mag = (ik, id) => { if (!ik.baas && ik.id !== id) throw new Fout(404, 'Niet gevonden.') };

// ---- invoer controleren
const regel = (v, naam, max) => {
  const t = String(v ?? '').normalize('NFC').replace(/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]+/gu, ' ').replace(/ {2,}/g, ' ').trim();
  if (!t) throw new Fout(400, `Vul ${naam} in.`);
  if ([...t].length > max) throw new Fout(400, `Maak ${naam} korter: hooguit ${max} tekens.`);
  return t;
};
const datum = (v, naam) => {
  const t = String(v ?? ''), d = new Date(t + 'T12:00:00Z');
  if (!/^20\d\d-\d\d-\d\d$/.test(t) || isNaN(d) || d.toISOString().slice(0, 10) !== t) throw new Fout(400, `Vul een goede ${naam} in.`);
  return t;
};
const linkje = v => {
  let u; try { u = new URL(String(v ?? '').trim()) } catch (e) { throw new Fout(400, 'De link klopt niet. Begin met https://') }
  if (u.protocol !== 'https:') throw new Fout(400, 'De link moet met https:// beginnen.');
  if (u.username || u.password || !u.hostname.includes('.') || u.href.length > 500) throw new Fout(400, 'De link klopt niet.');
  return u.href;
};
const mail = v => {
  const t = String(v ?? '').trim().toLowerCase();
  if (t.length > 200 || !/^[^\s@,<>"]+@[^\s@,<>"]+\.[^\s@,<>"]+$/.test(t)) throw new Fout(400, 'Het e-mailadres klopt niet.');
  return t;
};
// kijkt naar de inhoud, niet naar de naam of het opgegeven type
export const soort = b => {
  const is = (o, ...x) => x.every((v, i) => b[o + i] === v);
  if (is(0, 0xff, 0xd8, 0xff)) return 'jpg';
  if (is(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'png';
  if (is(0, 0x52, 0x49, 0x46, 0x46) && is(8, 0x57, 0x45, 0x42, 0x50)) return 'webp';
  return '';
};
// leest hooguit max bytes, ook als de opgegeven lengte niet klopt
async function lees(req, max) {
  const teGroot = new Fout(413, 'De foto is te groot: hooguit 2 MB.');
  const stukken = []; let n = 0;
  // iets te groot: uitlezen zonder te bewaren, zodat de melding aankomt; veel te groot: meteen stoppen
  if (req.body) for await (const s of req.body) { n += s.byteLength; if (n > max * 5) throw teGroot; if (n <= max) stukken.push(s); else stukken.length = 0 }
  if (n > max) throw teGroot;
  return new Blob(stukken);
}
const leesJson = async req => { try { const v = JSON.parse(await (await lees(req, 5000)).text()); if (v && typeof v === 'object') return v } catch (e) { } throw new Fout(400, 'Ongeldig verzoek.') };

// ---- gegevens
const log = (env, ik, id, wat, details = '') => env.DB.prepare('INSERT INTO logboek (tijd, door, adverteerder, wat, details) VALUES (?,?,?,?,?)').bind(nuIso(), ik.email, id, wat, details);
const GELDIG = 'FROM adverteerder a JOIN versie v ON v.id = a.live WHERE a.geblokkeerd = 0 AND v.status = \'goed\' AND v.begin <= ?1 AND (v.eind IS NULL OR v.eind >= ?1)';
async function adverteerder(env, id) {
  const a = await env.DB.prepare('SELECT * FROM adverteerder WHERE id = ?').bind(id).first();
  if (!a) throw new Fout(404, 'Niet gevonden.');
  return a;
}
async function details(env, ik, id) {
  const a = await adverteerder(env, id);
  const { results: versies } = await env.DB.prepare('SELECT * FROM versie WHERE adverteerder = ? ORDER BY id DESC LIMIT 50').bind(id).all();
  if (a.live && !versies.some(v => v.id === a.live)) versies.push(await env.DB.prepare('SELECT * FROM versie WHERE id = ?').bind(a.live).first());
  return { id: a.id, naam: a.naam, email: a.email, geblokkeerd: !!a.geblokkeerd, live: a.live, versies };
}
const GEG = [['titel', 'titel'], ['tekst', 'tekst'], ['link', 'link'], ['begin', 'begindatum'], ['eind', 'einddatum']];
const verschil = (oud, nieuw) => !oud ? 'eerste versie' : [...GEG.filter(([k]) => oud[k] !== nieuw[k]).map(([k, n]) => `${n}: ${oud[k] || 'geen'} → ${nieuw[k]}`), ...(oud.foto !== nieuw.foto ? ['nieuwe foto'] : [])].join('; ') || 'niets veranderd';

async function wijzig(req, env, ik, id) {
  const a = await adverteerder(env, id);
  const vorm = String(req.headers.get('content-type') || '');
  if (!vorm.startsWith('multipart/form-data')) throw new Fout(400, 'Ongeldig verzoek.');
  let f; const lijf = await lees(req, MAX_FOTO + 20000);
  try { f = await new Response(lijf, { headers: { 'content-type': vorm } }).formData() } catch (e) { throw new Fout(400, 'Ongeldig verzoek.') }
  const v = { titel: regel(f.get('titel'), 'de titel', 40), tekst: regel(f.get('tekst'), 'de tekst', 100), link: linkje(f.get('link')), begin: datum(f.get('begin'), 'begindatum'), eind: datum(f.get('eind'), 'einddatum') };
  if (v.eind < v.begin) throw new Fout(400, 'De einddatum ligt voor de begindatum.');
  if (v.eind < vandaag()) throw new Fout(400, 'De einddatum is al voorbij.');
  if (!ik.baas) {
    const { n } = await env.DB.prepare('SELECT COUNT(*) n FROM versie WHERE adverteerder = ? AND gemaakt > ?').bind(id, new Date(Date.now() - 864e5).toISOString()).first();
    if (n >= MAX_PER_DAG) throw new Fout(429, 'Je hebt vandaag al veel wijzigingen ingestuurd. Probeer het morgen weer.');
  }
  const foto = f.get('foto'); let nieuw = '';
  if (foto && typeof foto !== 'string' && foto.size) {
    if (foto.size > MAX_FOTO) throw new Fout(413, 'De foto is te groot: hooguit 2 MB.');
    const b = new Uint8Array(await foto.arrayBuffer()), s = soort(b);
    if (!s) throw new Fout(400, 'Kies een foto in JPG, PNG of WebP.');
    v.foto = nieuw = crypto.randomUUID() + '.' + s;
    await env.FOTOS.put(nieuw, b, { httpMetadata: { contentType: SOORT[s] } });
  } else {
    // zelfde foto houden: alleen van een versie van deze adverteerder
    const o = await env.DB.prepare("SELECT foto FROM versie v WHERE id = ? AND adverteerder = ? AND EXISTS (SELECT 1 FROM versie WHERE foto = v.foto AND status <> 'ingetrokken')").bind(Number(f.get('basis')) || 0, id).first();
    if (!o) throw new Fout(400, 'Kies een foto.');
    v.foto = o.foto;
  }
  try {
    const live = a.live ? await env.DB.prepare('SELECT * FROM versie WHERE id = ?').bind(a.live).first() : null;
    const weg = await env.DB.prepare("SELECT foto FROM versie WHERE adverteerder = ? AND status = 'wacht'").bind(id).first();
    await env.DB.batch([
      env.DB.prepare("UPDATE versie SET status = 'ingetrokken' WHERE adverteerder = ? AND status = 'wacht'").bind(id),
      env.DB.prepare("INSERT INTO versie (adverteerder, titel, tekst, link, foto, begin, eind, status, gemaakt) VALUES (?,?,?,?,?,?,?,'wacht',?)").bind(id, v.titel, v.tekst, v.link, v.foto, v.begin, v.eind, nuIso()),
      log(env, ik, id, 'wijziging ingestuurd', verschil(live, v))
    ]);
    // de foto van een vervangen, nooit goedgekeurde wijziging opruimen
    if (weg && !await env.DB.prepare("SELECT 1 x FROM versie WHERE foto = ? AND status <> 'ingetrokken'").bind(weg.foto).first()) await env.FOTOS.delete(weg.foto).catch(() => { });
  } catch (e) { if (nieuw) await env.FOTOS.delete(nieuw).catch(() => { }); throw e }
  return details(env, ik, id);
}
// goed, af of terug. Alles in één keer; het logboek en de verwijzing gaan voor de status, zodat ze dezelfde voorwaarde zien.
async function oordeel(env, ik, vid, wat, reden) {
  const v = await env.DB.prepare('SELECT * FROM versie WHERE id = ?').bind(vid).first();
  if (!v) throw new Fout(404, 'Niet gevonden.');
  const van = wat === 'terug' ? 'goed' : 'wacht', kan = `EXISTS (SELECT 1 FROM versie WHERE id = ${v.id} AND status = '${van}')`;
  const tekst = { goed: 'goedgekeurd', af: 'afgekeurd', terug: 'vorige versie teruggezet' }[wat];
  const st = [env.DB.prepare(`INSERT INTO logboek (tijd, door, adverteerder, wat, details) SELECT ?,?,?,?,? WHERE ${kan}`).bind(nuIso(), ik.email, v.adverteerder, tekst, `versie ${v.id}: ${v.titel}` + (reden ? `; reden: ${reden}` : ''))];
  if (wat !== 'af') st.push(env.DB.prepare(`UPDATE adverteerder SET live = ? WHERE id = ? AND ${kan}`).bind(v.id, v.adverteerder));
  if (wat !== 'terug') st.push(env.DB.prepare("UPDATE versie SET status = ?, reden = ? WHERE id = ? AND status = 'wacht'").bind(wat, reden, v.id));
  const r = await env.DB.batch(st);
  if (!r[0].meta.changes) throw new Fout(409, 'Deze versie is intussen veranderd. Vernieuw de pagina.');
  return details(env, ik, v.adverteerder);
}
const uniek = e => { if (/UNIQUE/i.test(String(e && e.message))) throw new Fout(409, 'Dit e-mailadres is al in gebruik.'); throw e };

async function api(req, env, ik, pad) {
  const m = req.method, d = pad.split('/').filter(Boolean), id = /^\d{1,9}$/.test(d[1] || '') ? Number(d[1]) : 0, route = m + ' ' + [d[0], d[1] && (id ? ':id' : '?'), ...d.slice(2)].filter(Boolean).join('/');
  if (route === 'GET ik') {
    if (!ik.baas) return { rol: 'adverteerder', vandaag: vandaag(), adverteerder: await details(env, ik, ik.id) };
    const { results } = await env.DB.prepare('SELECT id FROM adverteerder ORDER BY naam COLLATE NOCASE').all();
    return { rol: 'beheerder', vandaag: vandaag(), adverteerders: await Promise.all(results.map(a => details(env, ik, a.id))) };
  }
  if (route === 'GET logboek') {
    alleenBaas(ik);
    const voor = Number(new URL(req.url).searchParams.get('voor')) || 1e15;
    const { results } = await env.DB.prepare('SELECT l.*, a.naam FROM logboek l LEFT JOIN adverteerder a ON a.id = l.adverteerder WHERE l.id < ? ORDER BY l.id DESC LIMIT 50').bind(voor).all();
    return { regels: results };
  }
  if (route === 'GET adverteerder/:id') { mag(ik, id); return details(env, ik, id) }
  if (route === 'POST adverteerder/:id/wijziging') { mag(ik, id); return wijzig(req, env, ik, id) }
  if (m === 'POST') alleenBaas(ik);
  if (route === 'POST adverteerder') {
    const v = await leesJson(req), naam = regel(v.naam, 'de naam', 60), e = mail(v.email);
    const [r] = await env.DB.batch([
      env.DB.prepare('INSERT INTO adverteerder (naam, email, gemaakt) VALUES (?,?,?) RETURNING id').bind(naam, e, nuIso()),
      env.DB.prepare('INSERT INTO logboek (tijd, door, adverteerder, wat, details) SELECT ?,?,id,?,? FROM adverteerder WHERE email = ?').bind(nuIso(), ik.email, 'adverteerder toegevoegd', `${naam}, ${e}`, e)
    ]).catch(uniek);
    return details(env, ik, r.results[0].id);
  }
  if (route === 'POST adverteerder/:id') {
    const v = await leesJson(req), a = await adverteerder(env, id), naam = regel(v.naam, 'de naam', 60), e = String(v.email ?? '').trim() ? mail(v.email) : null;
    await env.DB.batch([
      env.DB.prepare('UPDATE adverteerder SET naam = ?, email = ? WHERE id = ?').bind(naam, e, id),
      log(env, ik, id, 'gegevens gewijzigd', [a.naam !== naam && `naam: ${a.naam} → ${naam}`, a.email !== e && `e-mail: ${a.email || 'geen'} → ${e || 'geen'}`].filter(Boolean).join('; ') || 'niets veranderd')
    ]).catch(uniek);
    return details(env, ik, id);
  }
  if (route === 'POST adverteerder/:id/blokkeren') {
    const v = await leesJson(req); await adverteerder(env, id);
    if (typeof v.aan !== 'boolean') throw new Fout(400, 'Ongeldig verzoek.');
    await env.DB.batch([env.DB.prepare('UPDATE adverteerder SET geblokkeerd = ? WHERE id = ?').bind(v.aan ? 1 : 0, id), log(env, ik, id, v.aan ? 'geblokkeerd' : 'blokkade opgeheven')]);
    return details(env, ik, id);
  }
  if (route === 'POST versie/:id/goed') return oordeel(env, ik, id, 'goed', '');
  if (route === 'POST versie/:id/terug') return oordeel(env, ik, id, 'terug', '');
  if (route === 'POST versie/:id/af') return oordeel(env, ik, id, 'af', regel((await leesJson(req)).reden, 'een reden', 300));
  throw new Fout(404, 'Niet gevonden.');
}

async function foto(env, naam, cache) {
  const o = await env.FOTOS.get(naam);
  if (!o) throw new Fout(404, 'Niet gevonden.');
  return new Response(o.body, { headers: { 'content-type': SOORT[naam.split('.').pop()], 'cache-control': cache, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cross-origin-resource-policy': 'cross-origin', 'x-robots-tag': 'noindex' } });
}
const geef = (x, status, kop) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex', ...kop } });
const veilig = t => t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

async function beheer(req, env, u) {
  const isApi = u.pathname.startsWith('/beheer/api/');
  try {
    // tegen verzoeken vanaf andere sites met jouw inlog
    if (req.method !== 'GET' && req.headers.get('origin') !== u.origin) throw new Fout(403, 'Geen toegang.');
    const ik = await wieBenIk(req, env);
    if (isApi) return geef(await api(req, env, ik, u.pathname.slice(12)), 200, { 'cache-control': 'no-store' });
    if (req.method !== 'GET') throw new Fout(405, 'Niet toegestaan.');
    if (u.pathname === '/beheer') return new Response(null, { status: 302, headers: { location: '/beheer/' } });
    if (u.pathname.startsWith('/beheer/foto/')) {
      const naam = u.pathname.slice(13);
      const v = FOTO.test(naam) && (await env.DB.prepare('SELECT adverteerder FROM versie WHERE foto = ?').bind(naam).all()).results;
      if (!v || !v.some(x => ik.baas || x.adverteerder === ik.id)) throw new Fout(404, 'Niet gevonden.');
      return await foto(env, naam, 'private, max-age=600');
    }
    if (u.pathname !== '/beheer/') throw new Fout(404, 'Niet gevonden.');
    const n = crypto.randomUUID();
    return new Response(PAGINA.replaceAll('__NONCE__', n), {
      headers: {
        'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin',
        'content-security-policy': `default-src 'none'; script-src 'nonce-${n}'; style-src 'nonce-${n}'; font-src https://actieradar.online; img-src 'self' blob:; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`
      }
    });
  } catch (e) {
    const s = e instanceof Fout ? e.status : 500, t = e instanceof Fout ? e.message : 'Er ging iets mis. Probeer het zo opnieuw.';
    if (s === 500) console.error(e);
    if (isApi) return geef({ fout: t }, s, { 'cache-control': 'no-store' });
    return new Response(`<!DOCTYPE html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Actieradar</title><h1>${veilig(t)}</h1><p><a href="/cdn-cgi/access/logout">Uitloggen</a></p></html>`, { status: s, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'" } });
  }
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname === '/beheer' || u.pathname.startsWith('/beheer/')) return beheer(req, env, u);
    const open = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
    try {
      if (req.method !== 'GET') throw new Fout(404, 'Niet gevonden.');
      if (env.REM && !(await env.REM.limit({ key: req.headers.get('cf-connecting-ip') || 'x' })).success) throw new Fout(429, 'Even rustig aan.');
      if (u.pathname === '/advertenties') {
        const { results } = await env.DB.prepare(`SELECT v.id, v.titel, v.tekst, v.link, v.foto ${GELDIG} ORDER BY a.id`).bind(vandaag()).all();
        return geef({ advertenties: results.map(v => ({ ...v, foto: '/foto/' + v.foto })) }, 200, open);
      }
      const naam = u.pathname.startsWith('/foto/') ? u.pathname.slice(6) : '';
      if (FOTO.test(naam) && await env.DB.prepare(`SELECT 1 x ${GELDIG} AND v.foto = ?2`).bind(vandaag(), naam).first()) return await foto(env, naam, 'public, max-age=3600');
      throw new Fout(404, 'Niet gevonden.');
    } catch (e) {
      if (!(e instanceof Fout)) console.error(e);
      return geef({ fout: e instanceof Fout ? e.message : 'Er ging iets mis.' }, e instanceof Fout ? e.status : 500, open);
    }
  }
};
