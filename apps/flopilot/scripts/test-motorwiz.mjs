// SPDX-License-Identifier: GPL-3.0-or-later
// Motor setup wizard: presets, clamps, packets, plan (bundled: src/motorwiz.js)
import { CONTROLLERS, MOTOR_PRESETS, PACKS, CELLS, guessController, motorLimits, batteryLimits, kpki, detectPkt, disablePkt, dutyPkt, currentPkt, dirDuty, detectError, plan, afterDetect, beforeDetect, sameVals, DIR_DUTY, DIR_MS } from '../src/motorwiz.js';
let n = 0;
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } n++; };
const be = (a, i) => ((a[i] << 24) | (a[i + 1] << 16) | (a[i + 2] << 8) | a[i + 3]);

ok(guessController('Floatwheel XRV') === 'xrv', 'xrv');
ok(guessController('THOR400') === 'thor400' && guessController('Thor 301') === 'thor301' && guessController('Thor300') === 'thor300', 'thor');
ok(guessController('ADV2') === 'adv2' && guessController('Floatwheel ADV') === 'adv', 'adv');
ok(guessController('LittleFOCer_v3_1') === 'lf3', 'lf3');
ok(guessController('60_MK6') === 'other', 'other');
for (const c of CONTROLLERS) ok(c.maxA <= c.absA / 1.4 && c.battA <= c.absA && c.maxS >= 15, 'controller caps ' + c.id);

// motor: preset, capped by controller, abs 1.5x clamped
let m = motorLimits('hc', 'xrv');
ok(m.iMax === 120 && m.iMin === -120 && m.abs === 180, 'hypercore 120/-120/180');
m = motorLimits('cc3', 'xrv'); ok(m.iMax === 120 && m.capped && m.abs <= 180, 'capped by XRV');
m = motorLimits('hc', 'atom', 500); ok(m.iMax === 95 && m.abs <= 150, 'want clamped to Atom');
m = motorLimits('hc', 'xrv', 5); ok(m.iMax === 20, 'floor 20 A');
for (const p of MOTOR_PRESETS) for (const c of CONTROLLERS) { const x = motorLimits(p.id, c.id); ok(x.iMax <= c.maxA && x.abs <= c.absA && x.abs > x.iMax, 'clamp ' + p.id + '/' + c.id); }

// battery
let b = batteryLimits(PACKS[0], 'pintv');
ok(b.iIn === 30 && b.s === 15 && b.ah === 2.8 && b.cutStart === 40.5 && b.cutEnd === 37.5, 'pint pack');
b = batteryLimits(PACKS[1], 'xrv'); ok(b.iIn === 40 && b.ah === 6, 'xr pack 40 A 6 Ah');
b = batteryLimits({ s: 18, p: 2, cell: 'p28a' }, 'xrv'); ok(b.iIn === 60 && b.full === 75.6, '18s2p P28A 60 A');
b = batteryLimits({ s: 20, p: 4, cell: 'p50b' }, 'xrv'); ok(b.iIn === 80 && b.capped, 'capped by controller battery amps');
b = batteryLimits({ s: 30, p: 2, cell: 'p42a' }, 'thor300'); ok(b.tooMany, '30S too many for Thor 300');
b = batteryLimits({ s: 99, p: 0, cell: 'x' }, 'other'); ok(b.s === 32 && b.p === 1 && b.cell === CELLS[0], 'clamps');

// KP / KI: the numbers from VESC's own formula (190 uH, 100 mOhm, 1000 us -> 0.19, 100)
const g = kpki(190e-6, 0.1, 1000); ok(Math.abs(g.kp - 0.19) < 1e-6 && Math.abs(g.ki - 100) < 1e-6, 'kp/ki');

// packets (VESC Tool's layouts)
const bl = batteryLimits({ s: 18, p: 2, cell: 'p28a' }, 'xrv');
const d = detectPkt(bl);
ok(d[0] === 58 && d[1] === 0 && d.length === 22, 'detect layout');
ok(be(d, 2) === 150000 && be(d, 6) === -60000 && be(d, 10) === 60000 && be(d, 14) === 300000 && be(d, 18) === 2000000, 'detect values');
const ds = disablePkt(180000); ok(ds[0] === 63 && ds[1] === 0 && be(ds, 2) === 180000, 'disable output');
ok(disablePkt(0).slice(2).every(x => x === 0), 'enable output');
const du = dutyPkt(-0.1); ok(du[0] === 5 && be(du, 1) === -10000, 'duty -10 %');
ok(currentPkt(0).join() === '6,0,0,0,0', 'current 0');
ok(dirDuty(0, DIR_MS, DIR_DUTY) === 0 && Math.abs(dirDuty(500, DIR_MS, DIR_DUTY) - 0.05) < 1e-9 && dirDuty(1500, DIR_MS, DIR_DUTY) === 0.1, 'ramp');
ok(Math.abs(dirDuty(1900, DIR_MS, -DIR_DUTY)) <= 0.1 + 1e-12, 'ramp never past the duty');

// results
ok(detectError(0) === '' && detectError(3) === '', 'ok codes');
ok(/fault is active/.test(detectError(-1)) && /Flux/.test(detectError(-10)) && /under voltage/.test(detectError(-98)) && /code -7/.test(detectError(-7)), 'errors');

// plan: only real changes, optional steps off by default
const st = { ctrl: 'xrv', motor: 'hc', iMax: 0, poles: 30, tire: 0.292, pack: { s: 18, p: 2, cell: 'p28a' }, iIn: 0, tune: {} };
const board = { l_current_max: 40, l_current_min: -40, l_abs_current_max: 60, l_in_current_max: 60, l_in_current_min: -60, l_battery_cut_start: 48.6, l_battery_cut_end: 45, si_battery_cells: 18, si_battery_ah: 5.6, si_motor_poles: 30, si_wheel_diameter: 0.292, foc_observer_gain: 1.44, foc_fw_current_max: 35 };
let rows = plan(st, k => board[k]);
ok(rows.map(r => r.k).join() === 'l_current_max,l_current_min,l_abs_current_max', 'plan: only the currents change ' + rows.map(r => r.k));
st.tune = { obsHalf: true, fwOff: true };
rows = plan(st, k => board[k]);
ok(rows.find(r => r.k === 'foc_observer_gain').val === 0.72 && rows.find(r => r.k === 'foc_fw_current_max').val === 0, 'tune options');
ok(plan(st, () => undefined).length >= 11, 'demo: everything listed');
ok(afterDetect(st).l_current_max === 120 && beforeDetect(st).l_battery_cut_start === 48.6, 'before / after detection');
const fake = { get: k => ({ l_current_max: 120.004, l_current_min: -120, l_abs_current_max: 180 })[k] };
ok(sameVals(fake, afterDetect(st)) && !sameVals({ get: () => 40 }, afterDetect(st)), 'read-back compare');
console.log('motorwiz: all tests passed (' + n + ')');
