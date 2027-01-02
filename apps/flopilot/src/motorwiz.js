// SPDX-License-Identifier: GPL-3.0-or-later
// MOTOR SETUP WIZARD (☰ › BOARD › MOTOR SETUP WIZARD, Settings › SETUP › MOTOR SETUP).
// Controller -> motor -> battery -> FOC detection -> direction test -> fine-tune
// (optional) -> review -> write. FloPilot's own flow and wording (inspired by a
// board setup tool the user showed, not copied); VESC's own commands, as VESC Tool's
// FOC wizard uses them:
//   COMM_APP_DISABLE_OUTPUT (63): pauses the package's motor output (Refloat /
//     RF Glow check app_is_output_disabled) for a set time, in RAM only: it comes
//     back by itself when the time runs out, also if the phone disconnects.
//   COMM_DETECT_APPLY_ALL_FOC (58): measures R, L, Ld-Lq, flux linkage, halls;
//     the firmware saves the result and sets the motor current from the power
//     loss (low for a balance board), so FloPilot writes the chosen currents right
//     after it.
//   COMM_SET_DUTY (5) / COMM_SET_CURRENT (6): the direction test, as VESC Tool's
//     (ramp to 10 % duty, 2 s, then 0 A). The firmware stops the motor by itself
//     if the commands stop coming (app timeout).
// Rules (CLAUDE.md, rider safety): board stopped and nobody on it; the rider
// confirms the wheel is off the ground before anything spins; backup first;
// every value clamped to the controller / motor / battery limits; read back and
// compare after every write; UNDO restores the motor settings from before.
// Hardware: NOT VERIFIED until the user reports a bench run.
import { MOTORS, readValues, checkMotor } from './motorcheck.js';
import { Comm } from './vesc.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PEND = 'fpMotorWizPending';  // per board: a setup that stopped between detection and the safe-current write
const UNDO = 'fpMotorWizUndo';      // per board: motor settings (base64) from before the wizard's first write

// ---------- presets ----------
// maxA / absA / battA: the highest motor, absolute and battery current the wizard
// will ever write for this controller. src: where the numbers come from.
export const CONTROLLERS = [
  { id: 'xrv', name: 'Floatwheel XRV kit', hw: /xrv/i, maxA: 120, absA: 180, battA: 80, maxS: 20, src: 'FloPilot limit (maker rating not checked)' },
  { id: 'gtv', name: 'Floatwheel GTV kit', hw: /gtv/i, maxA: 120, absA: 180, battA: 80, maxS: 20, src: 'FloPilot limit (maker rating not checked)' },
  { id: 'pintv', name: 'Floatwheel PintV kit', hw: /pintv/i, maxA: 120, absA: 180, battA: 60, maxS: 20, src: 'FloPilot limit (maker rating not checked)' },
  { id: 'adv2', name: 'Floatwheel ADV2', hw: /adv ?2/i, maxA: 180, absA: 260, battA: 120, maxS: 20, src: 'FloPilot limit (maker rating not checked)' },
  { id: 'adv', name: 'Floatwheel ADV', hw: /\badv\b/i, maxA: 160, absA: 240, battA: 100, maxS: 20, src: 'FloPilot limit (maker rating not checked)' },
  { id: 'atom', name: 'Floatwheel Atom', hw: /atom/i, maxA: 95, absA: 150, battA: 60, maxS: 20, src: 'FloPilot limit (maker rating not checked)' },
  { id: 'thor300', name: 'Fungineers Thor 300', hw: /thor.?300/i, maxA: 200, absA: 300, battA: 120, maxS: 20, src: 'Fungineers: FETs tested to 300 A' },
  { id: 'thor301', name: 'Fungineers Thor 301', hw: /thor.?301/i, maxA: 200, absA: 300, battA: 120, maxS: 20, src: 'As the Thor 300 (maker rating not checked)' },
  { id: 'thor400', name: 'Fungineers Thor 400', hw: /thor.?400/i, maxA: 260, absA: 400, battA: 150, maxS: 32, src: 'Fungineers: 400 A absolute max, 32S' },
  { id: 'lf3', name: 'Little FOCer v3 / v3.1', hw: /focer|lfoc|\blf3/i, maxA: 160, absA: 250, battA: 100, maxS: 20, src: 'Maker: 250 A peak phase, 100 A battery, 84 V' },
  { id: 'other', name: 'Other VESC controller', hw: null, maxA: 120, absA: 180, battA: 80, maxS: 20, src: 'FloPilot limit for an unknown controller' },
];
// motor current presets: usual top current (motorcheck.js MOTORS.amps), regen the same, absolute 1.5x
export const MOTOR_PRESETS = MOTORS.map(m => ({ id: m.id, name: m.name, boards: m.boards, iMax: m.amps, iMin: -m.amps, abs: Math.round(m.amps * 1.5), poles: 30 }));
export const TIRES = [['10.2" (260 mm) Pint', 0.260], ['10.5" (267 mm)', 0.267], ['11" (279 mm)', 0.279], ['11.5" (292 mm) XR / GT', 0.292]];
// cells: capacity and FloPilot's guide amps per cell for a balance board (the rider can change the total)
export const CELLS = [
  { id: 'vtc5d', name: 'Sony VTC5D (18650)', ah: 2.8, a: 30 },
  { id: 'vtc6', name: 'Sony VTC6 (18650)', ah: 3.0, a: 20 },
  { id: 'hg2', name: 'LG HG2 (18650)', ah: 3.0, a: 20 },
  { id: 'p28a', name: 'Molicel P28A (18650)', ah: 2.8, a: 30 },
  { id: '30q', name: 'Samsung 30Q (18650)', ah: 3.0, a: 15 },
  { id: '40t', name: 'Samsung 40T (21700)', ah: 4.0, a: 30 },
  { id: '50s', name: 'Samsung 50S (21700)', ah: 5.0, a: 25 },
  { id: 'p42a', name: 'Molicel P42A (21700)', ah: 4.2, a: 35 },
  { id: 'p45b', name: 'Molicel P45B (21700)', ah: 4.5, a: 40 },
  { id: 'p50b', name: 'Molicel P50B (21700)', ah: 5.0, a: 45 },
];
export const PACKS = [
  { id: 'pint', name: 'Onewheel Pint stock (15s1p VTC5D)', s: 15, p: 1, cell: 'vtc5d' },
  { id: 'xr', name: 'Onewheel XR / Pint X stock (15s2p VTC6)', s: 15, p: 2, cell: 'vtc6' },
  { id: 'custom', name: 'My own pack (pick cells, S and P)', s: 18, p: 2, cell: 'p28a' },
];
export const CUT_START = 2.7, CUT_END = 2.5;  // V per cell: VESC eases off the current from start to end
// detection settings: VESC Tool's "E-Bike DD hub motor" entry (closest to a balance board hub)
export const DETECT = { powerLoss: 150, openloopErpm: 300, slErpm: 2000 };
export const DIR_DUTY = 0.1, DIR_MS = 2000;  // as VESC Tool's direction test

