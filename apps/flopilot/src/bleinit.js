// SPDX-License-Identifier: GPL-3.0-or-later
// Part of FloPilot (Refloat Glow), 2026. See CHANGELOG.md.
// Bluetooth is set up once per app session. Every search used to call
// BleClient.initialize() again, and adding a CHOIR board (a search while the
// main board was connected) dropped the main board on iPhone (user,
// 2027-01-01). Everyone now shares the first call; a failed one is tried
// again next time.
import { BleClient } from '@capacitor-community/bluetooth-le';

let ready = null;
export function initBle() {
  if (!ready) ready = BleClient.initialize().catch(e => { ready = null; throw e; });
  return ready;
}
