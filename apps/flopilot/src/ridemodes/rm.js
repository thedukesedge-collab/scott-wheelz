(() => {
const SV = id => document.getElementById(id);
const ic = {
  stiff:'<path d="M4 12h24"/><path d="M8 16l3 4 3-4 3 4 3-4 3 4"/><circle cx="16" cy="12" r="2"/>',
  aggr:'<path d="M5 18h16"/><path d="M3 13h8M2 22h7"/><path d="M22 6l-4 8h5l-4 9"/>',
  up:'<path d="M3 26L29 12"/><path d="M10 18l12-6"/><path d="M24 4v7M21 7l3-3 3 3"/>',
  down:'<path d="M3 12L29 26"/><path d="M10 15l12 6"/><path d="M24 4v7M21 8l3 3 3-3"/>',
  // TRUCKS (turn tilt): front view of a skateboard truck, wheels on short axles (apps/flopilot/assets/trucks-icon.svg)
  carve:'<rect x="1" y="9" width="5" height="10" rx="2"/><rect x="26" y="9" width="5" height="10" rx="2"/><path d="M6 14h2.5M23.5 14h2.5"/><path d="M9.5 12H22.5L23.5 13.5Q19.5 14.2 18 17L17.2 19.5H14.8L14 17Q12.5 14.2 8.5 13.5Z"/><path d="M16 19.5v2.5"/><path d="M12 22h8l1.2 3.5H10.8z"/>',
  brake:'<path d="M6 18h16"/><path d="M26 10v16"/><path d="M4 23l4-3"/>',
  torque:'<circle cx="11" cy="20" r="5"/><path d="M11 17v3l2 1"/><path d="M14 13l12-6"/><path d="M24 4l2 3-3 1"/>',
  stance:'<path d="M4 20h24"/><path d="M4 20L28 14" stroke-dasharray="2 3"/><circle cx="16" cy="20" r="3"/>',
  btilt:'<path d="M4 16h24"/><path d="M6 12L26 20"/><path d="M27 7v6"/>',
  wave:'<path d="M3 18c4-6 8 6 13 0s9 6 13 0"/>', cruise:'<path d="M3 20h22"/><path d="M20 14l6 6-6 6"/><path d="M3 13h10"/>', trail:'<path d="M3 26l7-10 5 6 6-12 8 16"/>', star:'<path d="M16 4l3.5 8 8.5.7-6.5 5.6 2 8.3L16 22l-7.5 4.6 2-8.3L4 12.7l8.5-.7z"/>'
};
const svg = k => '<svg class="ic" viewBox="0 0 32 32">' + ic[k] + '</svg>';
// TRUCKS icon follows the slider (0-30 shown; v here is -15..+15): a bold center truck and two
// faint copies swung equally both ways. Looser = wider swing (about 18 deg each way at 0), stock
// about 9 deg, nearly merged only at max tighten. Amber below stock, green at stock, cyan above.
// Design: apps/flopilot/assets/trucks-icon-swing.md
const T_HANG = '<rect x="1" y="9" width="5" height="10" rx="2"/><rect x="26" y="9" width="5" height="10" rx="2"/><path d="M6 14h2.5M23.5 14h2.5"/><path d="M9.5 12H22.5L23.5 13.5Q19.5 14.2 18 17L17.2 19.5H14.8L14 17Q12.5 14.2 8.5 13.5Z"/>';
function truckSvg(v) {
  const n = v + 15, col = n < 15 ? '#ffb020' : n > 15 ? '#2bd9ff' : '#39ff7a';
  const a = (0.8 + 17.2 * (30 - n) / 30).toFixed(1);
  const ghost = ['-', ''].map(sg => '<g transform="rotate(' + sg + a + ' 16 19.5)" stroke-opacity="0.35" stroke-width="1.6">' + T_HANG + '</g>').join('');
  return '<svg class="ic" viewBox="0 0 32 32"><g stroke="' + col + '">' + ghost + '<g stroke-width="2.4">' + T_HANG + '</g></g>'
    + '<g stroke="#b14cff"><path d="M16 19.5v2.5"/><path d="M12 22h8l1.2 3.5H10.8z"/></g></svg>';
}
// BRAKING icon: performance disc rotor (green) with the caliper over its top-right (purple),
// the 26 px version. Design: apps/flopilot/assets/braking-icon.md
function brakingIcon() {
  const cx = 15, cy = 17, G = '#39ff7a', P = '#b14cff';
  const p = (r, d) => { const a = d * Math.PI / 180; return (cx + r * Math.cos(a)).toFixed(2) + ' ' + (cy + r * Math.sin(a)).toFixed(2); };
  const under = d => { d = ((d % 360) + 360) % 360; return d >= 278 && d <= 352; };
  const dot = (r, d, rr) => '<circle cx="' + (cx + r * Math.cos(d * Math.PI / 180)).toFixed(2) + '" cy="' + (cy + r * Math.sin(d * Math.PI / 180)).toFixed(2) + '" r="' + rr + '" fill="' + G + '" stroke="none"/>';
  let o = '<circle cx="15" cy="17" r="11" stroke="' + G + '" stroke-width="1.5"/><circle cx="15" cy="17" r="5.2" stroke="' + G + '" stroke-width="1.35"/><circle cx="15" cy="17" r="2.2" stroke="' + G + '" stroke-width="1.35"/>';
  for (let i = 0; i < 5; i++) o += dot(3.7, i * 72 - 90, 0.45);
  for (let i = 0; i < 8; i++) { const d = i * 45 + 22; if (!under(d)) o += dot(8, d, 0.6); }
  const a0 = -82, a1 = -8, ro = 13.2, ri = 7.4;
  o += '<path d="M' + p(ri, a0) + ' L' + p(ro, a0) + ' A' + ro + ' ' + ro + ' 0 0 1 ' + p(ro, a1) + ' L' + p(ri, a1) + ' A' + ri + ' ' + ri + ' 0 0 0 ' + p(ri, a0) + ' Z" stroke="' + P + '" stroke-width="2"/>';
  return o;
}
// TORQUE TILT icon: a level board (purple) through the wheel (green), the rider's legs and toes
// (cyan), a cyan arrow over the nose (the lift) and a red one under it pushing back.
const TORQUE_ICON = (() => {
  const C = '#2bd9ff', toe = cx => '<path d="M' + (cx - 2.9) + ' 20 L' + (cx - 2.9) + ' 18.6 A2.9 2.9 0 0 1 ' + (cx + 2.9) + ' 18.6 L' + (cx + 2.9) + ' 20 Z" stroke="' + C + '" stroke-width="1.1"/>';
  return '<path d="M7.6 15.7 L9.4 11 L14.6 6.4 L17.4 6.4 L22.6 11 L24.4 15.7" stroke="' + C + '" stroke-width="1.3"/>'
    + '<path d="M3 20H29" stroke="#b14cff" stroke-width="2.3"/>' + toe(7.6) + toe(24.4)
    + '<circle cx="16" cy="20" r="5" stroke="#39ff7a" stroke-width="2.2"/><circle cx="16" cy="20" r="1.4" fill="#39ff7a" stroke="none"/>'
    + '<path d="M25.2 8.6A6.5 6.5 0 0 1 30.2 13.4" stroke="' + C + '" stroke-width="1.95"/><path d="M30.6 10.9l-0.3 2.7-2.5-0.9" stroke="' + C + '" stroke-width="1.95"/>'
    + '<path d="M25.2 31.4A6.5 6.5 0 0 0 30.2 26.6" stroke="#ff2b6e" stroke-width="1.95"/><path d="M30.6 29.1l-0.3-2.7-2.5 0.9" stroke="#ff2b6e" stroke-width="1.95"/>';
})();
ic.brake = brakingIcon();
ic.torque = TORQUE_ICON;
const icoFor = (k, v) => (k === 'carve' ? truckSvg(v) : svg(k));
// SAFETY RULE: every slider is a whole step from -15 to +15 (shown that way). 0 = the baseline (center) = the
// board's own default tune (BASES below). Each setting = center + steps x step, clamped to fixed,
// checked safe limits [lo, hi] inside Refloat's own ranges (settings.xml): no step can go past them.
// Steps and limits (2026-12-28) cover what the Float package Tune Archive's tunes actually use.
// key, name, left, right, Refloat label, [[setting, step, lo, hi]], decimals
const S = [
  ['stiff','STIFFNESS','Soft','Firm','Angle P',[['kp',0.6,10,35]],1],                       // archive 10-33; Refloat 0-40
  ['aggr','AGGRESSIVENESS','Smooth','Snappy','Rate P',[['kp2',0.04,0.2,1.4]],2],             // archive 0.3-1.3; Refloat 0-3
  ['up','UPHILL','Soft','Strong','ATR Uphill Strength',[['atr_strength_up',0.07,0,2.2]],2],  // archive 0-1.9; Refloat 0-3.5
  ['down','DOWNHILL','Soft','Strong','ATR Downhill Strength',[['atr_strength_down',0.07,0,2]],2], // archive 0-1.8
  // TRUCKS (was CARVE; key stays 'carve' so saved tunes keep their value): turn tilt, loosen = nose drops into a carve, tighten = nose holds up
  ['carve','TRUCKS','Loosen','Tighten','Turn Tilt Strength',[['turntilt_strength',0.45,-3,12]],2],  // archive -3-6.5; Refloat -30-30
  ['brake','BRAKING','Floaty','Planted','Angle P / Rate P (Braking)',[['kp_brake',0.04,0.3,1.6],['kp2_brake',0.04,0.3,1.6]],2], // archive 0.1-1.2; Refloat 0.2 / 0-3
  ['torque','TORQUE TILT','Less','More','Torque Tilt Strength',[['torquetilt_strength',0.012,0,0.3]],3], // archive 0-0.25; Refloat 0-1
  ['stance','STANCE ANGLE','Nose down','Nose up','Constant Tiltback (°)',[['tiltback_constant',0.3,-4.5,4.5]],1], // archive -1.5-4.5; Refloat -10-10
  ['btilt','BRAKE TILT','Less','More','Brake Tilt Strength',[['braketilt_strength',0.334,0,10]],2]   // archive 0-10; Refloat 0-20
];
// the board's own default tune = slider 0 (shown as 0, the middle line). Brake tilt has no negative side, so its
// middle is 5 (half of the 0-10 the archive uses) on every board.
const BASES = {
  'REFLOAT STOCK':        { kp: 20, kp2: 0.6, atr_strength_up: 1,   atr_strength_down: 0.5, turntilt_strength: 4,   kp_brake: 1,   kp2_brake: 1,   torquetilt_strength: 0.1,  tiltback_constant: 0, braketilt_strength: 5 },
  'FLOATWHEEL ADV':       { kp: 26, kp2: 0.7, atr_strength_up: 1.2, atr_strength_down: 1.2, turntilt_strength: 6.5, kp_brake: 1,   kp2_brake: 1,   torquetilt_strength: 0.15, tiltback_constant: 0, braketilt_strength: 5 },
  'FUNWHEEL X7':          { kp: 30, kp2: 0.9, atr_strength_up: 0.7, atr_strength_down: 0.7, turntilt_strength: 4,   kp_brake: 1,   kp2_brake: 1,   torquetilt_strength: 0.07, tiltback_constant: 0, braketilt_strength: 5 },
  'FLOATWHEEL ATOM':      { kp: 18, kp2: 0.4, atr_strength_up: 1.2, atr_strength_down: 0.8, turntilt_strength: 2,   kp_brake: 1.2, kp2_brake: 1.2, torquetilt_strength: 0.1,  tiltback_constant: 0, braketilt_strength: 5 }
};
const BASE_NOTE = { 'REFLOAT STOCK': 'Refloat default', 'FLOATWHEEL ADV': 'Floatwheel XRV / GTV / PintV default', 'FUNWHEEL X7': 'Funwheel X7 default', 'FLOATWHEEL ATOM': 'Floatwheel Atom default' };
// which board: your pick for this board, else a guess from the controller's hardware name
const boardId = () => { const l = window.RF_LINK; return (l && l.live && (l.deviceId || l.name)) || 'demo'; };
function autoBase() {
  const l = window.RF_LINK, hw = (l && l.live && l.board && l.board.fw && l.board.fw.hw) || '';
  if (/atom/i.test(hw)) return 'FLOATWHEEL ATOM';
  if (/funwheel|x7/i.test(hw)) return 'FUNWHEEL X7';
  if (/adv|floatwheel|xrv|gtv|pint/i.test(hw)) return 'FLOATWHEEL ADV';
  return 'REFLOAT STOCK';
}
const baseName = () => { const b = (st.bases || {})[boardId()]; return BASES[b] ? b : autoBase(); };
const center = n => BASES[baseName()][n];
const LIM = 15, clampV = (p, x) => Math.max(p[2], Math.min(p[3], x));
const real = (p, v) => +clampV(p, center(p[0]) + v * p[1]).toFixed(4);
const rng = s => s[5].map(p => p[0] + ' ' + fmtD(real(p, -LIM), s[6]) + '–' + fmtD(real(p, LIM), s[6]))[0];
const fmtD = (x, d) => (+x.toFixed(d)).toString();
// shown numbers (user, 2027-01-01): 0 = your board's default tune, +1 / -1 ... up to +15 / -15 on
// every slider (stance: 0 = level). The scale is the same on every tune, so a softer tune's
// own values read below 0 and a stiffer one's above.
const dsp = (k, v) => sg(v);
const sg = v => v > 0 ? '+' + v : v < 0 ? '−' + (-v) : '0';
const TG = [
  ['QUICKSTOP','Tilt the tail down at very low speed to stop','enable_quickstop',''],
  ['REVERSE STOP','Roll backward a little to stop (Onewheel style)','fault_reversestop_enabled','Changes how you stop'],
  ['SIMPLE START','Engages without leveling the board first','startup_simplestart_enabled','Changes how it engages'],
  ['PUSH START','Start by rolling the board','startup_pushstart_enabled',''],
  ['DIRTY LANDINGS','More forgiving right after hard landings','startup_dirtylandings_enabled','']
];
const mk = (v, t, pb) => ({ v, t, pb });
const REF = { stiff:0, aggr:0, up:0, down:0, carve:0, brake:0, torque:0, stance:0, btilt:0 };
const st9 = a => { const o = {}; S.forEach((s, i) => o[s[0]] = a[i]); return o; };  // stiff aggr up down carve brake torque stance btilt
// steps from the board's default (2026-12-28 ranges: about the same changes as before in real units)
// (user, 2026-12-28) no built-in ride modes for now: the tiles are the rider's own saved tunes.
// The old presets stay listed here only to convert modes saved before (OLDP below).
const PRESET_OLD = {
  CHILL:  ['wave',   'Soft and easy',    mk(st9([-3,-2,-3,-1,-3,-2,-4,0,-12]), [1,0,0,0,0], 1)],
  CRUISE: ['cruise', 'Everyday balance', mk(st9([0,0,0,0,0,0,0,0,-9]), [1,0,0,0,0], 1)],
  CARVE:  ['carve',  'Locked-in turns',  mk(st9([0,1,0,0,7,0,0,1,-9]), [1,0,0,0,0], 1)],
  SEND:   ['aggr',   'Stiff and punchy', mk(st9([5,3,4,1,2,4,4,2,-6]), [1,0,0,0,1], 1)],
  TRAIL:  ['trail',  'Hills and dirt',   mk(st9([3,0,11,5,-2,2,8,3,-9]), [1,0,0,0,1], 1)]
};
const PRESET = {};
const clone = o => JSON.parse(JSON.stringify(o));
let st = { modes: {}, user: {}, active: '', bases: {}, img: {}, arch: {}, archN: 0 };
try { st = Object.assign(st, JSON.parse(localStorage.getItem('rgModes2') || '{}')); } catch (e) {}
// 2026-12-28 (v3): new centers / steps. Modes saved with the old ones: converted to the
// same real values (old: Refloat-stock centers), clamped to the new limits.
if (st.ver !== 3) {
  const OLD = { stiff: [20, 0.3], aggr: [0.6, 0.01], up: [1, 0.05], down: [0.5, 0.03], carve: [4, 0.25], brake: [1, 0.015], torque: [0.1, 0.006], stance: [0, 0.1], btilt: [2, 0.13] };
  const conv = m => { if (!m || !m.v) return m; S.forEach(s => { const o = OLD[s[0]], p = s[5][0], x = o[0] + (m.v[s[0]] || 0) * o[1];
    const c = BASES['REFLOAT STOCK'][p[0]]; m.v[s[0]] = Math.max(-15, Math.min(15, Math.round((clampV(p, x) - c) / p[1]))); }); return m; };
  const OLDP = { CHILL: [-5,-8,-4,-3,-6,-6,-8,0,-8], CRUISE: [0,0,0,0,0,0,0,0,0], CARVE: [0,3,0,0,12,0,0,3,0], SEND: [10,12,6,3,4,10,8,6,8], TRAIL: [5,0,15,12,-4,6,15,10,0] };
  Object.keys(st.modes || {}).forEach(n => {  // untouched presets: the new preset; modded ones: converted
    const m = st.modes[n], o = OLDP[n];
    if (o && PRESET_OLD[n] && m && m.v && S.every((s, i) => (m.v[s[0]] || 0) === o[i])) { m.v = clone(PRESET_OLD[n][2].v); return; }
    st.modes[n] = conv(m);
  });
  Object.keys(st.user || {}).forEach(n => { st.user[n] = conv(st.user[n]); });
  st.ver = 3; st.bases = st.bases || {};
}
delete st.modes['MY MODE'];
st.img = st.img || {}; st.arch = st.arch || {}; st.archN = st.archN || 0;
if (st.active && st.active[0] !== 'u') st.active = '';  // a built-in mode was active: none now
const SIM = () => window.__rm;
// FloPilot with a board: RF_MODES (control.js) writes Refloat's own settings,
// board stopped only; RF_TUNES keeps MY TUNES. No board / DEMO: the simulator.
const live = () => !!(window.RF_MODES && window.RF_MODES.live());
const clampStep = v => Math.max(-LIM, Math.min(LIM, Math.round(v)));
// a ride mode / tune as Refloat settings (every value inside its slider's safe limits)
function modeVals(m) {
  const o = {};
  S.forEach(s => s[5].forEach(p => { o[p[0]] = real(p, clampStep(m.v[s[0]])); }));
  TG.forEach((t, i) => { o[t[2]] = !!m.t[i]; });
  o.parking_brake_mode = Math.max(0, Math.min(2, m.pb | 0));
  return o;
}
// a saved tune's Refloat settings as slider steps (shown pinned at the ends if outside)
function fromSettings(o) {
  const v = {};
  S.forEach(s => { const p = s[5][0]; v[s[0]] = typeof o[p[0]] === 'number' ? clampStep((o[p[0]] - center(p[0])) / p[1]) : 0; });
  return mk(v, TG.map(t => (o[t[2]] === undefined ? 0 : o[t[2]] ? 1 : 0)), typeof o.parking_brake_mode === 'number' ? o.parking_brake_mode : 1);
}
// only what the rider changed (a saved tune keeps everything else exactly)
function changedVals(m, d) {
  const o = {}, a = modeVals(m);
  S.forEach(s => { if (m.v[s[0]] !== d.v[s[0]]) s[5].forEach(p => { o[p[0]] = a[p[0]]; }); });
  TG.forEach((t, i) => { if (m.t[i] !== d.t[i]) o[t[2]] = a[t[2]]; });
  if (m.pb !== d.pb) o.parking_brake_mode = a.parking_brake_mode;
  return o;
}
const uName = s => SIM().P.tunes[s];
const uBase = s => {  // a saved tune = the board's settings when it was saved
  const t = live() && window.RF_TUNES && window.RF_TUNES.get ? window.RF_TUNES.get(s) : null;
  if (t && t.settings) return fromSettings(t.settings);
  // no settings for it on this phone (DEMO's sample tunes): a sample tune sits where a tune of
  // that kind would (user, 2027-01-01: CHILL below stock, TRAIL above it, not every tune at 15)
  // (an all-15 entry is one made automatically before, not a tune the rider saved)
  const u = st.user[s];
  if (u && !u.demoV && S.some(x => (u.v[x[0]] || 0) !== 0)) return u;
  const kind = live() ? null : PRESET_OLD[(uName(s) || '').toUpperCase()];  // a real board: never guessed
  const v = kind ? clone(kind[2].v) : Object.assign({}, REF);
  if (!u || !u.demoV || JSON.stringify(u.v) !== JSON.stringify(v)) st.user[s] = Object.assign(mk(v, kind ? clone(kind[2].t) : [1,0,0,0,0], kind ? kind[2].pb : 1), { demoV: 1 });
  return st.user[s];
};
// one tile per saved tune (MY TUNES slots 1-4), then MY TUNES itself (save / manage tunes)
const SLOTS = [1, 2, 3, 4];
// tiles: your saved tunes, then tunes added from the Tune Archive ('a' + id); none of either:
// one CUSTOM tile = the tune on the board right now (sliders change it directly)
const items = () => { const a = [];
  SLOTS.forEach(s => { if (uName(s)) a.push({ k: 'u' + s, n: uName(s).toUpperCase(), slot: s }); });
  Object.keys(st.arch).forEach(id => a.push({ k: 'a' + id, n: st.arch[id].name.toUpperCase(), slot: 'a' + id, arch: id }));
  if (!a.length) a.push({ k: 'cur', n: 'CUSTOM', slot: 'cur' });
  a.push({ k: 'my', my: 1 }); return a; };
const refloatOn = () => !window.RF_LINK || !window.RF_LINK.live || live();  // demo, or a board whose Refloat settings loaded
const curBase = () => {
  const t = live() && window.RF_TUNES && window.RF_TUNES.current ? window.RF_TUNES.current() : null;
  if (t) return fromSettings(t);
  return st.user.cur || (st.user.cur = mk(Object.assign({}, REF), [1,0,0,0,0], 1));
};
const isA = k => !!k && k[0] === 'a' && !!st.arch[k.slice(1)];
const slotOf = k => (k === 'cur' || isA(k) ? k : +k.slice(1));
const nameOf = k => (k === 'cur' ? 'CUSTOM' : isA(k) ? st.arch[k.slice(1)].name : uName(+k.slice(1)));
const ACOL = ['#ff8a1f', '#00f0ff', '#ff2bd6', '#f5ff3b', '#3b7bff', '#ff2b4f'];
const colOf = k => (k === 'cur' ? '#39ff7a' : isA(k) ? ACOL[(+k.slice(1)) % ACOL.length] : tuneCol(+k.slice(1)));
const tuneCol = s => (SIM().tuneColor ? SIM().tuneColor(s) : SIM().NEON[SIM().tuneColorIdx(s)]);
// an archive tune as slider steps: Refloat stock + the tune (what APPLY with START FROM STOCK writes)
const archVals = id => Object.assign({}, window.RF_ARCH && window.RF_ARCH.defaults ? window.RF_ARCH.defaults() : {}, st.arch[id].settings);
const archBase = id => fromSettings(archVals(id));
// tile names: "Funwheel X7 - Default Tune" -> FUNWHEEL X7 STOCK TUNE, "Default Tune" -> FLOAT STOCK TUNE,
// "Luke Austin - Full Send (Feb '25)" -> FULL SEND, other names without the date
function archName(full) {
  const n = full.replace(/\s*\([^)]*\)\s*$/, '').trim(), m = n.split(' - ');
  if (/^default tune$/i.test(n)) return 'Float stock tune';
  if (m.length > 1 && /^default tune$/i.test(m[m.length - 1].trim())) return m.slice(0, -1).join(' - ') + ' stock tune';
  if (/^JOKE TUNE:/i.test(n)) return n.replace(/^JOKE TUNE:\s*/i, '') + ' (joke)';
  return (m.length > 1 ? m.slice(1).join(' - ') : n) || full;
}
window.__rmAddArch = tune => {  // Tune Archive › + TILE (control.js)
  const id = ++st.archN, n = tune.name.toLowerCase();
  st.arch[id] = { name: archName(tune.name), full: tune.name, settings: tune.settings, keys: tune.keys };
  st.img['a' + id] = { art: /bowl|park|trick/.test(n) ? 'SEND' : /dirt|trail|tire|hill/.test(n) ? 'TRAIL' : /chill|vibes|cruise/.test(n) ? 'CHILL' : /street|flow/.test(n) ? 'CRUISE' : /carve|growl/.test(n) ? 'CARVE' : 'u' };
  persist(); if (SV('shList').offsetParent) list();
};
const cfg = k => k === 'cur' ? curBase() : isA(k) ? (st.arch[k.slice(1)].w || archBase(k.slice(1))) : k[0] === 'u' ? uBase(+k.slice(1)) : st.modes[k];
const base = k => k === 'cur' ? curBase() : isA(k) ? archBase(k.slice(1)) : k[0] === 'u' ? uBase(+k.slice(1)) : PRESET[k][2];
const persist = () => { try { localStorage.setItem('rgModes2', JSON.stringify(st)); } catch (e) {} };
const eq = (a, b) => Math.abs(a - b) < 1e-6;
const modded = n => { if (isA(n)) { const m = cfg(n), d = base(n); return S.some(s => !eq(m.v[s[0]], d.v[s[0]])) || m.t.some((x, i) => x !== d.t[i]) || m.pb !== d.pb; }
  if (!PRESET[n]) return false; const m = st.modes[n], d = PRESET[n][2]; return S.some(s => !eq(m.v[s[0]], d.v[s[0]])) || m.t.some((x, i) => x !== d.t[i]) || m.pb !== d.pb; };
const fmt = x => (Math.round(x * 100) / 100).toString();
const say = m => { if (window.toast) window.toast(m); };

// ---- scene thumbnails (your BOARD STYLE drawn into each) ----
const TH = { CHILL: ['#00f0ff', 0], CRUISE: ['#39ff7a', 0], CARVE: ['#ff2bd6', 6], SEND: ['#ff8a1f', 18], TRAIL: ['#f5ff3b', -12] };
// pictures a tile can have: the drawn scenes, or the rider's own photo (st.img[slot])
const ART = [['u', 'EQUALIZER'], ['CHILL', 'WAVES'], ['CRUISE', 'ROAD'], ['CARVE', 'CARVE'], ['SEND', 'JUMP'], ['TRAIL', 'HILLS']];
const imgOf = s => st.img[s] || { art: 'u' };
const photos = {};  // decoded photos, by slot
function tilePic(c, s, col) {
  const im = imgOf(s);
  if (!im.photo) { thumb(c, ART.some(a => a[0] === im.art) ? im.art : 'u', col); return; }
  const draw = img => { const g = c.getContext('2d'), W = c.width, H = c.height, r = Math.max(W / img.width, H / img.height);
    g.clearRect(0, 0, W, H); g.drawImage(img, (W - img.width * r) / 2, (H - img.height * r) / 2, img.width * r, img.height * r);
    const gr = g.createLinearGradient(0, H * .45, 0, H); gr.addColorStop(0, 'rgba(5,3,14,0)'); gr.addColorStop(1, 'rgba(5,3,14,.85)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
  const p = photos[s];
  if (p && p.src === im.photo) { if (p.complete) draw(p); else p.addEventListener('load', () => draw(p)); return; }
  const img = new Image(); img.onload = () => draw(img); img.src = im.photo; photos[s] = img;
}
// a photo from the phone, made small enough to keep (max 640 px, JPEG)
function pickPhoto(s, done) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => { const img = new Image(); img.onload = () => {
      const r = Math.min(1, 640 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * r); c.height = Math.round(img.height * r); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const old = st.img[s]; st.img[s] = { photo: c.toDataURL('image/jpeg', 0.8) };
      try { localStorage.setItem('rgModes2', JSON.stringify(st)); } catch (e) { st.img[s] = old; say('Not enough space on the phone for this photo'); return; }
      done();
    }; img.onerror = () => say('That file isn\'t a picture the app can read'); img.src = rd.result; };
    rd.readAsDataURL(f);
  };
  inp.click();
}
function board(g, x, y, ang, sz) {
  if (!window.__drawBoard) return; const o = document.createElement('canvas'); o.width = o.height = 240;
  window.__noLbl = 1; window.__drawBoard(o.getContext('2d'), 240, ang); window.__noLbl = 0;
  g.drawImage(o, x - sz / 2, y - sz / 2, sz, sz);
}
// CARVE: the board seen from behind, leaning into a right-hand turn on a road that curves away
function carve(g, W, H, hz, col, rnd) {
  const vx = W * .63, gnd = H - 4;                       // where the road meets the horizon
  const edge = (s, t) => { const x0 = W / 2 + s * W * .62, x1 = vx + s * 10; const u = 1 - t; return [x1 + (x0 - x1) * u * u + 90 * t * u * (s < 0 ? 1 : .6), hz + (gnd - hz) * u]; };
  g.fillStyle = '#0d0820'; g.beginPath(); for (let t = 0; t <= 1.001; t += .05) g.lineTo(...edge(-1, t)); for (let t = 1; t >= -.001; t -= .05) g.lineTo(...edge(1, t)); g.fill();
  g.shadowColor = col; g.shadowBlur = 12; g.strokeStyle = col; g.lineWidth = 3;
  [-1, 1].forEach(s => { g.beginPath(); for (let t = 0; t <= 1.001; t += .05) g.lineTo(...edge(s, t)); g.stroke(); });
  g.setLineDash([16, 16]); g.lineWidth = 2; g.globalAlpha = .6; g.beginPath(); for (let t = 0; t <= 1.001; t += .05) g.lineTo(...edge(0, t)); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
  // board size and contact point
  const cy = hz + (gnd - hz) * .36, sc = Math.max(.6, Math.min(1.1, (cy - 14) / 112)), cx = edge(0, 1 - (cy - hz) / (gnd - hz))[0] - 6, lean = 24 * Math.PI / 180;
  // carve trail: arcs back from the tire to the bottom-left
  g.lineWidth = 6 * sc; g.lineCap = 'round'; g.globalAlpha = .9; g.beginPath(); g.moveTo(cx - 4, cy); g.quadraticCurveTo(cx - 70 * sc, cy + 6, cx - 150 * sc, H + 10); g.stroke();
  g.lineWidth = 2; g.globalAlpha = .4; g.beginPath(); g.moveTo(cx - 14, cy - 2); g.quadraticCurveTo(cx - 95 * sc, cy, cx - 190 * sc, H + 10); g.stroke(); g.globalAlpha = 1;
  g.shadowBlur = 6; for (let n = 0; n < 26; n++) { const a = Math.PI * (1.05 + rnd() * .5), r = (12 + rnd() * 60) * sc; g.globalAlpha = .4 + rnd() * .6; g.fillStyle = n % 3 ? col : '#ffffff';
    g.fillRect(Math.round(cx - 10 + Math.cos(a) * r), Math.round(cy - 4 + Math.sin(a) * r * .45), 4, 4); }    // spray off the outside
  g.globalAlpha = 1;
  // speed streaks
  g.lineWidth = 2; g.shadowBlur = 8; for (let n = 0; n < 5; n++) { const y = cy - (30 + n * 14) * sc; g.globalAlpha = .7 - n * .1; g.beginPath(); g.moveTo(cx - (90 + n * 12) * sc, y); g.lineTo(cx - (50 + n * 8) * sc, y + 8); g.stroke(); }
  g.globalAlpha = 1;
  // the board from behind, rolled toward the turn
  g.save(); g.translate(cx, cy); g.rotate(lean); g.scale(sc, sc);
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  g.shadowColor = '#000'; g.shadowBlur = 0;
  // tire (tall, chunky tread)
  rr(-27, -104, 54, 104, 22); g.fillStyle = '#15121f'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#4a4560'; g.stroke();
  g.strokeStyle = '#2c2840'; g.lineWidth = 3; for (let y = -94; y < -6; y += 11) { g.beginPath(); g.moveTo(-20, y); g.lineTo(0, y + 5); g.lineTo(20, y); g.stroke(); }
  // rails and footpad end, wider than the tire
  rr(-62, -62, 124, 16, 4); g.fillStyle = '#26213a'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 10; g.stroke();
  rr(-58, -72, 116, 10, 3); g.fillStyle = '#0b0a12'; g.fill(); g.shadowBlur = 0; g.strokeStyle = '#3a3550'; g.lineWidth = 1.5; g.stroke();   // grip tape
  rr(-46, -46, 92, 12, 4); g.fillStyle = '#1b1829'; g.fill();                                                                             // tail bumper
  g.fillStyle = '#ff2bd6'; g.shadowColor = '#ff2bd6'; g.shadowBlur = 16; g.fillRect(-40, -58, 80, 5);                                     // tail light strip
  g.restore(); g.shadowBlur = 0;
}
// SEND: clean big air. A neon kicker, one arc, your board at the top with two fading ghosts.
function send(g, W, H, hz, col, rnd) {
  const gy = hz + 56, SZ = Math.max(140, Math.min(230, gy * 1.05));
  const lipX = W * .26, lipY = gy - 46, top = { x: W * .55, y: Math.max(SZ * .3, gy - 120) }, land = { x: W * .9, y: gy };
  const arc = t => { const u = 1 - t, cx = (lipX + land.x) / 2, cy = 2 * top.y - (lipY + land.y) / 2;   // quadratic through the apex
    return [u * u * lipX + 2 * u * t * cx + t * t * land.x, u * u * lipY + 2 * u * t * cy + t * t * land.y]; };
  // ground line
  g.shadowColor = col; g.shadowBlur = 12; g.strokeStyle = col; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, gy); g.lineTo(W, gy); g.stroke();
  // kicker: a curved ramp, filled, neon edge
  const x0 = W * .06, qx = W * .2, qy = gy - 4, bk = lipX + 22;              // ramp start, curve control, back of the deck
  const curve = t => { const u = 1 - t; return [u * u * x0 + 2 * u * t * qx + t * t * lipX, u * u * gy + 2 * u * t * qy + t * t * lipY]; };
  // side panel (filled), plus a small flat deck behind the lip
  g.beginPath(); g.moveTo(x0, gy); g.quadraticCurveTo(qx, qy, lipX, lipY); g.lineTo(bk, lipY); g.lineTo(bk, gy); g.closePath();
  const kg = g.createLinearGradient(0, lipY, 0, gy); kg.addColorStop(0, col + '55'); kg.addColorStop(1, '#0b0718'); g.fillStyle = kg; g.fill();
  // frame inside the side panel: posts and cross braces
  g.save(); g.clip(); g.shadowBlur = 0; g.strokeStyle = col + '88'; g.lineWidth = 2;
  const posts = [.45, .7, .9].map(t => curve(t)[0]).concat([lipX, bk]);
  posts.forEach(x => { g.beginPath(); g.moveTo(x, gy); g.lineTo(x, lipY - 4); g.stroke(); });
  g.lineWidth = 1.5; g.strokeStyle = col + '55';
  for (let i = 0; i < posts.length - 1; i++) { const a = posts[i], b = posts[i + 1]; g.beginPath(); g.moveTo(a, gy); g.lineTo(b, lipY); g.moveTo(a, lipY); g.lineTo(b, gy); g.stroke(); }
  g.restore();
  // riding surface: thick neon edge with plank seams across it
  g.shadowColor = col; g.shadowBlur = 12; g.strokeStyle = col; g.lineWidth = 4;
  g.beginPath(); g.moveTo(x0, gy); g.quadraticCurveTo(qx, qy, lipX, lipY); g.lineTo(bk, lipY); g.stroke();
  g.lineWidth = 3; g.beginPath(); g.moveTo(bk, lipY); g.lineTo(bk, gy); g.stroke();
  g.shadowBlur = 0; g.strokeStyle = '#05060d'; g.lineWidth = 1.5;
  for (let t = .3; t < .98; t += .1) { const [x, y] = curve(t), [x2, y2] = curve(t + .01), a = Math.atan2(y2 - y, x2 - x) + Math.PI / 2; g.beginPath(); g.moveTo(x - Math.cos(a) * 2, y - Math.sin(a) * 2); g.lineTo(x + Math.cos(a) * 3, y + Math.sin(a) * 3); g.stroke(); }
  // bright metal lip + bolts
  g.shadowColor = '#fff'; g.shadowBlur = 10; g.strokeStyle = '#ffffff'; g.lineWidth = 3;
  const [lx1, ly1] = curve(.93); g.beginPath(); g.moveTo(lx1, ly1); g.lineTo(lipX, lipY); g.stroke();
  g.shadowBlur = 0; g.fillStyle = '#05060d'; g.fillRect(Math.round(lipX) - 4, Math.round(lipY) + 3, 2, 2); g.fillRect(Math.round(bk) - 6, Math.round(lipY) + 3, 2, 2);
  g.shadowColor = col; g.shadowBlur = 12; g.strokeStyle = col; g.lineWidth = 3;
  // flight path: fine dotted arc
  g.shadowBlur = 6; g.fillStyle = col; for (let t = .04; t < .97; t += .045) { const [x, y] = arc(t); g.globalAlpha = .35 + .5 * Math.sin(t * Math.PI); g.fillRect(Math.round(x) - 2, Math.round(y) - 2, 4, 4); }
  g.globalAlpha = 1;
  // pixel burst at the lip and landing marks
  for (let n = 0; n < 12; n++) { const a = -Math.PI * (.15 + rnd() * .7), r = 8 + rnd() * 26; g.globalAlpha = .4 + rnd() * .6; g.fillStyle = n % 3 ? col : '#fff'; g.fillRect(Math.round(lipX + Math.cos(a) * r), Math.round(lipY + Math.sin(a) * r), 3, 3); }
  g.globalAlpha = .7; g.lineWidth = 2; [[-1, 0], [1, 0]].forEach(([s]) => { g.beginPath(); g.moveTo(land.x + s * 12, gy - 6); g.lineTo(land.x + s * 26, gy - 16); g.stroke(); });
  g.globalAlpha = 1; g.shadowBlur = 0;
  // ghosts on the way up, then the board at the apex (nose slightly up)
  [[.22, .16, 26], [.36, .3, 18]].forEach(([t, al, an]) => { const [x, y] = arc(t); g.globalAlpha = al; board(g, x, y, an, SZ * .9); });
  g.globalAlpha = 1; const [ax, ay] = arc(.5); board(g, ax, ay, 8, SZ);
}
function thumb(c, k, col) {
  const g = c.getContext('2d'), W = c.width, H = c.height, hz = H - Math.min(H * .55, 150) - Math.min(70, H * .25); g.clearRect(0, 0, W, H);
  let gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#1a0b3a'); gr.addColorStop(.58, '#2a0d4a'); gr.addColorStop(.585, '#05060d'); gr.addColorStop(1, '#0b0718'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  let s = 7 + k.length * 13; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.25 + rnd() * 0.6) + ')'; const z = rnd() < .15 ? 3 : 2; g.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * hz * .9), z, z); }  // pixel stars
  g.save(); g.beginPath(); g.arc(W * .78, hz, 46, Math.PI, 0); g.clip(); gr = g.createLinearGradient(0, hz - 46, 0, hz); gr.addColorStop(0, col); gr.addColorStop(1, '#ff2bd6'); g.fillStyle = gr; g.globalAlpha = .55; g.fillRect(W * .78 - 46, hz - 46, 92, 46);
  g.globalAlpha = 1; g.fillStyle = '#2a0d4a'; for (let i = 0; i < 5; i++) g.fillRect(W * .78 - 46, hz - 8 - i * 8, 92, 2 + i * .4); g.restore();  // retro sun
  g.strokeStyle = col + '55'; g.lineWidth = 1.5; g.beginPath();  // perspective grid
  for (let i = -12; i <= 12; i++) { g.moveTo(W / 2 + i * 14, hz); g.lineTo(W / 2 + i * 90, H); }
  for (let i = 1; i < 7; i++) { const y = hz + (H - hz) * Math.pow(i / 7, 1.8); g.moveTo(0, y); g.lineTo(W, y); } g.stroke();
  g.shadowColor = col; g.shadowBlur = 14; g.strokeStyle = col; g.lineWidth = 4; g.lineCap = 'round';
  const ln = pts => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); };
  let bx = W * .5, by = hz + 22, ang = TH[k] ? TH[k][1] : 0, gy = null; const SZ = Math.min(300, H * 1.1), RR = SZ * 0.148;
  if (k === 'CHILL') { const p = []; for (let x = 0; x <= W; x += 10) p.push([x, by + 30 + 8 * Math.sin(x / 45)]); ln(p); g.lineWidth = 2; g.globalAlpha = .5; const q = []; for (let x = 0; x <= W; x += 10) q.push([x, by + 46 + 6 * Math.sin(x / 40 + 1)]); ln(q); g.globalAlpha = 1; gy = by + 30 + 8 * Math.sin(bx / 45); }
  else if (k === 'CRUISE') { ln([[0, by + 32], [W, by + 32]]); g.setLineDash([22, 18]); g.lineWidth = 2; g.lineDashOffset = 0; ln([[0, by + 48], [W, by + 48]]); g.setLineDash([]); for (let i = 0; i < 4; i++) { g.globalAlpha = .7 - i * .15; ln([[bx - 190 - i * 28, by - 26 + i * 11], [bx - 160 - i * 28, by - 26 + i * 11]]); } g.globalAlpha = 1; gy = by + 32; }
  else if (k === 'CARVE') { carve(g, W, H, hz, col, rnd); return; }
  else if (k === 'SEND') { send(g, W, H, hz, col, rnd); return; }
  else if (k === 'TRAIL') { g.fillStyle = '#12082a'; g.beginPath(); g.moveTo(0, hz); [[60, hz - 50], [130, hz - 20], [210, hz - 80], [300, hz - 30], [380, hz - 64], [470, hz - 18], [W, hz - 40], [W, hz]].forEach(p => g.lineTo(p[0], p[1])); g.fill(); g.lineWidth = 2; g.stroke(); g.lineWidth = 4; ln([[0, H - 6], [W, hz + 8]]); bx = W * .44; gy = H - 6 - (H - 6 - hz - 8) * bx / W; ang = -Math.atan((H - 14 - hz) / W) * 180 / Math.PI; }
  else if (k === 'new') { g.setLineDash([10, 10]); ln([[40, by + 32], [W - 40, by + 32]]); g.setLineDash([]); g.font = 'bold 60px Orbitron, monospace'; g.fillStyle = col; g.textAlign = 'center'; g.fillText('+', W / 2, by + 10); g.shadowBlur = 0; return; }
  else { g.lineWidth = 3; for (let i = 0; i < 26; i++) { const x = 20 + i * 22, h = 10 + 40 * Math.abs(Math.sin(i * .7 + s)); ln([[x, by + 40], [x, by + 40 - h]]); } gy = by + 40; }  // your tune: equalizer
  g.shadowBlur = 0; board(g, bx, gy === null ? by : gy - RR, ang, SZ);
}
let pg = -1, holdT = 0, moved = false, drag = null, pickT = 0, its = [];
const SLOTV = SV('slotView'), TAO = SV('taOpen');  // kept as nodes: moved into the MY TUNES tile on every redraw
const RL = SV('rail'), TK = SV('track'), step = () => RL.clientWidth + 12;
const place = (px, anim) => { TK.style.transition = anim ? 'transform .45s cubic-bezier(.22,1.35,.36,1)' : 'none'; TK.style.transform = 'translate3d(' + px + 'px,0,0)'; };
const dot = () => SV('dots').querySelectorAll('i').forEach((e, i) => { e.classList.toggle('on', i === pg); const t = TK.children[i]; if (t) e.style.setProperty('--dc', t.style.getPropertyValue('--c') || '#b14cff'); });
const nm = k => PRESET[k] ? k : nameOf(k);
function setActive(k) { const P = SIM().P; st.active = k; P.activeTune = k[0] === 'u' ? +k.slice(1) : 0; st.pat = P.activeTune; SIM().save(); persist(); list(); }
// ---- APPLY WHEN STOPPED (user, 2027-01-01) ----
// On: a tune picked or saved while riding waits, and goes to the board once it's stopped
// (not balancing), nobody is on the footpads and the wheel isn't turning, for 2 s in a row.
// The newest request replaces an older one; OFF or CANCEL drops it; so does losing the board
// (and leaving the app). The write itself is the usual stopped-only write, so it can never
// happen while riding.
const IDLE_MS = 2000, IDLE_MPS = 0.3;
let queued = null;  // { label, fn, since }
const rmBoard = () => { const l = window.RF_LINK; return l && l.live ? l.board : null; };
const riding = () => { const b = rmBoard(); return !!(b && b.pkgState === 3); };
function idleNow(b) {
  if (!b || b.pkgState === 3 || b.fpState) return false;
  if (Date.now() - (b.lastRt || 0) > 1500) return false;
  const v = b.vals || {};
  return !(Number.isFinite(v.speedMs) && Math.abs(v.speedMs) > IDLE_MPS);
}
// run fn (returns '' or why it couldn't) now, or queue it while riding with the option on
function applyOrQueue(label, fn) {
  if (st.autoApply && riding()) {
    queued = { label, fn, since: 0 };
    say(label + ': will apply when you stop');
    if (SV('shEdit') && SV('shEdit').offsetParent) draw();
    return '';
  }
  return fn();
}
function dropQueued(why) { if (!queued) return; const l = queued.label; queued = null; if (why) say(l + ': ' + why); if (SV('shEdit') && SV('shEdit').offsetParent) draw(); }
setInterval(() => {
  if (!queued) return;
  if (!st.autoApply) { dropQueued('not applied (APPLY WHEN STOPPED is off)'); return; }
  const b = rmBoard();
  if (!b) { dropQueued('not applied (board disconnected)'); return; }
  if (!idleNow(b)) { queued.since = 0; return; }
  if (!queued.since) { queued.since = Date.now(); return; }
  if (Date.now() - queued.since < IDLE_MS) return;
  const q = queued; queued = null;
  const e = q.fn();
  if (e) say(q.label + ': ' + e);
  else if (b.pkg && b.pkg.name === 'Refloat Glow') {  // a short chirp through the motor: the new tune is on (RF Glow live tone, READY only)
    try { [7, 10, 0].forEach((lv, i) => setTimeout(() => b.app([125, lv]), i * 120)); } catch (err) {}
  }
  if (SV('shEdit') && SV('shEdit').offsetParent) draw();
}, 250);
window.__rmQueued = () => (queued ? queued.label : '');
window.__rmApplyOrQueue = applyOrQueue;  // for automated checks

