// SPDX-License-Identifier: GPL-3.0-or-later
// WHAT'S NEW (user, 2027-01-01: "every time the app updates please include a change log").
// The build carries the newest day of CHANGELOG.md (window.FP_NEWS, scripts/changelog.mjs).
// The first start after an update shows it once; Settings › ABOUT › WHAT'S NEW shows it
// again any time. A fresh install doesn't get it (nothing changed for that rider).

const SEEN = 'fpNewsSeen';
export const news = () => (window.FP_NEWS && Array.isArray(window.FP_NEWS.items) ? window.FP_NEWS : null);
export const newsKey = n => n ? n.date + '|' + n.items.length + '|' + hash(n.items.join('\n')) : '';
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function showNews() {
  const n = news();
  if (!n || document.getElementById('fpNews')) return;
  const d = document.createElement('div');
  d.id = 'fpNews';
  d.style.cssText = 'position:fixed;inset:0;z-index:9500;display:flex;align-items:center;justify-content:center;background:rgba(6,2,14,.86);padding:18px';
  const row = t => { const m = /^(New|Fixed)( \([^)]*\))?:\s*/.exec(t), tag = m ? m[1] : '';
    return '<li style="margin:0 0 7px;line-height:1.4;list-style:none;padding-left:0">'
      + (tag ? '<span style="font:700 9px Orbitron,monospace;letter-spacing:1px;padding:2px 6px;border-radius:6px;margin-right:6px;'
        + (tag === 'New' ? 'color:#05060d;background:#39ff7a' : 'color:#05060d;background:#00f0ff') + '">' + (tag === 'New' ? 'NEW' : 'FIXED') + (m[2] ? esc(m[2].toUpperCase()) : '') + '</span>' : '')
      + esc(m ? t.slice(m[0].length) : t) + '</li>'; };
  d.innerHTML = '<div style="width:min(92vw,400px);max-height:80vh;display:flex;flex-direction:column;border:2px solid #b14cff;border-radius:14px;background:#0b0718;box-shadow:0 0 24px rgba(177,76,255,.55);padding:16px;color:#ead6ff;font:13px/1.45 -apple-system,system-ui,sans-serif">'
    + '<h3 style="margin:0 0 2px;text-align:center;font:700 15px Orbitron,monospace;letter-spacing:2px;color:#39ff7a;text-shadow:0 0 8px rgba(57,255,122,.7)">WHAT\'S NEW</h3>'
    + '<div style="text-align:center;font-size:11px;color:#b98cff;margin-bottom:10px">' + esc(n.date) + (Number.isInteger(window.FP_BUILD) ? ' · build 1.0.' + window.FP_BUILD : '') + '</div>'
    + '<ul style="margin:0;padding:0;overflow:auto;flex:1">' + n.items.map(row).join('') + '</ul>'
    + '<div id="fpNewsOk" style="margin-top:12px;text-align:center;padding:10px;border-radius:999px;font:700 11px Orbitron,monospace;letter-spacing:1px;border:2px solid #39ff7a;color:#39ff7a;cursor:pointer">GOT IT</div></div>';
  document.body.appendChild(d);
  const close = () => d.remove();
  d.querySelector('#fpNewsOk').onclick = close;
  d.onclick = e => { if (e.target === d) close(); };
}

// on start: once per new list; not on a fresh install
export function autoNews() {
  const n = news();
  if (!n) return;
  const key = newsKey(n);
  let seen = null, used = false;
  try { seen = localStorage.getItem(SEEN); used = ['fpBoard', 'fpLast', 'fpSetupDone', 'rgModes2'].some(k => localStorage.getItem(k) !== null); localStorage.setItem(SEEN, key); } catch (e) { return; }
  if (seen === key) return;
  if (seen === null && !used) return;  // first start ever
  setTimeout(showNews, 1500);
}
