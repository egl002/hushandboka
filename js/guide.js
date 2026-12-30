// Enkel tekst til veiledning. Teksten blir alltid gjort ufarlig før den settes inn.
//   ## Overskrift   - punkt   1. steg   > advarsel   | a | b |   ```display```   **fet**   `tast`
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<kbd>$1</kbd>');
const cells = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim()));

function blocks(lines) {
  let out = '', i = 0;
  const run = re => { const r = []; while (i < lines.length && re.test(lines[i])) r.push(lines[i++]); return r; };
  const list = (tag, re) => `<${tag}>${run(re).map(l => `<li>${inline(l.replace(re, ''))}</li>`).join('')}</${tag}>`;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) i++;
    else if (/^```/.test(l)) { i++; const r = []; while (i < lines.length && !/^```/.test(lines[i])) r.push(lines[i++]); i++; out += `<pre>${esc(r.join('\n'))}</pre>`; }
    else if (/^\s*[-•]\s+/.test(l)) out += list('ul', /^\s*[-•]\s+/);
    else if (/^\s*\d+[.)]\s+/.test(l)) out += list('ol', /^\s*\d+[.)]\s+/);
    else if (/^\s*\|/.test(l)) { const [h, ...r] = run(/^\s*\|/).filter(x => !/^[\s|:-]+$/.test(x)); out += `<table><tr>${cells(h || '').map(c => `<th>${c}</th>`).join('')}</tr>${r.map(x => `<tr>${cells(x).map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`; }
    else if (/^>\s?/.test(l)) out += `<p class="note">${run(/^>\s?/).map(x => inline(x.replace(/^>\s?/, ''))).join('<br>')}</p>`;
    else out += `<p>${run(/^(?!```|\s*[-•]\s|\s*\d+[.)]\s|\s*\||>)\s*\S/).map(inline).join('<br>')}</p>`;
  }
  return out;
}
/** Gir innledningen og en liste med {title, html}. */
export function parseGuide(text) {
  const secs = [{ title: '', lines: [] }];
  let code = false;
  for (const l of String(text || '').replace(/\r/g, '').split('\n')) {
    if (/^```/.test(l)) code = !code;
    const h = !code && l.match(/^#{1,3}\s+(.+)/);
    h ? secs.push({ title: esc(h[1].trim()), lines: [] }) : secs.at(-1).lines.push(l);
  }
  const [intro, ...rest] = secs.map(s => ({ title: s.title, html: blocks(s.lines) }));
  return { intro: intro.html, sections: rest };
}
