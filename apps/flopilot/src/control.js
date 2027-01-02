// SPDX-License-Identifier: GPL-3.0-or-later
// With a board connected, the remaining controls do what RF Glow's own screen
// does (ui.qml.in) instead of the simulator's pretend version:
// - Settings › SETUP: DISABLE / ENABLE PACKAGE (Refloat config "disabled"),
//   HANDTEST (COMMAND_HANDTEST); backups are VESC Tool's own storage
// - CONTROL: FLYWHEEL (COMMAND_FLYWHEEL, as sendFlywheel)
// - TUNES: slots save / apply the board's real tune (tuneManager: every
//   Refloat setting except LEDs, haptic, hardware and the not-a-tune list),
//   TUNE ARCHIVE downloads the real archive (the same CSV as RF Glow)
// - RF Glow only: horn / boot melody settings (COMMAND_HORN_SETTINGS +
//   COMMAND_MELODY_SET) and the battery gauge curve (COMMAND_LCM_BATTERY)
// - tilt slider: switches Refloat's Input Tilt remote to UART (as RF Glow's
//   setInputTiltRemoteType)
// Every config write: board stopped only (ledsync.js writeValues).
import { CapacitorHttp } from '@capacitor/core';
import { Rf } from './vesc.js';
import { isTune } from './ledsync.js';
import { lineOf } from './refcfg.js';
import { planTune, checkTune, fixes, fixStance, defaultsFor } from './tunecheck.js';
import { winById } from './winanim.js';

const ARCHIVE = 'https://us-central1-mimetic-union-377520.cloudfunctions.net/float_package_tunes_via_http';
const KEY = 'fpTunes';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// RF Glow tuneManager.parseCsv
export function parseCsv(csv) {
  const lines = csv.split(/\r?\n/);
  const n = lines[0].split(',').length - 1;
  const out = Array.from({ length: n }, () => ({ name: '', settings: {} }));
  for (const line of lines) {
    const c = line.split(',');
    const key = c[0];
    for (let j = 0; j < n; j++) {
      let v = c[j + 1];
      if (!v) continue;
      if (key === '_name') { out[j].name = v; continue; }
      let name;
      if (key.startsWith('double_')) { name = key.slice(7); v = parseFloat(v); }
      else if (key.startsWith('int_')) { name = key.slice(4); v = parseInt(v, 10); }
      else if (key.startsWith('bool_')) { name = key.slice(5); v = !!parseInt(v, 10); }
      else if (key.startsWith('enum_')) { name = key.slice(5); v = parseInt(v, 10); }
      else continue;
      if (Number.isNaN(v)) continue;
      out[j].settings[name] = v;
    }
  }
  return out.filter(t => t.name);
}

// RF Glow rf204 battery pick (ui.qml.in batteryCurve.pickCode / fromBoard):
// bit 15 valid, 9-14 cell (63 = MY CELL), 5-8 P, 3-4 style + 1, 2 auto sag, 0 = 21700
export const CELL_IDS = ['P28A', 'P30B', 'VTC6', 'P42A', 'P45B', 'P50B', '50S', 'RS50', '65P'];
export function pickCode(p) {
  let id = p.batCell === 'MY CELL' ? 63 : CELL_IDS.indexOf(p.batCell);
  if (id < 0) id = 63;
  return 0x8000 | (id << 9) | (Math.max(1, Math.min(15, p.batPar | 0)) << 5)
    | ((Math.max(-1, Math.min(1, p.batStyle | 0)) + 1) << 3) | (p.batResAuto ? 4 : 0) | (p.batSize === '21700' ? 1 : 0);
}
export function fromPick(p, bat) {
  const pick = bat && bat.pick;
  if (!pick || !(pick & 0x8000)) return false;
  const id = (pick >> 9) & 63;
  p.batSize = (pick & 1) ? '21700' : '18650';
  if (id >= CELL_IDS.length) {
    const c = p.batCustom ? JSON.parse(JSON.stringify(p.batCustom)) : { name: 'MY CELL', ir: 15, cap: 3000 };
    c.size = p.batSize; if (Array.isArray(bat.points) && bat.points.length === 11) c.points = bat.points.slice();
    if (!Array.isArray(c.points)) return false;
    p.batCustom = c; p.batCell = 'MY CELL';
  } else p.batCell = CELL_IDS[id];
  p.batPar = Math.max(1, Math.min(3, (pick >> 5) & 15));
  p.batStyle = Math.min(1, ((pick >> 3) & 3) - 1);
  p.batResAuto = (pick & 4) !== 0;
  if (!p.batResAuto) p.batRes = bat.res;
  return true;
}

