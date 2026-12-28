// SPDX-License-Identifier: GPL-3.0-or-later
// Board names: a name typed in BOARD NAME while connected sticks for that board,
// including "Growler" (the simulator's default name, which used to be ignored).
import assert from 'node:assert/strict';
const store = {};
globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
const { boardName, ownName, setBoardName, shownName } = await import('../src/scan.js');

// connected, nothing set: the Bluetooth name
assert.equal(shownName(true, '', 'Growler', 'VESC BLE UART'), 'VESC BLE UART');
// the user names the board "Growler": it sticks (the bug)
setBoardName('dev1', 'Growler');
assert.equal(ownName('dev1'), 'Growler');
assert.equal(shownName(true, ownName('dev1'), 'Growler', 'VESC BLE UART'), 'Growler');
assert.equal(boardName('dev1', 'VESC BLE UART'), 'Growler');  // and on the next connect
// each board keeps its own; another board is unaffected
assert.equal(ownName('dev2'), '');
assert.equal(shownName(true, ownName('dev2'), 'Growler', 'Atom BLE'), 'Atom BLE');
// a dashboard name set earlier (not the default) still shows for unnamed boards
assert.equal(shownName(true, '', 'Thor 300 XR', 'VESC BLE UART'), 'Thor 300 XR');
// clearing the name: back to Bluetooth's
setBoardName('dev1', '');
assert.equal(ownName('dev1'), '');
// demo / not connected: the dashboard name as before
assert.equal(shownName(false, 'x', 'Growler', 'y'), 'Growler');
console.log('names: all tests passed');
