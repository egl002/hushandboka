import * as db from './db.js';
import * as F from './files.js';
import * as sync from './sync.js';
import * as L from './logic.js';
import { Pdf } from './pdf.js';
import { parseGuide } from './guide.js';
import { WATER, overview, PHONES, PLAN, ADVICE } from './prep.js';

const { MONTHS, fmtDate, kr, num } = L;
const main = document.getElementById('main'), nav = document.getElementById('nav');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const P = { home: '<path d="M3 11 12 4l9 7M5 10v10h14V10M10 20v-6h4v6"/>', year: '<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M9 9v12M15 9v12M3 15h18"/>', cam: '<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13.5" r="3.5"/>', tool: '<path d="M13 6a5 5 0 0 1 6-1l-3 3 1 2 2 1 2-3a5 5 0 0 1-7 6l-7 7-3-3 7-7a5 5 0 0 1-1-5z"/>', book: '<path d="M12 6c-2-2-5-2-9-2v14c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2zm0 0v14"/>', shield: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/><path d="m8.500 12 2.500 2.500 4.500-5"/>', plus: '<path d="M12 5v14M5 12h14"/>', ok: '<path d="m5 12 5 5 9-10"/>', back: '<path d="m14 5-7 7 7 7"/>', fwd: '<path d="m10 5 7 7-7 7"/>', find: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>', car: '<path d="M4 16v-4l2-6h12l2 6v4zM4 12h16M6 16v3M18 16v3"/>', box: '<path d="M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9"/>', doc: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>', cog: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 1H4zM10 21h4"/>', tri: '<path d="M12 4 2.8 20h18.4zM12 10v4.5M12 17.2v.1"/>', pack: '<path d="M6 21V10a6 6 0 0 1 12 0v11zM9 5V3h6v2M9 14h6v7H9zM10 10h4"/>', dots: '<path d="M6 12h.1M12 12h.1M18 12h.1" stroke-width="3"/>' };
const I = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
const toast = t => { const e = document.getElementById('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 3200); };
const sorted = (a, k, d = 1) => a.sort((x, y) => ((x[k] ?? '') < (y[k] ?? '') ? -1 : (x[k] ?? '') > (y[k] ?? '') ? 1 : 0) * d);
const ui = { floor: '', area: '', q: '', tab: 'work', prep: 'mat', year: new Date().getFullYear() };
const house = () => db.get('house') || {};
const filesOf = (id, kind) => sorted(db.list('file', f => f.owner === id && f.kind === kind), 'taken', -1);
const img = (id, alt = '', full) => `<img data-f="${esc(id)}" ${full ? 'data-full' : ''} alt="${esc(alt)}">`;
const taken = f => f.taken ? 'Tatt ' + fmtDate(f.taken) : 'Dato ukjent';
const latest = list => list.map(f => f.taken).filter(Boolean).sort().at(-1);

/* ---------- skjema ---------- */
const FORMS = {
  room: ['rom', [['name', 'Navn', 'text', 1], ['floor', 'Etasje eller område', 'list', 0, () => floors()], ['note', 'Notat', 'area']]],
  item: ['gjenstand', [['name', 'Hva er det?', 'text', 1], ['price', 'Verdi i kroner', 'num'], ['bought', 'Kjøpt', 'date'], ['shop', 'Butikk', 'text'], ['warranty', 'Garanti til', 'day'], ['note', 'Notat, serienummer', 'area']]],
  work: ['arbeid', [['title', 'Hva ble gjort?', 'text', 1], ['date', 'Når', 'date'], ['area', 'Område', 'list', 0, () => areas()], ['who', 'Hvem gjorde det', 'text'], ['cost', 'Kostnad i kroner', 'num'], ['note', 'Notat', 'area'], ['open', 'Følg opp, vis på forsiden', 'check']]],
  info: ['om huset', [['title', 'Tittel', 'text', 1], ['text', 'Tekst', 'area']]],
  manual: ['bruksanvisning', [['name', 'Apparat', 'text', 1], ['place', 'Hvor står det', 'text'], ['model', 'Merke og modell', 'text'], ['link', 'Lenke til bruksanvisning', 'url'], ['note', 'Kortnotat', 'area'], ['guide', 'Veiledning. Skriv ## foran overskrifter og - foran punkter', 'area']]],
  task: ['oppgave', [['title', 'Oppgave', 'text', 1], ['month', 'Når', 'select', 0, () => [...MONTHS.map((m, i) => [i + 1, m]), ['w', 'Hver vintermåned (nov.–april)'], ['s', 'Hver sommermåned (mai–sept.)']]], ['every', 'Hvor ofte', 'select', 0, () => [['', 'Hvert år'], ['odd', 'Bare oddetallsår'], ['even', 'Bare partallsår']]], ['note', 'Notat', 'text']]],
  ins: ['forsikring', [['name', 'Navn', 'text', 1], ['kind', 'Type', 'select', 0, () => [['bil', 'Bil'], ['hus', 'Hus'], ['innbo', 'Innbo'], ['reise', 'Reise'], ['annet', 'Annet']]], ['company', 'Selskap', 'text'], ['number', 'Avtalenummer', 'text'], ['price', 'Pris per år', 'num'], ['deductible', 'Egenandel', 'num'], ['sum', 'Forsikringssum', 'num'], ['renew', 'Fornyes', 'day'], ['note', 'Notat, dekning', 'area'], ['maxKm', 'Bil: maks kilometerstand', 'num'], ['limitDate', 'Bil: innen dato', 'day'], ['startKm', 'Bil: kilometerstand ved start', 'num'], ['startDate', 'Bil: periodens startdato', 'day']]],
  stock: ['vare', [['name', 'Vare', 'text', 1], ['group', 'Hører til', 'select', 0, () => [['mat', 'Mat og drikke'], ['utstyr', 'Utstyr']]], ['need', 'Dekker punkt på sjekklisten', 'select', 0, () => [['', 'Ikke valgt'], ...prep().needs.map(n => [n.key, esc(n.title)])]], ['liter', 'Liter per flaske eller kanne (bare vann)', 'dec'], ['place', 'Hvor ligger det', 'list', 0, () => [...new Set(db.list('stock').map(x => x.place).filter(Boolean))]], ['kind', 'Datotype', 'select', 0, () => [['bf', 'Best før'], ['sf', 'Siste forbruksdag'], ['ut', 'Utløper']]], ['note', 'Notat', 'area']]],
  lot: ['antall og dato', [['qty', 'Antall', 'num', 1], ['exp', 'Dato (tom hvis varen ikke har dato)', 'date']]],
  need: ['punkt', [['title', 'Hva trenger dere?', 'text', 1], ['group', 'Hører til', 'select', 0, () => [['mat', 'Mat og drikke'], ['utstyr', 'Utstyr']]], ['note', 'Notat', 'area'], ['check', 'Kontrolleres neste gang', 'day']]],
  km: ['kilometerstand', [['km', 'Kilometerstand', 'num', 1], ['date', 'Dato', 'day', 1]]],
  house: ['huset', [['name', 'Navn på huset', 'text', 1], ['sub', 'Undertekst', 'text']]],
};
const floors = () => [...new Set(db.list('room').map(r => r.floor).filter(Boolean))];
const areas = () => [...new Set(db.list('work').map(r => r.area).filter(Boolean))];

function dialog(html, cls = '') {
  const d = document.createElement('dialog'); d.className = cls; d.innerHTML = html; document.body.append(d);
  d.addEventListener('close', () => { d.remove(); if (dialog.stale) { dialog.stale = false; render(); } }); d.showModal(); hydrate(d); return d;
}
/** Generisk skjema. Gir verdiene, eller null ved avbryt. */
function ask(title, fields, val = {}, { ok = 'Lagre', del, text = '', check } = {}) {
  return new Promise(done => {
    const fld = ([k, label, type, must, opts]) => {
      const v = val[k] ?? '', id = 'f-' + k, a = `id="${id}" name="${k}" ${must ? 'required' : ''}`, o = opts?.();
      if (type === 'check') return `<label class="f c"><span>${label}</span><input type="checkbox" ${a} ${v ? 'checked' : ''}></label>`;
      const c = type === 'area' ? `<textarea ${a}>${esc(v)}</textarea>`
        : type === 'select' ? `<select ${a}>${o.map(([x, t]) => `<option value="${x}" ${String(x) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select>`
          : type === 'day' ? `<input type="date" ${a} value="${esc(v)}">`
            : type === 'date' ? `<input ${a} value="${esc(L.inputDate(v))}" placeholder="30.12.2026, 12.2026 eller 2026" autocomplete="off">`
              : type === 'dec' ? `<input inputmode="decimal" ${a} value="${String(v).replace('.', ',')}" autocomplete="off">`
              : type === 'num' ? `<input inputmode="numeric" ${a} value="${v === '' ? '' : num(v)}" autocomplete="off">`
                : `<input type="${type === 'list' ? 'text' : type}" ${a} value="${esc(v)}" ${type === 'list' ? `list="l-${k}"` : ''} autocomplete="${type === 'password' ? 'current-password' : 'off'}">${type === 'list' ? `<datalist id="l-${k}">${o.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}`;
      return `<label class="f"><span>${label}</span>${c}</label>`;
    };
    const d = dialog(`<form novalidate><h2>${esc(title)}</h2>${text ? `<p class="sub" style="margin-bottom:14px">${text}</p>` : ''}${fields.map(fld).join('')}<p class="err" role="alert"></p><div class="btns" style="margin-top:4px"><button class="btn">${ok}</button><button type="button" class="btn p" data-x>Avbryt</button>${del ? '<button type="button" class="btn d" data-del>Slett</button>' : ''}</div></form>`);
    let res = null; const form = d.querySelector('form'), err = d.querySelector('.err');
    d.addEventListener('close', () => done(res));
    d.querySelector('[data-x]').onclick = () => d.close();
    if (del) d.querySelector('[data-del]').onclick = async () => { if (confirm(del)) { res = 'delete'; d.close(); } };
    form.onsubmit = async e => {
      e.preventDefault(); const out = {}; err.textContent = '';
      for (const [k, label, type, must] of fields) {
        const el = form.elements[k]; let v = type === 'check' ? el.checked : type === 'password' ? el.value : el.value.trim();
        if (type === 'date') v = L.parseDate(v); if (type === 'num' || type === 'dec') v = L.parseNum(v);
        if (type === 'url' && v && !/^https?:\/\//i.test(v)) v = /^[\w-]+(\.[\w-]+)+/.test(v) ? 'https://' + v : null;
        if (k === 'month' && /^\d+$/.test(v)) v = +v;
        if (v === null || (must && v === '')) { err.textContent = v === null ? `«${label}» er ikke skrevet riktig.` : `Fyll ut «${label}».`; el.focus(); return; }
        out[k] = v;
      }
      const b = form.querySelector('.btn'); b.disabled = true;
      try { const bad = await check?.(out); if (bad) { err.textContent = bad; return; } } catch (x) { err.textContent = x.message; return; } finally { b.disabled = false; }
      res = out; d.close();
    };
  });
}
async function edit(type, rec, extra = {}) {
  const [name, fields] = FORMS[type], isNew = !rec?.id;
  const v = await ask(type === 'info' ? (isNew ? 'Nytt om huset' : rec.title) : isNew ? 'Legg til ' + name : 'Endre ' + name, fields, { ...extra, ...rec }, {
    del: !isNew && type !== 'house' && 'Slette dette, med bilder og vedlegg?',
    check: type === 'ins' ? o => o.maxKm !== '' && !o.limitDate ? 'Fyll ut datoen kilometergrensen gjelder til.' : '' : undefined,
  });
  if (!v) return null;
  if (v === 'delete') { const to = { room: '#/rom', item: '#/r/' + rec.owner, work: '#/arbeid', manual: '#/manualer', ins: '#/forsikring', stock: '#/beredskap' }[type]; if (to) location.replace(to); await db.remove(rec.id); return null; }
  return db.save({ ...extra, ...(rec?.id ? { id: rec.id } : {}), ...v, type });
}

/* ---------- felles deler ---------- */
const top = (h, act, icon = 'plus', label = 'Legg til') => `<div class="top"><h1>${h}</h1>${act ? `<button class="rb" data-a="${act}" aria-label="${label}">${I(icon)}</button>` : ''}</div>`;
const back = (href, t) => `<a class="back" href="${href}">${I('back')}${esc(t)}</a>`;
const row = (href, icon, a, b, right = '', w = '') => `<a class="row" href="${href}"><span class="ic ${w}">${icon.startsWith('<') ? icon : I(icon)}</span><span><b>${esc(a)}</b><span class="sub">${b}</span></span>${right ? `<span class="price">${right}</span>` : ''}</a>`;
const empty = (t, s) => `<div class="empty"><b>${t}</b>${s}</div>`;
const table = rows => { const r = rows.filter(x => x[1] !== '' && x[1] != null); return r.length ? `<table style="margin-top:10px">${r.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>` : ''; };
const thumbs = fs => fs.length ? `<div class="ph">${fs.map(f => `<button data-a="view" data-id="${f.id}">${f.mime.startsWith('image/') ? img(f.id, taken(f)) : `<span class="doc">${I('doc')}</span>`}<span>${f.name ? esc(f.name) : taken(f)}</span></button>`).join('')}</div>` : '';
const addBtns = (owner, kind) => `<div class="btns two" style="margin-top:8px"><label class="btn ${kind === 'photo' ? '' : 's'}">${I('cam')}Ta bilde<input type="file" accept="image/*" capture="environment" data-up="${owner}" data-kind="${kind}" data-cam></label><label class="btn s">${kind === 'photo' ? 'Velg bilder' : 'Velg fil'}<input type="file" accept="image/*${kind === 'photo' ? '' : ',application/pdf'}" multiple data-up="${owner}" data-kind="${kind}"></label></div>`;
const roomItems = id => sorted(db.list('item', i => i.owner === id), 'name');
const roomCover = r => { const f = filesOf(r.id, 'photo'); return f.find(x => x.id === r.cover) || f[0]; };
const kmOf = c => L.kmStatus(c, db.list('km', k => k.owner === c.id), L.today());
const monthState = (y, m) => { const t = L.tasksFor(db.list('task'), y, m), is = x => !!db.get(L.doneId(y, m, x.id))?.on, all = [...t.own, ...t.seasonal].filter(x => L.due(x, y)); return { ...t, is, all, left: all.filter(x => !is(x)) }; };
const dotsHtml = (y, m) => { const n = house().hideDots ? 0 : db.get(L.logId(y, m))?.n || 0; return `<span class="dots">${'<i></i>'.repeat(n)}</span>`; };

const prep = () => overview({ state: db.list('need'), stock: db.list('stock'), lots: db.list('lot'), persons: +house().persons || 0, now: L.today() });
const due = (p, g) => p.items.filter(i => i.group === g && (i.level === 'past' || i.level === 'soon')).length;
const KIND = { bf: 'Best før', sf: 'Siste forbruksdag', ut: 'Utløper' };
const expText = (l, kind) => !l ? 'Tomt, må fylles på' : !l.exp ? 'Uten dato' : l.level === 'past' ? `${KIND[kind] || KIND.bf} ${fmtDate(l.exp)}, passert` : `${KIND[kind] || KIND.bf} ${fmtDate(l.exp)}`;

/* ---------- varsler ---------- */
const kmText = (c, s) => ({
  over: s.left < 0 ? [`${c.name} er over maks km`, `${num(-s.left)} km over grensen`] : [`${c.name} når maks km rundt ${fmtDate(s.hit, false)}`, `${num(s.left)} km igjen til ${fmtDate(c.limitDate)}`],
  near: [`${c.name} er nær maks km`, `${num(s.left)} km igjen til ${fmtDate(c.limitDate)}, ca. ${num(s.week)} i uka`],
  info: [`${c.name} har brukt ${Math.round(s.used * 100)} % av kilometerne`, `${num(s.left)} km igjen til ${fmtDate(c.limitDate)}`],
  ended: [`Ny kilometergrense for ${c.name}?`, `Perioden gikk ut ${fmtDate(c.limitDate)}`],
})[s.level];
async function alerts() {
  const now = L.today(), out = [];
  for (const c of db.list('ins')) {
    const s = c.kind === 'bil' && kmOf(c), t = s && kmText(c, s);
    if (t) out.push([s.level === 'info' || s.level === 'ended' ? 'i' : '', 'car', ...t, '#/x/' + c.id]);
    if (s && s.stale && s.level !== 'ended') out.push(['i', 'car', `Oppdater kilometerstanden på ${c.name}`, `Sist lest av ${fmtDate(s.last.date)}`, '#/x/' + c.id]);
    const r = L.nextRenewal(c.renew, now), d = r ? L.daysBetween(now, r) : 99;
    if (d <= 31) out.push(['i', 'shield', `${c.name} fornyes ${d ? `om ${d} ${d === 1 ? 'dag' : 'dager'}` : 'i dag'}`, `${fmtDate(r)}. Et fint tidspunkt å sammenligne priser`, '#/x/' + c.id]);
  }
  for (const i of db.list('item', i => i.warranty)) { const d = L.daysBetween(now, i.warranty); if (d >= 0 && d <= 31) out.push(['i', 'box', `Garantien på ${i.name} går ut`, fmtDate(i.warranty), '#/x/' + i.id]); }
  const pr = prep();
  for (const n of pr.needs.filter(n => !n.na && n.check && n.check <= now)) out.push(['i', 'pack', `Kontroller: ${n.title}`, `Satt opp til ${fmtDate(n.check)}`, '#/beredskap/' + n.group]);
  const own = db.everything().length > 5, b = await db.meta('backup');
  if (own && !sync.state.on && (!b || L.daysBetween(b, now) > 30)) out.push(['i', 'bell', 'Ta en sikkerhetskopi', b ? `Sist tatt ${fmtDate(b)}` : 'Alt ligger bare på denne enheten', '#/innstillinger']);
  if (sync.state.error) out.push(['', 'bell', 'Synkroniseringen stoppet', sync.state.text, '#/innstillinger']);
  return out.sort((a, b) => a[0].length - b[0].length);
}

/* ---------- sider ---------- */
const pages = {
  async hjem() {
    const d = new Date(), y = d.getFullYear(), m = d.getMonth() + 1, s = monthState(y, m), pr = prep(), dm = due(pr, 'mat'), du = due(pr, 'utstyr'), nx = m === 12 ? [y + 1, 1] : [y, m + 1], n = monthState(...nx), h = house(), al = await alerts();
    const bare = db.list('room').filter(r => !filesOf(r.id, 'photo').length), follow = db.list('work', w => w.open), blank = !db.everything().some(r => !r.del);
    return `<div class="hero">${h.hero && db.get(h.hero) ? img(h.hero, '', 1) : ''}<a class="rb" href="#/innstillinger" aria-label="Innstillinger">${I('cog')}</a>${dm + du ? `<a class="rb tri" href="#/beredskap/${dm ? 'mat' : 'utstyr'}" aria-label="Beredskapslager: ${dm + du} ${dm + du === 1 ? 'vare' : 'varer'} går ut snart eller har passert datoen">${I('tri')}</a>` : ''}<div><h1>Hushåndboka</h1><p>${esc(h.name || '')}</p></div></div>
    ${blank ? empty('Velkommen', 'Har du en startfil eller sikkerhetskopi, henter du den inn her. Ellers kan du begynne rett på i menyen.') + `<div class="btns max"><label class="btn">Hent inn fil<input type="file" data-restore></label></div>` : ''}
    ${al.map(([c, i, a, b, href]) => `<a class="alert ${c}" href="${href}">${I(i)}<span><b>${esc(a)}</b><span class="sub">${esc(b)}</span></span></a>`).join('')}
    <div class="cols"><section><div style="display:flex;justify-content:space-between;align-items:baseline"><h2>${MONTHS[m - 1]}</h2><a class="sub" href="#/mnd/${y}/${m}">${s.all.length ? s.left.length ? s.left.length + ' igjen' : 'Alt er gjort' : 'Ingen oppgaver'}</a></div>${s.left.map(t => check(t, y, m, s)).join('')}</section>
    <section><h2>Følg med på</h2>${follow.map(w => row('#/x/' + w.id, 'tool', w.title, esc(w.note?.split('\n')[0] || w.who || ''))).join('')}
    ${bare.length ? row('#/rom', 'cam', bare.length === 1 ? bare[0].name : `${bare.length} rom`, 'Mangler bilder til forsikringen') : ''}
    ${row(`#/mnd/${nx.join('/')}`, 'year', MONTHS[nx[1] - 1], n.all.length ? esc(n.all.slice(0, 2).map(t => t.title).join(', ')) + (n.all.length > 2 ? ` og ${n.all.length - 2} til` : '') : 'Ingen oppgaver')}
    ${row('#/beredskap', 'pack', 'Beredskapslager', `${pr.ok} av ${pr.total} punkter på plass`)}</section></div>`;
  },
  async aar(y) {
    y = ui.year = +y || ui.year; const now = new Date(), cur = y === now.getFullYear() ? now.getMonth() + 1 : 0;
    return `<div class="top"><h1>Årshjul ${y}</h1><div><a class="rb s" href="#/aar/${y - 1}" aria-label="Forrige år">${I('back')}</a><a class="rb s" href="#/aar/${y + 1}" aria-label="Neste år">${I('fwd')}</a><button class="rb" data-a="new-task" aria-label="Ny oppgave">${I('plus')}</button></div></div>
    <div class="yr">${MONTHS.map((name, i) => { const m = i + 1, s = monthState(y, m), log = db.get(L.logId(y, m)), extra = s.own.length - 4; return `<a class="mo ${m === cur ? 'now' : ''}" href="#/mnd/${y}/${m}" data-m="${m}"><h2>${name}${dotsHtml(y, m)}</h2>${s.own.map((t, k) => `<p class="${s.is(t) ? 'd' : L.due(t, y) ? '' : 'x'} ${k > 3 ? 'e' : ''}">${esc(t.title)}</p>`).join('')}${extra > 0 ? `<span class="more">+ ${extra} til</span>` : ''}${log?.trips || log?.nights ? `<span class="tr">${log.trips || 0} turer, ${log.nights || 0} netter</span>` : ''}</a>`; }).join('')}</div>
    <a class="btn s" style="margin-top:12px" href="#/pendling/${y}">Turer og netter borte</a>`;
  },
  async mnd(y, m) {
    y = +y; m = +m; ui.year = y; const s = monthState(y, m), log = db.get(L.logId(y, m)) || {};
    const step = (k, t) => `<div class="step">${t}<span><button data-a="step" data-k="${k}" data-d="-1" aria-label="Færre ${t.toLowerCase()}">−</button><output>${log[k] || 0}</output><button data-a="step" data-k="${k}" data-d="1" aria-label="Flere ${t.toLowerCase()}">+</button></span></div>`;
    return `<div class="full" style="view-transition-name:mnd">${back('#/aar/' + y, 'Årshjul ' + y)}<div class="hd"><h1 data-hold="1">${MONTHS[m - 1]}</h1><span data-hold="-1">${dotsHtml(y, m)}</span></div><p>${s.all.length - s.left.length} av ${s.all.length} gjort</p></div>
    <div class="cols"><section>${s.own.map(t => check(t, y, m, s, 1)).join('') || empty('Ingen oppgaver', 'Legg til det som skal gjøres denne måneden.')}<button class="btn p" data-a="new-task" data-m="${m}">${I('plus')}Ny oppgave</button></section>
    <section>${s.seasonal.length ? `<h2>Hver ${L.season(m) === 'w' ? 'vintermåned' : 'sommermåned'}</h2>${s.seasonal.map(t => check(t, y, m, s, 1)).join('')}` : ''}<h2>Pendling</h2>${step('trips', 'Turer')}${step('nights', 'Netter borte')}</section></div>`;
  },
  async pendling(y) {
    y = +y; const r = MONTHS.map((n, i) => { const l = db.get(L.logId(y, i + 1)) || {}; return [n, l.trips || 0, l.nights || 0]; }), sum = k => r.reduce((a, x) => a + x[k], 0);
    return `${back('#/aar/' + y, 'Årshjul ' + y)}${top('Pendling ' + y)}<div class="kp"><div><b>${sum(1)}</b>turer</div><div><b>${sum(2)}</b>netter borte</div></div><table><tr><th>Måned</th><th>Turer</th><th>Netter</th></tr>${r.map((x, i) => `<tr><td><a href="#/mnd/${y}/${i + 1}">${x[0]}</a></td><td>${x[1]}</td><td>${x[2]}</td></tr>`).join('')}</table><div class="btns max"><button class="btn s" data-a="csv" data-y="${y}">Eksporter til Excel</button></div>`;
  },
  async rom() {
    const all = sorted(db.list('room'), 'order'), fl = floors(), f = fl.includes(ui.floor) ? ui.floor : '', rooms = all.filter(r => !f || r.floor === f);
    const total = db.list('item').reduce((a, i) => a + (+i.price || 0), 0), cover = db.list('ins', i => i.kind === 'innbo' && i.sum).reduce((a, i) => a + i.sum, 0);
    return `${top('Rom', 'new-room', 'plus', 'Nytt rom')}${chips('floor', fl, f)}${rooms.length ? `<div class="rm">${rooms.map(r => { const p = filesOf(r.id, 'photo'), c = roomCover(r), d = latest(p); return `<a href="#/r/${r.id}"><div class="p">${c ? img(c.id, r.name) : I('cam')}</div><b>${esc(r.name)}</b><span class="sub ${p.length ? '' : 'warn'}">${p.length ? `${p.length} ${p.length === 1 ? 'bilde' : 'bilder'}${d ? ', ' + fmtDate(d) : ''}` : 'Mangler bilder'}</span></a>`; }).join('')}</div>` : empty('Ingen rom ennå', 'Legg til et rom, og ta bilder av det til forsikringen.')}
    ${total ? `<div class="sum"><span>Registrert verdi</span><span>${kr(total)}</span></div>${cover ? `<span class="sub ${total > cover ? 'warn' : ''}">Innboforsikringen dekker ${kr(cover)}</span>` : ''}` : ''}${all.length ? '<div class="btns max"><button class="btn s" data-a="pdf">Lag PDF til forsikringen</button></div>' : ''}`;
  },
  async r(id) {
    const r = db.get(id); if (!r) return gone('#/rom'); const ph = filesOf(id, 'photo'), it = roomItems(id), d = latest(ph), sum = it.reduce((a, i) => a + (+i.price || 0), 0);
    return `${back('#/rom', 'Rom')}<div class="top"><div style="display:block"><h1>${esc(r.name)}</h1><span class="sub">${ph.length ? `${ph.length} ${ph.length === 1 ? 'bilde' : 'bilder'}${d ? ', sist tatt ' + fmtDate(d) : ''}` : 'Ingen bilder ennå'}</span></div><button class="rb s" data-a="edit" data-id="${id}" aria-label="Endre rom">${I('dots')}</button></div>
    ${r.note ? `<p class="prose">${esc(r.note)}</p>` : ''}${thumbs(ph)}${addBtns(id, 'photo')}<h2>Gjenstander</h2>${it.map(i => { const p = filesOf(i.id, 'photo')[0], n = filesOf(i.id, 'doc').length; return row('#/x/' + i.id, p ? img(p.id) : 'box', i.name, [i.bought && 'Kjøpt ' + fmtDate(i.bought), n ? 'Kvittering' : 'Mangler kvittering'].filter(Boolean).join('. '), i.price ? `<b>${kr(i.price)}</b>` : ''); }).join('')}${sum ? `<div class="sum"><span>Samlet verdi</span><span>${kr(sum)}</span></div>` : ''}<div class="btns max"><button class="btn s" data-a="new-item" data-id="${id}">${I('plus')}Legg til gjenstand</button></div>`;
  },
  async arbeid() {
    const w = ui.tab === 'work', seg = `<div class="chips"><button data-a="tab" data-v="work" aria-pressed="${w}">Utført</button><button data-a="tab" data-v="info" aria-pressed="${!w}">Om huset</button></div>`;
    if (!w) return `${top('Arbeid på huset', 'new-info')}${seg}${sorted(db.list('info'), 'order').map(i => `<details><summary>${esc(i.title)}${I('back')}</summary><p class="prose">${esc(i.text)}</p><button class="btn p" data-a="edit" data-id="${i.id}">Endre</button></details>`).join('') || empty('Fakta om huset', 'Fargekoder, materialer, håndverkere og annet som er greit å ha.')}`;
    const ar = areas(), a = ar.includes(ui.area) ? ui.area : '';
    const li = sorted(db.list('work', x => (!a || x.area === a) && hit(x, ['title', 'who', 'note', 'area'])), 'date', -1), years = [...new Set(li.map(x => x.date?.slice(0, 4) || ''))];
    return `${top('Arbeid på huset', 'new-work')}${seg}${search('Søk i alt arbeid')}${chips('area', ar, a)}${li.length ? `<div class="tl">${years.map(y => `<h2>${y || 'Uten dato'}</h2>${li.filter(x => (x.date?.slice(0, 4) || '') === y).map(x => `<a href="#/x/${x.id}"><b>${esc(x.title)}</b><span class="sub">${[x.date?.length > 4 && fmtDate(x.date, false), x.who, x.cost !== '' && x.cost != null && kr(x.cost), filesOf(x.id, 'doc').length && 'Vedlegg'].filter(Boolean).map(esc).join('. ') || esc(x.area || '')}</span></a>`).join('')}`).join('')}</div>` : empty(ui.q ? 'Ingen treff' : 'Ingenting her ennå', ui.q ? 'Prøv et annet ord.' : 'Legg inn det som er gjort, med hvem, pris og faktura.')}`;
  },
  async manualer() {
    const li = sorted(db.list('manual', x => hit(x, ['name', 'place', 'model', 'note', 'guide'])), 'name');
    return `${top('Manualer', 'new-manual')}${search('Søk etter apparat')}${li.map(x => row('#/x/' + x.id, filesOf(x.id, 'doc').length || x.link || x.guide ? 'book' : 'doc', x.name, esc([x.place, x.model].filter(Boolean).join('. ')))).join('') || empty(ui.q ? 'Ingen treff' : 'Ingen manualer ennå', ui.q ? 'Prøv et annet ord.' : 'Legg inn apparater med PDF, lenke eller ditt eget kortnotat.')}`;
  },
  async forsikring() {
    const all = sorted(db.list('ins'), 'name'), cars = all.filter(i => i.kind === 'bil'), rest = all.filter(i => i.kind !== 'bil'), sum = all.reduce((a, i) => a + (+i.price || 0), 0), ren = i => i.renew ? 'Fornyes ' + fmtDate(L.nextRenewal(i.renew, L.today()), false) : 'Fornyelse ikke lagt inn';
    return `${top('Forsikring', 'new-ins')}<div class="cols">${cars.length ? `<section><h2 style="margin:0 0 10px">Biler</h2>${cars.map(c => { const s = kmOf(c); return `<a class="car ${s?.level || ''}" href="#/x/${c.id}"><h3>${esc(c.name)}${s ? levelTag(s) : ''}</h3>${s && s.used != null ? `<div class="bar"><i style="width:${Math.min(100, s.used * 100)}%"></i></div>` : ''}<span class="sub">${s ? `${s.left >= 0 ? num(s.left) + ' km igjen' : num(-s.left) + ' km over'} til ${fmtDate(c.limitDate)}` : 'Kilometergrense ikke lagt inn'}</span><span class="sub">${[c.company && esc(c.company), c.price && kr(c.price) + ' i året'].filter(Boolean).join(', ')}</span></a>`; }).join('')}</section>` : ''}
    <section>${rest.length ? `<h2 ${cars.length ? '' : 'style="margin-top:0"'}>Hus og annet</h2>` : ''}${rest.map(i => row('#/x/' + i.id, { hus: 'home', innbo: 'box' }[i.kind] || 'shield', i.name, esc([i.company, ren(i)].filter(Boolean).join('. ')), i.price ? kr(i.price) : '')).join('')}${sum ? `<div class="sum"><span>Samlet per år</span><span>${kr(sum)}</span></div>` : ''}</section></div>${all.length ? '' : empty('Ingen forsikringer ennå', 'Legg inn bil, hus og innbo, så varsler forsiden om fornyelse og maks km.')}`;
  },
  async beredskap(g) {
    if (['mat', 'utstyr', 'plan'].includes(g)) ui.prep = g;
    const p = prep(), v = ui.prep, needs = p.needs.filter(n => n.group === v), items = p.items.filter(i => i.group === v), live = needs.filter(n => !n.na), off = needs.filter(n => n.na), ok = live.filter(n => n.ok).length, w = needs.find(n => n.key === 'vann'), cats = [...new Set(live.map(n => n.cat))], persons = +house().persons || 0;
    const mark = g => due(p, g) ? `<i class="due">${due(p, g)}</i>` : '';
    const li = n => `<div class="ck"><button role="checkbox" aria-checked="${n.ok}" data-a="need" data-id="${n.id}" data-auto="${n.auto ? 1 : ''}"><u>${I('ok')}</u><span><b class="k">${esc(n.title)}</b>${n.hint && !n.from.length ? `<small>${esc(n.hint)}</small>` : ''}${n.from.length ? `<small>I lageret: ${esc(n.from.map(i => i.name).join(', '))}</small>` : ''}${n.note ? `<small>${esc(n.note)}</small>` : ''}${n.check ? `<small>Kontrolleres ${fmtDate(n.check)}</small>` : ''}</span></button><button class="dot3" data-a="edit-need" data-id="${n.id}" aria-label="Endre ${esc(n.title)}">${I('dots')}</button></div>`;
    const it = i => { const ph = filesOf(i.id, 'photo'), c = ph[0]; return `<a class="row" href="#/x/${i.id}"><span class="ic ${i.level === 'past' || i.level === 'empty' ? 'w' : ''}">${c ? img(c.id) : I('pack')}</span><span><b>${esc(i.name)}</b><span class="sub ${{ past: 'warn', soon: 'warn', empty: 'warn' }[i.level] || ''}">${expText(i.first, i.kind)}</span>${i.lots.length > 1 ? `<span class="sub">${i.lots.length} ulike datoer</span>` : ''}</span><span class="price">${i.qty} stk</span></a>`; };
    const chips = `<div class="chips"><button data-a="prep" data-v="mat" aria-pressed="${v === 'mat'}">Mat og drikke${mark('mat')}</button><button data-a="prep" data-v="utstyr" aria-pressed="${v === 'utstyr'}">Utstyr${mark('utstyr')}</button><button data-a="prep" data-v="plan" aria-pressed="${v === 'plan'}">Plan og råd</button></div>`;
    if (v === 'plan') {
      const x = db.get('prep-plan') || {}, has = PLAN.some(([k]) => x[k]);
      return `${back('#/hjem', 'Hjem')}${top('Beredskapslager')}${chips}<div class="cols"><section><h2>Vår plan</h2>${has ? PLAN.filter(([k]) => x[k]).map(([k, l]) => `<h3 class="cat">${l}</h3><p class="prose">${esc(x[k])}</p>`).join('') : empty('Ikke fylt ut ennå', 'Skriv ned avtaler, telefonnumre og medisiner, og heng planen opp på papir.')}
      <div class="btns max"><button class="btn" data-a="plan">${has ? 'Endre planen' : 'Fyll ut planen'}</button><button class="btn s" data-a="plan-pdf">Lag PDF til utskrift</button></div>
      <h2>Nødnumre</h2>${PHONES.map(([l, n]) => `<a class="row tel" href="tel:${n.replace(/ /g, '')}"><b>${l}</b><span class="price">${n}</span></a>`).join('')}</section>
      <section><h2>Råd</h2>${guideHtml(ADVICE)}<p class="sub">Kort gjengitt etter DSBs hefte «Tips for å klare deg hjemme under en krise». Les mer på <a href="https://www.dsb.no/egenberedskap" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">dsb.no/egenberedskap</a>.</p></section></div>`;
    }
    return `${back('#/hjem', 'Hjem')}${top('Beredskapslager', 'new-stock')}${chips}
    <div class="cols"><section>${v === 'mat' ? `<div class="car"><h3>Drikkevann<span>${persons ? `${String(Math.round(w.have * 10) / 10).replace('.', ',')} av ${w.goal} liter` : ''}</span></h3>${persons ? `<div class="bar"><i style="width:${Math.min(100, w.have / w.goal * 100)}%"></i></div>` : ''}<span class="sub">${persons ? `${WATER} liter per person for én uke, ${persons} ${persons === 1 ? 'person' : 'personer'}` : 'Legg inn hvor mange dere er, så regner appen ut behovet.'}</span><button class="btn p" style="min-height:40px;width:auto;padding:4px 0" data-a="persons">${persons ? 'Endre antall personer' : 'Hvor mange er dere?'}</button></div>` : ''}
    <h2>I lageret</h2>${items.map(it).join('') || empty('Ingen varer ennå', v === 'mat' ? 'Legg inn mat og vann med antall og dato, så får forsiden en rød trekant før noe går ut.' : 'Legg inn utstyr med dato, for eksempel gass, batterier og medisiner.')}</section>
    <section><div style="display:flex;justify-content:space-between;align-items:baseline"><h2>Sjekkliste</h2><span class="sub">${ok} av ${live.length} på plass</span></div>${cats.map(c => `${cats.length > 1 ? `<h3 class="cat">${esc(c)}</h3>` : ''}${live.filter(n => n.cat === c).map(li).join('')}`).join('')}
    ${off.length ? `<details><summary>Ikke aktuelt (${off.length})${I('back')}</summary>${off.map(li).join('')}</details>` : ''}<button class="btn p" data-a="new-need">${I('plus')}Eget punkt</button><p class="sub">Etter DSBs råd om egenberedskap, <a href="https://www.dsb.no/egenberedskap" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">dsb.no/egenberedskap</a>.</p></section></div>`;
  },
  async x(id) {
    const x = db.get(id); if (!x || !detail[x.type]) return gone('#/hjem'); const [href, label, body] = detail[x.type](x);
    return `${back(href, label)}<div class="top"><h1>${esc(x.name || x.title)}</h1><button class="rb s" data-a="edit" data-id="${id}" aria-label="Endre">${I('dots')}</button></div>${body}`;
  },
  async innstillinger() {
    const s = sync.state, b = await db.meta('backup'), est = await navigator.storage?.estimate?.().catch(() => null);
    return `${back('#/hjem', 'Hjem')}${top('Innstillinger')}<div class="cols"><section><h2>Huset</h2><button class="row" data-a="house"><span class="ic">${I('home')}</span><span><b>${esc(house().name || 'Gi huset et navn')}</b><span class="sub">Vises på forsiden</span></span></button>
    <h2>Synkronisering</h2><p class="sub">${s.on ? `${esc(s.email)}<br><span id="sync">${esc(s.text)}</span>` : 'Av. Alt ligger bare på denne enheten. Med en gratis Firebase-konto får mobil og iPad samme innhold. Oppsettet står i README.'}</p><div class="btns">${s.on ? '<button class="btn s" data-a="sync-now">Synkroniser nå</button><button class="btn p" data-a="logout">Logg ut</button>' : '<button class="btn s" data-a="login">Logg inn og slå på</button>'}</div></section>
    <section><h2>Sikkerhetskopi</h2><p class="sub">${b ? 'Sist tatt ' + fmtDate(b) : 'Ikke tatt ennå'}. Filen inneholder alt, også bilder. Lagre den i for eksempel iCloud.</p><div class="btns"><button class="btn" data-a="backup">Lagre sikkerhetskopi</button><label class="btn s">Hent inn fil<input type="file" data-restore></label></div>${est?.usage ? `<p class="sub" style="margin-top:10px">Bruker ${num(est.usage / 1e6)} MB på enheten</p>` : ''}
    <h2>Årshjulet</h2><button class="row" data-a="dots"><span class="ic">${I('dots')}</span><span><b>${house().hideDots ? 'Vis prikkene' : 'Skjul prikkene'}</b><span class="sub">Telleren du fører ved å holde inne månedsnavnet</span></span></button></section></div>`;
  },
};
const gone = href => { location.replace(href); return ''; };
const levelTag = s => ({ over: `<span class="warn">${s.left < 0 ? 'Over grensen' : 'Over ' + fmtDate(s.hit, false)}</span>`, near: '<span class="warn">Nær grensen</span>', info: '<span>Følg med</span>', ok: '<span class="good">I rute</span>', ended: '<span class="warn">Perioden er ute</span>' })[s.level];
const chips = (k, opts, v) => opts.length > 1 ? `<div class="chips"><button data-a="chip" data-k="${k}" data-v="" aria-pressed="${!v}">Alle</button>${opts.map(o => `<button data-a="chip" data-k="${k}" data-v="${esc(o)}" aria-pressed="${o === v}">${esc(o)}</button>`).join('')}</div>` : '';
const search = t => `<label class="sr">${I('find')}<input id="q" type="search" value="${esc(ui.q)}" placeholder="${t}" aria-label="${t}" autocomplete="off"></label>`;
const hit = (x, ks) => { const q = ui.q.trim().toLowerCase(); return !q || q.split(/\s+/).every(w => ks.some(k => String(x[k] ?? '').toLowerCase().includes(w))); };
const check = (t, y, m, s, more) => { const due = L.due(t, y), on = s.is(t); return `<div class="ck ${due ? '' : 'x'}"><button role="checkbox" aria-checked="${on}" data-a="done" data-id="${t.id}" data-y="${y}" data-m="${m}"><u>${I('ok')}</u><span><b>${esc(t.title)}</b>${!due ? `<small>Bare ${t.every === 'odd' ? 'oddetallsår' : 'partallsår'}, neste gang ${y + 1}</small>` : ''}${t.note ? `<small>${esc(t.note)}</small>` : ''}</span></button>${more ? `<button class="dot3" data-a="edit-task" data-id="${t.id}" data-y="${y}" aria-label="Endre ${esc(t.title)}">${I('dots')}</button>` : ''}</div>`; };
const docs = (id, h) => { const f = filesOf(id, 'doc'); return `<h2>${h}</h2>${f.length ? thumbs(f) : ''}${addBtns(id, 'doc')}`; };
const guideHtml = t => { if (!t) return ''; const g = parseGuide(t); return `<div class="guide">${g.intro}${g.sections.map(s => `<details><summary>${s.title}${I('back')}</summary><div>${s.html}</div></details>`).join('')}</div>`; };
const stockHtml = x => {
  const i = prep().items.find(k => k.id === x.id), need = prep().needs.find(n => n.key === x.need);
  return `${i.lots.map(l => `<div class="lot ${l.level}"><span><b>${l.exp ? fmtDate(l.exp) : 'Uten dato'}</b><span class="sub ${l.level === 'past' || l.level === 'soon' ? 'warn' : ''}">${!l.exp ? '' : l.level === 'past' ? `${KIND[x.kind] || KIND.bf} er passert` : l.days > 60 ? `Om ca. ${Math.round(l.days / 30.4)} måneder` : `Om ${l.days} ${l.days === 1 ? 'dag' : 'dager'}`}</span></span><span class="q"><button data-a="lot" data-id="${l.id}" data-d="-1" aria-label="Brukt én">−</button><output>${l.qty}</output><button data-a="lot" data-id="${l.id}" data-d="1" aria-label="Én til">+</button></span><button class="dot3" data-a="edit" data-id="${l.id}" aria-label="Endre">${I('dots')}</button></div>`).join('') || empty('Tomt', 'Legg inn antall og dato når du har fylt på.')}
  ${i.level === 'past' ? `<p class="sub" style="margin-top:10px">${x.kind === 'sf' ? 'Siste forbruksdag er passert. Maten bør ikke spises.' : x.kind === 'ut' ? 'Utløpt. Bytt den ut.' : 'Best før er ikke det samme som siste forbruksdag. Se, lukt og smak før du kaster, og fyll på med nytt.'}</p>` : ''}
  <div class="btns max"><button class="btn" data-a="new-lot" data-id="${x.id}">${I('plus')}Fyll på med ny dato</button></div>${table([['Hvor', esc(x.place)], ['Liter per enhet', x.liter ? String(x.liter).replace('.', ',') : ''], ['Dekker', need ? esc(need.title) : '']])}${x.note ? `<p class="prose">${esc(x.note)}</p>` : ''}<h2>Bilder</h2>${thumbs(filesOf(x.id, 'photo'))}${addBtns(x.id, 'photo')}`;
};
const detail = {
  stock: x => ['#/beredskap/' + x.group, 'Beredskapslager', stockHtml(x)],
  item: x => ['#/r/' + x.owner, db.get(x.owner)?.name || 'Rom', table([['Verdi', x.price ? kr(x.price) : ''], ['Kjøpt', fmtDate(x.bought)], ['Butikk', esc(x.shop)], ['Garanti til', fmtDate(x.warranty)]]) + (x.note ? `<p class="prose">${esc(x.note)}</p>` : '') + `<div class="cols"><section>${docs(x.id, 'Kvittering')}</section><section><h2>Bilder</h2>${thumbs(filesOf(x.id, 'photo'))}${addBtns(x.id, 'photo')}</section></div>`],
  work: x => ['#/arbeid', 'Arbeid på huset', table([['Når', fmtDate(x.date)], ['Område', esc(x.area)], ['Utført av', esc(x.who)], ['Kostnad', x.cost === '' || x.cost == null ? '' : kr(x.cost)]]) + (x.note ? `<p class="prose">${esc(x.note)}</p>` : '') + (x.open ? '<div class="btns max"><button class="btn s" data-a="close-work" data-id="' + x.id + '">Fulgt opp, fjern fra forsiden</button></div>' : '') + docs(x.id, 'Faktura og bilder')],
  manual: x => ['#/manualer', 'Manualer', table([['Plassering', esc(x.place)], ['Merke og modell', esc(x.model)]]) + (x.note ? `<p class="prose">${esc(x.note)}</p>` : '') + (/^https?:\/\//i.test(x.link || '') ? `<div class="btns max"><a class="btn" href="${esc(x.link)}" target="_blank" rel="noopener noreferrer">Åpne på nett</a></div>` : '') + guideHtml(x.guide) + docs(x.id, 'Bruksanvisning')],
  ins: x => ['#/forsikring', 'Forsikring', (x.kind === 'bil' ? carHtml(x) : '') + table([['Selskap', esc(x.company)], ['Avtalenummer', esc(x.number)], ['Pris per år', x.price ? kr(x.price) : ''], ['Egenandel', x.deductible ? kr(x.deductible) : ''], ['Forsikringssum', x.sum ? kr(x.sum) : ''], ['Fornyes', fmtDate(L.nextRenewal(x.renew, L.today()))]]) + (x.note ? `<p class="prose">${esc(x.note)}</p>` : '') + docs(x.id, 'Avtale og vilkår')],
};
function carHtml(c) {
  const s = kmOf(c), r = sorted(db.list('km', k => k.owner === c.id), 'date', -1), btn = `<div class="btns max"><button class="btn" data-a="new-km" data-id="${c.id}">Oppdater kilometerstand</button></div>`;
  if (!s) return `<p class="sub">Legg inn maks kilometerstand og dato under «Endre», så får du varsel på forsiden.</p>${btn}`;
  const t = kmText(c, s) || ['Du er i rute', ''];
  return `<div class="car ${s.level}"><h3 class="${s.level === 'ok' ? 'good' : s.level === 'info' ? '' : 'warn'}">${esc(t[0])}</h3>${s.forecast != null && s.level !== 'ended' ? `<p>I denne farten står den på ca. ${num(Math.round(s.forecast / 100) * 100)} km ${fmtDate(c.limitDate, false)}. Maks er ${num(c.maxKm)}.</p>` : ''}${s.stale ? `<p class="warn">Siste avlesning er fra ${fmtDate(s.last.date)}, så anslaget er usikkert.</p>` : ''}</div>
  <div class="${s.level}" style="margin-top:18px"><div class="big">${s.left >= 0 ? num(s.left) + ' km igjen' : num(-s.left) + ' km over'}</div>${s.used != null ? `<div class="bar" style="height:18px;border-radius:9px"><i style="width:${Math.min(100, s.used * 100)}%"></i></div>` : ''}${s.days && s.left > 0 ? `<span class="sub">Du kan kjøre ca. ${num(s.week)} km i uka fram til ${fmtDate(c.limitDate)}</span>` : ''}</div>${btn}
  ${r.length ? `<h2>Avlesninger</h2><table>${r.map(k => `<tr><td>${fmtDate(k.date)}</td><td><button data-a="edit" data-id="${k.id}" style="min-height:30px">${num(k.km)} km</button></td></tr>`).join('')}</table>` : ''}<h2>Avtalen</h2>`;
}

/* ---------- tegning og navigasjon ---------- */
const TABS = [['hjem', 'home', 'Hjem'], ['aar', 'year', 'Årshjul'], ['rom', 'cam', 'Rom'], ['arbeid', 'tool', 'Arbeid'], ['manualer', 'book', 'Manualer'], ['forsikring', 'shield', 'Forsikring']];
const PARENT = { mnd: 'aar', pendling: 'aar', r: 'rom', innstillinger: 'hjem', beredskap: 'hjem' }, TYPETAB = { item: 'rom', work: 'arbeid', manual: 'manualer', ins: 'forsikring', stock: 'hjem' };
const route = () => { const [p, ...a] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent); return pages[p] ? [p, ...a] : ['hjem']; };
async function hydrate(el) { await Promise.all([...el.querySelectorAll('img[data-f]:not([src])')].map(async i => { const u = await F.url(i.dataset.f, 'full' in i.dataset); if (u) i.src = u; })); }
let turn = 0;
async function render() {
  const mine = ++turn, [p, ...a] = route(), html = await pages[p](...a); if (mine !== turn) return;
  main.innerHTML = html;
  const tab = PARENT[p] || (p === 'x' ? TYPETAB[db.get(a[0])?.type] : p);
  nav.innerHTML = TABS.map(([h, i, t]) => `<a href="#/${h}" ${h === tab ? 'aria-current="page"' : ''}>${I(i)}${t}</a>`).join('');
  await hydrate(main);
}
const refresh = () => { if (document.querySelector('dialog[open]')) dialog.stale = true; else render(); };
const scrolls = new Map(); let here = location.hash;
addEventListener('scroll', () => scrolls.set(here, scrollY), { passive: true });
addEventListener('hashchange', async () => {
  const from = here, to = here = location.hash, m1 = from.match(/^#\/mnd\/\d+\/(\d+)/), m2 = to.match(/^#\/mnd\/\d+\/(\d+)/), y1 = /^#\/aar/.test(from), y2 = /^#\/aar/.test(to);
  document.querySelectorAll('dialog[open]').forEach(d => d.close()); ui.q = '';
  const go = async () => { await render(); scrollTo(0, m1 || y2 || /^#\/(rom|arbeid|manualer|forsikring|hjem|beredskap)/.test(to) && /^#\/(r|x)\//.test(from) ? scrolls.get(to) || 0 : 0); };
  const tile = m => main.querySelector(`.mo[data-m="${m}"]`);
  if (document.startViewTransition && ((y1 && m2) || (m1 && y2))) {
    const a = m2 && tile(m2[1]); if (a) a.style.viewTransitionName = 'mnd';
    const tr = document.startViewTransition(async () => { await go(); const b = m1 && tile(m1[1]); if (b) b.style.viewTransitionName = 'mnd'; });
    await tr.finished.catch(() => {}); main.querySelectorAll('.mo').forEach(e => { e.style.viewTransitionName = ''; });
  } else await go();
});

/* ---------- handlinger ---------- */
const act = {
  done: async e => { const { id, y, m } = e.dataset, k = L.doneId(y, m, id); await db.save({ id: k, type: 'done', on: !db.get(k)?.on, date: L.today() }); },
  step: async e => { const [, y, m] = route(), id = L.logId(y, m), k = e.dataset.k; await db.save({ id, type: 'log', [k]: Math.max(0, (db.get(id)?.[k] || 0) + +e.dataset.d) }); },
  'new-task': e => { const t = new Date(); return edit('task', null, { month: +e.dataset.m || t.getMonth() + 1, since: ui.year, order: Date.now() }); },
  'edit-task': async e => {
    const t = db.get(e.dataset.id), y = +e.dataset.y, v = await ask('Endre oppgave', FORMS.task[1], t, { del: `Fjerne oppgaven fra og med ${y}? Tidligere år beholdes.` });
    if (v === 'delete') return (t.since || 0) >= y ? db.remove(t.id) : db.save({ id: t.id, until: y - 1 });
    if (v) return db.save({ id: t.id, ...v });
  },
  'new-room': async () => { const r = await edit('room', null, { order: Date.now(), floor: ui.floor }); if (r) location.hash = '#/r/' + r.id; },
  'new-item': async e => { const r = await edit('item', null, { owner: e.dataset.id }); if (r) location.hash = '#/x/' + r.id; },
  'new-work': async () => { const r = await edit('work', null, { date: L.today(), area: ui.area }); if (r) location.hash = '#/x/' + r.id; },
  'new-info': () => edit('info', null, { order: Date.now() }),
  'new-manual': async () => { const r = await edit('manual'); if (r) location.hash = '#/x/' + r.id; },
  'new-ins': async () => { const r = await edit('ins', null, { kind: 'bil' }); if (r) location.hash = '#/x/' + r.id; },
  'new-km': async e => {
    const owner = e.dataset.id, prev = sorted(db.list('km', k => k.owner === owner), 'date');
    const v = await ask('Oppdater kilometerstand', FORMS.km[1], { date: L.today() }, { check: o => { const a = prev.filter(k => k.date <= o.date).at(-1), b = prev.find(k => k.date > o.date); return o.date > L.today() ? 'Datoen er fram i tid.' : a && o.km < a.km ? `Den sto på ${num(a.km)} km ${fmtDate(a.date)}. Sjekk tallet.` : b && o.km > b.km ? `Den sto på ${num(b.km)} km ${fmtDate(b.date)}. Sjekk tallet.` : ''; } });
    if (v) await db.save({ type: 'km', owner, ...v });
  },
  prep: e => { ui.prep = e.dataset.v; history.replaceState(null, '', '#/beredskap'); here = location.hash; return render(); },
  plan: async () => { const v = await ask('Vår plan', PLAN.map(([k, l]) => [k, l + (k === 'phones' ? ', ett navn og nummer per linje' : ''), 'area']), db.get('prep-plan') || {}); if (v) await db.save({ id: 'prep-plan', type: 'plan', ...v }); },
  'plan-pdf': async () => {
    const p = new Pdf(), x = db.get('prep-plan') || {};
    p.text('Beredskapsplan', { size: 24, bold: true }); p.text(`${house().name || ''}\nLaget ${fmtDate(L.today())}`, { gray: .35, gap: 14 });
    p.text('Nødnumre', { size: 15, bold: true, gap: 6 }); PHONES.forEach(([l, n]) => p.text(l, { size: 12, right: n }));
    for (const [k, l] of PLAN) { p.y += 8; p.room(85); p.text(l, { size: 14, bold: true, gap: 4 }); p.text(x[k] || '\n' + '_'.repeat(84) + '\n\n' + '_'.repeat(84), { size: x[k] ? 12 : 10, gray: x[k] ? 0 : .6 }); }
    await F.deliver(p.blob(), 'Beredskapsplan.pdf');
  },
  persons: async () => { const v = await ask('Hvor mange er dere?', [['persons', 'Antall personer', 'num', 1]], house()); if (v) await db.save({ id: 'house', type: 'house', persons: v.persons }); },
  need: async e => { if (e.dataset.auto) return toast('Dekkes av varer i lageret'); const id = e.dataset.id; await db.save({ id, type: 'need', ok: !db.get(id)?.ok }); },
  'new-need': () => edit('need', null, { group: ui.prep }),
  'edit-need': async e => {
    const id = e.dataset.id, r = db.get(id); if (r?.title) return edit('need', r);
    const n = prep().needs.find(n => n.id === id), v = await ask(n.title, [['na', 'Ikke aktuelt for oss', 'check'], ['note', 'Notat, for eksempel hvor det ligger', 'area'], ['check', 'Kontrolleres neste gang', 'day']], r || {}, { text: esc(n.hint) });
    if (v) await db.save({ id, type: 'need', ...v });
  },
  'new-stock': async () => {
    const v = await ask('Legg til vare', [...FORMS.stock[1].slice(0, 1), ...FORMS.lot[1], ...FORMS.stock[1].slice(1)], { group: ui.prep, qty: 1, kind: ui.prep === 'mat' ? 'bf' : 'ut', need: ui.prep === 'mat' ? 'mat' : '' }); if (!v) return;
    const { qty, exp, ...x } = v, id = db.uid(); await db.save({ id, type: 'stock', ...x }, { type: 'lot', owner: id, qty, exp }); location.hash = '#/x/' + id;
  },
  'new-lot': e => edit('lot', null, { owner: e.dataset.id, qty: 1 }),
  lot: async e => { const l = db.get(e.dataset.id), q = l.qty + +e.dataset.d; if (q > 0) await db.save({ id: l.id, qty: q }); else { await db.remove(l.id); toast('Tatt ut. Husk å fylle på'); } },
  edit: async e => { const r = db.get(e.dataset.id); if (r) await edit(r.type, r); },
  house: () => edit('house', { id: 'house', ...house() }),
  dots: () => db.save({ id: 'house', type: 'house', hideDots: !house().hideDots }),
  'close-work': e => db.save({ id: e.dataset.id, open: false }),
  chip: e => { ui[e.dataset.k] = e.dataset.v; return render(); },
  tab: e => { ui.tab = e.dataset.v; ui.q = ''; return render(); },
  view: e => view(e.dataset.id),
  csv: e => { const y = +e.dataset.y, r = MONTHS.map((n, i) => { const l = db.get(L.logId(y, i + 1)) || {}; return [n, l.trips || 0, l.nights || 0]; }); r.push(['Sum', r.reduce((a, x) => a + x[1], 0), r.reduce((a, x) => a + x[2], 0)]); return F.deliver(new Blob(['\ufeffMåned;Turer;Netter borte\r\n' + r.map(x => x.join(';')).join('\r\n')], { type: 'text/csv' }), `pendling-${y}.csv`); },
  pdf: async e => { e.disabled = true; e.textContent = 'Lager PDF …'; try { await F.deliver(await report(), `forsikring-${L.today()}.pdf`); } finally { render(); } },
  backup: async e => { e.disabled = true; e.textContent = 'Lager kopi …'; try { if (await F.deliver(await F.backup(), `hushandboka-${L.today()}.json`)) await db.setMeta('backup', L.today()); } finally { render(); } },
  login: async () => {
    const v = await ask('Slå på synkronisering', [['key', 'API-nøkkel (Web API Key)', 'text', 1], ['url', 'Databaseadresse', 'text', 1], ['email', 'E-post', 'email', 1], ['password', 'Passord', 'password', 1]], {}, { ok: 'Logg inn', text: 'Finnes i Firebase-prosjektet ditt. Se README for oppsettet.', check: async o => { await sync.login(o); } });
    if (v) render();
  },
  logout: async () => { if (confirm('Logge ut? Innholdet blir liggende på denne enheten.')) { await sync.logout(); render(); } },
  'sync-now': () => doSync(),
};
async function view(id) {
  const f = db.get(id); if (!f) return;
  if (f.mime === 'application/pdf') {
    const d = dialog(`<form><h2>${esc(f.name || 'PDF')}</h2><p class="sub">Lagt til ${fmtDate(f.added)}</p><div class="btns"><a class="btn" target="_blank" rel="noopener" href="${await F.url(id, true)}">Åpne</a><button type="button" class="btn s" data-s>Del eller lagre</button><button type="button" class="btn p" data-x>Lukk</button><button type="button" class="btn d" data-d>Slett</button></div></form>`);
    d.querySelector('[data-x]').onclick = () => d.close(); d.querySelector('[data-s]').onclick = () => share(f);
    d.querySelector('[data-d]').onclick = async () => { if (confirm('Slette filen?')) { d.close(); await db.remove(id); } }; return;
  }
  const o = db.get(f.owner), d = dialog(`<div><button class="x" data-x>Lukk</button><figure>${img(id, taken(f), 1)}</figure><p>${taken(f)}</p><div class="bar2"><button data-t>Endre dato</button>${o?.type === 'room' ? '<button data-c>Vis først i rommet</button><button data-h>Vis på Hjem</button>' : ''}<button data-s>Del</button><button data-d>Slett</button></div></div>`, 'view'), on = (k, fn) => { const b = d.querySelector(`[data-${k}]`); if (b) b.onclick = fn; };
  on('x', () => d.close()); on('s', () => share(f));
  on('t', async () => { const v = await askTaken(f.taken); if (v) { await db.save({ id, taken: v.taken }); d.querySelector('p').textContent = taken(db.get(id)); } });
  on('c', async () => { await db.save({ id: o.id, cover: id }); toast('Vises nå først på rommet'); });
  on('h', async () => { await db.save({ id: 'house', type: 'house', hero: id }); toast('Vises nå på Hjem'); });
  on('d', async () => { if (confirm('Slette bildet?')) { d.close(); await db.remove(id); } });
}
const share = async f => { const b = await db.blob(f.id); return b ? F.deliver(new Blob([b.data], { type: b.mime }), f.name || `bilde-${f.taken || 'udatert'}.jpg`) : toast('Filen er ikke hentet ennå'); };
const askTaken = (v = '', n = 1) => ask(n > 1 ? `Når er de ${n} bildene tatt?` : 'Når er bildet tatt?', [['taken', 'Dato, måned eller år', 'date']], { taken: v }, { text: 'La feltet stå tomt hvis du ikke vet det.' });

async function report() {
  const p = new Pdf(), rooms = sorted(db.list('room'), 'order'), jpg = async fs => (await Promise.all(fs.filter(f => f.mime === 'image/jpeg').map(async f => { const b = await db.blob(f.id); return b && { ...b, caption: taken(f) }; }))).filter(Boolean);
  let total = 0;
  p.text('Innbo og bygning', { size: 24, bold: true }); p.text(`${house().name || ''}\nLaget ${fmtDate(L.today())}`, { gray: .35, gap: 14 });
  for (const i of db.list('ins', i => ['hus', 'innbo'].includes(i.kind))) p.text(`${i.name}: ${[i.company, i.number && 'avtale ' + i.number, i.sum && 'sum ' + kr(i.sum)].filter(Boolean).join(', ')}`);
  for (const r of rooms) {
    const it = roomItems(r.id), ph = await jpg(filesOf(r.id, 'photo')); if (!it.length && !ph.length) continue;
    p.y += 14; p.room(ph.length ? 250 : 70); p.text(r.name, { size: 16, bold: true, gap: 6 }); p.images(ph);
    for (const i of it) {
      total += +i.price || 0; const d = filesOf(i.id, 'doc');
      p.text(i.name, { bold: true, right: i.price ? kr(i.price) : 'Verdi ikke oppgitt', gap: 1 });
      p.text([i.bought && 'Kjøpt ' + fmtDate(i.bought), i.shop, i.note, d.length ? `${d.length} ${d.length === 1 ? 'kvittering' : 'kvitteringer'}` : 'Uten kvittering'].filter(Boolean).join('. '), { size: 9, gray: .35, gap: 7 });
      p.images((await jpg([...filesOf(i.id, 'photo'), ...d])));
    }
  }
  p.y += 12; p.text('Samlet registrert verdi', { size: 13, bold: true, right: kr(total) });
  return p.blob();
}
const doSync = async () => { if (!sync.state.on) return; if (await sync.run()) refresh(); };

/* ---------- hendelser ---------- */
const guard = async fn => { try { await fn(); } catch (e) { console.error(e); toast(e.name === 'QuotaExceededError' ? 'Det er ikke plass til mer på enheten.' : e.message || 'Noe gikk galt'); } };
let held = false;
document.addEventListener('click', e => { if (held) { held = false; e.preventDefault(); return; } const b = e.target.closest('[data-a]'); if (b && !b.disabled) guard(() => act[b.dataset.a](b)); });
document.addEventListener('input', e => { if (e.target.id !== 'q') return; ui.q = e.target.value; const at = e.target.selectionStart; render().then(() => { const q = document.getElementById('q'); q?.focus(); q?.setSelectionRange(at, at); }); });
document.addEventListener('change', e => {
  const t = e.target; if (t.type !== 'file' || !t.files.length) return; const fs = [...t.files], { up, kind } = t.dataset;
  if ('restore' in t.dataset) return guard(async () => { toast('Henter inn …'); const n = await F.restore(fs[0]); t.value = ''; toast(n ? `Hentet inn ${n} poster` : 'Alt i filen er allerede her'); render(); later(); });
  guard(async () => {
    toast(fs.length > 1 ? `Lagrer ${fs.length} filer …` : 'Lagrer …'); const added = [], bad = [];
    for (const f of fs) try { added.push(await F.add(f, up, kind, 'cam' in t.dataset)); } catch (x) { if (x.name === 'QuotaExceededError') throw x; bad.push(x.message); }
    toast(bad.length ? bad[0] : 'Lagret');
    const undated = kind === 'photo' ? added.filter(f => !f.taken) : [];
    if (undated.length) { const v = await askTaken('', undated.length); if (v?.taken) await db.save(...undated.map(f => ({ id: f.id, taken: v.taken }))); }
  });
});
// Langt trykk på månedsnavnet legger til én, langt trykk på prikkene trekker fra.
let hold;
document.addEventListener('pointerdown', e => { held = false; const h = e.target.closest('[data-hold]'); if (!h) return; hold = setTimeout(() => guard(async () => { held = true; const [, y, m] = route(), id = L.logId(y, m); await db.save({ id, type: 'log', n: Math.max(0, (db.get(id)?.n || 0) + +h.dataset.hold) }); }), 600); });
for (const n of ['pointerup', 'pointercancel', 'pointermove']) document.addEventListener(n, e => { if (n !== 'pointermove' || Math.hypot(e.movementX, e.movementY) > 6) clearTimeout(hold); if (n === 'pointerup' && held) setTimeout(() => { held = false; }, 50); });
document.addEventListener('contextmenu', e => { if (e.target.closest('[data-hold]')) e.preventDefault(); });
let wait; const later = () => { clearTimeout(wait); wait = setTimeout(doSync, 2500); };
db.onChange(() => { refresh(); later(); });
sync.onState(() => { const s = document.getElementById('sync'); if (s) s.textContent = sync.state.text; });
addEventListener('online', doSync); document.addEventListener('visibilitychange', () => { if (!document.hidden) { doSync(); refresh(); } });

guard(async () => {
  try { await db.open(); } catch { main.innerHTML = empty('Lagringen er ikke tilgjengelig', 'Nettleseren tillater ikke lagring her. Åpne appen utenfor privat modus.'); return; }
  await sync.init(); await render(); navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  doSync();
});
