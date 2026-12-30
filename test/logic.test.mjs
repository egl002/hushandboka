import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';

test('datoer kan være hele, måned eller år', () => {
  assert.equal(L.parseDate('30.12.2026'), '2026-12-30');
  assert.equal(L.parseDate('1.2026'), '2026-01');
  assert.equal(L.parseDate('2020'), '2020');
  assert.equal(L.parseDate(''), '');
  for (const x of ['31.02.2026', '13.2026', 'i fjor']) assert.equal(L.parseDate(x), null);
  for (const x of ['2026-12-30', '2026-01', '2020']) assert.equal(L.parseDate(L.inputDate(x)), x);
  assert.equal(L.fmtDate('2026-12-30'), '30. desember 2026');
  assert.equal(L.fmtDate('2020'), '2020');
});
test('tall', () => {
  assert.equal(L.parseNum('13 040 kr'), 13040);
  assert.equal(L.parseNum('x'), null);
  assert.equal(L.kr(1234567), '1\u00a0234\u00a0567\u00a0kr');
});
test('oddetallsår og sesong', () => {
  assert.equal(L.due({ every: 'odd' }, 2026), false);
  assert.equal(L.due({ every: 'odd' }, 2027), true);
  const t = [{ id: 'a', month: 12 }, { id: 'b', month: 'w' }, { id: 'c', month: 's' }, { id: 'd', month: 12, until: 2025 }];
  const r = L.tasksFor(t, 2026, 12);
  assert.deepEqual([r.own.map(x => x.id), r.seasonal.map(x => x.id)], [['a'], ['b']]);
});
test('fornyelse ruller ett år', () => {
  assert.equal(L.nextRenewal('2026-02-20', '2026-12-30'), '2027-02-20');
  assert.equal(L.nextRenewal('2024-02-29', '2024-03-01'), '2025-02-28');
});
test('kilometer: jevnt på grensen, over og godt innenfor', () => {
  const car = { maxKm: 38600, limitDate: '2027-02-20', startKm: 3600, startDate: '2026-02-20' };
  const near = L.kmStatus(car, [{ date: '2026-07-21', km: 19958 }, { date: '2026-12-30', km: 34065 }], '2026-12-30');
  assert.equal(near.level, 'near'); assert.equal(near.left, 4535); assert.equal(near.days, 52);
  const over = L.kmStatus(car, [{ date: '2026-07-21', km: 19958 }], '2026-12-30');
  assert.equal(over.level, 'over'); assert.equal(over.hit, '2027-01-09'); assert.equal(over.stale, true);
  assert.equal(L.kmStatus({ ...car, maxKm: 60000 }, [{ date: '2026-12-30', km: 20000 }], '2026-12-30').level, 'ok');
  assert.equal(L.kmStatus(car, [{ date: '2026-12-30', km: 34065 }], '2027-02-21').level, 'ended');
});
test('EXIF-dato leses fra JPEG', () => {
  const tiff = Buffer.alloc(64); tiff.write('II', 0); tiff.writeUInt16LE(42, 2); tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(1, 8); tiff.writeUInt16LE(0x0132, 10); tiff.writeUInt16LE(2, 12); tiff.writeUInt32LE(20, 14); tiff.writeUInt32LE(26, 18); tiff.write('2020:03:14 10:00:00\0', 26);
  const head = Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, 72, 0x45, 0x78, 0x69, 0x66, 0, 0]), b = Buffer.concat([head, tiff, Buffer.alloc(8)]);
  assert.equal(L.exifDate(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), '2020-03-14');
  assert.equal(L.exifDate(new ArrayBuffer(10)), '');
});
