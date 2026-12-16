// SPDX-License-Identifier: GPL-3.0-or-later
// JUMP LOG (RF Glow rf263, command 133): reply parsing, the landing numbers, CSV.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { parseJump, summarize, toCsv, JL } from '../src/jumplog.js';

const be16 = v => [(v >> 8) & 255, v & 255];
function reply({ held = 1, seq = 3, airMs = 600, hz = 50, count = 200, off = 0, land = 159, samples = [] }) {
  const b = [1, held, ...be16(seq), ...be16(airMs), hz, ...be16(count), ...be16(off), samples.length, ...be16(land)];
  for (const [p, sp, e, a, g, f] of samples) b.push(...be16(Math.round(p * 10)), ...be16(Math.round(sp * 10)), ...be16(Math.round(e / 4)), ...be16(Math.round(a * 10)), Math.round(g * 50), f);
  return Uint8Array.from(b);
}

// header + negative values survive (s16)
const h = parseJump(reply({ samples: [[-3.2, 0.5, -8000, -85.5, 2.4, 0x13], [12.7, 0, 20000, 4.1, 0.1, 0x1b]] }));
assert.equal(h.ver, 1); assert.equal(h.held, 1); assert.equal(h.seq, 3); assert.equal(h.airMs, 600);
assert.equal(h.hz, 50); assert.equal(h.count, 200); assert.equal(h.n, 2); assert.equal(h.land, 159);
assert.deepEqual(h.s[0], [-3.2, 0.5, -8000, -85.5, 2.4, 0x13]);
assert.deepEqual(h.s[1], [12.7, 0, 20000, 4.1, 0.1, 0x1b]);
// header only, and "log off" (no memory)
assert.equal(parseJump(reply({ held: 0, count: 0 })).n, 0);
assert.equal(parseJump(reply({ held: 0xff })).held, 0xff);

// a jump: takeoff nose up +8, nose pushed down in the air, lands at -3 with a spike, wheel spun up 20 %
const s = [];
for (let i = 0; i < 200; i++) {
  const air = i >= 130 && i < 160;
  const p = i < 130 ? 8 : air ? 8 - (i - 130) * 0.37 : -3 + Math.min(2, (i - 160) * 0.2);
  const e = i < 130 ? 10000 : air ? 10000 + (i - 130) * 70 : 12000;
  const a = i === 160 ? -90 : i === 161 ? -40 : air ? 2 : 12;
  s.push([+p.toFixed(1), 0.5, e, a, air ? 0.1 : 1, 0x13 | (air ? JL.F_AIR : 0)]);
}
const j = { airMs: 600, hz: 50, land: 160, s };
const sm = summarize(j);
assert.equal(sm.a0, 130); assert.equal(sm.a1, 159); assert.equal(sm.land, 160);
assert.ok(Math.abs(sm.takeoff - 8) < 0.01, 'takeoff ' + sm.takeoff);
assert.equal(sm.landing, -3);
assert.equal(sm.wheelPct, 20);
assert.equal(sm.peakA, -90);
assert.ok(sm.lo < 0 && sm.hi === 8);
assert.ok(sm.swing >= 2 - 1e-9);
// no airborne flags (older detector lag): from the air time
const s2 = s.map(x => [x[0], x[1], x[2], x[3], x[4], x[5] & ~JL.F_AIR]);
const sm2 = summarize({ airMs: 600, hz: 50, land: 160, s: s2 });
assert.equal(sm2.a0, 130); assert.equal(sm2.a1, 159);

// CSV: header, one line per sample, time 0 at the landing
const csv = toCsv(j).trim().split('\n');
assert.equal(csv.length, 201);
assert.ok(csv[0].startsWith('t_s,pitch_deg,setpoint_deg,erpm,current_a,g'));
assert.ok(csv[161].startsWith('0.00,-3,'));
assert.ok(csv[131].split(',')[8] === '1');  // airborne

// cross-check with the board's own code (written by tools/jump_log_test when run with JUMP_LOG_DUMP)
const dump = '/tmp/jump_log_reply.bin';
if (existsSync(dump)) {
  const r = parseJump(new Uint8Array(readFileSync(dump)));
  assert.equal(r.ver, 1); assert.equal(r.held, 1); assert.equal(r.seq, 1); assert.equal(r.airMs, 600);
  assert.equal(r.n, 32); assert.equal(r.s[0][2], 8000);  // 8000 ERPM
  console.log('jump log: board reply bytes parsed');
}
console.log('jump log: all tests passed');
