// SPDX-License-Identifier: GPL-3.0-or-later
// With a board connected: Settings › SETUP › BACKUP / RESTORE kept on this
// phone (RF Glow's live in VESC Tool's storage, which an app can't reach):
// the board's Refloat settings + motor settings, exactly as the board sent
// them. Restore writes them back as they were (same layout / signature only),
// board stopped, after a confirm. And CONTROL › MAX SPEED on the real board
// (mcconf.js).
import { McConf } from './mcconf.js';
import { RefloatConfig } from './refcfg.js';
import { Comm, Rf } from './vesc.js';

const KEY = 'fpBackups';
const MAX = 6;  // per board
const b64 = u8 => { let s = ''; for (const x of u8) s += String.fromCharCode(x); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function initBackup(link, ledSync, toast) {
  const mc = new McConf(link, toast);
  window.RF_MC = mc;  // shared: one reader per board (Settings › SETUP › MOTOR SETUP uses it too)
  setInterval(() => mc.attach(link.live ? link.board : null), 500);
  const all = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  const keep = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); return true; } catch (e) { return false; } };
  const id = () => link.deviceId || 'board';

  // ---------- MAX SPEED (simulator hooks) ----------
  const P = () => (window.__simP ? window.__simP() : null);
  async function syncMs() {
    if (!(await mc.read())) return;
    const ms = window.__simMS ? window.__simMS() : null, p = P();
    if (ms) { ms.d = mc.get('si_wheel_diameter') || ms.d; ms.poles = mc.get('si_motor_poles') || ms.poles; ms.gear = mc.get('si_gear_ratio') || 1; }
    if (p) { p.msCap = mc.capMph; try { window.__simRender && window.__simRender(); } catch (e) {} }
  }
  let msBoard = null;
  setInterval(() => { if (link.live && link.board && link.board !== msBoard && link.board.fw) { msBoard = link.board; syncMs(); } }, 1000);
  window.RF_MAXSPEED = {
    set(mph, show) {
      if (!link.live) return false;
      show('Saving to the board…', false);
      mc.setLimit(mph).then(e => { if (e) show(e, false); else { const p = P(); if (p) p.msCap = mc.capMph; show('✔ Confirmed on the board: Max ERPM ' + Math.round(mc.get('l_max_erpm')) + ' = ' + (window.RF_UNITS_TXT ? window.RF_UNITS_TXT(mc.capMph) : Math.round(mc.capMph) + ' mph'), true); } });
      return true;
    },
    remove(show) {
      if (!link.live) return false;
      show('Saving to the board…', false);
      mc.removeLimit().then(e => { if (e) show(e, false); else { const p = P(); if (p) p.msCap = 0; show('✔ Speed cap removed on the board', true); } });
      return true;
    },
  };

  // ---------- BATTERY GAUGE P count (RF Glow rf204: batteryCurve.vescP) ----------
  // VESC Tool's Battery Capacity (si_battery_ah) is the source of the P
  // count; the simulator asks before overwriting it (batAskAh). undefined =
  // not read yet, 0 = not set / firmware not supported (P picked by hand).
  window.RF_VESCAH = {
    ah() {
      if (!link.live) { const p = P(); return p ? p.simVescAh : 0; }
      if (mc.unknown) return 0;
      const v = mc.get('si_battery_ah');
      return mc.cfg ? (v > 0 ? v : 0) : undefined;
    },
    set(ah, show) {
      if (!link.live) { const p = P(); if (p) p.simVescAh = ah; show("VESC Tool's Battery Capacity is now " + ah.toFixed(1) + ' Ah', true); return; }
      show('Saving to the board…', false);
      mc.write({ si_battery_ah: ah }, m => Math.abs((m.get('si_battery_ah') || 0) - ah) < 0.01)
        .then(e => { show(e || '✔ VESC Tool\'s Battery Capacity is now ' + ah.toFixed(1) + ' Ah', !e); try { window.__simRender && window.__simRender(); } catch (x) {} });
    },
  };

  // ---------- app settings (appconf: IMU orientation / calibration, CAN, UART,
  // Bluetooth...) as raw bytes, like VESC Tool's App Settings read / write ----------
  const sig = u8 => (u8 && u8.length >= 4 ? new DataView(u8.buffer, u8.byteOffset).getUint32(0) : -1);
  function readAc(b) {
    return new Promise(done => {
      const t = setTimeout(() => { b.onAppconf = null; done(null); }, 3000);
      b.onAppconf = bytes => { clearTimeout(t); b.onAppconf = null; done(bytes.length > 4 ? Uint8Array.from(bytes) : null); };
      b.send([Comm.getAppconf]);
    });
  }
  function writeAc(b, raw) {
    return new Promise(done => {
      const t = setTimeout(() => { b.onAppconfAck = null; done(false); }, 4000);
      b.onAppconfAck = () => { clearTimeout(t); b.onAppconfAck = null; done(true); };
      b.send([Comm.setAppconf, ...raw]);
    });
  }

  // ---------- BACKUP / RESTORE (Settings › SETUP) ----------
  async function backup() {
    if (!ledSync.cfg) return "Refloat's settings aren't loaded yet";
    const okMc = await mc.read();
    const ac = link.board ? await readAc(link.board) : null;
    const list = (all()[id()] || []).slice(0, MAX - 1);
    list.unshift({ t: Date.now(), board: link.name, pkg: link.board && link.board.pkg ? link.board.pkg.name + ' ' + link.board.pkg.version : '',
      fw: link.board && link.board.fw ? link.board.fw.major + '.' + link.board.fw.minor : '',
      rf: b64(ledSync.cfg.raw), mc: okMc && mc.cfg ? b64(mc.cfg.raw) : '', ac: ac ? b64(ac) : '' });
    const o = all(); o[id()] = list;
    if (!keep(o)) return 'Not enough space on the phone';
    const miss = [okMc && mc.cfg ? '' : 'motor settings (this firmware isn\'t supported yet)', ac ? '' : 'app settings (no answer)'].filter(Boolean);
    return miss.length ? 'Saved, without: ' + miss.join(', ') : '';
  }
  async function restore(bk) {
    const b = link.board;
    if (!b || !link.live) return 'Connect your board first';
    if (b.pkgState === Rf.sRunning) return 'Stop the board first';
    const rf = new RefloatConfig(unb64(bk.rf));
    if (!rf.ok || !ledSync.cfg || rf.signature !== ledSync.cfg.signature) return 'This backup is from another Refloat version: not restored';
    // Ghosting Pad Emergency active: keep its footpad settings
    if (ledSync.protect) for (const [k, v] of ledSync.protect) if (rf.has(k)) rf.set(k, v, true);
    // Refloat settings first (the whole config, as it was)
    const okRf = await new Promise(done => {
      const t = setTimeout(() => done(false), 4000);
      const prev = b.onConfigAck;
      b.onConfigAck = () => { clearTimeout(t); b.onConfigAck = prev; done(true); };
      b.send([Comm.setCustomConfig, 0, ...rf.raw]);
    });
    ledSync.reset(b);  // read everything back
    if (!okRf) return 'The board didn\'t confirm the Refloat settings';
    if (bk.mc) {
      const raw = unb64(bk.mc);
      if (!(await mc.read()) || !mc.cfg || mc.cfg.signature !== new DataView(raw.buffer).getUint32(0)) return 'Refloat settings restored; motor settings skipped (different firmware)';
      if (b.pkgState === Rf.sRunning) return 'Refloat settings restored; stopped before the motor settings';
      if (!(await mc.ask('write', [Comm.setMcconf, ...raw], 4000))) return 'Refloat settings restored; the board didn\'t confirm the motor settings';
    }
    if (bk.ac) {  // app settings: only onto the same firmware layout, board stopped
      const raw = unb64(bk.ac), cur = await readAc(b);
      if (!cur || sig(cur) !== sig(raw)) return 'Refloat' + (bk.mc ? ' and motor' : '') + ' settings restored; app settings skipped (different firmware)';
      if (b.pkgState === Rf.sRunning) return 'Stopped before the app settings: the rest is restored';
      if (!(await writeAc(b, raw))) return 'The board didn\'t confirm the app settings (the rest is restored)';
    }
    return '';
  }

  window.RF_BACKUP = { backup };  // the motor setup wizard backs up first (motorwiz.js)

  function card(box) {
    const list = all()[id()] || [];
    box.innerHTML = '<b>BACKUP / RESTORE</b><p>Saved on this phone: your board\'s Refloat, motor and app settings (IMU, Bluetooth / CAN), exactly as they are now.</p>'
      + '<div style="text-align:center"><span class="nb" id="bkNow">BACKUP NOW</span></div>'
      + (list.length ? list.map((x, i) => '<div class="row"><div class="l">' + esc(new Date(x.t).toLocaleString()) + '<small>' + esc((x.pkg || '') + (x.mc ? ' · + motor' : '') + (x.ac ? ' · + app' : '')) + '</small></div><span class="nb" data-r="' + i + '">RESTORE</span><span class="nb" data-d="' + i + '">✕</span></div>').join('')
        : '<p style="opacity:.7">No backups of this board yet.</p>');
    box.querySelector('#bkNow').onclick = () => backup().then(e => { toast(e || 'Backup saved on this phone'); card(box); });
    box.querySelectorAll('[data-d]').forEach(x => (x.onclick = () => { const o = all(); (o[id()] || []).splice(+x.dataset.d, 1); keep(o); card(box); }));
    box.querySelectorAll('[data-r]').forEach(x => (x.onclick = () => {
      const bk = list[+x.dataset.r];
      if (!confirm('Restore the backup from ' + new Date(bk.t).toLocaleString() + '?\n\nAll Refloat settings' + (bk.mc ? ', motor settings' : '') + (bk.ac ? ', app settings (IMU, Bluetooth / CAN)' : '') + ' go back to how they were then. Board stopped, nobody on it.')) return;
      toast('Restoring…');
      restore(bk).then(e => toast(e || 'Backup restored'));
    }));
  }
  const btn = document.getElementById('btnSettings');
  if (btn) btn.addEventListener('click', () => setTimeout(() => {
    if (!link.live) return;
    const bk = document.querySelector('#modalBox [data-t="Backed up (simulated)"]');
    const box = bk && bk.closest('.card');
    if (box) { box.style.display = ''; card(box); }
  }, 10));
}
