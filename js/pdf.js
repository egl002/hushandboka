// Liten PDF-skriver: tekst i Helvetica og JPEG-bilder på A4.
const W = 595, H = 842, M = 42;
const enc = new TextEncoder(), ANSI = { 0x2013: 0x96, 0x2014: 0x97, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x20ac: 0x80 };
const hex = s => [...s].map(c => { const p = c.codePointAt(0), v = p < 256 ? p : ANSI[p] || 63; return v.toString(16).padStart(2, '0'); }).join('');
const ctx = document.createElement('canvas').getContext('2d');

export class Pdf {
  constructor() { this.objs = [null, null, null, null]; this.pages = []; this.page(); }
  page() { this.cur = { ops: [], img: [] }; this.pages.push(this.cur); this.y = M; }
  room(h) { if (this.y + h > H - M) this.page(); }
  width(t, size, bold) { ctx.font = `${bold ? 'bold ' : ''}${size}px Helvetica, Arial, "Liberation Sans"`; return ctx.measureText(t).width; }
  at(t, x, y, size, bold, gray = 0) { this.cur.ops.push(`BT /F${bold ? 2 : 1} ${size} Tf ${gray} g ${x.toFixed(1)} ${(H - y).toFixed(1)} Td <${hex(t)}> Tj ET`); }
  text(t, { size = 10, bold, gray, right, gap = 4 } = {}) {
    const max = W - 2 * M - (right ? this.width(right, size, bold) + 16 : 0), lines = [];
    for (const para of String(t).split('\n')) { let l = ''; for (const w of para.split(' ')) { if (l && this.width(l + ' ' + w, size, bold) > max) { lines.push(l); l = w; } else l = l ? l + ' ' + w : w; } lines.push(l); }
    lines.forEach((l, i) => { this.room(size * 1.35); this.y += size; this.at(l, M, this.y, size, bold, gray); if (right && !i) this.at(right, W - M - this.width(right, size, bold), this.y, size, bold, gray); this.y += size * .35; });
    this.y += gap;
  }
  /** Bilder to og to i bredden: [{data, w, h, caption}] */
  images(list) {
    const bw = (W - 2 * M - 14) / 2, bh = 178;
    for (let i = 0; i < list.length; i += 2) {
      this.room(bh + 20);
      list.slice(i, i + 2).forEach((p, k) => {
        const s = Math.min(bw / p.w, bh / p.h), w = p.w * s, h = p.h * s, x = M + k * (bw + 14), id = this.objs.length;
        this.objs.push([`<</Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.data.byteLength}>>\nstream\n`, p.data, '\nendstream']);
        this.cur.img.push(id);
        this.cur.ops.push(`q ${w.toFixed(1)} 0 0 ${h.toFixed(1)} ${x.toFixed(1)} ${(H - this.y - h).toFixed(1)} cm /I${id} Do Q`);
        this.at(p.caption, x, this.y + h + 11, 8.5, false, .35);
      });
      this.y += bh + 20;
    }
  }
  blob() {
    const kids = [];
    this.pages.forEach((p, i) => {
      this.cur = p; this.at(`Side ${i + 1} av ${this.pages.length}`, W - M - 60, H - 20, 8, false, .5);
      const s = p.ops.join('\n'), c = this.objs.length;
      this.objs.push([`<</Length ${s.length}>>\nstream\n${s}\nendstream`]);
      this.objs.push([`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Contents ${c} 0 R/Resources<</Font<</F1 3 0 R/F2 ${'F2REF'}>>/XObject<<${p.img.map(x => `/I${x} ${x} 0 R`).join('')}>>>>>>`]);
      kids.push(`${c + 1} 0 R`);
    });
    const f2 = this.objs.length;
    const font = n => [`<</Type/Font/Subtype/Type1/BaseFont/${n}/Encoding/WinAnsiEncoding>>`];
    this.objs.push(font('Helvetica-Bold'));
    this.objs[1] = ['<</Type/Catalog/Pages 2 0 R>>']; this.objs[2] = [`<</Type/Pages/Kids[${kids.join(' ')}]/Count ${kids.length}>>`]; this.objs[3] = font('Helvetica');
    const parts = [], off = []; let n = 0;
    const add = x => { const b = typeof x === 'string' ? enc.encode(x) : new Uint8Array(x); parts.push(b); n += b.length; };
    add('%PDF-1.4\n');
    for (let i = 1; i < this.objs.length; i++) { off[i] = n; add(`${i} 0 obj\n`); this.objs[i].forEach(x => add(typeof x === 'string' ? x.replace('F2REF', `${f2} 0 R`) : x)); add('\nendobj\n'); }
    const start = n;
    add(`xref\n0 ${this.objs.length}\n0000000000 65535 f \n${off.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${this.objs.length}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  }
}
