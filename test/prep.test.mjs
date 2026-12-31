import test from 'node:test';
import assert from 'node:assert/strict';
import { overview, expiry, lastDay, NEEDS } from '../js/prep.js';
const now = '2026-12-31';

test('datoer uten dag varer ut måneden eller året', () => {
  assert.equal(lastDay('2027-02'), '2027-02-28'); assert.equal(lastDay('2027'), '2027-12-31');
  assert.equal(expiry('2026-12', now).level, 'soon'); assert.equal(expiry('2026-12-30', now).level, 'past');
  assert.equal(expiry('2027-01-31', now).level, 'soon'); assert.equal(expiry('2027-02-01', now).level, 'ok'); assert.equal(expiry('', now).level, 'none');
});
test('vann regnes i liter, utgåtte partier teller ikke, eldste først', () => {
  const stock = [{ id: 'v', name: 'Vann', group: 'mat', need: 'vann', liter: 1.5 }, { id: 't', name: 'Tomat', group: 'mat', need: 'mat' }];
  const lots = [{ owner: 'v', qty: 40, exp: '' }, { owner: 't', qty: 2, exp: '2028' }, { owner: 't', qty: 1, exp: '2025' }];
  const run = (persons, l = lots, state = []) => overview({ state, stock, lots: l, persons, now }), need = (o, k) => o.needs.find(n => n.key === k);
  let o = run(3); assert.equal(need(o, 'vann').have, 60); assert.equal(need(o, 'vann').ok, true); assert.equal(need(run(4), 'vann').ok, false); assert.equal(need(run(0), 'vann').ok, false);
  assert.equal(o.items[0].name, 'Tomat'); assert.equal(o.items[0].level, 'past'); assert.equal(o.items[0].qty, 3); assert.equal(need(o, 'mat').ok, true);
  assert.equal(need(run(3, [lots[2]]), 'mat').ok, false);
  o = run(3, lots, [{ id: 'need-jod', na: true }, { id: 'need-ved', ok: true }, { id: 'x', title: 'Kart', group: 'utstyr' }]);
  assert.equal(o.total, NEEDS.length); assert.equal(o.ok, 3); assert.equal(need(o, 'x').cat, 'Egne punkter');
});