function ride(k) {
  if (k === 'cur') { say(refloatOn() ? 'CUSTOM is the tune on your board now: hold it to adjust' : 'Tuning needs Refloat or Refloat Glow on the board'); return; }
  if (st.active === k) return;
  if (isA(k)) {  // the archive tune (start from stock, your motor / safety kept) + your tweaks on this tile
    if (!live()) { setActive(k); say(nm(k) + ' active'); return; }
    const e = applyOrQueue(nm(k), () => window.RF_ARCH.apply(st.arch[k.slice(1)], changedVals(cfg(k), base(k)), nm(k), ok => { if (ok) setActive(k); }));
    if (e) say(e);
    return;
  }
  if (live()) {
    // a saved tune: MY TUNES' own apply (the whole tune); a ride mode: only its settings
    if (k[0] === 'u') { applyOrQueue(nm(k), () => { window.RF_TUNES.apply(+k.slice(1), nm(k)); return ''; }); return; }
    const e = applyOrQueue(k, () => window.RF_MODES.apply(modeVals(cfg(k)), k, ok => { if (ok) setActive(k); }));
    if (e) say(e);
    return;
  }
  setActive(k); say(nm(k) + ' active');
}
// swiping onto a tile picks it once it settles (MY TUNES picks nothing; tap a slot in it)
const go = (i, anim = true, pick = anim) => { pg = Math.max(0, Math.min(TK.children.length - 1, i)); place(-pg * step(), anim); dot();
  clearTimeout(pickT); if (pick && its[pg] && !its[pg].my && its[pg].k !== 'cur') { const want = pg; pickT = setTimeout(() => { if (pg === want && !drag) ride(its[want].k); }, 550); } };
