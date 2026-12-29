// SPDX-License-Identifier: GPL-3.0-or-later
// Tune Archive safety (src/tunecheck.js) and RIDE MODES ranges (src/ridemodes/rm.js),
// checked against tunes from the Float package archive (values as published there).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planTune, checkTune, fixes, fixStance, isSafety, defaultsFor } from '../src/tunecheck.js';
import layout from '../src/refloat-layout.json';

const isTune = k => !k.startsWith('leds.') && !['tiltback_duty', 'tiltback_hv_angle', 'tiltback_lv_angle'].includes(k);
const boardVals = { ...defaultsFor('1.2'), kp: 26, atr_amps_accel_ratio: 9, atr_amps_decel_ratio: 8 };
const board = { get: k => boardVals[k], has: k => k in boardVals || k === 'tiltback_duty' };

// archive tunes (subset of their settings)
const bowl = { kp: 30, kp2: 0.3, tiltback_constant: 4.5, tiltback_constant_erpm: 500, tiltback_variable: 1.5, tiltback_variable_max: -4.5, noseangling_speed: 0, atr_strength_down: 0, braketilt_strength: 10, atr_amps_accel_ratio: 12, atr_amps_decel_ratio: 12 };
const atom = { kp: 18, fault_pitch: 80, fault_roll: 80, fault_delay_switch_full: 250, startup_pushstart_enabled: true, brake_current: 6, tiltback_duty: 0.8 };
const joke = { kp: 2, kp2: 0.2 };
const highlife = { kp: 28, turntilt_strength: 5, turntilt_speed: 0, brkbooster_current: 20 };
const road = { kp: 33, booster_current: 40, atr_amps_accel_ratio: 28, atr_amps_decel_ratio: 22 };

// motor calibration kept by default, offered when different
let p = planTune(road, board, isTune, { line: '1.2' });
assert.equal(p.vals.atr_amps_accel_ratio, undefined); assert.equal(p.vals.kp, 33);
assert.deepEqual(p.motor.map(m => [m.from, m.to]), [[9, 28], [8, 22]]);
p = planTune(road, board, isTune, { line: '1.2', useMotor: true });
assert.equal(p.vals.atr_amps_accel_ratio, 28);
// safety settings: listed, kept unless chosen; pushback never (not a tune setting)
p = planTune(atom, board, isTune, { line: '1.2' });
assert.ok(isSafety('fault_pitch') && isSafety('startup_pushstart_enabled') && isSafety('brake_current') && !isSafety('kp'));
assert.equal(p.vals.fault_pitch, undefined); assert.equal(p.vals.kp, 18); assert.equal(p.vals.tiltback_duty, undefined);
assert.ok(p.safety.some(s => s.k === 'fault_pitch' && s.from === 60 && s.to === 80 && /pitch/.test(s.word)));
p = planTune(atom, board, isTune, { line: '1.2', useSafety: true });
assert.equal(p.vals.fault_pitch, 80); assert.equal(p.vals.brake_current, 6);
// start from stock: blanks go back to Refloat defaults (not motor / safety)
boardVals.turntilt_strength = 7; boardVals.booster_current = 15;
p = planTune(joke, board, isTune, { line: '1.2', clean: true, keys: ['kp', 'kp2', 'turntilt_strength', 'booster_current', 'atr_amps_accel_ratio', 'fault_pitch'] });
assert.equal(p.vals.turntilt_strength, 0); assert.equal(p.vals.booster_current, 0); assert.equal(p.vals.kp, 2);
assert.equal(p.vals.atr_amps_accel_ratio, undefined); assert.equal(p.vals.fault_pitch, undefined);
p = planTune(joke, board, isTune, { line: '1.2', clean: false, keys: ['turntilt_strength'] });
assert.equal(p.vals.turntilt_strength, undefined);
// checks: Bowl's dead stance, Highlife's dead turn tilt, the joke tune, big boosters
let w = checkTune(k => bowl[k] ?? boardVals[k]);
assert.ok(w.some(x => x.k === 'noseangling_speed'));
assert.deepEqual(fixes(w, '1.2'), { noseangling_speed: 5 });
w = checkTune(k => highlife[k] ?? boardVals[k]);
assert.ok(w.some(x => x.k === 'turntilt_speed'));
assert.ok(checkTune(k => joke[k] ?? boardVals[k]).some(x => x.k === 'kp'));
assert.ok(checkTune(k => road[k] ?? boardVals[k]).some(x => x.k === 'booster_current'));
assert.deepEqual(checkTune(k => boardVals[k]).filter(x => x.k !== 'booster_current'), []);  // stock board: nothing dead
// RIDE MODES stance fix
assert.deepEqual(fixStance({ tiltback_constant: 1.2 }, () => 0, '1.2'), { tiltback_constant: 1.2, noseangling_speed: 5 });
assert.deepEqual(fixStance({ tiltback_constant: 1.2 }, () => 3, '1.2'), { tiltback_constant: 1.2 });
assert.deepEqual(fixStance({ tiltback_constant: 0 }, () => 0, '1.2'), { tiltback_constant: 0 });

// RIDE MODES ranges: every board's center inside the limits, every end inside Refloat's
// own range, and the archive's common values reachable
const src = readFileSync(new URL('../src/ridemodes/rm.js', 'file://' + process.cwd() + '/scripts/'), 'utf8');
const S = (0, eval)(src.match(/const S = (\[[\s\S]*?\n\]);/)[1]);
const BASES = (0, eval)('(' + src.match(/const BASES = (\{[\s\S]*?\n\});/)[1] + ')');
const lim = Object.fromEntries(layout.fields.map(f => [f.n, f]));
for (const [bn, b] of Object.entries(BASES)) {
  for (const s of S) for (const [n, step, lo, hi] of s[5]) {
    assert.ok(b[n] >= lo && b[n] <= hi, bn + ' ' + n + ' center inside limits');
    assert.ok(lo >= lim[n].min && hi <= lim[n].max, n + ' limits inside Refloat ' + lim[n].min + '..' + lim[n].max);
  }
}
const reach = (n, x) => { const s = S.find(q => q[5].some(p => p[0] === n)), p = s[5].find(q => q[0] === n);
  return Object.values(BASES).some(b => Math.abs(b[n] - x) <= 15 * p[1] + 1e-9 && x >= p[2] && x <= p[3]); };
for (const [n, x] of [['kp', 10], ['kp', 33], ['kp2', 0.3], ['kp2', 1.3], ['atr_strength_up', 1.9], ['atr_strength_down', 0], ['turntilt_strength', -3], ['torquetilt_strength', 0.25], ['braketilt_strength', 10], ['tiltback_constant', 4.5]]) {
  assert.ok(reach(n, x), n + ' ' + x + ' reachable from some board default');
}
console.log('tunecheck: all tests passed');
