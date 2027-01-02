// SPDX-License-Identifier: GPL-3.0-or-later
// CHOIR LIGHTS (src/lightshow.js) on simulated boards: only the idle status bar changes, a
// change at least every 1.2 s (so RF Glow / the SLCM never save a song look), and the
// rider's own settings go back at the end.
import assert from 'node:assert/strict';
globalThis.window = {};
const { makeLightShow, showPacket, canShow, hueFor } = await import('../src/lightshow.js');
const { vpSettings } = await import('../src/lights.js');
const { Rf } = await import('../src/vesc.js');
const { noteAt } = await import('../src/songs.js');

const P = { ledCfg: true, ledHead: true, ledBar: true, ledHeadPct: 80, ledIdlePct: 50, ledRidePct: 70, ledAnimIdle: 13, ledAnimRide: 0, ledColor: 200,
  slcmStyle: [4, 25, 10, 4, 25, 10, 4, 25, 10, 4, 25, 10, 4, 25, 10], slcmAdv: true };
const mine = vpSettings(P), look = showPacket(P, 130);
const diff = [...mine].map((x, i) => (x !== look[i] ? i + 2 : null)).filter(x => x !== null);  // packet byte numbers (as in lights.js)
assert.ok(diff.every(i => [6, 8, 11, 12, 34, 40].includes(i)) && diff.includes(6) && diff.includes(34), 'only idle / dozing animation, color and those rows\' speed: ' + diff);
assert.equal(look[6 - 2], 7);  // PULSE OUT
assert.equal(look[34 - 2], 0);  // idle row: its own colors off
const board = (lcm = 'VPBL-r44-abc') => ({ pkg: { name: 'Refloat Glow' }, lcmName: lcm, sent: [], app(a) { this.sent.push(a); } });
assert.ok(canShow(board(), P));
assert.ok(!canShow(board('LCM 1.0'), P), 'not an SLCM');
assert.ok(!canShow(board(), { ...P, ledCfg: false }), 'lights never set up in LEDS');
assert.ok(!canShow({ ...board(), pkg: { name: 'Refloat' } }, P), 'stock Refloat');

// a part: notes every 200 ms for 4 s, then a 3 s held note
const notes = [...Array(20)].map((_, i) => [1 + (i % 10), 200]).concat([[5, 3000]]);
const b1 = board(), b2 = board('LCM 1.0');
const show = makeLightShow([{ id: 'a', board: b1, part: 0, notes, P }, { id: 'b', board: b2, part: 1, notes, P }], noteAt);
assert.equal(show.count, 1);
assert.ok(window.RF_LIGHTSHOW.has('a') && !window.RF_LIGHTSHOW.has('b'));
let now = 1000;
for (let t = 0; t <= 7000; t += 20) { show.step(t, now + t); }
const times = b1.sent.map((_, i) => i);  // count
assert.ok(b1.sent.length >= 7000 / 1200, 'kept changing: ' + b1.sent.length);
assert.equal(b2.sent.length, 0, 'other board untouched');
// gaps: never over 1.2 s (+ a step), never two within 350 ms from notes
const at = []; { let t0 = 0; for (let t = 0; t <= 7000; t += 20) {} }
// replay with timestamps
const b3 = board(); const s3 = makeLightShow([{ id: 'c', board: b3, part: 2, notes, P }], noteAt);
const stamps = []; const orig = b3.app.bind(b3); b3.app = a => { stamps.push(cur); orig(a); };
let cur = 0;
for (let t = 0; t <= 7000; t += 20) { cur = t; s3.step(t, 5000 + t); }
for (let i = 1; i < stamps.length; i++) {
  const g = stamps[i] - stamps[i - 1];
  assert.ok(g <= 1220, 'a change at least every 1.2 s (got ' + g + ' ms)');
  assert.ok(g >= 340, 'not faster than ~3 a second (got ' + g + ' ms)');
}
// every packet differs from the one before (a repeat wouldn't count as a change)
for (let i = 1; i < b3.sent.length; i++) assert.notDeepEqual(b3.sent[i], b3.sent[i - 1]);
assert.ok(b3.sent.every(a => a[0] === Rf.lcmVpSettings));
// end: the rider's own settings back
s3.stop();
assert.deepEqual(b3.sent[b3.sent.length - 1].slice(1), [...vpSettings(P)]);
assert.ok(hueFor(0, 0) === 130 && hueFor(1, 0) === 280 && hueFor(2, 0) === 185);
console.log('lightshow: all tests passed');
