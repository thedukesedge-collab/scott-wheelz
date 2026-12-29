// SPDX-License-Identifier: GPL-3.0-or-later
// Tune Archive safety and clean applying (2026-12-28), and the stance fix for
// RIDE MODES. Pure functions: control.js shows the choices and writes the
// result through ledSync.writeValues (board stopped only).
// - Motor calibration (ATR amps per acceleration) is motor- and tire-specific:
//   kept from the board unless the rider chooses the tune's.
// - Safety settings (fault angles / delays, start-up, brake current) are kept
//   unless the rider chooses to apply them too, after seeing the list.
// - "Start from stock": every feel setting the archive's tunes use goes back to
//   Refloat's own default first, so blank cells don't mix in the previous tune.
// - checkTune(): settings that can't work as set (a stance or turn tilt whose
//   speed is 0), and very low stiffness.
import DEF from './refloat-defaults.json';

export const MOTOR = ['atr_amps_accel_ratio', 'atr_amps_decel_ratio'];
export const isSafety = k => /^fault_|^startup_/.test(k) || k === 'brake_current';
const WORDS = {
  fault_pitch: 'Fault angle, pitch (°)', fault_roll: 'Fault angle, roll (°)',
  fault_delay_pitch: 'Fault delay, pitch (ms)', fault_delay_roll: 'Fault delay, roll (ms)',
  fault_delay_switch_half: 'Fault delay, one footpad (ms)', fault_delay_switch_full: 'Fault delay, both footpads (ms)',
  fault_adc_half_erpm: 'One-footpad fault below (ERPM)', fault_is_dual_switch: 'POSI (dual switch)',
  fault_moving_fault_disabled: 'DMF (no footpad fault while moving)', fault_darkride_enabled: 'Dark ride',
  fault_reversestop_enabled: 'Reverse stop', startup_pitch_tolerance: 'Start-up pitch tolerance (°)',
  startup_roll_tolerance: 'Start-up roll tolerance (°)', startup_speed: 'Start-up speed (°/s)',
  startup_click_current: 'Start-up click (A)', startup_softstart_enabled: 'Soft start',
  startup_simplestart_enabled: 'Simple start', startup_pushstart_enabled: 'Push start',
  startup_dirtylandings_enabled: 'Dirty landings', brake_current: 'Brake current when idle (A)',
};
export const safetyWord = k => WORDS[k] || k;
const num = v => (typeof v === 'boolean' ? (v ? 1 : 0) : +v);
const differs = (a, b) => Math.abs(num(a) - num(b)) > 1e-6;
export const defaultsFor = line => DEF[line === '1.3' ? '1.3' : '1.2'];

// What applying `settings` would write.
// board: { get(k), has(k) }, isTune(k), opts: { line, clean, useMotor, useSafety, keys (all archive keys) }
export function planTune(settings, board, isTune, opts = {}) {
  const def = defaultsFor(opts.line), vals = {}, ok = k => isTune(k) && board.has(k);
  if (opts.clean) {
    for (const k of opts.keys || Object.keys(settings)) {
      if (ok(k) && !MOTOR.includes(k) && !isSafety(k) && def[k] !== undefined) vals[k] = def[k];
    }
  }
  const motor = [], safety = [];
  for (const [k, v] of Object.entries(settings)) {
    if (!ok(k)) continue;
    if (MOTOR.includes(k)) {
      if (differs(v, board.get(k))) motor.push({ k, to: v, from: board.get(k) });
      if (opts.useMotor) vals[k] = v;
    } else if (isSafety(k)) {
      if (differs(v, board.get(k))) safety.push({ k, to: v, from: board.get(k), word: safetyWord(k) });
      if (opts.useSafety) vals[k] = v;
    } else vals[k] = v;
  }
  return { vals, motor, safety };
}

// warnings for a whole tune (get(k) = the value after applying)
export function checkTune(get) {
  const out = [], g = k => num(get(k) ?? 0);
  if (g('turntilt_strength') !== 0 && get('turntilt_speed') !== undefined && g('turntilt_speed') === 0) {
    out.push({ k: 'turntilt_speed', text: 'Turn tilt is set (' + g('turntilt_strength') + ') but its speed is 0, so it never ramps in.' });
  }
  const stance = g('tiltback_constant') !== 0 || (g('tiltback_variable') !== 0 && g('tiltback_variable_max') !== 0);
  if (stance && get('noseangling_speed') !== undefined && g('noseangling_speed') === 0) {
    out.push({ k: 'noseangling_speed', text: 'A stance / speed tilt is set but nose angling speed is 0, so it never ramps in.' });
  }
  if (get('kp') !== undefined && g('kp') < 8) out.push({ k: 'kp', text: 'Very low stiffness (Angle P ' + g('kp') + '): the board will barely hold the nose up. Try it at walking pace first.' });
  for (const k of ['booster_current', 'brkbooster_current']) {
    if (g(k) >= 30) out.push({ k, text: (k === 'booster_current' ? 'Booster' : 'Brake booster') + ' adds ' + g(k) + ' A suddenly when the nose passes its angle: check your current limits.' });
  }
  return out;
}

// the fixes checkTune() can offer: the dead speed set to Refloat's default
export function fixes(warnings, line) {
  const def = defaultsFor(line), o = {};
  for (const w of warnings) if ((w.k === 'turntilt_speed' || w.k === 'noseangling_speed') && def[w.k]) o[w.k] = def[w.k];
  return o;
}

// RIDE MODES: a stance other than level needs a nose angling speed above 0
export function fixStance(vals, get, line) {
  const st = vals.tiltback_constant;
  if (typeof st !== 'number' || st === 0) return vals;
  const speed = vals.noseangling_speed !== undefined ? vals.noseangling_speed : get('noseangling_speed');
  if (speed !== undefined && num(speed) === 0) vals.noseangling_speed = defaultsFor(line).noseangling_speed || 5;
  return vals;
}
