// SPDX-License-Identifier: GPL-3.0-or-later
// ☰ MENU (user, 2027-01-01: the first two mockups, inspired by a slide-out menu): a ☰
// button left of the board name opens a menu from the left, grouped RIDE / BOARD / APP.
// Each item opens what's already there - a swipe-up window tab, a Settings part (only its
// pages, or straight to the page), MY RIDES - plus MY BOARDS (boards this phone knows,
// last ride, tap to connect). The gear moved in here (user, 2027-01-02): ALL SETTINGS is the last item.
import { listRides } from './riderec.js';

const ICON = {
  home: 'M4 14l12-10 12 10M8 12v14h16V12', tunes: 'M6 8h20M6 16h20M6 24h20M11 5v6M21 13v6M14 21v6',
  rides: 'M6 26c0-6 6-6 6-12s-6-6-6-10M26 26c0-6-6-6-6-12s6-6 6-10M12 14h8', music: 'M12 24V8l14-3v16M12 24a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM26 21a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  motor: 'M16 9a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM16 3v4M16 25v4M3 16h4M25 16h4',
  boards: 'M3 17h26M8 17a3 3 0 1 0 0 .1M24 17a3 3 0 1 0 0 .1M6 13h20', lights: 'M16 4a8 8 0 0 1 5 14v4H11v-4A8 8 0 0 1 16 4zM12 26h8',
  setup: 'M6 26l9-9M15 17a6 6 0 1 0 6-9l-3 3-3-1-1-3 3-3a6 6 0 0 0-2 13z', pkg: 'M16 5v14M10 13l6 6 6-6M7 25h18',
  prefs: 'M16 11a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM16 3v4M16 25v4M3 16h4M25 16h4', gear: 'M16 12a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM16 4l2 3 3.5-1 .5 3.5 3.5 1-1 3.5 3 2-3 2 1 3.5-3.5 1-.5 3.5-3.5-1-2 3-2-3-3.5 1-.5-3.5-3.5-1 1-3.5-3-2 3-2-1-3.5 3.5-1 .5-3.5 3.5 1z', about: 'M16 4a12 12 0 1 0 0 24 12 12 0 0 0 0-24zM16 14v8M16 10v.5',
};
const MENU = [
  ['RIDE', [['HOME', 'home', 'home'], ['TUNES', 'tunes', 'suw:TUNES'], ['MY RIDES', 'rides', 'rides'], ['MIXER + CHOIR', 'music', 'suw:MIXER']]],
  ['BOARD', [['MY BOARDS', 'boards', 'boards'], ['MOTOR SETUP', 'motor', 'wiz'], ['LIGHTS', 'lights', 'suw:LEDS'], ['SETUP + SAFETY', 'setup', 'set:SETUP + SAFETY:0,2,wd,lk,jl'], ['PACKAGE + UPDATES', 'pkg', 'set:PACKAGE + UPDATES:pk,4:UPDATES']]],
  ['APP', [['PREFERENCES', 'prefs', 'set:PREFERENCES:1,dt,bs'], ["ABOUT + WHAT'S NEW", 'about', 'set:ABOUT:ab'], ['ALL SETTINGS', 'gear', 'set:SETTINGS:']]],
];
const CSS = `
#btnSettings { display: none !important; }  /* Settings live in the ☰ menu now */
#fpMenuBtn { width: 34px; height: 34px; margin: 0 8px 0 0; flex: none; }
#fpMenuBtn svg { width: 60%; height: 60%; }
#fpDrawer { position: fixed; inset: 0; z-index: 9300; display: none; }
#fpDrawer.on { display: block; }
#fpDrawer .dim { position: absolute; inset: 0; background: rgba(6,2,14,.6); opacity: 0; transition: opacity .22s; }
#fpDrawer.open .dim { opacity: 1; }
#fpDrawer .pan { position: absolute; left: 0; top: 0; bottom: 0; width: min(78vw, 300px); background: #120624; border-right: 2px solid #b14cff;
  box-shadow: 0 0 24px rgba(177,76,255,.45); padding: calc(env(safe-area-inset-top, 0px) + 22px) 14px 20px; box-sizing: border-box; overflow-y: auto;
  transform: translateX(-102%); transition: transform .24s cubic-bezier(.2,.9,.3,1); color: #ead6ff; }
#fpDrawer.open .pan { transform: none; }
#fpDrawer .logo { font: 700 17px Orbitron, monospace; letter-spacing: 3px; color: #39ff7a; text-shadow: 0 0 8px rgba(57,255,122,.6); }
#fpDrawer .sub { font-size: 11px; color: #9a86c8; margin: 2px 0 14px; }
#fpDrawer .gh { font: 700 10px Orbitron, monospace; letter-spacing: 2px; color: #9a86c8; margin: 12px 4px 4px; }
#fpDrawer .it { display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 10px; cursor: pointer; font: 700 12px Orbitron, monospace; letter-spacing: 1px; }
#fpDrawer .it:active, #fpDrawer .it.on { background: #2a1250; color: #39ff7a; }
#fpDrawer .it svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; flex: none; }
@media (prefers-reduced-motion: reduce) { #fpDrawer .pan, #fpDrawer .dim { transition: none; } }
#fpBoards { position: fixed; inset: 0; z-index: 9400; background: rgba(6,2,14,.88); display: flex; align-items: center; justify-content: center; padding: 14px; }
#fpBoards .box { width: min(94vw, 440px); max-height: 88vh; overflow: auto; border: 2px solid #b14cff; border-radius: 14px; background: #0b0718; padding: 14px; color: #ead6ff; }
#fpBoards h3 { margin: 0 0 10px; text-align: center; font: 700 15px Orbitron, monospace; letter-spacing: 2px; color: #39ff7a; }
#fpBoards .bd { border: 1px solid #3d2266; border-radius: 10px; padding: 10px; margin: 6px 0; display: flex; align-items: center; gap: 8px; cursor: pointer; }
#fpBoards .bd small { display: block; color: #9a86c8; font-size: 11px; }
#fpBoards .tag { margin-left: auto; font: 700 10px Orbitron, monospace; color: #39ff7a; }
#fpBoards .b { display: inline-block; cursor: pointer; font: 700 10px Orbitron, monospace; letter-spacing: 1px; padding: 7px 12px; border-radius: 999px; border: 1.5px solid #b14cff; color: #ead6ff; }`;

