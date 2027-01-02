// SPDX-License-Identifier: GPL-3.0-or-later
// "GET EVERY FEATURE": after connecting, compares the board's VESC firmware and
// Refloat package with what FloPilot's features need, and says once (per board
// and per firmware / package version) what won't work and how to fix it.
// Read only: it only looks at what the board already sent (firmware version,
// package INFO) and at the horn's own status; nothing is sent to the board.

import { winById } from './winanim.js';

const GLOW = 'Refloat Glow';
// RF Glow features with the first package that has them, per Refloat line
const NEEDS = [
  { what: 'Air time', '1.2': 205, '1.3': 0 },
  { what: 'Kick horn', '1.2': 224, '1.3': 0 },
  { what: 'Jump log', '1.2': 263, '1.3': 36 },
];
// what only RF Glow has (stock Refloat): lights / light module, beeps, air, jumps, kick horn
const GLOW_ONLY = ['Light module (SLCM) controls and updates', 'Test beeps', 'Air time and jump log', 'Kick horn', 'Lights dim before power-off (snooze)'];

const fwOk = fw => fw.major > 6 || (fw.major === 6 && fw.minor >= 5);
const fwText = fw => fw.major + '.' + String(fw.minor).padStart(2, '0');
// RF Glow version "1.2.3-rf263" / "1.3.1-rf36" -> 263 / 36 (null: not an RF Glow build number)
export const rfNumber = v => { const m = /\d-?rf(\d+)/.exec(v || ''); return m ? +m[1] : null; };  // "1.2.3-rf264" (or "1.2.3rf264" as older apps kept it)

// The board as the app sees it -> list of { what, fix: 'firmware' | 'package' | '' }
// board: { fw, pkg, line, packageMissing, unsupported }, horn: why the horn is off ('' = fine)
export function checkCompat(board, horn = '', hornMsg = '') {
  const out = [];
  const fw = board.fw;
  if (fw && !fwOk(fw)) {
    out.push({ what: 'Horn, melodies and MIXER sounds need VESC firmware 6.05 or newer (this board: ' + fwText(fw) + ')', fix: 'firmware' });
  } else if (horn && horn !== 'fw') {
    out.push({ what: hornMsg || 'Horn and melodies are off on this board', fix: '' });
  }
  const pkg = board.pkg;
  if (!pkg) {
    if (board.packageMissing) out.push({ what: 'No Refloat package found on the board: FloPilot can only show basic data', fix: 'package' });
    return out;
  }
  if (board.unsupported) {
    out.push({ what: (pkg.name || 'This package') + ' ' + pkg.version + " isn't supported: FloPilot only shows data, it can't change anything", fix: 'package' });
    return out;
  }
  if (pkg.name !== GLOW) {
    out.push({ what: pkg.name + ' ' + pkg.version + ' works with FloPilot, but these need RF Glow: ' + GLOW_ONLY.join(', ')
      + (board.line === '1.3' ? '. Settings › PACKAGE has RF Glow 1.3, or RF Glow 1.2.3 (rides like Refloat 1.2: a different feel, and the tune starts over)' : '. Recommended: RF Glow 1.2.3 (rides like Refloat 1.2; 1.3 changes the riding feel a lot)'), fix: 'package' });
    return out;
  }
  const n = rfNumber(pkg.version), line = board.line === '1.3' ? '1.3' : '1.2';
  if (n !== null) {
    const miss = NEEDS.filter(f => n < f[line]).map(f => f.what);
    if (miss.length) out.push({ what: 'RF Glow ' + pkg.version + ' is older than this app: ' + miss.join(', ') + (miss.length > 1 ? " don't" : " doesn't") + ' work yet', fix: 'package' });
  }
  return out;
}

const css = `
#fpCompat{position:fixed;inset:0;z-index:9000;display:flex;align-items:center;justify-content:center;background:rgba(6,2,14,.82);padding:20px}
#fpCompat .bx{max-width:340px;width:100%;border:2px solid #b14cff;border-radius:14px;padding:18px;background:#120624;box-shadow:0 0 24px #b14cff88;color:#ead6ff;font-size:14px}
#fpCompat h3{margin:0 0 10px;color:#39ff7a;font-size:16px;letter-spacing:1px}
#fpCompat li{margin:0 0 8px;line-height:1.4}
#fpCompat ul{padding-left:18px;margin:0 0 10px}
#fpCompat .how{opacity:.8;font-size:13px;margin:0 0 12px}
#fpCompat .bt{display:flex;gap:8px;justify-content:flex-end}
#fpCompat .bt span{padding:8px 14px;border-radius:10px;font-weight:800;cursor:pointer;border:1px solid #b14cff}
#fpCompat .bt .go{background:#39ff7a;color:#06020e;border-color:#39ff7a}`;

function openPackageTab() {
  const s = document.getElementById('btnSettings');
  if (!s) return;
  s.click();
  setTimeout(() => { const t = document.querySelector('#modalBox [data-tab="pk"]'); if (t) t.click(); }, 120);
}

export function showCompat(list) {
  if (winById('fpCompat') || !list.length) return;
  if (!document.getElementById('fpCompatCss')) {
    const st = document.createElement('style'); st.id = 'fpCompatCss'; st.textContent = css; document.head.appendChild(st);
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pkg = list.some(x => x.fix === 'package'), fw = list.some(x => x.fix === 'firmware');
  const how = [pkg ? 'Package: ☰ › PACKAGE + UPDATES installs the newest RF Glow (board stopped).' : '',
    fw ? "Firmware: update it with VESC Tool (Firmware page). FloPilot can't update firmware yet." : ''].filter(Boolean);
  const d = document.createElement('div');
  d.id = 'fpCompat';
  d.innerHTML = '<div class="bx"><h3>GET EVERY FEATURE</h3><ul>' + list.map(x => '<li>' + esc(x.what) + '</li>').join('') + '</ul>'
    + (how.length ? '<p class="how">' + how.map(esc).join('<br>') + '</p>' : '')
    + '<div class="bt"><span class="later">LATER</span>' + (pkg ? '<span class="go">UPDATE PACKAGE</span>' : '') + '</div></div>';
  document.body.appendChild(d);
  d.querySelector('.later').onclick = () => d.remove();
  const go = d.querySelector('.go');
  if (go) go.onclick = () => { d.remove(); openPackageTab(); };
}

// shown once per board + firmware + package; again when any of them changes
export function initCompat(link) {
  const KEY = 'fpCompatSeen';
  let shown = '';
  setInterval(() => {
    const b = link.board;
    if (!b || !link.live || link.installing || !b.fw) return;
    const known = b.comms === 'ready' || b.comms === 'unsupported' || b.packageMissing;
    if (!known) return;
    const snd = window.RF_SOUND;
    if (snd && snd.state !== 'off' && snd.state !== 'ready' && fwOk(b.fw) && Date.now() - (b.started || 0) < 15000) return;  // horn still starting
    const id = [link.deviceId || link.name, fwText(b.fw), b.pkg ? b.pkg.name + ' ' + b.pkg.version : 'none'].join('|');
    if (id === shown) return;
    shown = id;
    let seen = {};
    try { seen = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
    const list = checkCompat(b, snd ? snd.unavailable : '', snd ? snd.msg : '');
    if (!list.length || seen[id]) return;
    seen[id] = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch (e) {}
    showCompat(list);
  }, 1000);
}
