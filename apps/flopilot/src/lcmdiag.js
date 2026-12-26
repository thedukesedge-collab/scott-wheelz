// SPDX-License-Identifier: GPL-3.0-or-later
// Settings › SETUP › WON'T TURN OFF?: for the moment a board won't power off
// with the button. Watches the light module from the controller's side for a
// few seconds (RF Glow 1.2.3-rf264 command 134; on the 1.3 line, which has no
// room for it, the light module update STATUS polling flag, see the
// package's src/lcm_diag.h) together with the controller's own state, and
// says which part is the likely cause. Read only: it only asks; nothing is
// written to the board or the light module.

import { Rf } from './vesc.js';

const KEY = 'fpLcmNormal';  // per board: the light module's poll gap when it worked
const SECS = 8;

// reply bytes after [101, 134] -> object (null if it isn't one)
export function parseDiag(b) {
  if (!b || b.length < 19 || b[0] !== 1) return null;
  const u32 = i => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
  const u16 = i => (b[i] << 8) | b[i + 1];
  const age = u32(1);
  let i = 17;
  const xl = b[i++], extra = Array.from(b.slice(i, i + xl)); i += xl;
  const nl = b[i++] || 0;
  const name = String.fromCharCode(...b.slice(i, i + nl));
  return { age: age === 0xFFFFFFFF ? null : age, polls: u32(5), n: u16(9), min: u16(11), avg: u16(13), max: u16(15), extra, name };
}

// which light module firmware from its name
export function lcmFirmware(name) {
  if (!name) return 'stock or unknown (it doesn\'t name itself)';
  const m = /^VP(BL)?-r(\d+)/.exec(name);
  if (m) return 'SLCM r' + m[2] + (m[1] ? ' (with bootloader)' : '');
  return name;
}

// first / last diag reply + the controller's state during the check -> { verdict, why: [..], level }
// board: { running, erpm, current, adc1, adc2, footOn }, normal: poll gap (ms) saved when it worked
export function diagnose(first, last, board, normal) {
  const why = [];
  if (!last) return { level: 'old', verdict: 'This package can\'t run the check', why: ['Needs RF Glow 1.2.3-rf264 or newer (Settings › PACKAGE).'] };
  if (last.age === null) {
    return { level: 'bad', verdict: 'No light module has talked to the controller', why: ['Since the package started, no light module asked for data. It may run firmware that never asks (some stock ones), be unplugged, or have stopped before the package started.'] };
  }
  const moving = board && (board.running || Math.abs(board.erpm || 0) > 200 || board.footOn);
  if (last.age > 2000) {
    why.push('Its last message came ' + (last.age / 1000).toFixed(1) + ' s ago (normally about every ' + (last.avg || normal || 100) + ' ms).');
    why.push('The controller is fine; the light module itself has stopped (frozen or lost its link). That points to the light module: its firmware hanging, or its hardware.');
    return { level: 'bad', verdict: 'The light module stopped talking', why };
  }
  if (moving) {
    why.push('The controller says the board is ' + (board.running ? 'balancing' : board.footOn ? 'with a footpad pressed' : 'moving') + ' (ERPM ' + Math.round(board.erpm || 0) + ').');
    why.push('Light modules refuse power-off while the board may be ridden. Get off, let the wheel stop and try again; if it still says this with nobody on it, a footpad or the speed reading is stuck.');
    return { level: 'warn', verdict: 'The board looks like it\'s being ridden', why };
  }
  why.push('The light module is alive (' + (last.polls - (first ? first.polls : 0)) + ' messages in ' + SECS + ' s) and the controller is idle: nothing from the controller is stopping power-off.');
  why.push('So the button press isn\'t being acted on: the button itself, its wire / plug, moisture, or the light module\'s button input (or its firmware ignoring the button).');
  if (last.n >= 5) {
    if (normal && Math.abs(last.avg - normal) / normal > 0.03) {
      const pct = ((last.avg - normal) / normal) * 100;
      why.push('Its timing is ' + Math.abs(pct).toFixed(1) + '% ' + (pct > 0 ? 'slower' : 'faster') + ' than when it worked (' + last.avg + ' vs ' + normal + ' ms): its clock is drifting, e.g. from the cold.');
    }
    if (last.max > 3 * Math.max(last.avg, 1)) why.push('It had a hiccup: one gap of ' + last.max + ' ms (normally ' + last.avg + ' ms).');
  }
  if (last.extra.length) why.push('The light module also reports: ' + last.extra.map(x => x.toString(16).padStart(2, '0')).join(' '));
  return { level: 'warn', verdict: 'The light module is alive, the button isn\'t getting through', why };
}

