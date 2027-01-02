// SPDX-License-Identifier: GPL-3.0-or-later
// Gear icon > PACKAGE: what's on the board, the latest FloPilot package release,
// and INSTALL (see pkg.js). Neon Future look, short words.
import { CapacitorHttp } from '@capacitor/core';
import pako from 'pako';
import { REPO, ASSET, ASSET13, PKG_NAME, unpack, check, Installer } from './pkg.js';
import { winById } from './winanim.js';

const API = 'https://api.github.com/repos/' + REPO + '/releases/latest';
// RF Glow 1.3 (for boards on Refloat 1.3): its own rider releases, tags
// v1.3.x-rfN, never GitHub's "latest" (that's the 1.2.3 line's)
const API_LIST = 'https://api.github.com/repos/' + REPO + '/releases?per_page=40';
const TAG13 = /^v1\.3\.(\d+)-rf(\d+)$/;
// No reviewed release yet: the newest test build of the line (CI's dev-build /
// dev-build-1.3 pre-releases), shown as TEST BUILD
const DEV_API = line => 'https://api.github.com/repos/' + REPO + '/releases/tags/' + (line === '1.3' ? 'dev-build-1.3' : 'dev-build');
const deflate = b => pako.deflate(b, { level: 9 });
const inflate = b => pako.inflate(b);

let link = null, toast = () => {};
let latest = null;      // { line, tag, version, notes, url } | { line, none: true } | { line, error }
let busy = false;
let fetching = false;
// CHOOSE PACKAGE (user, 2027-01-01): the rider picks the line to install. Default = the line
// the board is on now (its Refloat settings stay), RF Glow 1.2.3 when it has none / another one.
let want = null, wantFor = null;  // chosen line, and for which board
const wantLine = () => {
  const id = link && link.live ? (link.deviceId || link.name || 'b') : 'none';
  if (wantFor !== id) { wantFor = id; want = null; }
  if (want) return want;
  const l = boardLine();
  return l === '1.3' ? '1.3' : '1.2';
};
// the two lines, in the app's words (Refloat's 1.3 release notes: "reworks a lot of the
// core control mechanisms and adds Setpoint Smoothing to all Tilts. Boards will behave
// slightly differently and tunes might need adjusting.")
export const LINES = {
  '1.2': { name: 'RF GLOW 1.2.3', base: 'Refloat 1.2.3', tag: 'RECOMMENDED',
    pros: ['The classic Refloat 1.2 ride most riders know', 'Every RF Glow and FloPilot feature lands here first', 'Works with 1.2 tunes: your saved tunes and most of the TUNE ARCHIVE', 'The most tested RF Glow line'],
    cons: ['Doesn\'t get what\'s new in Refloat 1.3'] },
  '1.3': { name: 'RF GLOW 1.3', base: 'Refloat 1.3.1', tag: '',
    pros: ['Refloat\'s newer control code, with smoothing on all tilts', 'What boards like the Floatwheel Atom ship with'],
    cons: ['Rides differently from 1.2: expect some time to get used to it, even after years of riding', '1.2 tunes don\'t work on it (convert them in VESC Tool first)', 'Less room in the package: a few RF Glow extras aren\'t on it', 'Less tested'] },
};
const RIDE_CHANGE = 'Refloat 1.3 reworks a lot of the core control code and adds smoothing to all tilts (ATR, torque tilt, turn tilt, brake tilt). The same settings feel different: how the nose answers, how tilts build up and settle. Give yourself time to get used to it, start slow in an open space, and expect to adjust your tune.';

