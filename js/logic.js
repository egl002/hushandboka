// Ren logikk uten DOM, testes med «node --test».
export const MONTHS = ['Januar', 'Februar', 'Mars', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Desember'];
const WINTER = [11, 12, 1, 2, 3, 4], SUMMER = [5, 6, 7, 8, 9];
const pad = n => String(n).padStart(2, '0');

export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
const utc = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export const addDays = (s, n) => new Date(utc(s) + n * 864e5).toISOString().slice(0, 10);

/** Tar «30.12.2026», «12.2026», «2026» eller ISO. Gir '' for tomt og null for ugyldig. */
export function parseDate(t) {
  t = String(t ?? '').trim();
  if (!t) return '';
  let y, m, d, x;
  if ((x = t.match(/^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/))) [, y, m, d] = x;
  else if ((x = t.match(/^(?:(\d{1,2})[./ ])?(\d{1,2})[./ ](\d{4})$/))) [, d, m, y] = x;
  else return null;
  if (m && (+m < 1 || +m > 12)) return null;
  if (d && (+d < 1 || +d > new Date(Date.UTC(+y, +m, 0)).getUTCDate())) return null;
  return y + (m ? '-' + pad(+m) : '') + (d ? '-' + pad(+d) : '');
}
/** «2026-12-30» → «30. desember 2026», «2026-12» → «desember 2026», «2026» → «2026». */
export function fmtDate(s, year = true) {
  if (!s) return '';
  const [y, m, d] = s.split('-');
  return [d && +d + '.', m && MONTHS[m - 1].toLowerCase(), (year || !m) && y].filter(Boolean).join(' ');
}
/** Kort form til skjemafelt, som parseDate kan lese igjen. */
export const inputDate = s => (s || '').split('-').reverse().join('.');

export const num = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
export const kr = n => num(n) + '\u00a0kr';
export function parseNum(t) {
  t = String(t ?? '').replace(/[\s\u00a0]|kr|km/gi, '').replace(',', '.');
  if (!t) return '';
  return /^\d+(\.\d+)?$/.test(t) ? +t : null;
}

export const season = month => WINTER.includes(month) ? 'w' : SUMMER.includes(month) ? 's' : '';
/** Gjelder oppgaven dette året? (oddetallsår/partallsår) */
export const due = (task, year) => !task.every || (task.every === 'odd') === (year % 2 === 1);
export const inYear = (t, year) => (!t.since || year >= t.since) && (!t.until || year <= t.until);
export function tasksFor(tasks, year, month) {
  const by = (a, b) => (a.order ?? 0) - (b.order ?? 0);
  const live = tasks.filter(t => inYear(t, year)), s = season(month);
  return { own: live.filter(t => t.month === month).sort(by), seasonal: s ? live.filter(t => t.month === s).sort(by) : [] };
}
export const doneId = (year, month, taskId) => `d-${year}-${month}-${taskId}`;
export const logId = (year, month) => `m-${year}-${month}`;

/** Neste årlige forfall fra en dato, regnet fra i dag. */
export function nextRenewal(date, now) {
  if (!date) return '';
  let [y, m, d] = date.split('-').map(Number), out = date;
  while (out < now) { y++; out = `${y}-${pad(m)}-${pad(Math.min(d, new Date(Date.UTC(y, m, 0)).getUTCDate()))}`; }
  return out;
}

/** Kilometerstatus for en bil. Farten regnes helst fra siste halvår, ellers fra periodestart. */
export function kmStatus(car, readings, now) {
  if (!car.maxKm || !car.limitDate) return null;
  const all = readings.map(r => ({ date: r.date, km: r.km }));
  if (car.startDate && car.startKm !== '' && car.startKm != null) all.push({ date: car.startDate, km: car.startKm });
  all.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.km - b.km);
  if (!all.length) return null;
  const last = all[all.length - 1], allowance = car.startKm != null && car.startKm !== '' ? car.maxKm - car.startKm : 0;
  const left = car.maxKm - last.km, days = Math.max(0, daysBetween(last.date, car.limitDate));
  const older = all.filter(r => daysBetween(r.date, last.date) >= 30);
  const ref = older.find(r => daysBetween(r.date, last.date) <= 200) || older[older.length - 1];
  const rate = ref ? Math.max(0, (last.km - ref.km) / daysBetween(ref.date, last.date)) : null;
  const forecast = rate == null ? null : last.km + rate * days;
  const used = allowance > 0 ? (last.km - car.startKm) / allowance : null;
  const hit = rate > 0 && forecast > car.maxKm ? addDays(last.date, Math.floor(left / rate)) : '';
  let level = 'ok';
  if (used >= .8) level = 'info';
  if (used >= .95 || (forecast != null && forecast > car.maxKm - .03 * (allowance || car.maxKm * .1))) level = 'near';
  if (left < 0 || (forecast != null && forecast > car.maxKm)) level = 'over';
  if (now > car.limitDate) level = 'ended';
  return { last, left, days, rate, forecast, used, hit, level, week: days ? Math.max(0, left) / days * 7 : 0, stale: daysBetween(last.date, now) > 45 };
}

/** Tidspunktet et bilde er tatt, fra EXIF i en JPEG. Gir «ÅÅÅÅ-MM-DD» eller ''. */
export function exifDate(buf) {
  try {
    const v = new DataView(buf);
    if (v.getUint16(0) !== 0xffd8) return '';
    for (let p = 2; p + 4 < v.byteLength;) {
      const mark = v.getUint16(p), len = v.getUint16(p + 2);
      if (mark === 0xffe1 && v.getUint32(p + 4) === 0x45786966) return readTiff(v, p + 10);
      if ((mark & 0xff00) !== 0xff00 || mark === 0xffda) return '';
      p += 2 + len;
    }
  } catch { /* skadet eller uvanlig fil */ }
  return '';
}
function readTiff(v, base) {
  const le = v.getUint16(base) === 0x4949;
  const u16 = o => v.getUint16(base + o, le), u32 = o => v.getUint32(base + o, le);
  const ifd = at => { const m = new Map(); for (let i = 0, n = u16(at); i < n; i++) m.set(u16(at + 2 + i * 12), at + 2 + i * 12); return m; };
  const str = e => { let s = ''; const at = u32(e + 8); for (let i = 0; i < 10; i++) s += String.fromCharCode(v.getUint8(base + at + i)); return s.replaceAll(':', '-'); };
  const zero = ifd(u32(4)), sub = zero.has(0x8769) ? ifd(u32(zero.get(0x8769) + 8)) : new Map();
  for (const e of [sub.get(0x9003), sub.get(0x9004), zero.get(0x0132)]) {
    const s = e && str(e);
    if (s && /^[12]\d{3}-\d\d-\d\d$/.test(s) && parseDate(s)) return s;
  }
  return '';
}
