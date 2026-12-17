// SPDX-License-Identifier: GPL-3.0-or-later
// Battery pick (RF Glow rf204) and per-board profiles (profile.js)
import assert from 'node:assert';
import { pickCode, fromPick } from '../src/control.js';
import { initProfiles } from '../src/profile.js';

// same value as the package's host test (tools/lcm_vp_test: 0x864D)
const p = { batCell: 'P42A', batPar: 2, batStyle: 0, batResAuto: true, batSize: '21700' };
assert.equal(pickCode(p), 0x8000 | (3 << 9) | (2 << 5) | (1 << 3) | 4 | 1);
const q = {};
assert.ok(fromPick(q, { pick: pickCode({ batCell: 'RS50', batPar: 3, batStyle: -1, batResAuto: false, batSize: '21700' }), res: 40 }));
assert.deepEqual([q.batCell, q.batPar, q.batStyle, q.batResAuto, q.batRes, q.batSize], ['RS50', 3, -1, false, 40, '21700']);
assert.ok(!fromPick(q, { pick: 0 }) && !fromPick(q, { pick: null }));
const pts = [170, 160, 150, 140, 130, 120, 110, 100, 90, 80, 50];
const m = {}; assert.ok(fromPick(m, { pick: 0x8000 | (63 << 9) | (1 << 5) | (1 << 3) | 4, points: pts }));
assert.equal(m.batCell, 'MY CELL'); assert.deepEqual(m.batCustom.points, pts); assert.equal(m.batSize, '18650');

// profiles: two boards keep their own values; a new board doesn't get pushes
const store = {};
globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
const timers = []; globalThis.setInterval = f => timers.push(f);
const P = { ledCfg: true, ledColor: 120, hBeep: 5, batPar: 2, peakSpeed: 30, tab: 1, rail: 2, tire: 0 };
globalThis.window = { __simP: () => P };
const link = { live: true, deviceId: 'A' };
initProfiles(link);
const tick = () => timers.forEach(f => f());
tick();
assert.equal(window.RF_PROFILE_ID, 'A'); assert.equal(window.RF_HORN_HOLD, false);  // first board keeps the app's values
assert.equal(P.ledColor, 120);
link.deviceId = 'B'; tick();
assert.equal(window.RF_PROFILE_ID, 'B'); assert.equal(window.RF_HORN_HOLD, true);
assert.equal(P.ledCfg, false); assert.equal(P.peakSpeed, 0);
P.ledColor = 300; P.batPar = 3; P.ledCfg = true; P.rail = 3; P.tire = 1; tick();
link.deviceId = 'A'; tick();
assert.equal(P.ledColor, 120); assert.equal(P.batPar, 2); assert.equal(P.peakSpeed, 30); assert.equal(window.RF_HORN_HOLD, false);
assert.equal(P.rail, 2); assert.equal(P.tire, 0);  // its own rails and tire
link.deviceId = 'B'; tick();
assert.equal(P.ledColor, 300); assert.equal(P.batPar, 3); assert.equal(P.ledCfg, true);
assert.equal(P.rail, 3); assert.equal(P.tire, 1);
assert.equal(P.tab, 1);  // not per board
// DEMO between two connections of the same board: the demo's peaks never reach its profile
link.deviceId = 'A'; tick();
P.peakDuty = 0.62; tick();
assert.equal(P.peakSpeed, 30);
link.live = false; tick();
assert.equal(window.RF_PROFILE_ID, null);
P.peakSpeed = 80.5; P.peakDuty = 1; tick();  // a DEMO ride
link.live = true; tick();
assert.equal(window.RF_PROFILE_ID, 'A');
assert.equal(P.peakSpeed, 30); assert.equal(P.peakDuty, 0.62);
tick(); link.live = false; tick(); link.live = true; tick();
assert.equal(P.peakSpeed, 30);
console.log('profile tests passed');