const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// boards this phone knows: saved profiles, names and the last board; newest ride per board name
export function knownBoards(profiles, names, saved, rides, current) {
  const ids = new Set([...Object.keys(profiles || {}), ...Object.keys(names || {})]);
  if (saved && saved.deviceId) ids.add(saved.deviceId);
  if (current && current.id) ids.add(current.id);
  const nameOf = id => (names && names[id]) || (current && current.id === id && current.name) || (saved && saved.deviceId === id && saved.name) || 'Board';
  return [...ids].map(id => {
    const n = nameOf(id);
    const last = (rides || []).filter(r => r.meta && r.meta.board === n).reduce((m, r) => Math.max(m, r.start), 0);
    return { id, name: n, last, now: !!(current && current.id === id) };
  }).sort((a, b) => (b.now - a.now) || (b.last - a.last) || a.name.localeCompare(b.name));
}

export function initDrawer(link, toast) {
  const row = document.getElementById('nameRow');
  if (!row) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const btn = document.createElement('div');
  btn.className = 'neonBtn'; btn.id = 'fpMenuBtn'; btn.setAttribute('role', 'button'); btn.setAttribute('aria-label', 'Menu');
  btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="#39ff7a" stroke-width="2.4" stroke-linecap="round"/></svg>';
  row.insertBefore(btn, row.firstChild);

  const dr = document.createElement('div'); dr.id = 'fpDrawer';
  dr.innerHTML = '<div class="dim"></div><div class="pan"></div>';
  document.body.appendChild(dr);
  const pan = dr.querySelector('.pan');
  const close = () => { dr.classList.remove('open'); setTimeout(() => dr.classList.remove('on'), 240); };
  dr.querySelector('.dim').onclick = close;

  function open() {
    const b = link.board;
    pan.innerHTML = '<div class="logo">FLOPILOT</div><div class="sub">' + (link.deviceId ? esc(link.name || 'Board') + (b && b.pkg ? ' · ' + esc(b.pkg.name.replace('Refloat Glow', 'RF Glow')) + ' ' + esc(b.pkg.version) : '') : 'No board connected') + '</div>'
      + MENU.map(([g, items]) => '<div class="gh">' + g + '</div>' + items.map(([t, ic, act]) =>
        '<div class="it' + (act === 'home' ? ' on' : '') + '" role="button" tabindex="0" data-act="' + act + '"><svg viewBox="0 0 32 32"><path d="' + ICON[ic] + '"/></svg>' + t + '</div>').join('')).join('');
    pan.querySelectorAll('[data-act]').forEach(e => {
      const go = () => { close(); setTimeout(() => run(e.dataset.act), 200); };
      e.onclick = go; e.onkeydown = k => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); go(); } };
    });
    dr.classList.add('on'); void dr.offsetWidth; dr.classList.add('open');
  }
  btn.onclick = open;

  function suw(name) {
    const t = [...document.querySelectorAll('#tabs .tab')].find(x => x.textContent.trim() === name && x.style.display !== 'none');
    if (!t) { toast(name + ' is in Settings for now (Settings › PREFERENCES › SWIPE-UP TABS)'); return; }
    t.click();
    if (window.setSheet) window.setSheet(1);
  }
  function run(act) {
    if (act === 'home') { if (window.setSheet) window.setSheet(0); return; }
    if (act === 'wiz') { if (window.RF_MOTOR_WIZ) window.RF_MOTOR_WIZ.open(); return; }
    if (act === 'rides') { if (window.RF_RIDE_REC && window.RF_RIDE_REC.open) window.RF_RIDE_REC.open(); return; }
    if (act === 'boards') { boards(); return; }
    if (act.startsWith('suw:')) { suw(act.slice(4)); return; }
    if (act.startsWith('set:')) {
      const m = act.match(/^set:(.*?):(.*)$/);  // title, then the Settings keys (one may hold a colon)
      if (window.RF_SETTINGS_OPEN && m) window.RF_SETTINGS_OPEN(m[2] ? m[2].split(',') : null, m[1]);
      else document.getElementById('btnSettings')?.click();
    }
  }
  async function boards() {
    let rides = []; try { rides = await listRides(); } catch (e) {}
    const list = knownBoards(read('fpBoardProfiles'), read('fpNames'), read('fpBoard'), rides, link.deviceId ? { id: link.deviceId, name: link.name } : null);
    const w = document.createElement('div'); w.id = 'fpBoards';
    w.innerHTML = '<div class="box"><h3>MY BOARDS</h3>' + (list.length ? list.map(x => '<div class="bd" data-id="' + esc(x.id) + '"><div><b>' + esc(x.name) + '</b><small>' + (x.last ? 'Last ride ' + new Date(x.last).toLocaleDateString() : 'No rides recorded') + '</small></div>' + (x.now ? '<span class="tag">CONNECTED</span>' : '<span class="tag" style="color:#9a86c8">CONNECT ›</span>') + '</div>').join('') : '<p>No boards yet: connect one from the Home Screen.</p>')
      + '<div style="text-align:center;margin-top:10px"><span class="b" id="fbX">CLOSE</span></div></div>';
    document.body.appendChild(w);
    w.onclick = e => { if (e.target === w) w.remove(); };
    w.querySelector('#fbX').onclick = () => w.remove();
    w.querySelectorAll('[data-id]').forEach(e => e.onclick = () => {
      const id = e.dataset.id, x = list.find(y => y.id === id);
      if (x.now) return;
      if (!window.RF_CONNECT_TO) { toast('Use CONNECT BOARD on the Home Screen'); return; }
      if (link.deviceId && !confirm('Disconnect from ' + (link.name || 'this board') + ' and connect to ' + x.name + '?')) return;
      w.remove();
      window.RF_CONNECT_TO(id, x.name);
    });
  }
  window.RF_MENU_OPEN = open;
}
