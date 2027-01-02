// SPDX-License-Identifier: GPL-3.0-or-later
// FloPilot › Settings › ABOUT › APP UPDATE (user, 2027-01-01): the GitHub test APK checks
// GitHub for a newer test build of itself. Only in builds that know their own number
// (window.FP_BUILD, set by the Android workflow): Google Play and TestFlight builds update
// through their stores. Read only: it asks GitHub for the release's title, nothing else;
// DOWNLOAD opens the APK link in the browser, and Android asks before installing it.
import { CapacitorHttp } from '@capacitor/core';

const API = 'https://api.github.com/repos/thedukesedge-collab/scott-wheelz/releases/tags/flopilot-android';
export const APK = 'https://github.com/thedukesedge-collab/scott-wheelz/releases/download/flopilot-android/FloPilot.apk';
const SEEN = 'fpApkCheck';  // last automatic check (ms)
const EVERY = 12 * 3600 * 1000;

// "FloPilot Android 1.0.123 (test build)" -> 123 (null: no number)
export function buildOf(release) {
  for (const t of [release && release.name, release && release.body]) {
    const m = /\b1\.0\.(\d+)\b/.exec(String(t || ''));
    if (m) return +m[1];
  }
  return null;
}
// the "What's new" lines the workflow puts in the release notes
export function notesOf(release) {
  const b = String((release && release.body) || ''), i = b.search(/What.s new/i);
  if (i < 0) return [];
  return b.slice(i).split('\n').filter(l => /^- /.test(l)).map(l => l.slice(2).trim()).slice(0, 8);
}
export const mine = () => (Number.isInteger(window.FP_BUILD) ? window.FP_BUILD : null);
export const available = () => mine() !== null;

let state = { checking: false, latest: null, error: '', at: 0, notes: [] };
export async function check() {
  if (!available() || state.checking) return state;
  state.checking = true; state.error = '';
  try {
    const r = await CapacitorHttp.get({ url: API, headers: { Accept: 'application/vnd.github+json' } });
    if (r.status !== 200) throw new Error('GitHub answered ' + r.status);
    const d = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
    const n = buildOf(d);
    if (n === null) throw new Error('no build number in the release');
    state.latest = n; state.at = Date.now(); state.notes = notesOf(d);
  } catch (e) {
    state.error = e && e.message ? (/network|internet|offline|resolve/i.test(e.message) ? 'No internet?' : e.message) : String(e);
  }
  state.checking = false;
  return state;
}
export const newer = () => state.latest !== null && mine() !== null && state.latest > mine();

export function cardHtml() {
  if (!available()) return '';
  const st = state.checking ? 'Checking…'
    : state.error ? esc(state.error)
    : state.latest === null ? 'Tap CHECK FOR UPDATES'
    : newer() ? '<span style="color:#39ff7a">FloPilot 1.0.' + state.latest + ' is out</span>'
    : 'You have the newest test build';
  return '<div class="card" style="text-align:center"><b>APP UPDATE</b>'
    + '<div style="font-size:12px;color:#b98cff;margin:4px 0">This build: 1.0.' + mine() + '</div>'
    + '<div id="auMsg" style="font-size:13px;margin:6px 0">' + st + '</div>'
    + '<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">'
    + '<span id="auCheck" style="cursor:pointer;font:700 11px Orbitron,monospace;letter-spacing:1px;color:#ead6ff;border:1px solid #b14cff;border-radius:999px;padding:6px 14px">CHECK FOR UPDATES</span>'
    + (newer() ? '<a href="' + APK + '" target="_blank" rel="noopener" style="font:700 11px Orbitron,monospace;letter-spacing:1px;color:#05060d;background:#39ff7a;border-radius:999px;padding:7px 14px;text-decoration:none">DOWNLOAD 1.0.' + state.latest + '</a>' : '')
    + '</div>'
    + (newer() && state.notes.length ? '<div style="text-align:left;font-size:12px;line-height:1.4;margin:8px 0 0"><b style="color:#39ff7a;font-size:11px">WHAT\'S NEW IN 1.0.' + state.latest + '</b>' + state.notes.map(x => '<div>· ' + esc(x) + '</div>').join('') + '</div>' : '')
    + (newer() ? '<p style="font-size:11px;line-height:1.4;color:#d6ffe4;margin:8px 0 0">Downloads FloPilot.apk in your browser: open it and Android installs it over this one (your settings stay).</p>' : '')
    + '</div>';
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// wire the card's button inside a page that shows cardHtml(); redraw(): show the page again
export function bindCard(root, redraw) {
  const b = root && root.querySelector('#auCheck');
  if (b) b.onclick = () => { check().then(redraw); redraw(); };
}

// on start, at most every 12 h: a toast when a newer test build is out
export function autoCheck(toast) {
  if (!available()) return;
  let last = 0; try { last = +localStorage.getItem(SEEN) || 0; } catch (e) {}
  if (Date.now() - last < EVERY) return;
  setTimeout(() => check().then(() => {
    try { localStorage.setItem(SEEN, String(Date.now())); } catch (e) {}
    if (newer()) toast('FloPilot 1.0.' + state.latest + ' is out: Settings › ABOUT › APP UPDATE');
  }), 8000);
}
