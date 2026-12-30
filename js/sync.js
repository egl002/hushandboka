// Valgfri synkronisering via Firebase (e-post/passord + Realtime Database), med vanlige nettkall.
import * as db from './db.js';
import { toB64, receive } from './files.js';

const CHUNK = 4e6;
let token = '', expires = 0, running = null, again = false;
export const state = { on: false, text: '', email: '', time: 0, error: false };
const watchers = new Set();
export const onState = f => watchers.add(f);
const set = o => { Object.assign(state, o); watchers.forEach(f => f()); };

const MSG = { INVALID_LOGIN_CREDENTIALS: 'Feil e-post eller passord', INVALID_PASSWORD: 'Feil e-post eller passord', EMAIL_NOT_FOUND: 'Feil e-post eller passord', INVALID_EMAIL: 'E-postadressen er ikke gyldig', TOO_MANY_ATTEMPTS_TRY_LATER: 'For mange forsøk. Vent litt og prøv igjen', OPERATION_NOT_ALLOWED: 'Slå på e-post/passord under Authentication i Firebase' };
async function call(url, opt) {
  const r = await fetch(url, opt), j = await r.json().catch(() => null);
  if (!r.ok) {
    const c = String(j?.error?.message || j?.error || r.status), k = c.split(' ')[0];
    const e = new Error(MSG[k] || (/api key/i.test(c) ? 'API-nøkkelen er ikke gyldig' : r.status === 401 ? 'Ingen tilgang. Sjekk reglene i Firebase' : 'Firebase svarte: ' + c)); e.status = r.status; throw e;
  }
  return j;
}
const post = (url, body) => call(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export async function init() {
  const s = await db.meta('sync');
  if (s) set({ on: true, email: s.email, text: 'Venter på første synkronisering' });
}
export async function login({ key, url, email, password }) {
  url = url.trim().replace(/\/+$/, '');
  if (!/^https:\/\/[\w.-]+\.(firebasedatabase\.app|firebaseio\.com)$/.test(url)) throw new Error('Databaseadressen skal slutte på firebasedatabase.app eller firebaseio.com');
  const j = await post(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(key.trim())}`, { email: email.trim(), password, returnSecureToken: true });
  token = j.idToken; expires = Date.now() + (+j.expiresIn - 120) * 1000;
  await db.resend();
  await db.setMeta('sync', { key: key.trim(), url, email: j.email, uid: j.localId, refresh: j.refreshToken, cursor: 0 });
  set({ on: true, email: j.email, error: false });
  return run();
}
export async function logout() { if (running) await running; await db.setMeta('sync', undefined); token = ''; expires = 0; set({ on: false, text: '', email: '', error: false }); }

async function auth(s) {
  if (token && Date.now() < expires) return token;
  const j = await post(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(s.key)}`, { grant_type: 'refresh_token', refresh_token: s.refresh });
  token = j.id_token; expires = Date.now() + (+j.expires_in - 120) * 1000;
  if (j.refresh_token !== s.refresh) { s.refresh = j.refresh_token; await db.setMeta('sync', s); }
  return token;
}
/** Synkroniserer. Gir antall poster som ble endret her. Kall under kjøring slås sammen til én ny runde. */
export function run() {
  if (running) { again = true; return running; }
  running = (async () => {
    let n = 0;
    try { do { again = false; n += await once(); } while (again); }
    catch (e) { set({ error: true, text: navigator.onLine === false || e instanceof TypeError ? 'Uten nett. Prøver igjen senere' : e.message }); }
    finally { running = null; }
    return n;
  })();
  return running;
}
async function once() {
  const s = await db.meta('sync'); if (!s) return 0;
  set({ text: 'Synkroniserer …', error: false });
  const at = async (p, q = '') => `${s.url}/u/${s.uid}/${p}.json?${q}auth=${await auth(s)}`;
  const put = (body, method = 'PUT') => ({ method, body: JSON.stringify(body) });

  // 1. Hent det som er nytt siden sist. Serverens klokke styrer hva som er nytt, m avgjør hvem som vinner.
  const got = await call(await at('r', `orderBy=${encodeURIComponent('"s"')}&startAt=${s.cursor}&`)) || {}, recs = [];
  let cursor = s.cursor;
  for (const [id, x] of Object.entries(got)) { cursor = Math.max(cursor, x.s || 0); try { const r = JSON.parse(x.v); if (r.id === id) recs.push(r); } catch { /* hopp over ødelagt post */ } }
  let n = await db.merge(recs, false);

  // 2. Send filer før postene, så andre enheter aldri ser en post uten fil.
  let failed = 0; const have = await db.blobIds(), unsent = new Set();
  for (const id of have) {
    if (!db.get(id)) continue;
    const b = await db.blob(id); if (!b || b.up) continue;
    try {
      const t = toB64(b.data), c = {}; for (let i = 0; i * CHUNK < t.length; i++) c['p' + i] = t.slice(i * CHUNK, (i + 1) * CHUNK);
      await call(await at('f/' + id), put({ mime: b.mime, n: Object.keys(c).length, c }));
      await db.putBlob(id, { ...b, up: 1 });
    } catch (e) { if (e instanceof TypeError || e.status === 401) throw e; failed++; unsent.add(id); }
  }
  // 3. Send endrede poster.
  const todo = [...await db.dirty()].filter(([id]) => db.raw(id) && !unsent.has(id));
  for (let i = 0; i < todo.length; i += 100) {
    const part = todo.slice(i, i + 100), body = {}, sent = [];
    for (const [id] of part) { const r = db.raw(id); body[id] = { s: { '.sv': 'timestamp' }, v: JSON.stringify(r) }; sent.push([id, r.m]); }
    await call(await at('r', 'print=silent&'), put(body, 'PATCH'));
    for (const [id] of part) { const r = db.raw(id); if (r.del && r.type === 'file') await call(await at('f/' + id), { method: 'DELETE' }); }
    await db.clean(sent);
  }
  // 4. Hent filer som mangler her.
  const mine = await db.blobIds();
  for (const r of db.list('file', r => !mine.has(r.id))) {
    try {
      const f = await call(await at('f/' + r.id)); if (!f) continue;
      let t = ''; for (let i = 0; i < f.n; i++) t += f.c['p' + i];
      await receive(r.id, t, f.mime); n++;
    } catch (e) { if (e instanceof TypeError || e.status === 401) throw e; failed++; }
  }
  const cur = await db.meta('sync'); if (cur) await db.setMeta('sync', { ...cur, cursor });
  set({ time: Date.now(), error: failed > 0, text: failed ? `${failed} filer ble ikke overført. Prøver igjen senere` : 'Synkronisert' });
  return n;
}
