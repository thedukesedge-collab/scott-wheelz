// SPDX-License-Identifier: GPL-3.0-or-later
// Melody pack (src/melody-pack.mjs): the presets match the supplied pack
// exactly, and fit the melody engines (phone, RF Glow boot melody, Lisp).
import assert from 'node:assert/strict';
import { PACK, PACK_LINES, parseMelodyLine } from '../src/melody-pack.mjs';

// supplied table (pairs incl. rests, total ms) and arrays, copied independently from FloPilot-Claude.md
const EXPECT = [
  ['Kickflip Funk', 18, 2160, '[[4,120],[0,120],[8,80],[0,40],[10,180],[0,60],[8,100],[0,20],[6,200],[0,40],[4,100],[0,140],[4,100],[0,20],[7,120],[8,240],[6,120],[4,360]]'],
  ['Night Drive', 17, 2160, '[[1,180],[0,60],[5,100],[0,20],[7,100],[0,20],[8,300],[0,60],[5,120],[3,180],[0,60],[5,100],[0,20],[7,100],[0,20],[12,240],[1,480]]'],
  ['Pixel Boost', 18, 1800, '[[6,80],[0,20],[8,80],[0,20],[7,80],[0,20],[10,200],[0,100],[8,80],[0,20],[6,80],[0,20],[3,100],[5,100],[7,100],[9,100],[8,200],[10,400]]'],
  ['Iron Fleet March', 17, 2520, '[[1,280],[0,80],[2,100],[0,80],[5,140],[0,40],[4,320],[0,40],[1,140],[0,40],[3,140],[0,40],[12,280],[0,80],[2,140],[0,40],[1,540]]'],
  ['Sky Squadron', 12, 2400, '[[7,300],[0,60],[4,120],[5,120],[15,120],[7,360],[17,240],[0,120],[8,120],[15,240],[4,120],[7,480]]'],
  ['Cantina Shuffle', 17, 2300, '[[5,160],[0,40],[6,100],[15,100],[7,160],[0,40],[10,160],[0,40],[8,100],[6,200],[0,100],[14,100],[5,200],[3,100],[4,200],[7,100],[3,400]]'],
  ['Droid Signal', 17, 1820, '[[8,60],[0,40],[7,60],[0,40],[10,180],[0,180],[5,80],[0,60],[15,80],[0,60],[17,240],[0,120],[10,60],[17,60],[8,100],[5,100],[8,300]]'],
];
assert.equal(PACK.length, EXPECT.length);
PACK.forEach((m, i) => {
  const [name, pairs, total, arr] = EXPECT[i];
  assert.equal(m.name, name);                       // names and order
  assert.equal(JSON.stringify(m.notes), arr, name);  // exact ids, rests, ms
  assert.equal(m.notes.length, pairs, name);
  assert.equal(m.notes.reduce((a, n) => a + n[1], 0), total, name);
});
assert.ok(!PACK.some(m => m.name === 'Low Rider Bounce'));  // held back (see melody-pack.mjs)
assert.deepEqual(parseMelodyLine('RFMELODY  Neon Launch  [[3,160],[0,40]]'), { name: 'Neon Launch', notes: [[3, 160], [0, 40]] });
assert.throws(() => parseMelodyLine('MELODY x [[1,20]]'));

const SHARP = [12, 13, 14, 15, 16, 17];
for (const m of PACK) {
  for (const [id, ms] of m.notes) {
    assert.ok(Number.isInteger(id) && id >= 0 && id <= 17 && id !== 11, m.name + ': note id ' + id);  // 11 = controller beep
    assert.ok(Number.isInteger(ms) && ms > 0 && ms % 20 === 0, m.name + ': ' + ms + ' ms');
    if (id) assert.ok(ms <= 2000, m.name + ': note over 2 s');  // package MELODY_MAX_NOTE
  }
  assert.ok(m.notes.length <= 64, m.name);  // package MELODY_MAX_NOTES / COMMAND_MELODY_SET
  const total = m.notes.reduce((a, n) => a + n[1], 0);
  assert.ok(total <= 3000, m.name);  // fits the shortest recording length (3 s) and the Lisp path (4 s)
  // RF Glow boot melody upload (control.js): level, length in 20 ms, at least 2 units
  const sent = m.notes.map(([l, ms]) => [Math.max(0, Math.min(17, l)), Math.max(2, Math.min(100, Math.round(ms / 20)))]);
  sent.forEach(([l, u], i) => { assert.equal(l, m.notes[i][0], m.name); assert.ok(u >= 2, m.name); });  // ids unchanged; the package stops a melody at an entry under 40 ms
}
// what the board copy changes: only 20 ms rests, sent as 40 ms (the app keeps the exact pack)
const bumped = PACK.map(m => [m.name, m.notes.filter(n => n[1] < 40).length]).filter(x => x[1]);
assert.deepEqual(bumped, [['Kickflip Funk', 2], ['Night Drive', 4], ['Pixel Boost', 5]]);
assert.ok(PACK.flatMap(m => m.notes).filter(n => n[1] < 40).every(n => n[0] === 0));  // all of them rests
// melodies with sharps (RF Glow and, since 2026-12-30, the Lisp tone path on stock Refloat play them)
const withSharps = PACK.filter(m => m.notes.some(n => SHARP.includes(n[0]))).map(m => m.name);
assert.deepEqual(withSharps, ['Night Drive', 'Iron Fleet March', 'Sky Squadron', 'Cantina Shuffle', 'Droid Signal']);
assert.equal(PACK_LINES.length, 7);
console.log('melodypack: all tests passed');
