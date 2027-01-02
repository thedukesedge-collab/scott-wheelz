// SPDX-License-Identifier: GPL-3.0-or-later
// Stand-in for @capacitor-community/bluetooth-le in node tests (no Bluetooth there).
export const BleClient = { initialize: async () => {}, requestLEScan: async () => {}, stopLEScan: async () => {}, connect: async () => {}, disconnect: async () => {}, startNotifications: async () => {}, stopNotifications: async () => {}, write: async () => {}, writeWithoutResponse: async () => {}, getConnectedDevices: async () => [], getDevices: async () => [] };
export const numbersToDataView = a => new DataView(Uint8Array.from(a).buffer);
export const dataViewToNumbers = d => Array.from(new Uint8Array(d.buffer));