export function initControl(link, ledSync, toast) {
  const rfGlow = () => { const b = link.board; return !!(b && link.live && b.pkg && b.pkg.name === 'Refloat Glow'); };
  const P = () => (window.__simP ? window.__simP() : null);
  const render = () => { try { window.__simRender && window.__simRender(); } catch (e) {} };
  const stored = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  const store = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} };

  // ---------- Settings › SETUP, CONTROL › FLYWHEEL ----------
  window.RF_ACTION = what => {
    const b = link.board;
    if (!b || !link.live) return false;  // no board: the simulator
    if (what === 'Package disabled (simulated)') {
      const dis = b.pkgState === Rf.sDisabled;
      const e = ledSync.writeValues({ disabled: !dis }, dis ? 'Package enabled' : 'Package disabled: the board won\'t balance until you enable it');
      if (e) toast(e);
      return true;
    }
    if (what === 'Handtest on (simulated)') {
      if (b.pkgState === Rf.sRunning) { toast('Stop the board first'); return true; }
      const on = b.pkgMode !== Rf.mHandtest;
      b.app([13, on ? 1 : 0]);
      toast(on ? 'Handtest on: engage by hand, currents are limited' : 'Handtest off');
      return true;
    }
    if (what === 'flywheel') {
      const on = b.pkgMode !== Rf.mFlywheel;
      if (on && b.pkgState === Rf.sRunning) { toast('Stop the board first'); return true; }
      b.app(on ? [22, 130, 0, 0, 0, 0, 1, 0] : [22, 128, 0, 0, 0, 0, 0, 0]);
      toast(on ? 'Flywheel on' : 'Flywheel off');
      return true;
    }
    if (/simulated/.test(what) && /Backed up|View/.test(what)) {
      toast('Backups live in VESC Tool\'s own storage: use VESC Tool for these');
      return true;
    }
    return false;
  };

  // the SETUP buttons say what they'll do on this board
  const btn = document.getElementById('btnSettings');
  if (btn) btn.addEventListener('click', () => setTimeout(() => {
    const b = link.board;
    if (!b || !link.live) return;
    const pk = document.querySelector('#modalBox [data-t="Package disabled (simulated)"]');
    if (pk) pk.textContent = b.pkgState === Rf.sDisabled ? 'ENABLE PACKAGE' : 'DISABLE PACKAGE';
    const ht = document.querySelector('#modalBox [data-t="Handtest on (simulated)"]');
    if (ht) ht.textContent = b.pkgMode === Rf.mHandtest ? 'HANDTEST OFF' : 'HANDTEST ON';
  }, 0));

  // ---------- TUNES ----------
  // Refloat 1.3 tunes are torque-based (scaled to the motor), 1.2 tunes are
  // current-based: the same numbers ride differently. A tune is only applied
  // on the Refloat line it was made on (tunes saved before this: 1.2; the
  // Float package archive: 1.2).
  function crossLine(tuneLine) {
    const now = ledSync.cfg ? lineOf(ledSync.cfg) : '';
    if (!now || now === tuneLine) return '';
    return tuneLine === '1.2'
      ? 'This tune is from Refloat 1.2. Refloat 1.3 tunes work differently: convert it in VESC Tool (Refloat › Tunes › Convert from 1.2) or save a new one on this board'
      : 'This tune is from Refloat 1.3: it can\'t be used on Refloat 1.2';
  }
  function applyValues(settings, label, slot) {
    const vals = {};
    for (const [k, v] of Object.entries(settings)) if (isTune(k)) vals[k] = v;
    const e = ledSync.writeValues(vals, label + ' applied', ok => {
      const p = P();
      if (ok && p && slot) { p.activeTune = slot; render(); }
      if (!ok) toast(label + ': the board didn\'t confirm, check it in VESC Tool');
    });
    if (e) toast(e);
  }
  window.RF_TUNES = {
    save(slot, name) {
      if (!link.live) return '';  // no board: the simulator keeps just the name
      const vals = ledSync.tuneValues();
      if (!vals) return "Refloat's settings aren't loaded yet";
      const all = stored();
      all[slot] = { name, settings: vals, line: lineOf(ledSync.cfg) };
      store(all);
      return '';
    },
    apply(slot, name) {
      if (!link.live) return false;
      const t = stored()[slot];
      if (!t) { toast('No tune saved in this slot yet: hold it to save the board\'s current tune'); return true; }
      const why = crossLine(t.line || '1.2');
      if (why) { toast(why); return true; }
      applyValues(t.settings, name, slot);
      return true;
    },
    erase(slot) { const all = stored(); delete all[slot]; store(all); },
    // RIDE MODES (ridemodes/rm.js): a saved tune's settings, and changing
    // some of them (its tile's sliders) while keeping the rest exactly
    get(slot) { return link.live ? stored()[slot] || null : null; },
    // CUSTOM tile (no saved tunes): the tune on the board right now
    current() { return link.live && ledSync.cfg ? ledSync.tuneValues() : null; },
    patch(slot, vals) {
      const all = stored(), t = all[slot];
      if (!t) return;
      for (const [k, v] of Object.entries(vals)) if (isTune(k)) t.settings[k] = v;
      store(all);
    },
    archive() {
      if (!link.live) return false;
      openArchive();
      return true;
    },
  };

  // ---------- RIDE MODES (ridemodes/rm.js) ----------
  // (2026-12-28: tiles = your saved tunes, or CUSTOM = the board's tune now) a handful of Refloat's own tune
  // settings (Angle P, Rate P, ATR, turn / torque / brake tilt, constant
  // tiltback, start / stop switches, parking brake), each kept inside its
  // slider's checked safe limits by rm.js. Same write as a tune: only these
  // settings, board stopped only (ledsync.js writeValues), protected footpad
  // settings never touched.
  window.RF_MODES = {
    live: () => !!(link.live && link.board && ledSync.cfg),
    apply(vals, label, done) {
      const v = {};
      for (const [k, x] of Object.entries(vals)) if (isTune(k)) v[k] = x;
      // a stance other than level only works with a nose angling speed above 0
      fixStance(v, k => (ledSync.cfg.has(k) ? ledSync.cfg.get(k) : undefined), lineOf(ledSync.cfg));
      return ledSync.writeValues(v, label + ' applied', ok => {
        if (!ok) toast(label + ': the board didn\'t confirm, check it in VESC Tool');
        if (done) done(ok);
      });
    },
  };

  // ---------- RIDE MODES: tiles from the Tune Archive (rm.js) ----------
  // A tile keeps the archive tune's settings; riding it writes the tune the
  // same way as APPLY (start from stock, your motor calibration and safety
  // settings kept), plus only the sliders you tweaked on that tile.
  window.RF_ARCH = {
    live: () => !!(link.live && link.board && ledSync.cfg),
    defaults: () => defaultsFor(ledSync.cfg ? lineOf(ledSync.cfg) : '1.2'),
    apply(tile, overrides, label, done) {
      if (!ledSync.cfg) return "Refloat's settings aren't loaded yet";
      const why = crossLine('1.2'); if (why) return why;
      const line = lineOf(ledSync.cfg), plan = planTune(tile.settings, board, isTune, { line, clean: true, keys: tile.keys || Object.keys(tile.settings) });
      const v = Object.assign(plan.vals, overrides || {});
      fixStance(v, boardGet, line);
      return ledSync.writeValues(v, label + ' applied', ok => {
        if (!ok) toast(label + ': the board didn\'t confirm, check it in VESC Tool');
        if (done) done(ok);
      });
    },
  };

  let archive = null;
  function overlay(html) {
    let o = winById('fpTa');
    if (!o) {
      o = document.createElement('div'); o.id = 'fpTa';
      o.style.cssText = 'position:fixed;inset:0;z-index:85;background:rgba(4,2,10,.85);display:flex;align-items:center;justify-content:center';
      document.body.appendChild(o);
    }
    o.innerHTML = '<div style="width:min(92vw,400px);max-height:82vh;overflow:auto;background:#0b0718;border:2px solid #b14cff;border-radius:14px;box-shadow:0 0 22px rgba(177,76,255,.55);padding:14px;color:#ead6ff;font:13px/1.45 -apple-system,system-ui,sans-serif">' + html + '</div>';
    return o;
  }
  const close = () => { const o = document.getElementById('fpTa'); if (o) o.remove(); };
  const H3 = t => '<h3 style="margin:0 0 10px;text-align:center;font:700 15px Orbitron,monospace;letter-spacing:2px;color:#39ff7a;text-shadow:0 0 8px rgba(57,255,122,.7)">' + t + '</h3>';
  const BTN = (id, t, go) => '<div id="' + id + '" style="flex:1;text-align:center;padding:10px 6px;border-radius:999px;font:700 11px Orbitron,monospace;letter-spacing:1px;border:2px solid ' + (go ? '#39ff7a;color:#39ff7a' : '#b14cff') + '">' + t + '</div>';
  const NEON = ['#39ff7a', '#b14cff', '#00f0ff', '#ff2bd6', '#ff8a1f', '#f5ff3b', '#ff2b4f', '#3b7bff'];

  function drawArchive(msg) {
    const list = archive || [];
    const o = overlay(H3('TUNE ARCHIVE') + '<p style="text-align:center;color:#b98cff;font-size:11px">' + esc(msg || (list.length + ' tunes from the Float package archive')) + '</p>'
      + (ledSync.cfg ? '<div style="display:flex;margin:4px 0 8px">' + BTN('taK', 'CHECK MY CURRENT TUNE') + '</div>' : '')
      + list.map((t, i) => '<div data-i="' + i + '" style="border:1.5px solid ' + NEON[i % 8] + ';border-radius:10px;padding:10px;margin:6px 0;font:700 12px Orbitron,monospace;color:' + NEON[i % 8] + '">' + esc(t.name.toUpperCase()) + '</div>').join('')
      + '<div style="display:flex;gap:8px;margin-top:10px">' + BTN('taR', 'REFRESH') + BTN('taC', 'CLOSE', true) + '</div>');
    o.querySelector('#taC').onclick = close;
    o.querySelector('#taR').onclick = () => { archive = null; openArchive(); };
    const k = o.querySelector('#taK');
    if (k) k.onclick = () => checkCurrent();
    o.querySelectorAll('[data-i]').forEach(x => (x.onclick = () => confirmTune(list[+x.dataset.i])));
  }
  // 2026-12-28 (tunecheck.js): motor calibration and safety settings are kept
  // unless chosen, "start from stock" by default, and settings that can't work
  // as set are pointed out (with a fix to choose)
  const boardGet = k => (ledSync.cfg && ledSync.cfg.has(k) ? ledSync.cfg.get(k) : undefined);
  const board = { get: boardGet, has: k => !!(ledSync.cfg && ledSync.cfg.has(k)) };
  const tuneOpt = { clean: true, useMotor: false, useSafety: false, fix: false };
  const SW = (id, on, title, sub) => '<div data-sw="' + id + '" style="display:flex;gap:10px;align-items:center;margin:8px 0;cursor:pointer">'
    + '<span style="flex:none;width:34px;height:18px;border-radius:9px;border:2px solid ' + (on ? '#39ff7a;background:#39ff7a55' : '#b14cff') + ';position:relative"><span style="position:absolute;top:1px;' + (on ? 'right' : 'left') + ':1px;width:12px;height:12px;border-radius:50%;background:' + (on ? '#39ff7a' : '#b14cff') + '"></span></span>'
    + '<span><b style="font:700 11px Orbitron,monospace;letter-spacing:.5px">' + title + '</b><br><small style="color:#b98cff">' + sub + '</small></span></div>';
  const WARN = s => '<p style="color:#ffb020;margin:6px 0">&#9888; ' + esc(s) + '</p>';
  function confirmTune(t) {
    if (!ledSync.cfg) { toast("Refloat's settings aren't loaded yet"); return; }
    const line = lineOf(ledSync.cfg), keys = [...new Set((archive || []).flatMap(x => Object.keys(x.settings)))];
    const plan = planTune(t.settings, board, isTune, { line, keys, ...tuneOpt });
    const after = k => (plan.vals[k] !== undefined ? plan.vals[k] : boardGet(k));
    const warns = checkTune(after), fx = fixes(warns, line);
    if (tuneOpt.fix) Object.assign(plan.vals, fx);
    const n = Object.keys(plan.vals).length;
    let h = H3('APPLY TUNE') + '<p style="text-align:center"><b>' + esc(t.name) + '</b></p>'
      + '<p>Writes ' + n + ' settings. LEDs, pushback and haptic settings stay as they are. Board stopped only.</p>'
      + SW('clean', tuneOpt.clean, 'START FROM STOCK', 'Settings this tune leaves blank go back to Refloat stock first, so it rides as its author made it (off: they keep your current values)');
    if (plan.motor.length) h += SW('motor', tuneOpt.useMotor, "USE ITS MOTOR CALIBRATION", 'ATR amps ratio ' + plan.motor.map(m => m.from + ' → ' + m.to).join(', ') + ': made for another motor or tire. Off = keep yours (recommended)');
    if (plan.safety.length) {
      h += SW('safety', tuneOpt.useSafety, 'ALSO APPLY ITS SAFETY SETTINGS', 'Off = keep yours. This tune would change:')
        + '<div style="font-size:12px;margin:-4px 0 6px 44px;color:#ead6ff">' + plan.safety.map(s => esc(s.word) + ': ' + esc(String(s.from)) + ' → <b>' + esc(String(s.to)) + '</b>').join('<br>') + '</div>';
    }
    if (warns.length) h += warns.map(w => WARN(w.text)).join('') + (Object.keys(fx).length ? SW('fix', tuneOpt.fix, 'FIX IT', 'Set the speed that is 0 to Refloat stock (' + Object.entries(fx).map(([k, v]) => k + ' ' + v).join(', ') + ')') : '');
    h += '<div style="display:flex;gap:8px;margin-top:10px">' + BTN('tcN', 'CANCEL') + BTN('tcT', '+ TILE') + BTN('tcY', 'APPLY', true) + '</div>'
      + '<p style="font-size:11px;color:#b98cff;margin:6px 0 0">+ TILE adds it to your tune tiles to ride and tweak later (motor calibration and safety settings stay yours).</p>';
    const o = overlay(h);
    o.querySelector('#tcT').onclick = () => {
      if (!window.__rmAddArch) { toast('Tune tiles aren\'t ready yet'); return; }
      window.__rmAddArch({ name: t.name, settings: t.settings, keys });
      toast(t.name + ' added as a tile: swipe to it in TUNES'); drawArchive();
    };
    o.querySelectorAll('[data-sw]').forEach(e => (e.onclick = () => {
      const id = e.dataset.sw, key = { clean: 'clean', motor: 'useMotor', safety: 'useSafety', fix: 'fix' }[id];
      tuneOpt[key] = !tuneOpt[key]; confirmTune(t);
    }));
    o.querySelector('#tcN').onclick = () => drawArchive();
    o.querySelector('#tcY').onclick = () => { close(); const why = crossLine('1.2'); if (why) toast(why); else applyPlanned(plan.vals, t.name); };
  }
  function applyPlanned(vals, label) {
    const e = ledSync.writeValues(vals, label + ' applied', ok => { if (!ok) toast(label + ': the board didn\'t confirm, check it in VESC Tool'); });
    if (e) toast(e);
  }
  // the board's tune as it is now
  function checkCurrent() {
    const line = lineOf(ledSync.cfg), warns = checkTune(boardGet), fx = fixes(warns, line);
    let h = H3('TUNE CHECK') + (warns.length ? warns.map(w => WARN(w.text)).join('') : '<p style="color:#39ff7a;text-align:center">Nothing found: every set feature can work.</p>');
    h += '<div style="display:flex;gap:8px;margin-top:10px">' + BTN('tkB', 'BACK') + (Object.keys(fx).length ? BTN('tkF', 'FIX IT', true) : '') + '</div>';
    const o = overlay(h);
    o.querySelector('#tkB').onclick = () => drawArchive();
    const f = o.querySelector('#tkF');
    if (f) f.onclick = () => { close(); applyPlanned(fx, 'Tune fix'); };
  }
  async function openArchive() {
    if (archive) return drawArchive();
    drawArchive('Downloading tunes…');
    try {
      const r = await CapacitorHttp.get({ url: ARCHIVE, responseType: 'text' });
      if (r.status !== 200) throw new Error('the archive answered ' + r.status);
      archive = parseCsv(String(r.data));
      drawArchive();
    } catch (e) {
      drawArchive('Download failed: ' + (e && e.message || e));
    }
  }

  // ---------- RF Glow rf224: hands-free horn status (practice strip) ----------
  // ask 4 times whether the board has it; then every 200 ms while the
  // practice strip is on screen
  setInterval(() => {
    const b = link.board, p = P();
    if (!b || !link.live || link.installing || !p || !rfGlow()) return;
    const strip = document.getElementById('kickStrip');
    const watch = b.kick && (p.kickHorn ?? 2) & 1 && strip && strip.offsetParent;
    if (watch || (!b.kick && (b.kickTries || 0) < 4 && Date.now() - (b.kickAsk || 0) > 2000)) {
      b.kickAsk = Date.now(); b.kickTries = (b.kickTries || 0) + 1; b.app([132]);
    }
  }, 200);
  window.RF_KICK_STATE = () => { const b = link.board; return link.live && b && b.kick && Date.now() - b.kick.at < 1500 ? b.kick : null; };
  window.RF_KICK_TEST = () => { const b = link.board; if (link.live && b && b.kick) b.app([132, 1]); else toast('Connect a board with Refloat Glow rf224 or newer'); };

  // ---------- RF Glow: horn / boot melody settings, battery gauge ----------
  let hornKey = '', melKey = '', batKey = null, batAsk = 0, lastBoard = null, hornHold = false;
  setInterval(() => {
    const b = link.board, p = P();
    if (!b || !link.live || link.installing || !p) return;
    if (window.RF_PROFILE_ID !== link.deviceId) return;  // this board's settings not loaded yet (profile.js)
    if (b !== lastBoard) { lastBoard = b; hornKey = melKey = ''; batKey = null; hornHold = !!window.RF_HORN_HOLD; }
    if (!rfGlow()) return;
    // horn settings (ui.qml.in hornSettings.values / send)
    const adv = !!p.hAdv;
    const beepV = adv ? p.hBeep : (p.hsVol || 5) * 0.4;
    const beepHz = adv ? p.hBeepHz : Math.round((300 + ((p.hsPitch || 3) - 1) * 700 / 9) / 25) * 25;
    const buzzA = adv ? p.hBuzz : (p.hsStr || 0) * 1.5, buzzHz = adv ? p.hBuzzHz : 70;
    const flags = (p.hMelody ? 1 : 0) | (p.hBootCustom ? 2 : 0);
    const vol = Math.round(Math.max(1, Math.min(10, p.bootVol || 6)) * 0.25 * 10);
    const hb = [122, Math.round(beepV * 10) & 255, (beepHz >> 8) & 255, beepHz & 255, Math.round(buzzA * 10) & 255, (buzzHz >> 8) & 255, buzzHz & 255, flags, vol];
    // RF Glow rf224: hands-free horn byte, only for boards that answer 132
    // (older packages reject the longer settings packet)
    if (b.kick) hb.push((p.kickHorn ?? 2) & 7);

    // a board new to the app keeps its own horn tones until they're changed here (profile.js)
    if (hornHold && !hornKey) hornKey = hb.join();
    if (hb.join() !== hornKey) { hornKey = hb.join(); b.app(hb); }
    // custom melody (ui.qml.in sendMelody): level, length in 20 ms
    const rec = Array.isArray(p.rec) ? p.rec : [];
    const mk = JSON.stringify(rec);
    if (hornHold && !melKey) melKey = mk;
    if (mk !== melKey) {
      melKey = mk;
      b.app([124, ...rec.slice(0, 64).flatMap(([l, ms]) => [Math.max(0, Math.min(17, l)), Math.max(2, Math.min(100, Math.round(ms / 20)))])]);
    }
    // battery gauge: ask, then send only what the rider changed (the board's
    // own settings stay until then, as RF Glow's "synced")
    if (Date.now() - batAsk > 5000) { batAsk = Date.now(); b.app([129, 0]); }
    const bat = window.__simBat ? window.__simBat() : null;
    if (!bat || !b.battery) return;
    // RF Glow rf212: the BATTERY GAUGE page is a draft; only its APPLY
    // (p.batApplied counting up) sends it to the board
    const k = p.batApplied || 0;
    if (batKey === null) {
      // first reply from this board: its own gauge (on/off, and since RF Glow
      // rf204 the pick it keeps: cell, P, size, style, auto sag)
      p.batOn = b.battery.on;
      const had = fromPick(p, b.battery);
      p.batBoardP = had ? p.batPar : 0;
      if (had) toast('Battery gauge: this board\'s pack loaded');
      batKey = k; render();
      if (window.__simBatLoaded) window.__simBatLoaded();
      return;
    }
    if (k === batKey) return;
    batKey = k;
    const cells = b.battery.cells || 18;
    const res = p.batResAuto ? Math.max(0, Math.min(255, Math.round(bat.cell.ir * cells / bat.par / 2))) : Math.max(0, Math.min(255, p.batRes | 0));
    const pk = pickCode(p);
    b.app([129, 1, p.batOn ? 1 : 0, res, ...bat.points.slice(0, 11), pk >> 8, pk & 255]);
    toast('Battery gauge sent to the board');
  }, 1000);

  // ---------- tilt: Refloat's remote input must be UART ----------
  let tiltDone = null;
  setInterval(() => {
    const b = link.board, S = link.S || window.__sim;
    if (!b || !link.live || !S || !S.tilt || tiltDone === b || !ledSync.cfg) return;
    tiltDone = b;
    // settings that would stop it on this board (they're the rider's tune: say so, don't change them)
    if (!(ledSync.get('inputtilt_angle_limit') > 0)) { toast("Tilt: Refloat's Input Tilt angle limit is 0 on this board (Refloat Cfg › Input Tilt)"); return; }
    // Refloat 1.3: no Input Tilt speed (its remote filter instead), and the
    // app's remote command doesn't need the UART remote: nothing to switch
    if (b.is13) return;
    if (!(ledSync.get('inputtilt_speed') > 0)) { toast("Tilt: Refloat's Input Tilt speed is 0 on this board (Refloat Cfg › Input Tilt)"); return; }
    if (ledSync.get('inputtilt_remote_type') === 1) { toast('Tilt works while riding (Refloat only uses it when engaged)'); return; }
    const e = ledSync.writeValues({ inputtilt_remote_type: 1 }, "Remote tilt turned on in Refloat. It works while riding");
    if (e) { tiltDone = null; toast('Tilt: ' + e); }
  }, 500);
}
