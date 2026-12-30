// SPDX-License-Identifier: GPL-3.0-or-later
// MOTOR SETUP (src/motorcheck.js): motor detection values against the typical table.
import assert from 'node:assert/strict';
import { MOTORS, grade, matchMotor, checkMotor, readValues, reportText } from '../src/motorcheck.js';

const hall = [255, 108, 41, 75, 175, 141, 208, 255];
const base = { poles: 30, motorType: 2, sensorMode: 2, hall, iMax: 100, iAbs: 150, ldlq: 0 };
const hc = { ...base, r: 92, l: 210, flux: 27.2, ldlq: 40 };

// table sanity: every range low < high, sensible units
for (const m of MOTORS) for (const k of ['r', 'l', 'flux']) {
  assert.ok(m[k][0] < m[k][1], m.id + ' ' + k);
  assert.ok(m.flux[1] < 50 && m.r[0] > 10 && m.l[0] > 50, m.id + ' units');
}
assert.equal(grade(5, [4, 6], 0.1), 'ok');
assert.equal(grade(6.5, [4, 6], 0.1), 'near');
assert.equal(grade(7, [4, 6], 0.1), 'off');

// a normal Hypercore
let r = checkMotor(hc, 'hc');
assert.equal(r.level, 'ok', JSON.stringify(r.notes)); assert.match(r.verdict, /Normal for a Hypercore/);
assert.ok(r.notes.some(n => /all 6 positions/.test(n.text)));
assert.equal(matchMotor(hc)[0].m.id, 'hc');
// no pick yet -> best guess
assert.equal(checkMotor(hc).motor.id, 'hc');

// the families are told apart

const guess = v => matchMotor({ ...base, ...v })[0].m.id;
assert.equal(guess({ r: 38, l: 125, flux: 24.2 }), 'sfhs');
assert.equal(guess({ r: 52, l: 185, flux: 29.3 }), 'sfht');
assert.equal(guess({ r: 75, l: 180, flux: 30 }), 'sf5ht');
// real overlap: Superflux 5" HT and Hypercore S-Series -> both listed
r = checkMotor({ ...base, r: 75, l: 170, flux: 29.5 });
assert.ok(r.match.some(m => m.id === 'hc2') && r.match.some(m => m.id === 'sf5ht'));
assert.ok(r.notes.some(n => /also fit/.test(n.text)));
assert.equal(guess({ r: 52, l: 118, flux: 28 }), 'sw');   // Sidewinder: HT-like R, low L
assert.equal(guess({ r: 100, l: 210, flux: 37 }), 'cc1');
assert.equal(guess({ r: 65, l: 90, flux: 25.5 }), 'cc3');
assert.equal(guess({ r: 145, l: 320, flux: 28 }), 'baby');

// wrong pick: values fit another motor -> suggest it
r = checkMotor({ ...base, r: 52, l: 185, flux: 29.3 }, 'hc');
assert.equal(r.level, 'off'); assert.ok(r.notes[0].text.includes('Superflux HT'));
// a little off
r = checkMotor({ ...hc, r: 110 }, 'hc'); assert.equal(r.level, 'near');
// flux must be close: 8% off is wrong
r = checkMotor({ ...hc, flux: 32.5 }, 'hc'); assert.equal(r.rows[2].grade, 'off');
// bad detection, fits nothing -> re-run
r = checkMotor({ ...hc, r: 300 }, 'hc'); assert.equal(r.level, 'off'); assert.match(r.notes[0].text, /Re-run motor detection/);

// hall table, poles, FOC, current
r = checkMotor({ ...hc, hall: [255, 108, 255, 75, 175, 141, 208, 255] }, 'hc');
assert.equal(r.level, 'off'); assert.ok(r.notes.some(n => /hall sensor table/.test(n.text)));
r = checkMotor({ ...hc, poles: 28 }, 'hc'); assert.ok(r.notes.some(n => /poles is 28/.test(n.text)));
r = checkMotor({ ...hc, motorType: 0 }, 'hc'); assert.ok(r.notes.some(n => /isn't set to FOC/.test(n.text)));
r = checkMotor({ ...hc, iMax: 150 }, 'hc'); assert.equal(r.level, 'near'); assert.ok(r.notes.some(n => /150 A; 120 A/.test(n.text)));
r = checkMotor({ ...hc, sensorMode: 0 }, 'hc'); assert.ok(r.notes.some(n => /hall sensors/.test(n.text)));
// nothing detected
r = checkMotor({ ...base, r: 0, l: 0, flux: 0 }, 'hc'); assert.match(r.verdict, /No motor detection/);

// mcconf units: ohm / henry / weber -> mOhm / uH / mWb
const raw = { foc_motor_r: 0.0921, foc_motor_l: 0.000211, foc_motor_ld_lq_diff: 0.00004, foc_motor_flux_linkage: 0.02715,
  si_motor_poles: 30, motor_type: 2, foc_sensor_mode: 2, l_current_max: 100, l_abs_current_max: 150 };
hall.forEach((h, i) => (raw['foc_hall_table__' + i] = h));
const v = readValues({ get: n => raw[n] });
assert.ok(Math.abs(v.r - 92.1) < 1e-6 && Math.abs(v.l - 211) < 1e-6 && Math.abs(v.flux - 27.15) < 1e-6 && Math.abs(v.ldlq - 40) < 1e-6);
assert.match(reportText(checkMotor(v, 'hc'), v, 'Growler'), /Resistance: 92\.1 mΩ \(typical 80–105\) OK/);
console.log('motorcheck: all tests passed');