// magnet pager: the tile follows your finger sideways only, then snaps fully centered.
RL.addEventListener('pointerdown', ev => { moved = false; clearTimeout(pickT); drag = { x: ev.clientX, y: ev.clientY, t: performance.now(), dx: 0, h: null }; });
window.addEventListener('pointermove', ev => { if (!drag) return; const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
  if (drag.h === null && Math.abs(dx) + Math.abs(dy) > 8) { drag.h = Math.abs(dx) >= Math.abs(dy); moved = true; clearTimeout(holdT); }
  if (drag.h) { drag.dx = dx; const last = TK.children.length - 1, off = (pg === 0 && dx > 0) || (pg === last && dx < 0) ? dx / 3 : dx; place(-pg * step() + off, false); } });
const end = () => { if (!drag) return; const d = drag; drag = null; if (!d.h) return;
  const v = d.dx / Math.max(1, performance.now() - d.t); let i = pg;
  if (d.dx < -step() * 0.18 || v < -0.5) i++; else if (d.dx > step() * 0.18 || v > 0.5) i--; go(i); };
window.addEventListener('pointerup', end, true); window.addEventListener('pointercancel', end, true);
window.addEventListener('resize', () => { if (SV('shList').offsetParent) list(); });
let lastH = 0; setInterval(() => { const h = RL.clientHeight; if (h && h !== lastH) { lastH = h; if (SV('shList').offsetParent) list(); } }, 400);  // tile size follows the SUW height
function stamp() {  // small stamp by the board name on the Home Screen: the tune you are on
  const e = document.getElementById('tuneStamp'); if (!e) return;
  const k = st.active;
  if (!k || !(isA(k) || (k[0] === 'u' && uName(+k.slice(1))))) { e.textContent = ''; e.style.display = 'none'; return; }
  e.style.display = ''; e.textContent = nm(k).toUpperCase(); e.style.setProperty('--c', colOf(k)); e.classList.toggle('md', modded(k));
}
// amber stamp: START & STOP switches changed from Refloat stock (quickstop on, the rest off)
const SS_STOCK = [1, 0, 0, 0, 0], SS_SHORT = ['QUICKSTOP OFF', 'REVERSE STOP', 'SIMPLE START', 'PUSH START', 'DIRTY LANDINGS'];
function ssNow() {  // on the board when connected, else the tile you're on (demo)
  if (live() && window.RF_TUNES && window.RF_TUNES.current) {
    const o = window.RF_TUNES.current(); if (!o) return null;
    return TG.map(t => (o[t[2]] ? 1 : 0));
  }
  const k = st.active; if (!k) return null;
  const m = cfg(k); return m && m.t ? m.t : null;
}
function ssStamp() {
  const e = document.getElementById('ssStamp'); if (!e) return;
  const t = ssNow(), on = t ? SS_SHORT.filter((s, i) => (t[i] ? 1 : 0) !== SS_STOCK[i]) : [];
  e.classList.toggle('on', on.length > 0);
  if (!on.length) return;
  e.textContent = on.length === 1 ? on[0] : on[0] + ' +' + (on.length - 1);
  e.onclick = () => say('Changed from stock: ' + on.join(', ').toLowerCase() + ' (TUNES › hold a tile › START & STOP)');
}
setInterval(ssStamp, 1500);
function list() {
  const P = SIM().P; its = items();
  if (st.pat === undefined) st.pat = P.activeTune;
  if (P.activeTune !== st.pat) { st.pat = P.activeTune; if (P.activeTune) { st.active = 'u' + P.activeTune; persist(); } }  // a tune slot tapped in MY TUNES
  if (st.active && !isA(st.active) && !uName(+st.active.slice(1))) st.active = '';
  TK.innerHTML = its.map(it => {
    if (it.my) return '<div class="rm my" data-k="my" style="--c:#b14cff"><div class="myh"><b>MY TUNES</b><span class="mySlot"></span></div>'
      + (its.length === 1 ? '<div style="font-size:11px;color:#c9a6ff;margin:2px 0 6px">Hold an empty slot to save the board\'s tune: each saved tune gets its own tile</div>' : '') + '<div class="myBox"></div></div>';
    const on = st.active === it.k || it.k === 'cur', col = it.pre ? '' : colOf(it.k);
    return '<div class="rm' + (on ? ' on' : '') + '" data-k="' + it.k + '" style="--c:' + (col || TH[it.k][0]) + '"><span class="kind">' + (it.pre ? 'RIDE MODE' : it.k === 'cur' ? 'ON THE BOARD' : it.arch ? 'TUNE ARCHIVE' : 'YOUR TUNE') + '</span>' + (modded(it.k) ? '<span class="mod">MODDED</span>' : '')
      + '<canvas class="th"></canvas><div class="ov"><div class="n">' + it.n + '</div>'
      + (on ? '<div class="act">ACTIVE</div>' : '') + '</div></div>';
  }).join('');
  const my = TK.querySelector('.rm.my'); my.querySelector('.myBox').appendChild(SLOTV); SLOTV.style.display = ''; my.querySelector('.mySlot').appendChild(TAO);
  my.querySelector('.myBox').addEventListener('pointerup', ev => { if (moved) ev.stopPropagation(); }, true);  // a swipe over the slots never taps one
  SV('dots').innerHTML = its.map(it => '<i class="' + (it.pre ? '' : 'u') + '"></i>').join('');
  SV('dots').querySelectorAll('i').forEach((e, i) => e.onclick = () => go(i));
  TK.querySelectorAll('.rm:not(.my)').forEach(e => {
    let held = false; const it = its.find(x => x.k === e.dataset.k);
    const c = e.querySelector('.th'), wd = Math.max(1, e.clientWidth), ht = Math.max(1, e.clientHeight); c.width = 600; c.height = Math.round(600 * ht / wd);
    tilePic(c, it.slot, e.style.getPropertyValue('--c'));
    e.onpointerdown = () => { held = false; clearTimeout(holdT); holdT = setTimeout(() => { if (!moved) { held = true; clearTimeout(pickT);
      if (it.k === 'cur' && !refloatOn()) { say('Tuning needs Refloat or Refloat Glow on the board'); return; } edit(it.k); } }, 500); };
    e.onpointerup = e.onpointerleave = () => clearTimeout(holdT);
    e.onclick = () => { if (!held && !moved) ride(it.k); };
    e.oncontextmenu = ev => ev.preventDefault(); e.ondragstart = ev => ev.preventDefault();
  });
  const at = its.findIndex(x => x.k === st.active);
  go(pg < 0 ? (at < 0 ? its.length - 1 : at) : pg, false, false); stamp();
}
SV('pvL').onclick = () => go(pg - 1); SV('pvR').onclick = () => go(pg + 1);
window.__rmList = () => list();
let lastRail = -1; setInterval(() => { const P = SIM().P, r = P.rail + '/' + P.tire + '/' + P.flip; if (r !== lastRail) { lastRail = r; if (SV('shList').offsetParent) list(); } }, 800);
let cur = '', w = null;
function edit(n) { SV('pgTunes').classList.remove('rmList'); cur = n; w = clone(cfg(n)); SV('shList').style.display = 'none'; SV('shEdit').style.display = ''; draw(); }
function back() { SV('pgTunes').classList.add('rmList'); SV('shEdit').style.display = 'none'; SV('shList').style.display = ''; list(); }
// RFG segmented slider: 31 LED cells (one per step), lit like the speedometer segments.
// The real <input type=range> sits on top, invisible, so dragging is native and smooth.
// lit cells fade along the slider like an equalizer: cyan at the low end, green, yellow,
// orange, hot pink at the top (stance: from level out to either end)
const EQ = [[0, 185], [0.3, 140], [0.55, 75], [0.78, 30], [1, 320]];
function eqCol(p) {
  let i = 0; while (i < EQ.length - 2 && p > EQ[i + 1][0]) i++;
  const [p0, h0] = EQ[i], [p1, h1] = EQ[i + 1], f = Math.max(0, Math.min(1, (p - p0) / (p1 - p0)));
  let d = h1 - h0; if (d > 180) d -= 360; if (d < -180) d += 360;
  return 'hsl(' + Math.round((h0 + d * f + 360) % 360) + ',100%,58%)';
}
function cells(k, val, dv) {
  let h = ''; const tl = isA(cur);  // archive tile: a line that stays where the tune itself sits
  for (let v = -LIM; v <= LIM; v++) {
    const lit = k === 'stance' ? (val >= 0 ? v >= 0 && v <= val : v <= 0 && v >= val) : v <= val;
    const cc = lit || v === val ? ' style="--cc:' + eqCol(k === 'stance' ? Math.abs(v) / LIM : (v + LIM) / (2 * LIM)) + '"' : '';
    h += '<b class="' + (lit ? 'l' : '') + (v === val ? ' cur' : '') + (v === 0 ? ' mid' : '') + (!tl && v === dv && dv !== val ? ' gh' : '') + (tl && v === dv ? ' tl' : '') + '"' + cc + '></b>';
  }
  return h;
}
const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tuneTag = () => { const n = nameOf(cur).toUpperCase(); return n.length > 12 ? n.slice(0, 11) + '…' : n; };
// the archive tune's own value for this slider (it may sit past the slider's safe ends)
function tuneReal(s) {
  const p = s[5][0], x = archVals(cur.slice(1))[p[0]];
  if (typeof x !== 'number') return '';
  const out = x < real(p, -LIM) - 1e-9 || x > real(p, LIM) + 1e-9;
  return ' · tune <span style="color:#ff8a1f">' + fmtD(x, s[6]) + '</span>' + (out ? ' (past this slider\'s range: riding uses ' + fmtD(x, s[6]) + ' until you move it)' : '');
}
function rowHTML(s, pre, d) {
  const k = s[0], val = w.v[k], dv = d.v[k];
  return '<div class="ico">' + icoFor(k, val) + '</div><div class="bd"><div class="nm"><span>' + s[1] + '</span>'
    + (isA(cur) ? '<u class="tlu">' + esc(tuneTag()) + ' ' + dsp(k, dv) + '</u>' : val === dv ? '' : '<u>' + (pre ? 'DEFAULT ' : 'SAVED ') + dsp(k, dv) + '</u>') + '<i>' + dsp(k, val) + '</i></div>'
    + '<div class="rsl"><div class="cells">' + cells(k, val, dv) + '</div><input type="range" min="' + -LIM + '" max="' + LIM + '" step="1" value="' + val + '" data-k="' + k + '"></div>'
    + '<div class="ends"><span>' + s[2] + '</span><span>' + (k === 'stance' ? 'LEVEL' : '') + '</span><span>' + s[3] + '</span></div>'
    + '<div class="lim">' + s[4] + ' · ' + rng(s).replace(/^\S+ /, '') + ' · now <em>' + fmtD(real(s[5][0], val), s[6]) + '</em>' + (isA(cur) ? tuneReal(s) : '') + '</div>'
    + (k === 'stance' ? '<canvas id="stC" width="240" height="120"></canvas>' : '') + '</div>';
}
function bindRows(pre, d) {
  SV('sliders').querySelectorAll('input').forEach(e => {
    e.oninput = () => {  // update this row in place while dragging (no full redraw)
      const k = e.dataset.k, s = S.find(x => x[0] === k), row = e.closest('.row'); w.v[k] = +e.value;
      row.querySelector('.cells').innerHTML = cells(k, w.v[k], d.v[k]);
      const nm = row.querySelector('.nm'); nm.querySelector('i').textContent = dsp(k, w.v[k]);
      if (k === 'carve') row.querySelector('.ico').innerHTML = truckSvg(w.v[k]);
      let u = nm.querySelector('u'); if (!isA(cur)) { if (w.v[k] === d.v[k]) { if (u) u.remove(); } else { if (!u) { u = document.createElement('u'); nm.insertBefore(u, nm.querySelector('i')); } u.textContent = (pre ? 'DEFAULT ' : 'SAVED ') + dsp(k, d.v[k]); } }
      row.querySelector('.lim em').textContent = fmtD(real(s[5][0], w.v[k]), s[6]);
      if (k === 'stance') preview();
    };
    e.onchange = () => draw();
  });
}
function drawBase() {  // what 0 on the sliders is: this board's default tune; tap to change
  const e = SV('shBase'); if (!e) return;
  const b = baseName(), own = (st.bases || {})[boardId()];
  e.innerHTML = '0 = <em>' + BASE_NOTE[b] + '</em>' + (own ? '' : ' (auto)') + ' ›';
  e.onclick = () => { const k = Object.keys(BASES), n = k[(k.indexOf(b) + 1) % k.length]; st.bases = st.bases || {}; st.bases[boardId()] = n; persist(); w = clone(cfg(cur)); draw(); say('0 = ' + BASE_NOTE[n] + ': the sliders now center on it'); };
}
function draw() {
  drawBase(); drawImg();
  const pre = !!PRESET[cur], d = base(cur), isMod = pre && (S.some(s => !eq(w.v[s[0]], d.v[s[0]])) || w.t.some((x, i) => x !== d.t[i]) || w.pb !== d.pb);
  SV('shTtl').innerHTML = (pre ? cur : nameOf(cur).toUpperCase()) + (isMod ? '<span class="mod">MODDED</span>' : '');
  SV('sliders').innerHTML = S.map(s => '<div class="row" data-k="' + s[0] + '">' + rowHTML(s, pre, d) + '</div>').join('');
  bindRows(pre, d);
  SV('toggles').innerHTML = TG.map((t, i) => '<div class="tg"><div>' + t[0] + (t[3] ? '<span class="tag">' + t[3] + '</span>' : '') + '<small>' + t[1] + ' · ' + t[2] + (w.t[i] !== d.t[i] ? ' · <span style="color:#b14cff">' + (pre ? 'default ' : 'saved ') + (d.t[i] ? 'on' : 'off') + '</span>' : '') + '</small></div><div class="sw' + (w.t[i] ? ' on' : '') + '" data-i="' + i + '"></div></div>').join('');
  SV('toggles').querySelectorAll('.sw').forEach(e => e.onclick = () => { w.t[e.dataset.i] = w.t[e.dataset.i] ? 0 : 1; draw(); });
  document.querySelectorAll('#shapeView #pb span').forEach(e => { e.classList.toggle('on', +e.dataset.v === w.pb); e.style.outline = +e.dataset.v === d.pb && w.pb !== d.pb ? '1px dashed #c9a6ff66' : ''; e.onclick = () => { w.pb = +e.dataset.v; draw(); }; });
  const out = [];
  S.forEach(s => { if (w.v[s[0]] !== d.v[s[0]]) s[5].forEach(p => out.push('<span class="k">' + p[0] + '</span> ' + fmtD(real(p, d.v[s[0]]), s[6]) + ' → <span class="n">' + fmtD(real(p, w.v[s[0]]), s[6]) + '</span>')); });
  TG.forEach((t, i) => { if (w.t[i] !== d.t[i]) out.push('<span class="k">' + t[2] + '</span> ' + (d.t[i] ? 'on' : 'off') + ' → <span class="n">' + (w.t[i] ? 'on' : 'off') + '</span>'); });
  if (w.pb !== d.pb) out.push('<span class="k">parking_brake_mode</span> ' + ['Always','Idle','Never'][d.pb] + ' → <span class="n">' + ['Always','Idle','Never'][w.pb] + '</span>');
  SV('diff').innerHTML = out.length ? out.join('<br>') : '<span class="k">' + (pre ? 'Same as the default ' + cur : 'No changes yet') + '</span>';
  SV('diffT').textContent = pre ? 'CHANGED FROM DEFAULT' : 'CHANGES';
  SV('shDef').style.display = pre || isA(cur) ? '' : 'none'; SV('shNm').style.display = pre || cur === 'cur' || isA(cur) ? 'none' : '';
  SV('shRm').style.display = isA(cur) ? '' : 'none';
  if (isA(cur)) { const m = modded(cur); SV('shTtl').innerHTML = esc(nameOf(cur).toUpperCase()) + (m ? '<span class="mod">TWEAKED</span>' : ''); }
  SV('shNote').textContent = isA(cur) ? 'Orange line = where ' + nameOf(cur) + ' itself sits · DEFAULT takes your tweaks off · your motor calibration and safety settings stay yours · saved only when the board is stopped' : pre ? 'DEFAULT puts this mode back to how it came · saved only when the board is stopped' : cur === 'cur' ? 'CUSTOM = the tune on your board now: SAVE changes it on the board (stopped only) · to keep it as a tune, hold an empty slot in MY TUNES' : 'Your own tune: faint dot = how it was saved · saved only when the board is stopped';
  drawAuto();
  preview();
}
function drawAuto() {
  const e = SV('shAuto'); if (!e) return;
  e.innerHTML = '<div class="tg" style="border-top:none"><div>APPLY WHEN STOPPED<small>Picked or saved while riding? It goes to the board once you stop and step off</small></div><div class="sw' + (st.autoApply ? ' on' : '') + '" id="shAutoSw"></div></div>'
    + (queued ? '<div class="note" style="color:#39ff7a">Waiting to apply ' + esc(queued.label) + ' when stopped · <u id="shAutoX" style="cursor:pointer">CANCEL</u></div>' : '');
  SV('shAutoSw').onclick = () => { st.autoApply = !st.autoApply; persist(); if (!st.autoApply) dropQueued('not applied (APPLY WHEN STOPPED is off)'); drawAuto(); };
  if (SV('shAutoX')) SV('shAutoX').onclick = () => dropQueued('cancelled');
}
function preview() {  // small side view for STANCE ANGLE only: your BOARD STYLE, nose / tail labeled
  const c = SV('stC'); if (!c || !w || !window.__drawBoard) return;
  const o = document.createElement('canvas'); o.width = o.height = 240;
  window.__drawBoard(o.getContext('2d'), 240, real(S[7][5][0], w.v.stance) * 4);  // angle shown 4x so a 1-2 deg change is visible
  const g = c.getContext('2d'); g.clearRect(0, 0, 240, 120); g.drawImage(o, 0, 60, 240, 120, 0, 0, 240, 120);
  g.beginPath(); g.moveTo(10, 100); g.lineTo(230, 100); g.strokeStyle = '#b14cff66'; g.lineWidth = 2; g.stroke();
}
SV('shBack').onclick = () => { back(); };
SV('shNm').onclick = () => SIM().editTune(+cur.slice(1));
// the tile's picture: a drawn scene or your own photo
// PICTURE: one field with the tile's picture (name + small preview); tapping it opens a larger
// window with every picture and UPLOAD PHOTO. Picking one closes the window.
function drawImg() {
  const box = SV('shImg'); if (!box || !cur || (cur[0] !== 'u' && cur !== 'cur' && !isA(cur))) return;
  const s = slotOf(cur), im = imgOf(s), col = colOf(cur);
  const art = ART.find(a => a[0] === im.art);
  const label = im.photo ? 'YOUR PHOTO' : art ? art[1] : 'EQUALIZER';
  box.innerHTML = '<div class="picf" role="button" tabindex="0" aria-label="Tune picture: ' + label + '. Tap to change"><canvas width="300" height="170"></canvas><span>' + label + '</span><i>CHANGE ›</i></div>';
  const f = box.querySelector('.picf'), c = f.querySelector('canvas');
  if (im.photo) tilePic(c, s, col); else thumb(c, im.art || 'u', col);
  f.onclick = openPics;
  f.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPics(); } };
}
function openPics() {
  if (!cur) return;
  const s = slotOf(cur), im = imgOf(s), col = colOf(cur);
  const host = SV('shapeView') || document.body;
  let ov = SV('picWin'); if (ov) ov.remove();
  ov = document.createElement('div'); ov.id = 'picWin';
  ov.innerHTML = '<div class="pw"><b>PICTURE · ' + esc(nameOf(cur).toUpperCase()) + '</b><div class="imgs big">'
    + ART.map(a => '<div class="ia' + (!im.photo && im.art === a[0] ? ' on' : '') + '" data-a="' + a[0] + '"><canvas width="300" height="170"></canvas><span>' + a[1] + '</span></div>').join('')
    + '<div class="ia ph' + (im.photo ? ' on' : '') + '" data-a="photo">' + (im.photo ? '<canvas width="300" height="170"></canvas>' : '<div class="up">+</div>') + '<span>' + (im.photo ? 'YOUR PHOTO' : 'UPLOAD PHOTO') + '</span></div></div>'
    + '<div class="btns">' + (im.photo ? '<div class="btn" id="imUp">NEW PHOTO</div>' : '') + '<div class="btn" id="imClose">CLOSE</div></div></div>';
  host.appendChild(ov);
  const close = () => ov.remove();
  const done = () => { close(); drawImg(); };
  ov.onclick = e => { if (e.target === ov) close(); };
  ov.querySelectorAll('.ia').forEach(e => {
    const c = e.querySelector('canvas');
    if (c) { if (e.dataset.a === 'photo') tilePic(c, s, col); else thumb(c, e.dataset.a, col); }
    e.onclick = () => {
      if (e.dataset.a === 'photo') { if (im.photo) { done(); return; } pickPhoto(s, () => { done(); say('Photo set for ' + nameOf(cur)); }); return; }
      st.img[s] = { art: e.dataset.a }; persist(); done();
    };
  });
  SV('imClose').onclick = close;
  const up = SV('imUp'); if (up) up.onclick = () => pickPhoto(s, () => { done(); say('Photo set for ' + nameOf(cur)); });
}
SV('shDef').onclick = () => { w = clone(isA(cur) ? base(cur) : PRESET[cur][2]); draw(); say(nameOf(cur) + ' back to the tune as it came (SAVE to keep)'); };
SV('shRm').onclick = () => { if (!isA(cur)) return; const id = cur.slice(1), n = nameOf(cur); delete st.arch[id]; delete st.img[cur]; if (st.active === cur) st.active = ''; cur = ''; persist(); say(n + ' tile removed'); back(); };
SV('shSave').onclick = () => {
  setTimeout(stamp);
  if (isA(cur)) {  // archive tile: keep the tweaks; the tile you're on goes to the board too (stopped only)
    const id = cur.slice(1), keep = () => { st.arch[id].w = modded2(w, base(cur)) ? clone(w) : undefined; persist(); draw(); };
    if (st.active !== cur || !live()) { keep(); say(nameOf(cur) + ' saved'); return; }
    const vals = changedVals(w, base(cur));
    const e = applyOrQueue(nameOf(cur), () => window.RF_ARCH.apply(st.arch[id], vals, nameOf(cur) + ' saved', ok => { if (ok) keep(); }));
    if (e) say(e);
    return;
  }
  if (live() && cur === 'cur') {  // CUSTOM: only what you changed, straight to the board (stopped only)
    const vals = changedVals(w, base(cur));
    if (!Object.keys(vals).length) { say('Nothing changed'); return; }
    const e = applyOrQueue('CUSTOM', () => window.RF_MODES.apply(vals, 'CUSTOM', ok => { if (ok) setTimeout(() => { w = clone(cfg(cur)); draw(); }, 600); }));
    if (e) say(e);
    return;
  }
  if (live()) {
    const pre = !!PRESET[cur], d = pre ? st.modes[cur] : base(cur), vals = pre ? modeVals(w) : changedVals(w, d), on = st.active === cur;
    const keep = () => { if (pre) st.modes[cur] = clone(w); else if (window.RF_TUNES.patch) window.RF_TUNES.patch(+cur.slice(1), vals); persist(); draw(); };
    if (!on) { keep(); say((pre ? cur : nm(cur)) + ' saved'); return; }
    const e = applyOrQueue(pre ? cur : nm(cur), () => window.RF_MODES.apply(vals, (pre ? cur : nm(cur)) + ' saved', ok => { if (ok) keep(); }));  // the tune you're on: to the board too (stopped only)
    if (e) say(e);
    return;
  }
  if (PRESET[cur]) st.modes[cur] = clone(w); else { const c = clone(w); delete c.demoV; st.user[slotOf(cur)] = c; } persist(); say((PRESET[cur] ? cur : nameOf(cur)) + ' saved'); draw(); };
