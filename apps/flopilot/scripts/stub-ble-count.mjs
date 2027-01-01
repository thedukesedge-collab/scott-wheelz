// SPDX-License-Identifier: GPL-3.0-or-later
// test stand-in for the BLE plugin that counts initialize() calls (test-bleinit)
export const calls = { init: 0, fail: 0 };
export const BleClient = { initialize: async () => { calls.init++; if (calls.fail > 0) { calls.fail--; throw new Error('BLE off'); } } };