// without the package's diag (1.3 line): only "polled in the last 2 s" (null = unknown)
export function diagnoseBasic(polling, board, name) {
  const why = [];
  if (polling === null) return { level: 'old', verdict: 'This package can\'t run the check', why: ['Needs RF Glow (1.2.3-rf264 or newer for the full check).'] };
  if (!polling) {
    why.push('No message from the light module in the last 2 s: it has stopped (frozen or lost its link). That points to the light module itself.');
    return { level: 'bad', verdict: 'The light module stopped talking', why };
  }
  const moving = board && (board.running || Math.abs(board.erpm || 0) > 200 || board.footOn);
  if (moving) {
    why.push('The controller says the board is ' + (board.running ? 'balancing' : board.footOn ? 'with a footpad pressed' : 'moving') + ' (ERPM ' + Math.round(board.erpm || 0) + '). Light modules refuse power-off while the board may be ridden.');
    return { level: 'warn', verdict: 'The board looks like it\'s being ridden', why };
  }
  why.push('The light module is still talking and the controller is idle: nothing from the controller is stopping power-off, so the button press isn\'t getting through (button, wire / plug, moisture, or the light module\'s button input / firmware).');
  why.push('Basic check: this package has no room for the timing check (drift, hiccups); RF Glow 1.2.3 has it.');
  return { level: 'warn', verdict: 'The light module is alive, the button isn\'t getting through', why };
}

export function reportText(r) {
  const d = r.last, b = r.board || {};
  return ['FloPilot light module check ' + new Date(r.at).toISOString(),
    'Board: ' + (r.boardName || '?') + ' · package ' + (r.pkg || '?'),
    'Verdict: ' + r.res.verdict, ...r.res.why.map(w => '- ' + w), '',
    d ? 'Light module: ' + lcmFirmware(d.name) + ' · last message ' + (d.age === null ? 'never' : d.age + ' ms ago') + ' · gap min/avg/max ' + d.min + '/' + d.avg + '/' + d.max + ' ms (' + d.n + ')' + (d.extra.length ? ' · extra ' + d.extra.join(',') : '') : 'Light module: no answer (package too old?)',
    'Normal gap: ' + (r.normal ? r.normal + ' ms' : 'not saved'),
    'Controller: ' + (b.running ? 'balancing' : 'idle') + ' · ERPM ' + Math.round(b.erpm || 0) + ' · ' + (b.current || 0).toFixed(1) + ' A · footpads ' + (b.adc1 || 0).toFixed(2) + ' / ' + (b.adc2 || 0).toFixed(2) + ' V',
    'Temperatures: motor ' + (b.motorT ?? '?') + ' · controller ' + (b.escT ?? '?')].join('\n');
}

function share(name, text) {
  try {
    const f = new File([text], name, { type: 'text/plain' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: name }).catch(() => {}); return; }
  } catch (e) {}
  if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
}