setInterval(() => { if (SV('shEdit').offsetParent) preview(); }, 600);  // follows BOARD STYLE changes
// ---- EDIT TUNE: a neon color wheel (2026-12-28) ----
const hex2 = n => Math.round(n).toString(16).padStart(2, '0');
function hsl2hex(h, s, l) { s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return '#' + hex2(f(0) * 255) + hex2(f(8) * 255) + hex2(f(4) * 255); }
function hex2hsl(x) { const r = parseInt(x.slice(1, 3), 16) / 255, g = parseInt(x.slice(3, 5), 16) / 255, b = parseInt(x.slice(5, 7), 16) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let h = 0; if (mx !== mn) { const d = mx - mn; h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; } return [h, l * 100]; }
window.__colorWheel = (slot, changed) => {
  const box = SV('mSw'), nmEl = SV('mColName'); if (!box) return;
  const P = SIM().P; P.tuneHex = P.tuneHex || {};
  let [hue, lit] = hex2hsl(tuneCol(slot)); lit = Math.max(45, Math.min(75, lit || 55));
  box.className = ''; box.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:6px';
  box.innerHTML = '<div style="position:relative;width:220px;height:220px;touch-action:none"><canvas id="cwC" width="440" height="440" style="width:220px;height:220px"></canvas>'
    + '<div id="cwPrev" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none">'
    + '<div id="cwBtn" style="font:700 12px Orbitron,monospace;letter-spacing:1px;border:2px solid;border-radius:10px;padding:10px 12px;max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#0b0718"></div>'
    + '<div id="cwStamp" style="font:700 9px Orbitron,monospace;letter-spacing:1px;border:1.5px solid;border-radius:5px;padding:1px 6px;transform:rotate(-8deg);background:#0b0718"></div></div></div>'
    + '<div style="display:flex;align-items:center;gap:8px;width:220px;font:700 9px Orbitron,monospace;color:#c9a6ff">DEEP<input id="cwL" type="range" min="45" max="75" step="1" style="flex:1"><span>BRIGHT</span></div>';
  const c = SV('cwC'), g = c.getContext('2d'), R = 220, r1 = 210, r0 = 150;
  const nameNow = () => ((SV('mTune') && SV('mTune').value.trim()) || P.tunes[slot] || 'MY TUNE').toUpperCase();
  function paint() {
    g.clearRect(0, 0, 440, 440);
    for (let d = 0; d < 360; d += 1) { g.beginPath(); g.arc(R, R, (r0 + r1) / 2, (d - 90.6) * Math.PI / 180, (d - 89) * Math.PI / 180); g.lineWidth = r1 - r0; g.strokeStyle = 'hsl(' + d + ',100%,' + lit + '%)'; g.stroke(); }
    const a = (hue - 90) * Math.PI / 180, mx = R + Math.cos(a) * (r0 + r1) / 2, my = R + Math.sin(a) * (r0 + r1) / 2, col = hsl2hex(hue, 100, lit);
    g.beginPath(); g.arc(mx, my, 26, 0, Math.PI * 2); g.fillStyle = col; g.shadowColor = '#fff'; g.shadowBlur = 16; g.fill(); g.shadowBlur = 0; g.lineWidth = 6; g.strokeStyle = '#ffffff'; g.stroke();
    const b = SV('cwBtn'), st2 = SV('cwStamp'), n = nameNow();
    b.textContent = n; b.style.color = col; b.style.borderColor = col; b.style.boxShadow = '0 0 14px ' + col + 'cc'; b.style.textShadow = '0 0 6px ' + col;
    st2.textContent = n; st2.style.color = col; st2.style.borderColor = col; st2.style.boxShadow = '0 0 8px ' + col + '99'; st2.style.textShadow = '0 0 5px ' + col;
    if (nmEl) { nmEl.textContent = col.toUpperCase(); nmEl.style.color = col; }
    const Ls = SV('cwL'); if (Ls) Ls.style.accentColor = col;
  }
  const keep = () => { P.tuneHex[slot] = hsl2hex(hue, 100, lit); SIM().save(); if (changed) changed(); };
  const at = ev => { const rc = c.getBoundingClientRect(), x = ev.clientX - rc.left - rc.width / 2, y = ev.clientY - rc.top - rc.height / 2;
    hue = (Math.atan2(y, x) * 180 / Math.PI + 90 + 360) % 360; paint(); };
  let down = false;
  c.addEventListener('pointerdown', ev => { down = true; c.setPointerCapture(ev.pointerId); at(ev); });
  c.addEventListener('pointermove', ev => { if (down) at(ev); });
  c.addEventListener('pointerup', () => { if (down) { down = false; keep(); } });
  const L = SV('cwL'); L.value = lit; L.oninput = () => { lit = +L.value; paint(); }; L.onchange = keep;
  if (SV('mTune')) SV('mTune').addEventListener('input', paint);
  paint();
};
SV('shapeView').style.display = ''; 
setInterval(() => { if (cur && SV('shEdit').offsetParent && !PRESET[cur] && cur !== 'cur' && !isA(cur) && !uName(+cur.slice(1))) back(); }, 500);
function modded2(m, d) { return S.some(s => !eq(m.v[s[0]], d.v[s[0]])) || m.t.some((x, i) => x !== d.t[i]) || m.pb !== d.pb; }
SV('pgTunes').classList.add('rmList'); SV('pgTunes').addEventListener('scroll', e => { if (SV('pgTunes').classList.contains('rmList')) SV('pgTunes').scrollTop = 0; });  // tune erased while open
list();
})();
