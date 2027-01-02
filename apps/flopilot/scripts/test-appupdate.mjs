// SPDX-License-Identifier: GPL-3.0-or-later
// APP UPDATE (src/appupdate.js): the build number in the GitHub release title
import assert from 'node:assert/strict';
globalThis.window = {};
const { buildOf, available, mine } = await import('../src/appupdate.js');
assert.equal(buildOf({ name: 'FloPilot Android 1.0.123 (test build)' }), 123);
assert.equal(buildOf({ name: 'FloPilot Android (test build)', body: 'FloPilot Android test build 1.0.87 from abc1234' }), 87);
assert.equal(buildOf({ name: 'FloPilot Android (test build)' }), null);
assert.equal(buildOf(null), null);
assert.equal(available(), false);  // store builds / web: no card
window.FP_BUILD = 120;
assert.equal(available(), true); assert.equal(mine(), 120);
console.log('appupdate: all tests passed');
