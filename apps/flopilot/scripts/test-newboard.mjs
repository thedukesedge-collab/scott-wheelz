// SPDX-License-Identifier: GPL-3.0-or-later
// NEW BOARD (src/newboard.js): when motor / battery setup is brought up, and
// which boards count as already set up.
import assert from 'node:assert/strict';
import { needsSetup, seedDone } from '../src/newboard.js';

// a set-up Hypercore board on 18s
const ok = { r: 92, flux: 27.2, poles: 30, cells: 18, cutStart: 54 };
assert.deepEqual(needsSetup(ok), { motor: false, battery: false });
// VESC factory values (15 mOhm, 2.45 mWb, 14 poles, 3 cells, 10 V)
assert.deepEqual(needsSetup({ r: 15, flux: 2.45, poles: 14, cells: 3, cutStart: 10 }), { motor: true, battery: true });
// nothing detected
assert.equal(needsSetup({ ...ok, r: 0, flux: 0 }).motor, true);
// motor done, battery left at default
assert.deepEqual(needsSetup({ ...ok, cells: 3, cutStart: 10 }), { motor: false, battery: true });
// battery cells set but cut-off still factory
assert.equal(needsSetup({ ...ok, cutStart: 10 }).battery, true);
// unknown (couldn't read) -> don't bring anything up
assert.deepEqual(needsSetup(null), { motor: false, battery: false });
// Superflux, BabyCore and Cannon Core values aren't mistaken for factory values
for (const m of [{ r: 38, flux: 24 }, { r: 145, flux: 28 }, { r: 65, flux: 25.5 }]) assert.equal(needsSetup({ ...ok, ...m }).motor, false);

// first run: boards with saved settings or a name count as set up; later runs keep the stored list
assert.deepEqual(seedDone(null, { a: {}, b: {} }, { c: 'Growler' }), { a: 1, b: 1, c: 1 });
assert.deepEqual(seedDone({ x: 1 }, { a: {} }, {}), { x: 1 });
console.log('newboard: all tests passed');