const css = `
#fpPkg .big { font: 700 14px Orbitron, monospace; color: #39ff7a; text-shadow: 0 0 6px rgba(57,255,122,.5); }
#fpPkg .dim { color: #b98cff; font-size: 12px; }
#fpPkg .notes { max-height: 120px; overflow: auto; white-space: pre-wrap; font-size: 11px; color: #ead6ff; border: 1px solid #3d2266; border-radius: 8px; padding: 8px; margin-top: 6px; }
#fpInst { position: fixed; inset: 0; z-index: 90; background: rgba(4,2,10,.85); display: flex; align-items: center; justify-content: center; }
#fpInst .box { width: min(92vw, 400px); background: #0b0718; border: 2px solid #b14cff; border-radius: 14px; box-shadow: 0 0 22px rgba(177,76,255,.55);
  padding: 16px; color: #ead6ff; font: 13px/1.45 -apple-system, system-ui, sans-serif; }
#fpInst h3 { margin: 0 0 8px; text-align: center; font: 700 15px Orbitron, monospace; letter-spacing: 2px; color: #39ff7a; text-shadow: 0 0 8px rgba(57,255,122,.7); }
#fpInst ul { margin: 6px 0 10px 18px; padding: 0; }
#fpInst .bar { height: 12px; border-radius: 6px; border: 1px solid #7a3fc0; overflow: hidden; margin: 12px 0 6px; }
#fpInst .bar i { display: block; height: 100%; width: 0; background: linear-gradient(90deg, #b14cff, #39ff7a); box-shadow: 0 0 8px #39ff7a; }
#fpInst .row { display: flex; gap: 8px; margin-top: 12px; }
#fpInst .btn { flex: 1; text-align: center; padding: 10px 6px; border-radius: 999px; font: 700 11px Orbitron, monospace; letter-spacing: 1px; border: 2px solid #b14cff; }
#fpInst .btn.go { border-color: #39ff7a; color: #39ff7a; box-shadow: 0 0 10px rgba(57,255,122,.35); }`;

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const onBoard = () => {
  const b = link.board;
  if (!b || !link.live) return null;
  return b.pkg || null;
};
const isOurs = p => p && p.name === PKG_NAME;
// "1.2.3-rf264" = "1.2.3rf264" (the dash may be missing in what a board sends)
export const sameVer = (a, b) => String(a || '').replace(/-/g, '') === String(b || '').replace(/-/g, '');
const shown = p => !p ? 'Not connected' : isOurs(p) ? 'RF Glow ' + p.version : p.name + ' ' + p.version;

// which RF Glow line fits the board: the one on its Refloat version, so the
// board's Refloat settings and tune stay (same settings layout). No board: 1.2.
const boardLine = () => {
  const b = link && link.board;
  return b && link.live && b.pkg ? b.line || 'other' : '1.2';
};

// newest release of a line; pure (tested in scripts/test-pkg.mjs)
export function pickRelease(line, data) {
  const asset = d => (d.assets || []).find(x => x.name === (line === '1.3' ? ASSET13 : ASSET));
  const out = d => {
    const a = asset(d);
    if (!a) return { line, error: 'The release has no package file' };
    return { line, tag: d.tag_name, version: String(d.tag_name || '').replace(/^v/, ''), notes: String(d.body || '').slice(0, 1500), url: a.browser_download_url };
  };
  if (line !== '1.3') return out(data);
  let best = null, bv = null;
  for (const d of Array.isArray(data) ? data : []) {
    const m = d && !d.draft && !d.prerelease && TAG13.exec(d.tag_name || '');
    if (!m) continue;
    const v = [+m[1], +m[2]];
    if (!bv || v[0] > bv[0] || (v[0] === bv[0] && v[1] > bv[1])) { best = d; bv = v; }
  }
  return best ? out(best) : { line, none: true };
}

// a line's test build (dev-build pre-release); pure (tested in scripts/test-pkg.mjs)
export function pickDev(line, d) {
  const name = line === '1.3' ? 'refloatglow13-dev.vescpkg' : 'refloatglow-dev.vescpkg';
  const a = d && (d.assets || []).find(x => x.name === name);
  const v = d && /(\d+\.\d+\.\d+-rf\d+)/.exec(d.name || '');
  if (!a || !v) return { line, none: true };
  return { line, dev: true, tag: d.tag_name, version: v[1], notes: String(d.body || '').slice(0, 1500), url: a.browser_download_url };
}

