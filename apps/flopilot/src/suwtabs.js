// SPDX-License-Identifier: GPL-3.0-or-later
// Tabs that can live in the gear icon (Settings) or in the swipe-up window:
// DATA and BOARD STYLE. Default: Settings. The rider picks in Settings ›
// PREFERENCES › SWIPE-UP TABS (lit = in the swipe-up window); applies at once.
// In Settings mode the simulator's page is moved into the settings window
// while it's open and put back after (a placeholder keeps the swipe-up pages
// in order); its own drawing code keeps working because the element is the same.
const KEY = 'fpSuwTabs';
const TABS = [];
export const loadPins = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
const savePins = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} };
const P = () => (window.__simP ? window.__simP() : null);

// spec: { key, label, pgId, tabIdx, tabId, pageCss, pgCss, onOpen }
export function movableTab(spec) {
  const pg = document.getElementById(spec.pgId);
  const tab = document.querySelector('.tab[data-i="' + spec.tabIdx + '"]');
  if (!pg || !tab) return;
  const holder = document.createElement('div');
  holder.className = 'page';  // keeps setTab's page numbering
  let moved = false;
  const back = () => {
    if (!moved) return;
    moved = false;
    holder.replaceWith(pg);
    pg.classList.add('page');
    pg.classList.remove('on');
    pg.style.cssText = '';
  };
  const inSuw = () => !!loadPins()[spec.key];
  const modal = document.getElementById('modal');
  if (modal) new MutationObserver(() => { if (!modal.classList.contains('on')) back(); }).observe(modal, { attributes: true, attributeFilter: ['class'] });

  function apply() {
    if (inSuw()) { tab.style.display = ''; return; }
    tab.style.display = 'none';
    const p = P();
    if (p && p.tab === spec.tabIdx) tab.parentElement.querySelector('.tab[data-i="0"]').click();
  }
  function removeFromSettings(box) {
    back();
    box.querySelector('[data-tab="' + spec.tabId + '"]')?.remove();
    box.querySelector('[data-pg="' + spec.tabId + '"]')?.remove();
  }
  function addTab() {
    const box = document.getElementById('modalBox');
    const tabs = box && box.querySelector('.tabs');
    if (!tabs || !box.querySelector('[data-pg="2"]') || box.querySelector('[data-tab="' + spec.tabId + '"]') || inSuw()) return;
    const t = document.createElement('div');
    t.className = 'pill'; t.dataset.tab = spec.tabId; t.textContent = spec.label;
    // Settings order: ... DATA, BOARD STYLE, ABOUT
    const order = TABS.map(x => x.tabId), mine = order.indexOf(spec.tabId);
    const prev = order.slice(0, mine).reverse().map(id => tabs.querySelector('[data-tab="' + id + '"]')).find(Boolean);
    const next = order.slice(mine + 1).map(id => tabs.querySelector('[data-tab="' + id + '"]')).find(Boolean) || tabs.querySelector('[data-tab="ab"]');
    if (prev) prev.after(t); else if (next) next.before(t); else tabs.appendChild(t);
    const page = document.createElement('div');
    page.dataset.pg = spec.tabId;
    page.style.cssText = 'display:none;position:relative;' + (spec.pageCss || '');
    box.querySelector('[data-pg="2"]').after(page);
    t.onclick = () => {
      box.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === t));
      box.querySelectorAll('[data-pg]').forEach(g => (g.style.display = g === page ? '' : 'none'));
      if (!moved) {
        moved = true;
        pg.replaceWith(holder);
        pg.classList.remove('page');
        pg.classList.add('on');  // the simulator draws some pages only while "on"
        pg.style.cssText = spec.pgCss || '';
        page.appendChild(pg);
      }
      if (spec.onOpen) spec.onOpen(pg);
    };
    tabs.querySelectorAll('[data-tab]').forEach(x => x !== t && x.addEventListener('click', () => { page.style.display = 'none'; t.classList.remove('on'); }));
  }
  TABS.push({ ...spec, apply, addTab, removeFromSettings });
  apply();
  const btn = document.getElementById('btnSettings');
  if (btn) btn.addEventListener('click', () => setTimeout(addTab, 5));
}

// Settings › PREFERENCES: the SWIPE-UP TABS card, after the UI card (HOME LAYOUT)
export function initSuwPrefs() {
  const btn = document.getElementById('btnSettings');
  if (!btn) return;
  btn.addEventListener('click', () => setTimeout(() => {
    const box = document.getElementById('modalBox');
    const ui = box && box.querySelector('#layGo')?.closest('.card');
    if (!ui || box.querySelector('#suwCard')) return;
    const card = document.createElement('div');
    card.className = 'card'; card.id = 'suwCard';
    const draw = () => {
      const pins = loadPins();
      card.innerHTML = '<b>SWIPE-UP TABS</b><div class="pills">' + TABS.map(x => '<div class="pill' + (pins[x.key] ? ' on' : '') + '" data-suw="' + x.key + '">' + x.label + '</div>').join('')
        + '</div><p>Lit = in the swipe-up window. Off = in the ☰ menu › PREFERENCES.</p>';
      card.querySelectorAll('[data-suw]').forEach(el => (el.onclick = () => {
        const o = loadPins(), k = el.dataset.suw, x = TABS.find(t => t.key === k);
        o[k] = !o[k]; savePins(o);
        if (o[k]) x.removeFromSettings(box); else x.addTab();
        x.apply(); draw();
      }));
    };
    draw();
    ui.after(card);
  }, 140));
}
