// SPDX-License-Identifier: GPL-3.0-or-later
// Settings as a menu instead of a row of pill tabs: the gear opens a grouped
// list (BOARD / RIDING / APP) or, if the rider switched to it, a grid of
// tiles. Tapping an item opens that tab's page with a ‹ SETTINGS bar to go
// back. The tabs themselves stay (hidden) and do the work: an item just
// clicks its tab, so every page behaves as before, and code that opens a tab
// directly (watchdog, compat, PACKAGE links) lands on that page.
const VIEW_KEY = 'fpSetView';  // 'list' (default) | 'grid'
const ITEMS = {
  '0': ['BOARD', 'SETUP', 'Package, motor setup, backup', 'M6 26l9-9M15 17a6 6 0 1 0 6-9l-3 3-3-1-1-3 3-3a6 6 0 0 0-2 13z'],
  '4:UPDATES': ['BOARD', 'UPDATES', 'Firmware, light module', 'M16 5v14M10 13l6 6 6-6M7 25h18'],
  'pk': ['BOARD', 'PACKAGE', 'Refloat Glow version', 'M5 10l11-5 11 5v12l-11 5-11-5zM5 10l11 5 11-5M16 15v12'],
  'lk': ['BOARD', 'LOCK SCREEN', 'Widgets, light button', 'M9 15h14v11H9zM11 15v-4a5 5 0 0 1 10 0v4'],
  '2': ['RIDING', 'RIDE', 'Beeper, haptics, pushback', 'M7 8h18M7 16h18M7 24h18M12 5v6M20 13v6M14 21v6'],
  'wd': ['RIDING', 'WATCHDOG', 'Ghosting protection', 'M16 4l10 4v7c0 7-5 11-10 13-5-2-10-6-10-13V8zM11 16l4 4 6-7'],
  'jl': ['RIDING', 'JUMPS', 'Jump log', 'M4 25h24M6 25l10-9 4 3 6-9M22 10h4v4'],
  '1': ['APP', 'PREFERENCES', 'Units, home screen, UI', 'M16 11a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM16 3v4M16 25v4M3 16h4M25 16h4M7 7l3 3M22 22l3 3M25 7l-3 3M7 25l3-3'],
  'dt': ['APP', 'DATA', 'Live graphs', 'M4 24l7-8 5 5 11-12M4 28h24'],
  'bs': ['APP', 'BOARD STYLE', 'Rails, tire, view', 'M3 17h26M8 17a3 3 0 1 0 0 .1M24 17a3 3 0 1 0 0 .1M6 13h20'],
  'ab': ['APP', 'ABOUT', "What's new, app update, license", 'M16 4a12 12 0 1 0 0 24 12 12 0 0 0 0-24zM16 14v8M16 10v.5'],
};
const GROUPS = ['BOARD', 'RIDING', 'APP'];
const COL = { BOARD: '#39ff7a', RIDING: '#2bd9ff', APP: '#b14cff' };
const CSS = `
#modalBox.fpMenu [data-pg]{display:none!important}
#modalBox .tabs.fpHide{display:none!important}
#fpSetMenu .gh{font:700 10px Orbitron,monospace;letter-spacing:2px;color:#9a8cc0;margin:10px 2px 5px}
#fpSetMenu .grp{border:1px solid #2a1650;border-radius:12px;overflow:hidden;background:#0b0718}
#fpSetMenu .it{display:flex;align-items:center;gap:12px;padding:10px 12px;cursor:pointer}
#fpSetMenu .it+.it{border-top:1px solid #2a1650}
#fpSetMenu .it:active{background:#1a0f33}
#fpSetMenu .it svg{width:22px;height:22px;flex:none;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#fpSetMenu .it .tx{flex:1;min-width:0}
#fpSetMenu .it b{display:block;font:700 12px Orbitron,monospace;letter-spacing:1px;color:#fff}
#fpSetMenu .it small{display:block;font-size:11px;color:#9a8cc0;margin-top:1px}
#fpSetMenu .it i{font-style:normal;color:#b14cff;font-size:18px}
#fpSetMenu.grid .grp{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;border:0;background:none}
#fpSetMenu.grid .it{flex-direction:column;text-align:center;gap:6px;padding:12px 8px;border:1.5px solid #2a1650;border-radius:12px;background:#0b0718}
#fpSetMenu.grid .it+.it{border-top:1.5px solid #2a1650}
#fpSetMenu.grid .it svg{width:26px;height:26px}
#fpSetMenu.grid .it i{display:none}
#fpSetMenu .vw{display:flex;justify-content:flex-end;gap:6px;margin-top:-4px}
#fpSetMenu .vw span{font:700 10px Orbitron,monospace;letter-spacing:1px;color:#9a8cc0;border:1.5px solid #2a1650;border-radius:8px;padding:4px 9px;cursor:pointer}
#fpSetMenu .vw span.on{color:#39ff7a;border-color:#39ff7a}
#fpSetMenu .menuWrap{max-height:56vh;overflow:auto}
#fpSetBack{display:flex;align-items:center;gap:10px;margin:2px 0 8px}
#fpSetBack span{font:700 11px Orbitron,monospace;letter-spacing:1px;color:#2bd9ff;border:1.5px solid #2bd9ff;border-radius:10px;padding:5px 10px;cursor:pointer}
#fpSetBack b{font:700 13px Orbitron,monospace;letter-spacing:2px;color:#39ff7a}
`;

