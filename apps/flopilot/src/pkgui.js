// SPDX-License-Identifier: GPL-3.0-or-later
// Gear icon > PACKAGE: what's on the board, the latest FloPilot package release,
// and INSTALL (see pkg.js). Neon Future look, short words.
import { CapacitorHttp } from '@capacitor/core';
import pako from 'pako';
import { REPO, ASSET, ASSET13, PKG_NAME, unpack, check, Installer } from './pkg.js';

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

async function fetchLatest(line = boardLine()) {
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
  fetchLatest().then(r => { fetching = false; latest = r; if (pg && pg.isConnected) draw(pg); });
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
  if (latest && latest.line !== boardLine()) { latest = null; refresh(pg); }  // board changed line
  const l = latest;
  const same = p && isOurs(p) && l && l.version && p.version === l.version;
  pg.innerHTML = '<div class="card"><b>ON THE BOARD</b><div class="big" style="margin-top:4px">' + esc(shown(p)) + '</div>'
    + (p && !isOurs(p) ? '<p class="dim">Installing RF Glow adds the horn settings, melodies, light module (SLCM) features and more. Your Refloat settings are kept.</p>' : '')
    + (p && !isOurs(p) && boardLine() === '1.2' ? '<p class="dim">Recommended for this board: RF Glow 1.2.3. It rides like Refloat 1.2; Refloat 1.3 changes the riding feel a lot.</p>' : '')
    + '</div><div class="card"><b>LATEST RELEASE</b>'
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
  let o = document.getElementById('fpInst');
  if (!o) { o = document.createElement('div'); o.id = 'fpInst'; document.body.appendChild(o); }
  o.innerHTML = '<div class="box">' + html + '</div>';
  return o;
}
const closeOverlay = () => { const o = document.getElementById('fpInst'); if (o) o.remove(); };

function confirmInstall(pg) {
  const why = blocked();
  if (why) return toast(why);
  const o = overlay('<h3>INSTALL RF GLOW ' + esc(latest.version) + (latest.dev ? ' (TEST BUILD)' : '') + '</h3>'
    + '<p>This replaces the package on your board. It takes about a minute.</p><ul>'
    + (latest.dev ? '<li><b>Test build</b>: not reviewed yet. Check how the board behaves with the wheel off the ground before you ride.</li>' : '')
    + '<li>Board on a stand or on its side, <b>nobody on it</b>.</li>'
    + '<li>Keep the phone close and FloPilot open until it says done.</li>'
    + '<li>Your Refloat settings and tunes are kept.</li>'
    + '<li>The board won\'t balance while it installs.</li></ul>'
    + '<div class="row"><div class="btn" id="piNo">CANCEL</div><div class="btn go" id="piGo">INSTALL</div></div>');
  o.querySelector('#piNo').onclick = closeOverlay;
  o.querySelector('#piGo').onclick = () => run(pg);
}

async function run(pg) {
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
    if (latest.line !== boardLine()) throw new Error('The board\'s Refloat version changed: check again');
    if (blocked()) throw new Error(blocked());
    await new Installer(link.board).install(pkg, deflate, set);
    await new Promise(r => setTimeout(r, 1500));
    if (link.board) { link.board.pkg = null; link.board.comms = 'info'; link.board.started = Date.now(); }  // read the new package
    if (link.onPackageChanged) link.onPackageChanged();
    overlay('<h3>DONE</h3><p>RF Glow ' + esc(latest.version) + ' is on your board. It restarts its package now; give it a few seconds.</p><div class="row"><div class="btn go" id="piOk">OK</div></div>')
      .querySelector('#piOk').onclick = closeOverlay;
  } catch (e) {
    overlay('<h3>NOT INSTALLED</h3><p>' + esc(e && e.message || e) + '</p><p>If it stopped partway, the board has no working package until you install again: it won\'t balance. Try again, or use VESC Tool.</p><div class="row"><div class="btn" id="piOk">CLOSE</div><div class="btn go" id="piAgain">TRY AGAIN</div></div>');
    const ob = document.getElementById('fpInst');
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
  fetchLatest().then(r => { latest = r; });
}
export const installing = () => busy;