async function fetchLatest(line = wantLine()) {
  if (line === 'other') return { line, error: 'This board\'s Refloat version isn\'t supported by FloPilot yet (only 1.2 and 1.3)' };
  try {
    const r = await CapacitorHttp.get({ url: line === '1.3' ? API_LIST : API, headers: { Accept: 'application/vnd.github+json' } });
    if (r.status !== 200 && r.status !== 404) return { line, error: 'GitHub answered ' + r.status };
    const rel = r.status === 404 ? { line, none: true } : pickRelease(line, typeof r.data === 'string' ? JSON.parse(r.data) : r.data);
    if (!rel.none) return rel;
    // no reviewed release yet: offer the newest test build
    const d = await CapacitorHttp.get({ url: DEV_API(line), headers: { Accept: 'application/vnd.github+json' } });
    return d.status === 200 ? pickDev(line, typeof d.data === 'string' ? JSON.parse(d.data) : d.data) : rel;
  } catch (e) {
    return { line, error: 'No internet? ' + (e && e.message || e) };
  }
}
function refresh(pg) {
  if (fetching) return;
  fetching = true;
  const line = wantLine();
  fetchLatest(line).then(r => { fetching = false; if (line === wantLine()) latest = r; if (pg && pg.isConnected) draw(pg); });
}
// the line the board is on now, as the chooser says it
const nowLine = () => { const p = onBoard(); if (!p) return ''; const l = boardLine(); return l === '1.3' || l === '1.2' ? l : 'other'; };
function chooseHtml() {
  const w = wantLine(), now = nowLine();
  const opt = k => { const L = LINES[k], on = k === w;
    return '<div data-line="' + k + '" style="flex:1;cursor:pointer;border:2px solid ' + (on ? '#39ff7a' : '#3d2266') + ';border-radius:10px;padding:8px;' + (on ? 'box-shadow:0 0 10px rgba(57,255,122,.35)' : '') + '">'
      + '<div style="font:700 11px Orbitron,monospace;color:' + (on ? '#39ff7a' : '#ead6ff') + '">' + L.name + '</div>'
      + '<div class="dim" style="font-size:10px">' + L.base + (L.tag ? ' · <span style="color:#39ff7a">' + L.tag + '</span>' : '') + (now === k ? ' · <span style="color:#00f0ff">ON YOUR BOARD</span>' : '') + '</div>'
      + '<div style="font-size:10.5px;margin-top:4px;color:#ead6ff">' + L.pros.slice(0, 2).map(x => '+ ' + esc(x)).join('<br>') + '<br><span style="color:#ffb020">− ' + esc(L.cons[0]) + '</span></div></div>'; };
  const sw = now && now !== 'other' && now !== w;
  return '<div class="card"><b>CHOOSE PACKAGE</b><div style="display:flex;gap:8px;margin-top:6px">' + opt('1.2') + opt('1.3') + '</div>'
    + (sw ? '<p class="dim" style="color:#ffb020">Switching from ' + LINES[now].name + ' to ' + LINES[w].name + ': the ride changes and your board\'s Refloat settings start over. Read WHICH ONE? first.</p>' : '')
    + '<div class="pills" style="margin-top:6px"><span class="pill" id="pkCompare">WHICH ONE?</span></div></div>';
}
function compare() {
  const col = k => { const L = LINES[k];
    return '<p style="margin:10px 0 2px"><b style="color:#39ff7a;font-family:Orbitron,monospace">' + L.name + '</b> <span class="dim">built on ' + L.base + (L.tag ? ' · ' + L.tag : '') + '</span></p><ul>'
      + L.pros.map(x => '<li>+ ' + esc(x) + '</li>').join('') + L.cons.map(x => '<li style="color:#ffb020">− ' + esc(x) + '</li>').join('') + '</ul>'; };
  const o = overlay('<h3>WHICH PACKAGE?</h3><p>Both have the RF Glow extras: horn, melodies, MIXER, light module (SLCM), air time and more. The difference is the Refloat riding code underneath.</p>'
    + col('1.2') + col('1.3')
    + '<p style="margin:10px 0 2px"><b style="color:#ffb020;font-family:Orbitron,monospace">HOW 1.3 RIDES</b></p><p>' + esc(RIDE_CHANGE) + '</p>'
    + '<p style="margin:10px 0 2px"><b style="color:#ffb020;font-family:Orbitron,monospace">SWITCHING LINES</b></p><ul>'
    + '<li>Your board\'s Refloat settings (tune, footpads, lights) start from the new package\'s defaults: the two lines keep them in different layouts.</li>'
    + '<li>Motor setup, battery and Bluetooth aren\'t in the package: they stay.</li>'
    + '<li>Back up first: Settings › SETUP › BACKUP NOW. Then set your tune up again and check the footpads before riding.</li>'
    + '<li>You can switch back any time the same way; then RESTORE in BACKUP puts your old settings back.</li></ul>'
    + '<div class="row"><div class="btn go" id="pcOk">GOT IT</div></div>');
  o.querySelector('#pcOk').onclick = closeOverlay;
}

