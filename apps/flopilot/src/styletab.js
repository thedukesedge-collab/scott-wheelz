// SPDX-License-Identifier: GPL-3.0-or-later
// BOARD STYLE (rails, tire, view): in the gear icon (Settings › BOARD STYLE)
// by default, or back in the swipe-up window (Settings › PREFERENCES ›
// SWIPE-UP TABS). See suwtabs.js. Only how the board looks on screen.
import { movableTab } from './suwtabs.js';
export function initStyleTab() {
  movableTab({ key: 'style', label: 'BOARD STYLE', pgId: 'pgStyle', tabIdx: 4, tabId: 'bs',
    pgCss: 'display:block;position:static;padding:4px 0',
    // pills show the current picks (NEW BOARD may have changed them)
    onOpen: pg => {
      const p = window.__simP ? window.__simP() : null; if (!p) return;
      pg.querySelectorAll('#railPills .pill').forEach((x, i) => x.classList.toggle('on', p.rail === i));
      pg.querySelectorAll('#tirePills .pill').forEach((x, i) => x.classList.toggle('on', p.tire === i));
      pg.querySelector('#flipPill')?.classList.toggle('on', !!p.flip);
    } });
}
