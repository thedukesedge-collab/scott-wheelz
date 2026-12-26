// SPDX-License-Identifier: GPL-3.0-or-later
// WON'T TURN OFF? (src/lcmdiag.js): the package's light module diag reply
// (bytes made by the package's own lcm_diag.c) and the verdicts.
import assert from 'node:assert/strict';
import { parseDiag, diagnose, diagnoseBasic, lcmFirmware, reportText } from '../src/lcmdiag.js';

// real reply from src/lcm_diag.c: SLCM polling every 100 ms, last one 50 ms ago
const real = Uint8Array.from([1,0,0,0,50,0,0,0,40,0,39,0,100,0,100,0,100,0,13,86,80,66,76,45,114,52,49,45,49,97,50,98]);
const d = parseDiag(real);
assert.equal(d.age, 50); assert.equal(d.polls, 40); assert.equal(d.n, 39);
assert.equal(d.min, 100); assert.equal(d.avg, 100); assert.equal(d.max, 100);
assert.deepEqual(d.extra, []); assert.equal(d.name, 'VPBL-r41-1a2b');
assert.equal(lcmFirmware(d.name), 'SLCM r41 (with bootloader)');
assert.match(lcmFirmware(''), /stock/);
assert.equal(parseDiag(Uint8Array.from([2, 0, 0])), null);

const idle = { running: false, erpm: 0, current: 0, adc1: 0, adc2: 0, footOn: false };
const first = { ...d, polls: 0 };
// the user's case: light module alive, controller idle -> the button isn't getting through
let r = diagnose(first, d, idle, 0);
assert.match(r.verdict, /alive, the button isn't getting through/); assert.equal(r.level, 'warn');
// cold clock drift against the saved normal
r = diagnose(first, { ...d, avg: 106 }, idle, 100);
assert.ok(r.why.some(w => /6\.0% slower.*clock is drifting/.test(w)));
r = diagnose(first, { ...d, avg: 101 }, idle, 100);
assert.ok(!r.why.some(w => /drifting/.test(w)));  // 1%: normal spread
// hiccup
r = diagnose(first, { ...d, max: 900 }, idle, 0);
assert.ok(r.why.some(w => /hiccup.*900 ms/.test(w)));
// stopped talking -> frozen light module
r = diagnose(first, { ...d, age: 5300 }, idle, 0);
assert.equal(r.level, 'bad'); assert.match(r.verdict, /stopped talking/); assert.ok(r.why[0].includes('5.3 s'));
// never polled
r = diagnose(null, { ...d, age: null, polls: 0 }, idle, 0);
assert.match(r.verdict, /No light module/);
// board being ridden / footpad pressed
r = diagnose(first, d, { ...idle, erpm: 900 }, 0); assert.match(r.verdict, /ridden/);
r = diagnose(first, d, { ...idle, footOn: true }, 0); assert.ok(r.why[0].includes('footpad pressed'));
// old package: no reply
r = diagnose(null, null, idle, 0); assert.equal(r.level, 'old'); assert.match(r.why[0], /rf264/);
// a future SLCM reporting its state after the name
r = diagnose(first, { ...d, extra: [3, 1] }, idle, 0);
assert.ok(r.why.some(w => w.endsWith('03 01')));
// report text
const txt = reportText({ at: 0, first, last: d, board: idle, normal: 100, boardName: 'GROWLER', pkg: 'Refloat Glow 1.2.3-rf264', res: diagnose(first, d, idle, 100) });
assert.match(txt, /GROWLER/); assert.match(txt, /SLCM r41/); assert.match(txt, /gap min\/avg\/max 100\/100\/100 ms/);
// 1.3 line (no command 134): the update STATUS polling flag only
assert.match(diagnoseBasic(true, idle, 'VP-r41-x').verdict, /alive, the button/);
assert.match(diagnoseBasic(false, idle, '').verdict, /stopped talking/);
assert.match(diagnoseBasic(true, { ...idle, running: true }, '').verdict, /ridden/);
assert.equal(diagnoseBasic(null, idle, '').level, 'old');
console.log('lcmdiag: all tests passed');