async function download(url) {
  const r = await CapacitorHttp.get({ url, responseType: 'arraybuffer' });
  if (r.status !== 200) throw new Error('download failed (' + r.status + ')');
  const bin = atob(r.data);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function draw(pg) {
  const p = onBoard();
  if (latest && latest.line !== wantLine()) { latest = null; refresh(pg); }  // other line picked / board changed
  const l = latest;
  const same = p && isOurs(p) && l && l.version && sameVer(p.version, l.version);
  pg.innerHTML = '<div class="card"><b>ON THE BOARD</b><div class="big" style="margin-top:4px">' + esc(shown(p)) + '</div>'
    + (p && !isOurs(p) ? '<p class="dim">Installing RF Glow adds the horn settings, melodies, light module (SLCM) features and more. Your Refloat settings are kept.</p>' : '')
    + (p && !isOurs(p) && boardLine() === '1.2' ? '<p class="dim">Recommended for this board: RF Glow 1.2.3. It rides like Refloat 1.2; Refloat 1.3 changes the riding feel a lot.</p>' : '')
    + '</div>' + chooseHtml()
    + '<div class="card"><b>LATEST RELEASE · ' + LINES[wantLine()].name + '</b>'
    + (!l ? '<p class="dim">Checking…</p>'
      : l.none ? '<p class="dim">No release yet' + (l.line === '1.3' ? ' for Refloat 1.3' : '') + '. Tested RF Glow releases show up here.</p>'
      : l.error ? '<p class="dim">' + esc(l.error) + '</p>'
      : '<div class="big" style="margin-top:4px">RF Glow ' + esc(l.version) + (l.dev ? ' <span style="color:#ffb020;font-size:12px">TEST BUILD</span>' : '') + '</div>'
        + (l.dev ? '<p class="dim" style="color:#ffb020">No reviewed release yet: this is the newest test build. Try it with the wheel off the ground before riding.</p>' : '')
        + (same ? '<p class="dim">Already on your board.</p>' : '')
        + (l.notes ? '<div class="notes">' + esc(l.notes.replace(/Refloat Glow/g, 'RF Glow')) + '</div>' : ''))
    + '<div class="pills" style="margin-top:8px"><span class="pill" id="pkCheck">CHECK AGAIN</span>'
    + (l && l.url ? '<span class="pill on" id="pkInstall">' + (same ? 'REINSTALL' : 'INSTALL') + '</span>' : '') + '</div></div>';
  pg.querySelector('#pkCheck').onclick = () => { latest = null; draw(pg); refresh(pg); };
  pg.querySelectorAll('[data-line]').forEach(e => e.onclick = () => { if (busy) return; want = e.dataset.line; latest = null; draw(pg); refresh(pg); });
  const cmp = pg.querySelector('#pkCompare'); if (cmp) cmp.onclick = () => compare();
  const ib = pg.querySelector('#pkInstall');
  if (ib) ib.onclick = () => confirmInstall(pg);
}

// safety: board connected, stopped, nobody on it
function blocked() {
  const b = link.board, S = link.S || window.__sim;
  if (!b || !link.live) return 'Connect your board first';
  if (b.pkgState === 3 || (S && Math.abs(S.speed) > 0.5)) return 'Stop the board first';
  if (S && (S.fpL || S.fpR)) return 'Step off the board: the footpad is pressed';
  return '';
}

function overlay(html) {
  let o = winById('fpInst');
  if (!o) { o = document.createElement('div'); o.id = 'fpInst'; document.body.appendChild(o); }
  o.innerHTML = '<div class="box">' + html + '</div>';
  return o;
}
const closeOverlay = () => { const o = document.getElementById('fpInst'); if (o) o.remove(); };

function confirmInstall(pg) {
  const why = blocked();
  if (why) return toast(why);
  const now = nowLine(), sw = now && now !== latest.line;  // to another Refloat line (or from a package FloPilot can't read)
  const from = now === '1.2' || now === '1.3' ? LINES[now].name : 'the package on your board';
  const o = overlay('<h3>INSTALL RF GLOW ' + esc(latest.version) + (latest.dev ? ' (TEST BUILD)' : '') + '</h3>'
    + (sw ? '<div style="border:1.5px solid #ffb020;border-radius:10px;padding:8px;margin-bottom:8px"><b style="color:#ffb020">SWITCHING TO ' + (latest.line === '1.3' ? 'REFLOAT 1.3' : 'REFLOAT 1.2') + '</b>'
      + '<p style="margin:4px 0">From ' + esc(from) + '. ' + (latest.line === '1.3' ? esc(RIDE_CHANGE) : 'Back to the Refloat 1.2 ride: it will feel different from 1.3 again, so take it easy at first.') + '</p>'
      + '<p style="margin:4px 0">Your Refloat settings (tune, footpads, lights) start from the defaults. Motor setup and battery stay. Back up first (Settings › SETUP › BACKUP NOW).</p>'
      + '<label style="display:flex;gap:8px;align-items:center;margin-top:6px"><input type="checkbox" id="piAck"> I understand the ride changes and my tune starts over</label></div>' : '')
    + '<p>This replaces the package on your board. It takes about a minute.</p><ul>'
    + (latest.dev ? '<li><b>Test build</b>: not reviewed yet. Check how the board behaves with the wheel off the ground before you ride.</li>' : '')
    + '<li>Board on a stand or on its side, <b>nobody on it</b>.</li>'
    + '<li>Keep the phone close and FloPilot open until it says done.</li>'
    + (sw ? '<li>Tunes saved in FloPilot stay in the app (a tune only works on the Refloat line it was made on).</li>' : '<li>Your Refloat settings and tunes are kept.</li>')
    + '<li>The board won\'t balance while it installs.</li></ul>'
    + '<div class="row"><div class="btn" id="piNo">CANCEL</div><div class="btn go" id="piGo">INSTALL</div></div>');
  o.querySelector('#piNo').onclick = closeOverlay;
  const go = o.querySelector('#piGo'), ack = o.querySelector('#piAck');
  const paint = () => { go.style.opacity = !ack || ack.checked ? '' : '.35'; };
  if (ack) ack.onchange = paint; paint();
  go.onclick = () => { if (ack && !ack.checked) { toast('Tick the box first'); return; } run(pg, boardLine()); };
}

async function run(pg, lineAtOk) {
  const why = blocked();
  if (why) { closeOverlay(); return toast(why); }
  busy = true;
  link.installing = true;
  const o = overlay('<h3>INSTALLING</h3><p id="piTxt">Downloading…</p><div class="bar"><i id="piBar"></i></div><p class="dim" style="color:#b98cff;font-size:11px">Don\'t close FloPilot or ride the board.</p>');
  const set = (f, t) => { o.querySelector('#piBar').style.width = Math.round(f * 100) + '%'; if (t) o.querySelector('#piTxt').textContent = t + ' ' + Math.round(f * 100) + '%'; };
  try {
    const file = await download(latest.url);
    const pkg = unpack(file, inflate);
    const bad = check(pkg);
    if (bad) throw new Error(bad);
    if (lineAtOk !== undefined && lineAtOk !== boardLine()) throw new Error('The board\'s package changed: check again');
    if (blocked()) throw new Error(blocked());
    await new Installer(link.board).install(pkg, deflate, set);
    await new Promise(r => setTimeout(r, 1500));
    if (link.board) { link.board.pkg = null; link.board.comms = 'info'; link.board.started = Date.now(); }  // read the new package
    if (link.onPackageChanged) link.onPackageChanged();
    overlay('<h3>DONE</h3><p>RF Glow ' + esc(latest.version) + ' is on your board. It restarts its package now; give it a few seconds.</p><div class="row"><div class="btn go" id="piOk">OK</div></div>')
      .querySelector('#piOk').onclick = closeOverlay;
  } catch (e) {
    overlay('<h3>NOT INSTALLED</h3><p>' + esc(e && e.message || e) + '</p><p>If it stopped partway, the board has no working package until you install again: it won\'t balance. Try again, or use VESC Tool.</p><div class="row"><div class="btn" id="piOk">CLOSE</div><div class="btn go" id="piAgain">TRY AGAIN</div></div>');
    const ob = winById('fpInst');
    ob.querySelector('#piOk').onclick = closeOverlay;
    ob.querySelector('#piAgain').onclick = () => confirmInstall(pg);
  } finally {
    busy = false;
    link.installing = false;
    draw(pg);
  }
}

function addTab() {
  const box = document.getElementById('modalBox');
  const tabs = box && box.querySelector('.tabs');
  if (!tabs || !box.querySelector('[data-pg="2"]') || box.querySelector('[data-tab="pk"]')) return;
  const t = document.createElement('div');
  t.className = 'pill'; t.dataset.tab = 'pk'; t.textContent = 'PACKAGE';
  tabs.appendChild(t);
  const pg = document.createElement('div');
  pg.dataset.pg = 'pk'; pg.id = 'fpPkg';
  pg.style.cssText = 'display:none;max-height:52vh;overflow:auto';
  box.querySelector('[data-pg="2"]').after(pg);
  t.onclick = () => {
    box.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === t));
    box.querySelectorAll('[data-pg]').forEach(g => (g.style.display = g === pg ? '' : 'none'));
    draw(pg);
    if (!latest || latest.error) refresh(pg);
  };
  box.querySelectorAll('[data-tab]').forEach(x => x !== t && x.addEventListener('click', () => { pg.style.display = 'none'; t.classList.remove('on'); }));
}

export function initPkg(l, toastFn) {
  link = l; toast = toastFn;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const btn = document.getElementById('btnSettings');
  if (btn) btn.addEventListener('click', () => setTimeout(addTab, 0));
  fetchLatest(wantLine()).then(r => { latest = r; });
}
export const installing = () => busy;
