// SPDX-License-Identifier: GPL-3.0-or-later
// Settings › ABOUT (2026-12-28): FloPilot has no start-up page any more, so
// the thank-you to the people whose work it builds on, the optional Refloat
// donation link and the license notice (GPL-3.0 section 5d: interactive
// programs show their legal notices) live here, tucked away.

import { cardHtml, bindCard } from './appupdate.js';
import { showNews, news } from './whatsnew.js';

const SRC = 'https://github.com/thedukesedge-collab/scott-wheelz/tree/flopilot/apps/flopilot';
const DONATE = 'https://riddimrider.one/donate/';

function html() {
  const ver = (document.getElementById('ver') || {}).textContent || '';
  const link = (href, t) => '<a href="' + href + '" target="_blank" rel="noopener" style="display:inline-block;font:700 11px Orbitron,monospace;letter-spacing:1px;color:#39ff7a;border:1px solid #39ff7a;border-radius:999px;padding:6px 14px;text-decoration:none">' + t + ' \u2197</a>';
  return cardHtml() + (news() ? '<div class="card" style="text-align:center"><b>WHAT\'S NEW</b><div style="font-size:12px;color:#b98cff;margin:4px 0 8px">' + news().date + '</div><span id="abNews" style="cursor:pointer;font:700 11px Orbitron,monospace;letter-spacing:1px;color:#39ff7a;border:1px solid #39ff7a;border-radius:999px;padding:6px 14px">SEE WHAT CHANGED</span></div>' : '') + '<div class="card" style="text-align:center">'
    + '<div style="font:700 18px Orbitron,monospace;letter-spacing:2px;margin:4px 0"><span style="color:#b14cff">Flo</span><span style="color:#39ff7a">Pilot</span></div>'
    + (ver ? '<div style="font-size:11px;color:#b98cff;margin-bottom:10px">' + ver.replace(/^\s*FloPilot\s*/i, 'Version ').replace(/[<>&]/g, '') + '</div>' : '')
    + '<div style="font-size:13px;line-height:1.5;color:#39ff7a;font-style:italic;text-shadow:0 0 6px rgba(57,255,122,.45);margin-bottom:10px">Thank you to the people whose work makes this possible.</div>'
    + '<div style="font-size:13px;line-height:1.55;color:#ead6ff;text-align:left">'
    + '<span style=\"color:#c9a6ff;font-weight:700\">Lukáš Hrázký (lukash)</span>, author of Refloat, the package FloPilot talks to.<br>'
    + '<span style=\"color:#c9a6ff;font-weight:700\">Mitch Lustig, Dado Mista and Nico Aleman</span>, authors of the Float package Refloat grew from.<br>'
    + '<span style=\"color:#c9a6ff;font-weight:700\">Benjamin Vedder</span>, creator of VESC.<br>'
    + 'And the Refloat and VESC communities, including everyone who shares tunes in the Tune Archive.</div></div>'
    + '<div class="card" style="text-align:center"><b>SUPPORT REFLOAT</b>'
    + '<p style="font-size:12px;line-height:1.45;color:#d6ffe4">Refloat is made in countless hours of free time. If you\'d like to say thanks, you can donate to Lukáš directly. Completely optional.</p>'
    + link(DONATE, 'DONATE TO REFLOAT') + '</div>'
    + '<div class="card"><b>OPEN SOURCE</b>'
    + '<p style="font-size:12px;line-height:1.45;color:#d6ffe4">FloPilot is free software under the GNU General Public License v3.0 or later. It comes with no warranty to the extent permitted by law. It is not an official Refloat or VESC app.</p>'
    + '<p style="font-size:12px;line-height:1.45;color:#d6ffe4">Ride at your own risk: check every change on your board before riding.</p>'
    + '<div style="text-align:center">' + link(SRC, 'SOURCE CODE') + '</div></div>';
}

function addTab() {
  const box = document.getElementById('modalBox');
  const tabs = box && box.querySelector('.tabs');
  if (!tabs || !box.querySelector('[data-pg="2"]') || box.querySelector('[data-tab="ab"]')) return;
  const t = document.createElement('div');
  t.className = 'pill'; t.dataset.tab = 'ab'; t.textContent = 'ABOUT';
  tabs.appendChild(t);
  const pg = document.createElement('div');
  pg.dataset.pg = 'ab';
  pg.style.cssText = 'display:none;max-height:52vh;overflow:auto';
  box.querySelector('[data-pg="2"]').after(pg);
  t.onclick = () => {
    box.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === t));
    box.querySelectorAll('[data-pg]').forEach(g => (g.style.display = g === pg ? '' : 'none'));
    const show = () => { pg.innerHTML = html(); bindCard(pg, () => { if (pg.isConnected && pg.style.display !== 'none') show(); }); const nb = pg.querySelector('#abNews'); if (nb) nb.onclick = showNews; };
    show();
  };
  box.querySelectorAll('[data-tab]').forEach(x => x !== t && x.addEventListener('click', () => { pg.style.display = 'none'; t.classList.remove('on'); }));
}

export function initAbout() {
  const btn = document.getElementById('btnSettings');
  if (btn) btn.addEventListener('click', () => setTimeout(addTab, 5));
}
