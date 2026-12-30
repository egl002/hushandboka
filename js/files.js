// Bilder, vedlegg og sikkerhetskopi.
import * as db from './db.js';
import { exifDate, today } from './logic.js';

const canvasJpeg = (src, w, h, max, q) => new Promise((ok, no) => {
  const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height);
  c.toBlob(async b => b ? ok({ data: await b.arrayBuffer(), w: c.width, h: c.height }) : no(new Error('Kunne ikke lagre bildet')), 'image/jpeg', q);
});
async function decode(blob) {
  const url = URL.createObjectURL(blob);
  try { const i = new Image(); i.src = url; await i.decode(); return i; } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}
async function pack(data, mime) {
  if (!mime.startsWith('image/')) return { data, mime, thumb: null };
  const i = await decode(new Blob([data], { type: mime }));
  const t = await canvasJpeg(i, i.naturalWidth, i.naturalHeight, 500, .75);
  return { data, mime, thumb: t.data, w: i.naturalWidth, h: i.naturalHeight };
}
/** Lagrer en fil på en post. camera=true når bildet tas i appen. */
export async function add(file, owner, kind, camera) {
  if (file.size > 60e6) throw new Error('Filen er for stor (maks 60 MB)');
  const src = await file.arrayBuffer(), pdf = file.type === 'application/pdf';
  let b, taken = '';
  if (pdf) b = { data: src, mime: file.type, thumb: null };
  else {
    taken = exifDate(src) || (camera ? today() : '');
    let i; try { i = await decode(file); } catch { throw new Error(`Kan ikke lese ${file.name}. Bruk JPEG, PNG eller PDF.`); }
    const j = await canvasJpeg(i, i.naturalWidth, i.naturalHeight, 2200, .84);
    b = await pack(j.data, 'image/jpeg');
  }
  const id = db.uid();
  await db.putBlob(id, { ...b, up: 0 });
  return db.save({ id, type: 'file', owner, kind, name: pdf ? file.name : '', mime: b.mime, size: b.data.byteLength, taken, added: today() });
}

const urls = new Map();
/** Adresse til visning av fil. Miniatyrer gjenbrukes. */
export async function url(id, full) {
  const k = id + (full ? 'f' : 't');
  if (!urls.has(k)) { const b = await db.blob(id); if (!b) return ''; urls.set(k, URL.createObjectURL(new Blob([full || !b.thumb ? b.data : b.thumb], { type: full || !b.thumb ? b.mime : 'image/jpeg' }))); }
  return urls.get(k);
}
export async function deliver(blob, name) {
  const f = new File([blob], name, { type: blob.type });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}

export const toB64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 32766) s += btoa(String.fromCharCode(...u.subarray(i, i + 32766))); return s; };
export const fromB64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
export async function receive(id, b64, mime) { await db.putBlob(id, { ...await pack(fromB64(b64), mime), up: 1 }); }

/** Sikkerhetskopi: én JSON-linje per post og fil, så store arkiv ikke må ligge i minnet samtidig. */
export async function backup() {
  const parts = [JSON.stringify({ hushandboka: 1, date: today() }) + '\n'];
  for (const r of db.everything()) parts.push(JSON.stringify({ r }) + '\n');
  for (const id of await db.blobIds()) { const b = await db.blob(id); parts.push(new Blob([JSON.stringify({ f: id, mime: b.mime, d: toB64(b.data) }) + '\n'])); }
  return new Blob(parts, { type: 'application/json' });
}
export async function restore(file) {
  const rd = file.stream().getReader(), dec = new TextDecoder(); let rest = '', first = true, recs = [], n = 0;
  const line = async l => {
    if (!l.trim()) return;
    let o; try { o = JSON.parse(l); } catch { throw new Error(first ? 'Dette er ikke en fil fra Hushåndboka.' : 'Filen er skadet eller ufullstendig.'); }
    if (first) { if (!o.hushandboka) throw new Error('Dette er ikke en fil fra Hushåndboka.'); first = false; return; }
    if (o.r) recs.push(o.r);
    // Tillegg: endrer bare feltene som er med. «fill» brukes bare der feltet er tomt.
    if (o.p && /^[\w-]{1,120}$/.test(o.p.id)) {
      const old = db.get(o.p.id) || {}, fill = Object.fromEntries(Object.entries(o.fill || {}).filter(([k]) => !old[k]));
      await db.save({ ...fill, ...o.p }); n++;
    }
    if (o.f) {
      if (recs.length) { n += await db.merge(recs, true); recs = []; }
      if (db.get(o.f) && !await db.blob(o.f)) { await receive(o.f, o.d, o.mime); await db.putBlob(o.f, { ...await db.blob(o.f), up: 0 }); }
    }
  };
  // Deler av en linje samles i en liste, så store filer ikke gir kvadratisk kopiering.
  let held = [];
  for (;;) {
    const { done, value } = await rd.read();
    let t = done ? dec.decode() : dec.decode(value, { stream: true }), i;
    while ((i = t.indexOf('\n')) >= 0) { held.push(t.slice(0, i)); t = t.slice(i + 1); await line(held.join('')); held = []; }
    held.push(t);
    if (done) break;
  }
  await line(held.join('') + rest);
  if (first) throw new Error('Filen er tom.');
  return n + await db.merge(recs, true);
}