const keyOf = t => (ITEMS[t.dataset.tab] ? t.dataset.tab : ITEMS[t.dataset.tab + ':' + t.textContent.trim()] ? t.dataset.tab + ':' + t.textContent.trim() : null);
const shown = t => t.style.display !== 'none' && getComputedStyle(t).display !== 'none';

export function initSettingsMenu() {
  const btn = document.getElementById('btnSettings');
  if (!btn) return;
  if (!document.getElementById('fpSetMenuCss')) { const st = document.createElement('style'); st.id = 'fpSetMenuCss'; st.textContent = CSS; document.head.appendChild(st); }
  const view = () => { try { return localStorage.getItem(VIEW_KEY) === 'grid' ? 'grid' : 'list'; } catch (e) { return 'list'; } };
  let obs = null, api = null;
  // the ☰ menu (drawer.js) opens Settings on one part: only those items, or straight to the page
  let filter = null, pending = null;
  window.RF_SETTINGS_OPEN = (keys, title) => { pending = keys && keys.length ? { keys, title } : null; btn.click(); };  // no keys: all of Settings

  function setup() {
    const box = document.getElementById('modalBox');
    const tabs = box && box.querySelector('.tabs');
    if (api && box && box.querySelector('#fpSetMenu')) { api.open(); return; }
    if (!tabs || !box.querySelector('[data-pg="2"]') || box.querySelector('#fpSetMenu')) return;
    tabs.classList.add('fpHide');
    const h3 = box.querySelector('h3');
    const menu = document.createElement('div'); menu.id = 'fpSetMenu';
    const back = document.createElement('div'); back.id = 'fpSetBack'; back.style.display = 'none';
    back.innerHTML = '<span>‹ SETTINGS</span><b></b>';
    (h3 || tabs).after(menu); menu.after(back);
    const showMenu = () => { box.classList.add('fpMenu'); menu.style.display = ''; back.style.display = 'none'; if (h3) { h3.style.display = ''; h3.textContent = filter && filter.title ? filter.title : 'SETTINGS'; } draw(); };
    const showPage = t => { box.classList.remove('fpMenu'); menu.style.display = 'none'; back.style.display = ''; back.querySelector('b').textContent = t.textContent.trim(); if (h3) h3.style.display = 'none'; };
    back.querySelector('span').onclick = showMenu;
    // any tab click (from the menu or from code that opens a page directly) shows that page
    tabs.addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t) showPage(t); });
    function draw() {
      if (menu.style.display === 'none') return;
      const list = [...tabs.querySelectorAll('[data-tab]')].filter(shown).filter(t => !filter || filter.keys.includes(keyOf(t)));
      const by = { BOARD: [], RIDING: [], APP: [] };
      for (const t of list) {
        const k = keyOf(t), it = k ? ITEMS[k] : ['APP', t.textContent.trim(), '', 'M8 16h16M16 8v16'];
        by[it[0]].push([t, it, k ? Object.keys(ITEMS).indexOf(k) : 99]);
      }
      GROUPS.forEach(g => by[g].sort((a, b) => a[2] - b[2]));  // the same order every time
      const v = view();
      menu.className = v === 'grid' ? 'grid' : '';
      menu.innerHTML = '<div class="vw"><span data-v="list" class="' + (v === 'list' ? 'on' : '') + '">☰ LIST</span><span data-v="grid" class="' + (v === 'grid' ? 'on' : '') + '">▦ GRID</span></div><div class="menuWrap">'
        + GROUPS.filter(g => by[g].length).map(g => '<div class="gh">' + g + '</div><div class="grp">'
          + by[g].map(([t, it], i) => '<div class="it" role="button" tabindex="0" data-i="' + g + i + '"><svg viewBox="0 0 32 32" style="stroke:' + COL[g] + '"><path d="' + it[3] + '"/></svg><div class="tx"><b>' + it[1] + '</b>' + (it[2] ? '<small>' + it[2] + '</small>' : '') + '</div><i>›</i></div>').join('')
          + '</div>').join('') + '</div>';
      GROUPS.forEach(g => by[g].forEach(([t], i) => {
        const el = menu.querySelector('[data-i="' + g + i + '"]');
        el.onclick = () => t.click();
        el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); t.click(); } };
      }));
      menu.querySelectorAll('[data-v]').forEach(s => s.onclick = () => { try { localStorage.setItem(VIEW_KEY, s.dataset.v); } catch (e) {} draw(); });
    }
    // tabs added a little later (PACKAGE, WATCHDOG, JUMPS, ABOUT...) show up in the menu as they arrive
    if (obs) obs.disconnect();
    obs = new MutationObserver(() => draw());
    obs.observe(tabs, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
    // one item: straight to its page (‹ SETTINGS still goes to the list of that part)
    const open = () => {
      showMenu();
      if (filter && filter.keys.length === 1) {
        const k = filter.keys[0];
        const go = (n) => { const t = [...tabs.querySelectorAll('[data-tab]')].find(x => keyOf(x) === k); if (t) t.click(); else if (n > 0) setTimeout(() => go(n - 1), 100); };  // some tabs arrive a moment later
        go(10);
      }
    };
    api = { open };
    open();
  }
  btn.addEventListener('click', () => { filter = pending; pending = null; setTimeout(setup, 0); });
}
