import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGuide } from '../js/guide.js';

test('veiledning: seksjoner, lister, tabell, display og advarsel', () => {
  const g = parseGuide('Innledning\n\n## Steg\n1. Trykk `+`\n2. **Vent**\n- a\n> Pass på\n| X | Y |\n|---|---|\n| 1 | 2 |\n```\n## ikke overskrift\n```\n## To\ntekst');
  assert.equal(g.intro, '<p>Innledning</p>');
  assert.deepEqual(g.sections.map(s => s.title), ['Steg', 'To']);
  assert.equal(g.sections[0].html, '<ol><li>Trykk <kbd>+</kbd></li><li><b>Vent</b></li></ol><ul><li>a</li></ul><p class="note">Pass på</p><table><tr><th>X</th><th>Y</th></tr><tr><td>1</td><td>2</td></tr></table><pre>## ikke overskrift</pre>');
});
test('veiledning: HTML blir tekst, og rar tekst henger ikke', () => {
  assert.equal(parseGuide('<img src=x onerror=alert(1)>').intro, '<p>&lt;img src=x onerror=alert(1)&gt;</p>');
  for (const t of ['-', '1.', '|', '```', '>', '##', '-5 grader', '  - x', '#tag']) parseGuide(t);
});