export function guessController(hw) {
  const h = String(hw || '');
  return (CONTROLLERS.find(c => c.hw && c.hw.test(h)) || CONTROLLERS[CONTROLLERS.length - 1]).id;
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// motor preset + controller -> currents (A), clamped to the controller
export function motorLimits(motorId, ctrlId, want) {
  const m = MOTOR_PRESETS.find(x => x.id === motorId) || MOTOR_PRESETS[0];
  const c = CONTROLLERS.find(x => x.id === ctrlId) || CONTROLLERS[CONTROLLERS.length - 1];
  const iMax = clamp(Math.round(want || m.iMax), 20, c.maxA);
  return { iMax, iMin: -iMax, abs: clamp(Math.round(iMax * 1.5), iMax + 10, c.absA), capped: (want || m.iMax) > c.maxA };
}
// pack -> battery currents, cut-offs and capacity
export function batteryLimits(pack, ctrlId, wantA) {
  const cell = CELLS.find(x => x.id === pack.cell) || CELLS[0];
  const c = CONTROLLERS.find(x => x.id === ctrlId) || CONTROLLERS[CONTROLLERS.length - 1];
  const s = clamp(Math.round(pack.s), 10, 32), p = clamp(Math.round(pack.p), 1, 6);
  const guide = cell.a * p;
  const iIn = clamp(Math.round(wantA || guide), 10, c.battA);
  return { s, p, cell, guide, iIn, iInMin: -iIn, cutStart: +(CUT_START * s).toFixed(1), cutEnd: +(CUT_END * s).toFixed(1),
    ah: +(cell.ah * p).toFixed(1), full: +(4.2 * s).toFixed(1), tooMany: s > c.maxS, capped: (wantA || guide) > c.battA };
}
// current controller gains from the time constant (as VESC's own calculation): KP = L / tc, KI = R / tc
export function kpki(lHenry, rOhm, tcUs) {
  const tc = tcUs * 1e-6;
  return { kp: +(lHenry / tc).toFixed(4), ki: +(rOhm / tc).toFixed(2) };
}

// ---------- packets ----------
const i32 = v => { const x = Math.round(v) | 0; return [(x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255]; };
export const disablePkt = ms => [Comm.appDisableOutput, 0, ...i32(ms)];
export const dutyPkt = d => [Comm.setDuty, ...i32(d * 1e5)];
export const currentPkt = a => [Comm.setCurrent, ...i32(a * 1e3)];
export function detectPkt(b) {
  return [Comm.detectAllFoc, 0, ...i32(DETECT.powerLoss * 1e3), ...i32(b.iInMin * 1e3), ...i32(b.iIn * 1e3), ...i32(DETECT.openloopErpm * 1e3), ...i32(DETECT.slErpm * 1e3)];
}
// direction test: duty at time t (ms), ramped up over the first half as VESC Tool does
export function dirDuty(t, ms, duty) {
  const d = 2 * duty * t / ms;
  return Math.abs(d) > Math.abs(duty) ? duty : d;
}
// COMM_DETECT_APPLY_ALL_FOC result -> '' (ok) or why it failed (as VESC Tool's list)
const FAULTS = ['', 'over voltage', 'under voltage', 'DRV error', 'absolute over current', 'controller over temperature', 'motor over temperature',
  'gate driver over voltage', 'gate driver under voltage', 'MCU under voltage', 'watchdog reset', 'encoder error', 'encoder error', 'encoder error',
  'current sensor offset error', 'current sensor offset error', 'current sensor offset error', 'current sensor offset error', 'current sensor offset error',
  'phase filter error'];
export function detectError(code) {
  if (code >= 0) return '';
  if (code === -1) return 'A fault is active on the controller. Check DATA for the fault, fix it, then try again.';
  if (code === -10) return 'Flux linkage detection failed: the wheel couldn\'t spin freely, or a phase wire is loose.';
  if (code === -100) return 'Detection failed without a fault. Check the wheel spins freely and try again.';
  if (code > -100 && code < -100 + FAULTS.length) return 'Detection stopped with a fault: ' + FAULTS[code + 100] + '.';
  return 'Detection failed (code ' + code + ').';
}

// ---------- the plan: what the last step writes ----------
// st: wizard choices; cur(k): the board's current value. Returns [{k, label, unit, old, val}] (only real changes)
export function plan(st, cur) {
  const m = motorLimits(st.motor, st.ctrl, st.iMax);
  const bt = batteryLimits(st.pack, st.ctrl, st.iIn);
  const v = [
    ['l_current_max', 'Motor current max', 'A', m.iMax], ['l_current_min', 'Motor current max brake', 'A', m.iMin],
    ['l_abs_current_max', 'Absolute max current', 'A', m.abs],
    ['l_in_current_max', 'Battery current max', 'A', bt.iIn], ['l_in_current_min', 'Battery current max regen', 'A', bt.iInMin],
    ['l_battery_cut_start', 'Battery cut-off start', 'V', bt.cutStart], ['l_battery_cut_end', 'Battery cut-off end', 'V', bt.cutEnd],
    ['si_battery_cells', 'Battery cells in series', '', bt.s], ['si_battery_ah', 'Battery capacity', 'Ah', bt.ah],
    ['si_motor_poles', 'Motor poles', '', clamp(Math.round(st.poles || 30), 2, 100)], ['si_wheel_diameter', 'Wheel diameter', 'mm', st.tire],
  ];
  const t = st.tune || {};
  if (t.obsHalf && cur('foc_observer_gain') > 0) v.push(['foc_observer_gain', 'Observer gain', '', +(cur('foc_observer_gain') / 2).toFixed(4)]);
  if (t.fwOff) v.push(['foc_fw_current_max', 'Field weakening current', 'A', 0]);
  if (t.erpm) { v.push(['foc_sl_erpm', 'Sensorless ERPM', '', 2000]); v.push(['foc_hall_interp_erpm', 'Hall interpolation ERPM', '', 250]); }
  if (t.temps) v.push(['l_temp_fet_start', 'Controller temp limit start', '°C', 70], ['l_temp_fet_end', 'Controller temp limit end', '°C', 80],
    ['l_temp_motor_start', 'Motor temp limit start', '°C', 80], ['l_temp_motor_end', 'Motor temp limit end', '°C', 90]);
  return v.map(([k, label, unit, val]) => ({ k, label, unit, old: cur(k), val }))
    .filter(r => r.old === undefined || Math.abs(r.old - r.val) > (r.k === 'si_wheel_diameter' ? 0.0005 : 0.01));
}
// the values written right after detection, so the board never keeps the detection's low currents
export function afterDetect(st) {
  const m = motorLimits(st.motor, st.ctrl, st.iMax);
  return { l_current_max: m.iMax, l_current_min: m.iMin, l_abs_current_max: m.abs };
}
// the values written just before detection: the chosen pack (correct cut-offs and battery currents)
export function beforeDetect(st) {
  const bt = batteryLimits(st.pack, st.ctrl, st.iIn);
  return { l_in_current_max: bt.iIn, l_in_current_min: bt.iInMin, l_battery_cut_start: bt.cutStart, l_battery_cut_end: bt.cutEnd, si_battery_cells: bt.s, si_battery_ah: bt.ah };
}
export const sameVals = (mc, vals) => Object.entries(vals).every(([k, v]) => { const x = mc.get(k); return x !== undefined && Math.abs(x - v) < (Math.abs(v) > 10 ? 0.05 : 0.002); });

// ---------- UI ----------
const CSS = `
#fpMotorWiz { position: fixed; inset: 0; z-index: 9400; background: rgba(6,2,14,.92); display: flex; align-items: center; justify-content: center; padding: 12px; }
#fpMotorWiz .box { width: min(95vw, 460px); max-height: 90vh; overflow: auto; border: 2px solid #b14cff; border-radius: 14px; background: #0b0718; padding: 14px; color: #ead6ff; font-size: 14px; }
#fpMotorWiz h3 { margin: 0 0 2px; text-align: center; font: 700 15px Orbitron, monospace; letter-spacing: 2px; color: #39ff7a; }
#fpMotorWiz .stp { text-align: center; font: 700 10px Orbitron, monospace; letter-spacing: 2px; color: #9a86c8; margin-bottom: 10px; }
#fpMotorWiz .dots { display: flex; gap: 4px; justify-content: center; margin: 4px 0 10px; }
#fpMotorWiz .dots i { width: 18px; height: 4px; border-radius: 2px; background: #3d2266; }
#fpMotorWiz .dots i.on { background: #39ff7a; }
#fpMotorWiz .opt { border: 1px solid #3d2266; border-radius: 10px; padding: 9px 10px; margin: 6px 0; cursor: pointer; }
#fpMotorWiz .opt.sel { border-color: #39ff7a; box-shadow: 0 0 10px rgba(57,255,122,.25); }
#fpMotorWiz .opt small, #fpMotorWiz .note { display: block; color: #9a86c8; font-size: 11px; }
#fpMotorWiz .warn { border: 1.5px solid #ff2b6e; border-radius: 10px; padding: 9px 10px; color: #ffc2d4; margin: 8px 0; }
#fpMotorWiz .ok { color: #39ff7a; } #fpMotorWiz .near { color: #ffb020; } #fpMotorWiz .off { color: #ff2b6e; }
#fpMotorWiz .b { display: inline-block; cursor: pointer; font: 700 10px Orbitron, monospace; letter-spacing: 1px; padding: 8px 13px; border-radius: 999px; border: 1.5px solid #b14cff; color: #ead6ff; margin: 3px; user-select: none; }
#fpMotorWiz .b.go { border-color: #39ff7a; color: #39ff7a; } #fpMotorWiz .b.red { border-color: #ff2b6e; color: #ff2b6e; }
#fpMotorWiz .b.dis { opacity: .35; pointer-events: none; }
#fpMotorWiz .nav { display: flex; justify-content: space-between; align-items: center; margin-top: 12px; }
#fpMotorWiz .row { display: flex; align-items: center; gap: 8px; margin: 7px 0; }
#fpMotorWiz .row label { flex: 1; }
#fpMotorWiz input[type=number], #fpMotorWiz select { background: #120624; color: #fff; border: 1px solid #b14cff; border-radius: 6px; padding: 4px 6px; width: 92px; }
#fpMotorWiz select { width: auto; max-width: 62%; }
#fpMotorWiz table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
#fpMotorWiz td { padding: 3px 2px; border-bottom: 1px solid #22143d; }
#fpMotorWiz .chk { display: flex; gap: 8px; align-items: flex-start; margin: 7px 0; }
#fpMotorWiz .bar { height: 6px; border-radius: 3px; background: #22143d; overflow: hidden; margin: 8px 0; }
#fpMotorWiz .bar i { display: block; height: 100%; background: #39ff7a; transition: width .3s; }`;

const STEPS = ['START', 'CONTROLLER', 'MOTOR', 'BATTERY', 'DETECT', 'DIRECTION', 'FINE-TUNE', 'REVIEW'];
const read = k => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch (e) { return {}; } };
const keep = (k, o) => { try { localStorage.setItem(k, JSON.stringify(o)); } catch (e) {} };
const b64 = u8 => btoa(String.fromCharCode(...u8));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function initMotorWiz(link, toast) {
  const st0 = document.createElement('style'); st0.textContent = CSS; document.head.appendChild(st0);
  let w = null, st = null, busy = '', timer = null, spin = false;
  const mc = () => window.RF_MC;
  const id = () => link.deviceId || link.name || 'board';
  const demo = () => !(link.board && link.live);

  // the board is stopped, nobody on it, data fresh -> '' or why not
  function notReady() {
    if (demo()) return '';
    const b = link.board;
    if (b.pkgState === 3) return 'Stop riding first';
    if (b.fpState) return 'Nobody on the board: a footpad is pressed';
    const pkg = !!(b.pkg && !b.packageMissing);
    if (pkg && Date.now() - (b.lastRt || 0) > 2000) return 'No live data from the board yet';
    const v = b.vals || {};
    if (Number.isFinite(v.speedMs) && Math.abs(v.speedMs) > 0.3 && !spin) return 'The wheel is turning: wait until it stops';
    return '';
  }

  function fresh() {
    const b = link.board;
    const hw = b && b.fw ? b.fw.hw : '';
    const ctrl = guessController(hw + ' ' + (link.name || ''));
    return { i: 0, ctrl, hw, motor: 'hc', iMax: 0, poles: 30, tire: 0.292, tireKeep: 0, pack: { ...PACKS[2] }, packId: 'custom', iIn: 0,
      ok1: false, ok2: false, backed: false, undo: '', det: null, detRes: null, detAt: 0, dirTested: { f: false, r: false }, invert: null, tune: {}, written: false };
  }

  async function open() {
    if (!w) { w = document.createElement('div'); w.id = 'fpMotorWiz'; }
    if (!w.isConnected) document.body.appendChild(w);
    if (!st || st.written) st = fresh();
    // what the board has now: poles, wheel, pack, motor
    const m = mc();
    if (!demo() && m) {
      m.attach(link.board);
      if (await m.read()) {
        const v = readValues(m);
        if (v.poles >= 2) st.poles = v.poles;
        const d = m.get('si_wheel_diameter');
        if (d > 0.15 && d < 0.4) { st.tire = d; st.tireKeep = d; }
        const s = m.get('si_battery_cells');
        if (s >= 10 && s <= 32) st.pack.s = s;
        st.invert = !!m.get('m_invert_direction');
        if (v.r > 0 && v.flux > 0) { const r = checkMotor(v); if (r.match && r.match.length) st.motor = r.match[0].id; }
      }
    }
    if (st.invert === null) st.invert = false;
    draw();
  }
  function close() {
    if (busy || spin) { toast('Wait until this step finishes'); return; }
    if (st && st.det && !st.written) {
      if (!confirm('Motor setup isn\'t finished.\n\nThe motor detection is saved on the board with your motor and battery currents, but the last step (review + write) hasn\'t run.\n\nClose anyway? You can come back, or UNDO from the start page.')) return;
    }
    clearInterval(timer); timer = null;
    if (w) w.remove();
  }

  const opt = (sel, key, val, name, small) => '<div class="opt' + (sel ? ' sel' : '') + '" data-' + key + '="' + esc(val) + '"><b>' + esc(name) + '</b>' + (small ? '<small>' + esc(small) + '</small>' : '') + '</div>';
  const ctrlOf = () => CONTROLLERS.find(c => c.id === st.ctrl) || CONTROLLERS[CONTROLLERS.length - 1];

  function page() {
    const c = ctrlOf();
    switch (STEPS[st.i]) {
      case 'START': {
        const why = notReady();
        const pend = read(PEND)[id()];
        const und = read(UNDO)[id()];
        return '<p>Sets up your controller for your motor and battery, measures the motor (FOC detection) and checks the wheel turns the right way. About 5 minutes.</p>'
          + (demo() ? '<div class="warn">DEMO: no board connected. Try the steps; nothing is sent.</div>' : '')
          + (pend ? '<div class="warn"><b>Last setup didn\'t finish.</b> The motor may still have detection\'s low currents. <span class="b go" data-act="finish">FINISH IT NOW</span></div>' : '')
          + '<div class="warn"><b>The wheel will spin.</b> Put the board on a stand or on its side with the wheel off the ground and free to turn. Keep hands, feet, cables and pets away from the tire.</div>'
          + '<div class="chk"><input type="checkbox" id="mwOk1"' + (st.ok1 ? ' checked' : '') + '><label for="mwOk1">The wheel is off the ground and free to spin</label></div>'
          + '<div class="chk"><input type="checkbox" id="mwOk2"' + (st.ok2 ? ' checked' : '') + '><label for="mwOk2">Nobody is on the board, it\'s powered on and connected</label></div>'
          + (why ? '<p class="near">' + esc(why) + '</p>' : '')
          + '<p class="note">A backup of your board (Refloat, motor and app settings) is saved on this phone before anything changes.</p>'
          + (und && !demo() ? '<p style="text-align:center"><span class="b red" data-act="undo">UNDO LAST MOTOR SETUP</span></p><p class="note" style="text-align:center">Puts the motor settings back to how they were on ' + esc(new Date(und.t).toLocaleString()) + '.</p>' : '');
      }
      case 'CONTROLLER':
        return '<p>Which controller is in your board?' + (st.hw ? ' It reports <b>' + esc(st.hw) + '</b>.' : '') + '</p>'
          + CONTROLLERS.map(x => opt(x.id === st.ctrl, 'ctrl', x.id, x.name, 'Up to ' + x.maxA + ' A motor, ' + x.absA + ' A absolute, ' + x.battA + ' A battery, ' + x.maxS + 'S · ' + x.src)).join('')
          + '<p class="note">These are the highest values FloPilot will write for this controller.</p>';
      case 'MOTOR': {
        const ml = motorLimits(st.motor, st.ctrl, st.iMax);
        const circ = Math.PI * st.tire;
        return '<p>Which motor?</p>' + MOTOR_PRESETS.map(x => opt(x.id === st.motor, 'motor', x.id, x.name, (x.boards ? x.boards + ' · ' : '') + x.iMax + ' A')).join('')
          + '<div class="row"><label>Motor current max (A)</label><input type="number" id="mwImax" min="20" max="' + c.maxA + '" value="' + ml.iMax + '"></div>'
          + '<p class="note">Brake the same, absolute max ' + ml.abs + ' A.' + (ml.capped ? ' Capped by the ' + esc(c.name) + '.' : '') + ' More current = more torque and more heat.</p>'
          + '<div class="row"><label>Motor poles</label><input type="number" id="mwPoles" min="2" max="100" step="2" value="' + st.poles + '"></div>'
          + '<p class="note">30 for the balance board hubs in this list. Only speed and distance use it.</p>'
          + '<div class="row"><label>Tire</label><select id="mwTire">' + (st.tireKeep && !TIRES.some(t => Math.abs(t[1] - st.tireKeep) < 0.0005) ? '<option value="' + st.tireKeep + '" selected>Keep ' + Math.round(st.tireKeep * 1000) + ' mm (set now)</option>' : '')
          + TIRES.map(([n, d]) => '<option value="' + d + '"' + (Math.abs(d - st.tire) < 0.0005 ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></div>'
          + '<p class="note">Wheel roll-out ' + (circ * 39.37).toFixed(1) + ' in (' + Math.round(circ * 1000) + ' mm) per turn: speed, distance and MAX SPEED use it.</p>';
      }
      case 'BATTERY': {
        const bt = batteryLimits(st.pack, st.ctrl, st.iIn);
        return '<p>Your battery pack</p>' + PACKS.map(x => opt(x.id === st.packId, 'pack', x.id, x.name, '')).join('')
          + '<div class="row"><label>Cells</label><select id="mwCell">' + CELLS.map(x => '<option value="' + x.id + '"' + (x.id === st.pack.cell ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select></div>'
          + '<div class="row"><label>In series (S)</label><input type="number" id="mwS" min="10" max="32" value="' + bt.s + '"></div>'
          + '<div class="row"><label>In parallel (P)</label><input type="number" id="mwP" min="1" max="6" value="' + bt.p + '"></div>'
          + (bt.tooMany ? '<div class="warn">' + bt.s + 'S (' + bt.full + ' V full) is more than the ' + esc(c.name) + ' takes (' + c.maxS + 'S). Check your controller before going on.</div>' : '')
          + '<div class="row"><label>Battery current max (A)</label><input type="number" id="mwIin" min="10" max="' + c.battA + '" value="' + bt.iIn + '"></div>'
          + '<p class="note">Guide: ' + bt.cell.a + ' A per cell × ' + bt.p + 'P = ' + bt.guide + ' A' + (bt.capped ? ', capped at ' + c.battA + ' A by the controller' : '') + '. Regen the same. Too low = less power at speed; too high wears the pack.</p>'
          + '<table><tr><td>Full charge</td><td>' + bt.full + ' V</td></tr><tr><td>Cut-off start / end</td><td>' + bt.cutStart + ' V / ' + bt.cutEnd + ' V (' + CUT_START + ' / ' + CUT_END + ' V per cell)</td></tr><tr><td>Capacity</td><td>' + bt.ah + ' Ah</td></tr></table>'
          + '<p class="note">The cut-offs are the controller\'s last protection: set Refloat\'s low-voltage pushback above them so the board warns you first.</p>';
      }
      case 'DETECT': {
        if (busy === 'detect') {
          const t = Math.round((Date.now() - st.detAt) / 1000);
          const v = link.board && link.board.vals ? link.board.vals : {};
          return '<p><b>Measuring the motor…</b> The wheel spins a few times and stops. Don\'t touch the board.</p>'
            + '<div class="bar"><i style="width:' + Math.min(100, t / 60 * 100) + '%"></i></div><p class="note">' + t + ' s (usually under a minute)' + (Number.isFinite(v.currentMotor) ? ' · motor ' + v.currentMotor.toFixed(1) + ' A' : '') + '</p>';
        }
        let h = '<p>FOC detection measures your motor (resistance, inductance, flux linkage) and finds the hall sensors, so the controller can drive it smoothly.</p>'
          + '<div class="warn">The wheel spins on its own for up to a minute. RF Glow / Refloat pauses meanwhile and comes back by itself (at the latest after 3 minutes, also if the phone disconnects).</div>'
          + '<p class="note">Just before it, the battery settings from the last step are written. Right after it, your motor currents (' + motorLimits(st.motor, st.ctrl, st.iMax).iMax + ' A) are written back: detection sets them low.</p>';
        if (st.detRes) {
          const r = st.detRes;
          h += '<p style="font-weight:700" class="' + r.level + '">' + esc(r.verdict) + '</p>';
          if (r.rows.length) h += '<table><tr style="opacity:.7"><td></td><td>MEASURED</td><td>TYPICAL</td></tr>' + r.rows.map(x => '<tr><td><span class="' + x.grade + '">●</span> ' + esc(x.label) + '</td><td>' + x.value + ' ' + x.unit + '</td><td style="opacity:.8">' + x.range + '</td></tr>').join('') + '</table>';
          h += '<ul style="padding-left:18px;margin:8px 0">' + r.notes.map(n => '<li class="' + n.grade + '" style="margin-bottom:4px">' + esc(n.text) + '</li>').join('') + '</ul>';
        } else if (st.detErr) h += '<p class="off">' + esc(st.detErr) + '</p>';
        h += '<p style="text-align:center"><span class="b ' + (st.detRes ? '' : 'go') + '" data-act="detect">' + (st.detRes || st.detErr ? 'RUN AGAIN' : 'RUN DETECTION') + '</span>'
          + (st.detRes && !demo() ? '<span class="b red" data-act="undo">UNDO</span>' : '') + '</p>';
        return h;
      }
      case 'DIRECTION':
        return '<p>Check the wheel turns the right way. Each test spins it gently for 2 seconds.</p>'
          + '<p><b>FORWARD</b> should turn the wheel as if the board rolls toward the nose (the end with the white headlight). Hold the board right side up for this.</p>'
          + '<p style="text-align:center"><span class="b go' + (spin ? ' dis' : '') + '" data-act="fwd">TEST FORWARD</span><span class="b' + (spin ? ' dis' : '') + '" data-act="rev">TEST REVERSE</span></p>'
          + (spin ? '<p class="near" style="text-align:center">Spinning…</p>' : '')
          + '<div class="chk"><input type="checkbox" id="mwInv"' + (st.invert ? ' checked' : '') + (spin || busy ? ' disabled' : '') + '><label for="mwInv">Invert motor direction (saved right away)</label></div>'
          + '<p class="note">Wrong way on FORWARD? Tick invert, then test again. A board with the wrong direction runs away when you step on: don\'t skip this.</p>';
      case 'FINE-TUNE': {
        const t = st.tune;
        const ck = (k, label, note) => '<div class="chk"><input type="checkbox" data-tune="' + k + '"' + (t[k] ? ' checked' : '') + '><label>' + label + '<span class="note">' + note + '</span></label></div>';
        return '<p>Optional. Leave these off to keep what the board has now.</p>'
          + ck('obsHalf', 'Halve the observer gain', 'Can quiet a motor that sounds rough at low speed. Undo by running detection again.')
          + ck('fwOff', 'Field weakening off', 'Field weakening adds top speed but heat and less headroom. Off is the safe choice.')
          + ck('erpm', 'Hall / sensorless handover: 250 / 2000 ERPM', 'Common values for balance board hubs.')
          + ck('temps', 'Temperature limits: controller 70–80 °C, motor 80–90 °C', 'The controller eases off the current in these ranges. Lower = more margin, but power drops sooner on a hot day.')
          + '<p class="note">The current controller gains were set by the detection (time constant 1000 µs: KP = L / 1 ms, KI = R / 1 ms).</p>';
      }
      case 'REVIEW': {
        if (st.written) return '<p class="ok" style="font-weight:700;text-align:center">✔ MOTOR SETUP DONE</p><p>Everything was written and read back from the board. RF Glow / Refloat is back on.</p>'
          + '<div class="warn">Ride slowly first: check the board balances, brakes and pushes back normally before riding fast.</div>'
          + '<p class="note">Changed your mind? Open this wizard again and tap UNDO on the first page.</p>';
        const m = mc();
        const rows = plan(st, k => (demo() || !m ? undefined : m.get(k)));
        const f = (r, v) => v === undefined ? '–' : (r.k === 'si_wheel_diameter' ? Math.round(v * 1000) : Math.round(v * 100) / 100) + (r.unit ? ' ' + r.unit : '');
        return '<p>What changes on your board:</p>'
          + (rows.length ? '<table><tr style="opacity:.7"><td></td><td>NOW</td><td>NEW</td></tr>' + rows.map(r => '<tr><td>' + esc(r.label) + '</td><td>' + f(r, r.old) + '</td><td class="ok">' + f(r, r.val) + '</td></tr>').join('') + '</table>' : '<p class="ok">Nothing else to change: the board already has these values.</p>')
          + (st.det ? '' : '<p class="near">No detection in this setup: the motor values already on the board are kept.</p>')
          + (st.dirTested.f ? '' : '<p class="near">The FORWARD test hasn\'t been run.</p>')
          + '<p style="text-align:center"><span class="b go" data-act="write">' + (busy === 'write' ? 'WRITING…' : 'WRITE TO BOARD') + '</span></p>'
          + '<p class="note">Board stopped, nobody on it. Read back and checked after writing.</p>';
      }
    }
    return '';
  }

  function canNext() {
    const s = STEPS[st.i];
    if (busy || spin) return false;
    if (s === 'START') return st.ok1 && st.ok2 && !notReady();
    if (s === 'REVIEW') return false;
    return true;
  }
  function draw() {
    if (!w || !st) return;
    const keepScroll = w.querySelector('.box') ? w.querySelector('.box').scrollTop : 0;
    w.innerHTML = '<div class="box"><h3>MOTOR SETUP</h3><div class="dots">' + STEPS.map((_, i) => '<i class="' + (i <= st.i ? 'on' : '') + '"></i>').join('') + '</div>'
      + '<div class="stp">' + (st.i + 1) + ' / ' + STEPS.length + ' · ' + STEPS[st.i] + '</div>' + page()
      + '<div class="nav"><span class="b' + (st.i === 0 || busy || spin ? ' dis' : '') + '" data-act="back">‹ BACK</span><span class="b' + (busy || spin ? ' dis' : '') + '" data-act="close">' + (st.written ? 'DONE' : 'CLOSE') + '</span>'
      + '<span class="b go' + (canNext() ? '' : ' dis') + '" data-act="next"' + (STEPS[st.i] === 'REVIEW' ? ' style="visibility:hidden"' : '') + '>' + (STEPS[st.i] === 'DETECT' && !st.det ? 'SKIP ›' : STEPS[st.i] === 'FINE-TUNE' ? 'REVIEW ›' : 'NEXT ›') + '</span></div></div>';
    const bx = w.querySelector('.box'); bx.scrollTop = keepScroll;
    bind();
  }
  function num(sel, cb) { const e = w.querySelector(sel); if (e) e.onchange = () => { const v = parseFloat(e.value); if (Number.isFinite(v)) cb(v); draw(); }; }
  function bind() {
    w.querySelectorAll('[data-ctrl]').forEach(e => (e.onclick = () => { st.ctrl = e.dataset.ctrl; draw(); }));
    w.querySelectorAll('[data-motor]').forEach(e => (e.onclick = () => { st.motor = e.dataset.motor; st.iMax = 0; draw(); }));
    w.querySelectorAll('[data-pack]').forEach(e => (e.onclick = () => { const p = PACKS.find(x => x.id === e.dataset.pack); st.packId = p.id; if (p.id !== 'custom') st.pack = { ...p }; st.iIn = 0; draw(); }));
    num('#mwImax', v => { st.iMax = v; });
    num('#mwPoles', v => { st.poles = v; });
    num('#mwS', v => { st.pack.s = v; st.packId = 'custom'; });
    num('#mwP', v => { st.pack.p = v; st.packId = 'custom'; st.iIn = 0; });
    num('#mwIin', v => { st.iIn = v; });
    const cell = w.querySelector('#mwCell'); if (cell) cell.onchange = () => { st.pack.cell = cell.value; st.packId = 'custom'; st.iIn = 0; draw(); };
    const tire = w.querySelector('#mwTire'); if (tire) tire.onchange = () => { st.tire = parseFloat(tire.value); draw(); };
    const o1 = w.querySelector('#mwOk1'); if (o1) o1.onchange = () => { st.ok1 = o1.checked; draw(); };
    const o2 = w.querySelector('#mwOk2'); if (o2) o2.onchange = () => { st.ok2 = o2.checked; draw(); };
    const inv = w.querySelector('#mwInv'); if (inv) inv.onchange = () => setInvert(inv.checked);
    w.querySelectorAll('[data-tune]').forEach(e => (e.onchange = () => { st.tune[e.dataset.tune] = e.checked; }));
    w.querySelectorAll('[data-act]').forEach(e => (e.onclick = () => act(e.dataset.act)));
  }
  async function act(a) {
    if (a === 'close') return close();
    if (a === 'back') { if (st.i > 0) st.i--; return draw(); }
    if (a === 'next') {
      if (!canNext()) return;
      if (STEPS[st.i] === 'START' && !st.backed) { if (!(await backupFirst())) return; }
      st.i++; return draw();
    }
    if (a === 'detect') return runDetect();
    if (a === 'fwd' || a === 'rev') return testDir(a === 'fwd' ? 1 : -1);
    if (a === 'write') return writeAll();
    if (a === 'undo') return undo();
    if (a === 'finish') return finishPending();
  }

  // ---------- board steps ----------
  async function backupFirst() {
    if (demo()) { st.backed = true; return true; }
    busy = 'backup'; draw();
    let e = '';
    if (window.RF_BACKUP) e = await window.RF_BACKUP.backup();
    const m = mc();
    if (m) { m.attach(link.board); if (await m.read()) st.undo = b64(m.cfg.raw); }
    busy = '';
    if (!st.undo) { toast(m && m.unknown ? 'This firmware\'s motor settings aren\'t supported yet (VESC 6.05 / 6.06 are)' : 'The board didn\'t send its motor settings: try again'); draw(); return false; }
    const u = read(UNDO); u[id()] = { t: Date.now(), mc: st.undo }; keep(UNDO, u);
    st.backed = true;
    toast(e ? 'Backup: ' + e : 'Backup saved on this phone');
    return true;
  }

  async function runDetect() {
    const why = notReady();
    if (why) { toast(why); return; }
    if (!confirm('Run FOC detection now?\n\nThe wheel will spin on its own for up to a minute.\n\n• Wheel off the ground, free to spin\n• Nobody on the board, hands away from the tire')) return;
    st.detErr = ''; st.detRes = null; busy = 'detect'; st.detAt = Date.now();
    clearInterval(timer); timer = setInterval(draw, 1000); draw();
    let res = null;
    if (demo()) {
      await sleep(4000);
      const m = MOTORS.find(x => x.id === st.motor) || MOTORS[0];
      const mid = k => (m[k][0] + m[k][1]) / 2;
      res = checkMotor({ r: mid('r'), l: mid('l'), flux: mid('flux'), ldlq: m.ldlq ? mid('ldlq') : 0, poles: 30, motorType: 2, sensorMode: 2, hall: [255, 1, 3, 2, 5, 6, 4, 255], iMax: m.amps, iAbs: m.amps * 1.5 }, m.id);
    } else {
      const m = mc(), b = link.board;
      m.attach(b);
      const e1 = await m.write(beforeDetect(st), x => sameVals(x, beforeDetect(st)));
      if (e1) { st.detErr = 'Battery settings: ' + e1; return endDetect(); }
      const p = read(PEND); p[id()] = { t: Date.now(), vals: afterDetect(st) }; keep(PEND, p);
      b.send(disablePkt(180000));
      await sleep(150);
      const code = await new Promise(done => {
        const t0 = Date.now();
        const iv = setInterval(() => { if (!link.live || link.board !== b) { clearInterval(iv); done('link'); } else if (Date.now() - t0 > 180000) { clearInterval(iv); done('time'); } }, 250);
        b.onDetect = c => { clearInterval(iv); b.onDetect = null; done(c); };
        b.send(detectPkt(batteryLimits(st.pack, st.ctrl, st.iIn)));
      });
      if (code === 'link') { st.detErr = 'The board disconnected during detection. RF Glow / Refloat comes back by itself within 3 minutes. Reconnect and open MOTOR SETUP again to finish (the motor currents still need writing).'; return endDetect(); }
      b.send(disablePkt(0));  // package back on now
      if (code === 'time') { st.detErr = 'No answer from the board after 3 minutes. Check DATA for a fault, then try again.'; return endDetect(); }
      const err = detectError(code);
      if (err) { st.detErr = err; clearPend(); return endDetect(); }
      await sleep(500);
      const vals = afterDetect(st);
      const e2 = await m.write(vals, x => sameVals(x, vals));
      if (e2) { st.detErr = 'Detection done, but writing your motor currents failed: ' + e2 + '. Don\'t ride: tap RUN AGAIN or UNDO.'; return endDetect(); }
      clearPend();
      res = checkMotor(readValues(m), st.motor);
    }
    st.det = true; st.detRes = res;
    endDetect();
  }
  function endDetect() { busy = ''; clearInterval(timer); timer = null; draw(); }
  function clearPend() { const p = read(PEND); delete p[id()]; keep(PEND, p); }

  async function finishPending() {
    const p = read(PEND)[id()];
    if (!p || demo()) return;
    const why = notReady(); if (why) { toast(why); return; }
    busy = 'write'; draw();
    const m = mc(); m.attach(link.board);
    const e = await m.write(p.vals, x => sameVals(x, p.vals));
    busy = '';
    if (e) toast(e); else { clearPend(); toast('Motor currents written: ' + p.vals.l_current_max + ' A'); }
    draw();
  }

  async function testDir(sign) {
    const why = notReady(); if (why) { toast(why); return; }
    if (!confirm('Spin the wheel ' + (sign > 0 ? 'FORWARD' : 'REVERSE') + ' for 2 seconds?\n\nWheel off the ground, hands away from the tire.')) return;
    spin = true; draw();
    if (demo()) await sleep(DIR_MS);
    else {
      const b = link.board;
      b.send(disablePkt(DIR_MS + 1500));
      await sleep(100);
      const t0 = Date.now();
      while (Date.now() - t0 < DIR_MS) {
        if (!link.live || link.board !== b) break;  // the firmware stops the motor by itself when the commands stop
        b.send(dutyPkt(sign * dirDuty(Date.now() - t0, DIR_MS, DIR_DUTY)));
        await sleep(40);
      }
      if (link.live) { b.send(currentPkt(0)); await sleep(60); b.send(currentPkt(0)); }
      await sleep(900);
      if (link.live) b.send(disablePkt(0));
    }
    st.dirTested[sign > 0 ? 'f' : 'r'] = true;
    spin = false; draw();
  }

  async function setInvert(on) {
    if (demo()) { st.invert = on; st.dirTested = { f: false, r: false }; return draw(); }
    const why = notReady(); if (why) { toast(why); return draw(); }
    busy = 'write'; draw();
    const m = mc(); m.attach(link.board);
    const e = await m.write({ m_invert_direction: on ? 1 : 0 }, x => !!x.get('m_invert_direction') === on);
    busy = '';
    if (e) toast(e); else { st.invert = on; st.dirTested = { f: false, r: false }; toast(on ? 'Motor direction inverted: test again' : 'Motor direction normal: test again'); }
    draw();
  }

  async function writeAll() {
    if (busy) return;
    const why = notReady(); if (why) { toast(why); return; }
    const m = mc();
    const rows = plan(st, k => (demo() || !m ? undefined : m.get(k)));
    if (!confirm('Write ' + rows.length + ' motor setting' + (rows.length === 1 ? '' : 's') + ' to the board?\n\nBoard stopped, nobody on it.')) return;
    if (demo()) { st.written = true; toast('DEMO: nothing was written'); return draw(); }
    busy = 'write'; draw();
    m.attach(link.board);
    const vals = {};
    rows.forEach(r => { vals[r.k] = r.val; });
    const e = rows.length ? await m.write(vals, x => sameVals(x, vals)) : '';
    busy = '';
    if (e) { toast(e); return draw(); }
    if (link.board) link.board.send(disablePkt(0));
    st.written = true;
    toast('Motor setup written and checked');
    draw();
  }

  async function undo() {
    const u = read(UNDO)[id()];
    if (!u || demo()) return;
    const why = notReady(); if (why) { toast(why); return; }
    if (!confirm('Put the motor settings back to how they were on ' + new Date(u.t).toLocaleString() + '?\n\nBoard stopped, nobody on it.')) return;
    busy = 'write'; draw();
    const m = mc(); m.attach(link.board);
    const raw = unb64(u.mc);
    let e = '';
    if (!(await m.read()) || !m.cfg) e = 'The board didn\'t send its motor settings';
    else if (m.cfg.signature !== new DataView(raw.buffer).getUint32(0)) e = 'This backup is from another firmware: not restored';
    else if (!(await m.ask('write', [Comm.setMcconf, ...raw], 4000))) e = 'The board didn\'t confirm the motor settings';
    busy = '';
    if (e) toast(e);
    else { clearPend(); st = fresh(); toast('Motor settings restored'); await open(); return; }
    draw();
  }

  // a setup that stopped between detection and writing the currents: tell the rider once per connect
  let told = '';
  setInterval(() => {
    if (!link.live || !link.deviceId) { told = ''; return; }
    if (told === link.deviceId) return;
    told = link.deviceId;
    if (read(PEND)[link.deviceId]) toast('Motor setup didn\'t finish on this board: ☰ › MOTOR SETUP to finish it before riding');
  }, 3000);

  window.RF_MOTOR_WIZ = { open };
}
