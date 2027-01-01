// SPDX-License-Identifier: GPL-3.0-or-later
// Bluetooth is set up once per session (src/bleinit.js): a second search must not
// initialize again (that dropped the main board on iPhone when adding a CHOIR board).
import assert from 'node:assert/strict';
import { initBle } from '../src/bleinit.js';
import { calls } from '@capacitor-community/bluetooth-le';

calls.fail = 1;
await assert.rejects(initBle());          // Bluetooth off: fails
await initBle(); await initBle(); await Promise.all([initBle(), initBle()]);
assert.equal(calls.init, 2, 'one failed try, then exactly one more');
console.log('bleinit: all tests passed');