export function initLcmDiag(link, toast) {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let last = null, busy = false;
  const id = () => (link.deviceId || link.name || 'board');
  const normals = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };

  function ask(b) {
    return new Promise(done => {
      const t = setTimeout(() => { b.onLcmDiag = null; done(null); }, 1500);
      b.onLcmDiag = d => { clearTimeout(t); b.onLcmDiag = null; done(d); };
      b.app([134]);
    });
  }
  // packages without command 134 (RF Glow 1.3 line, older 1.2.3): the light
  // module update STATUS (128, 3) has "a light module polled in the last 2 s"
  function askPolling(b) {
    return new Promise(done => {
      const prev = b.onLcmFw;
      const t = setTimeout(() => { b.onLcmFw = prev; done(null); }, 1500);
      b.onLcmFw = p => {
        if (prev) prev(p);
        if (p[1] !== 3 || p.length < 12) return;
        clearTimeout(t); b.onLcmFw = prev; done(p.length > 12 ? !!(p[12] & 4) : null);
      };
      b.app([128, 3]);
    });
  }
  function boardNow() {
    const S = window.__sim || {}, b = link.board;
    return { running: !!(b && b.pkgState === Rf.sRunning), erpm: +S.erpm || 0, current: +S.motorA || 0, adc1: +S.adc1 || 0, adc2: +S.adc2 || 0,
      footOn: !!(S.fpL || S.fpR), motorT: S.motorT, escT: S.escT };
  }
  async function run(box) {
    const b = link.board;
    if (!b || !link.live) return toast('Connect your board first');
    if (busy) return;
    busy = true; card(box);
    b.app([134, 1]);  // new gap stats from now
    await new Promise(r => setTimeout(r, 300));
    const first = await ask(b);
    await new Promise(r => setTimeout(r, SECS * 1000));
    const end = await ask(b), board = boardNow(), normal = normals()[id()] || 0;
    const polling = end ? null : await askPolling(b);
    last = { at: Date.now(), first, last: end, board, normal, boardName: link.name, pkg: b.pkg ? b.pkg.name + ' ' + b.pkg.version : '',
      res: end ? diagnose(first, end, board, normal) : diagnoseBasic(polling, board, b.lcmName) };
    busy = false; card(box);
  }
  function card(box) {
    let h = '<b>WON\'T TURN OFF?</b><p>Run this while the board refuses to power off with the button: it checks the light module and the controller for '
      + SECS + ' seconds and says which part is the likely cause. Nobody on the board.</p>'
      + '<div style="text-align:center"><span class="nb" id="ldRun">' + (busy ? 'CHECKING…' : 'RUN CHECK') + '</span></div>';
    if (last) {
      const c = { bad: '#ff2b6e', warn: '#ffb020', old: '#ffb020' }[last.res.level] || '#39ff7a';
      h += '<p style="margin:10px 0 6px;color:' + c + ';font-weight:700">' + esc(last.res.verdict) + '</p>'
        + '<ul style="margin:0 0 8px;padding-left:18px">' + last.res.why.map(w => '<li style="margin-bottom:5px">' + esc(w) + '</li>').join('') + '</ul>'
        + (last.last ? '<p style="opacity:.75;font-size:12px">Light module: ' + esc(lcmFirmware(last.last.name)) + '</p>' : '')
        + '<div style="text-align:center;display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><span class="nb" id="ldShare">SHARE REPORT</span>'
        + (last.last && last.last.n >= 5 && last.last.age !== null && last.last.age < 2000 ? '<span class="nb" id="ldNormal">IT WORKS NOW: SAVE AS NORMAL</span>' : '') + '</div>';
    }
    box.innerHTML = h;
    box.querySelector('#ldRun').onclick = () => run(box);
    const s = box.querySelector('#ldShare');
    if (s) s.onclick = () => share('light-module-check-' + new Date(last.at).toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.txt', reportText(last));
    const n = box.querySelector('#ldNormal');
    if (n) n.onclick = () => {
      const o = normals(); o[id()] = last.last.avg;
      try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
      toast('Saved: ' + last.last.avg + ' ms is normal for this light module');
    };
  }
  const btn = document.getElementById('btnSettings');
  if (btn) btn.addEventListener('click', () => setTimeout(() => {
    if (!link.live) return;
    const ct = document.querySelector('#modalBox #ctCard');
    if (!ct || ct.parentNode.querySelector('#ldCard')) return;
    const box = document.createElement('div');
    box.className = 'card'; box.id = 'ldCard';
    ct.after(box);
    card(box);
  }, 60));
}
