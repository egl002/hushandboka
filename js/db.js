// Alt innhold ligger i nettleserens IndexedDB. Postene holdes også i minnet, filene hentes ved behov.
const mem = new Map(), listeners = new Set();
let db;
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const fin = tx => new Promise((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => no(tx.error || new Error('Lagringen ble avbrutt')); });

export async function open() {
  const o = indexedDB.open('hushandboka', 1);
  o.onupgradeneeded = () => { for (const s of ['rec', 'blob', 'dirty', 'meta']) o.result.createObjectStore(s); };
  db = await req(o);
  for (const r of await req(db.transaction('rec').objectStore('rec').getAll())) mem.set(r.id, r);
}
export const uid = () => crypto.randomUUID();
export const get = id => { const r = mem.get(id); return r && !r.del ? r : undefined; };
export const raw = id => mem.get(id);
export const everything = () => [...mem.values()];
export const list = (type, f = () => true) => everything().filter(r => r.type === type && !r.del && f(r));
export const onChange = f => listeners.add(f);

/** Skriver poster slik de er. dirty=true betyr at de skal sendes ved neste synkronisering. */
export async function putRaw(recs, dirty) {
  if (!recs.length) return;
  const tx = db.transaction(['rec', 'dirty', 'blob'], 'readwrite');
  for (const r of recs) {
    tx.objectStore('rec').put(r, r.id);
    dirty ? tx.objectStore('dirty').put(r.m, r.id) : tx.objectStore('dirty').delete(r.id);
    if (r.del && r.type === 'file') tx.objectStore('blob').delete(r.id);
  }
  await fin(tx);
  for (const r of recs) mem.set(r.id, r);
}
export async function save(...recs) {
  const out = recs.map(r => { const old = mem.get(r.id); return { ...(old?.del ? {} : old), ...r, id: r.id || uid(), m: Math.max(Date.now(), (old?.m || 0) + 1) }; });
  await putRaw(out, true);
  listeners.forEach(f => f());
  return out[0];
}
/** Sletter en post og alt som hører til den. Et slettemerke blir igjen, så andre enheter også sletter. */
export async function remove(id) {
  const gone = [], take = x => { const r = get(x); if (!r) return; gone.push(r); everything().filter(c => c.owner === x && !c.del).forEach(c => take(c.id)); };
  take(id);
  await putRaw(gone.map(r => ({ id: r.id, type: r.type, del: 1, m: Math.max(Date.now(), r.m + 1) })), true);
  listeners.forEach(f => f());
}

// Filer: {data: ArrayBuffer, thumb: ArrayBuffer|null, mime, w, h, up}
export const blob = id => req(db.transaction('blob').objectStore('blob').get(id));
export async function putBlob(id, b) { const tx = db.transaction('blob', 'readwrite'); tx.objectStore('blob').put(b, id); await fin(tx); }
export const blobIds = async () => new Set(await req(db.transaction('blob').objectStore('blob').getAllKeys()));

export const meta = k => req(db.transaction('meta').objectStore('meta').get(k));
export async function setMeta(k, v) { const tx = db.transaction('meta', 'readwrite'); v === undefined ? tx.objectStore('meta').delete(k) : tx.objectStore('meta').put(v, k); await fin(tx); }

export async function dirty() {
  const s = db.transaction('dirty').objectStore('dirty');
  const [k, v] = await Promise.all([req(s.getAllKeys()), req(s.getAll())]);
  return new Map(k.map((x, i) => [x, v[i]]));
}
/** Fjerner merket bare hvis posten ikke er endret mens den ble sendt. */
export async function clean(sent) {
  const tx = db.transaction('dirty', 'readwrite'), s = tx.objectStore('dirty');
  for (const [id, m] of sent) { const q = s.get(id); q.onsuccess = () => { if (q.result === m) s.delete(id); }; }
  await fin(tx);
}
/** Ny konto: alt må sendes på nytt. */
export async function resend() {
  const tx = db.transaction(['dirty', 'blob'], 'readwrite');
  for (const r of mem.values()) tx.objectStore('dirty').put(r.m, r.id);
  const c = tx.objectStore('blob').openCursor();
  c.onsuccess = () => { const k = c.result; if (k) { if (k.value.up) k.update({ ...k.value, up: 0 }); k.continue(); } };
  await fin(tx);
}
const valid = r => r && typeof r === 'object' && typeof r.id === 'string' && /^[\w-]{1,120}$/.test(r.id) && typeof r.type === 'string' && Number.isFinite(r.m);
/** Nyeste utgave vinner. Gir antall endrede poster. */
export async function merge(recs, dirty) {
  const news = recs.filter(r => valid(r) && !(mem.get(r.id)?.m >= r.m));
  await putRaw(news, dirty);
  return news.length;
}
