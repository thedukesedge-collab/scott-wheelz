// SPDX-License-Identifier: GPL-3.0-or-later
// BOARD STYLE (rails, tire, view) lives in the gear icon (Settings › BOARD
// STYLE) instead of the swipe-up window, like DATA (datatab.js). The
// simulator's BOARD STYLE page is moved into the settings window while it's
// open and put back after, with a placeholder keeping the swipe-up pages in
// order. Only how the board looks on screen; nothing goes to the board.
export function initStyleTab() {
  const pg = document.getElementById('pgStyle');
  const tab = document.querySelector('.tab[data-i="4"]');
  if (!pg || !tab) return;
  tab.style.display = 'none';
  const P = () => (window.__simP ? window.__simP() : null);
  if (P() && P().tab === 4) tab.parentElement.querySelector('.tab[data-i="0"]').click();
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
  const modal = document.getElementById('modal');
  if (modal) new MutationObserver(() => { if (!modal.classList.contains('on')) back(); }).observe(modal, { attributes: true, attributeFilter: ['class'] });
  // pills show the current picks (NEW BOARD may have changed them)
  const sync = () => {
    const p = P(); if (!p) return;
    pg.querySelectorAll('#railPills .pill').forEach((x, i) => x.classList.toggle('on', p.rail === i));
    pg.querySelectorAll('#tirePills .pill').forEach((x, i) => x.classList.toggle('on', p.tire === i));
    const f = pg.querySelector('#flipPill'); if (f) f.classList.toggle('on', !!p.flip);
  };

  function addTab() {
    const box = document.getElementById('modalBox');
    const tabs = box && box.querySelector('.tabs');
    if (!tabs || !box.querySelector('[data-pg="2"]') || box.querySelector('[data-tab="bs"]')) return;
    const t = document.createElement('div');
    t.className = 'pill'; t.dataset.tab = 'bs'; t.textContent = 'BOARD STYLE';
    const dt = tabs.querySelector('[data-tab="dt"]');
    if (dt) dt.after(t); else tabs.appendChild(t);
    const page = document.createElement('div');
    page.dataset.pg = 'bs';
    page.style.cssText = 'display:none;position:relative';
    box.querySelector('[data-pg="2"]').after(page);
    t.onclick = () => {
      box.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === t));
      box.querySelectorAll('[data-pg]').forEach(g => (g.style.display = g === page ? '' : 'none'));
      if (!moved) {
        moved = true;
        pg.replaceWith(holder);
        pg.classList.remove('page');
        pg.classList.add('on');
        pg.style.cssText = 'display:block;position:static;padding:4px 0';
        page.appendChild(pg);
      }
      sync();
    };
    box.querySelectorAll('[data-tab]').forEach(x => x !== t && x.addEventListener('click', () => { page.style.display = 'none'; t.classList.remove('on'); }));
  }
  const btn = document.getElementById('btnSettings');
  if (btn) btn.addEventListener('click', () => setTimeout(addTab, 5));  // after DATA's tab
}
