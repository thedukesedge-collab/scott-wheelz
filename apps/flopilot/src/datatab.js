// SPDX-License-Identifier: GPL-3.0-or-later
// DATA: in the gear icon (Settings › DATA) by default, or back in the
// swipe-up window (Settings › PREFERENCES › SWIPE-UP TABS). See suwtabs.js.
import { movableTab } from './suwtabs.js';
export function initDataTab() {
  movableTab({ key: 'data', label: 'DATA', pgId: 'pgData', tabIdx: 3, tabId: 'dt',
    pageCss: 'height:52vh', pgCss: 'position:absolute;inset:0;display:block;overflow-y:auto' });
}
