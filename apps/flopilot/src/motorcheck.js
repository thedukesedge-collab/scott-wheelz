// SPDX-License-Identifier: GPL-3.0-or-later
// Settings › SETUP › MOTOR SETUP: reads the motor settings already saved on
// the board (COMM_GET_MCCONF, see mcconf.js) and compares the motor
// detection results with typical values for the rider's motor. Read only:
// nothing is written to the board. Running a new detection is a separate,
// later step (it spins the wheel).
//
// Typical values: FloPilot's own table, put together from published
// community detection results (Float Hub's motor list and the pev.dev
// motor threads). Grouping and the "a little off" margins are FloPilot's own.

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KEY = 'fpMotor';  // per board: the motor the rider picked

// r: resistance (mOhm), l: inductance (uH), flux: flux linkage (mWb), amps: usual top motor current
export const MOTORS = [
  { id: 'hc', name: 'Hypercore', boards: 'Onewheel XR / Pint / GT hub; GTV, XRV, PintV kits', r: [80, 105], l: [190, 230], flux: [26, 30], amps: 120, ldlq: [25, 55] },
  { id: 'hc2', name: 'Hypercore S-Series', boards: 'Pint S-Series, XRC, GTS hub', r: [65, 85], l: [140, 200], flux: [26, 30.5], amps: 120 },
  { id: 'cc1', name: 'Cannon Core V1', boards: 'first Floatwheel ADV batch', r: [90, 117], l: [190, 228], flux: [36, 38], amps: 160 },
  { id: 'cc2', name: 'Cannon Core V2', boards: 'Floatwheel ADV', r: [65, 85], l: [130, 156], flux: [29, 31], amps: 160 },
  { id: 'cc3', name: 'Cannon Core V3', boards: 'Floatwheel ADV2', r: [55, 75], l: [75, 105], flux: [24.5, 27], amps: 180 },
  { id: 'sf1', name: 'Superflux Mk1', boards: 'Fungineers, original 6"', r: [27, 35], l: [105, 136], flux: [23, 25], amps: 160 },
  { id: 'sfhs', name: 'Superflux HS', boards: 'Fungineers 6" Mk2 / Mk3, high speed', r: [33, 43], l: [105, 144], flux: [23, 26.5], amps: 160 },
  { id: 'sfht', name: 'Superflux HT', boards: 'Fungineers 6" Mk2 / Mk3, high torque', r: [45, 60], l: [160, 210], flux: [28, 30.5], amps: 160 },
  { id: 'sf5hs', name: 'Superflux 5" HS', boards: 'Fungineers 5", high speed', r: [40, 60], l: [110, 140], flux: [23, 25], amps: 140 },
  { id: 'sf5ht', name: 'Superflux 5" HT', boards: 'Fungineers 5", high torque', r: [65, 85], l: [160, 200], flux: [29, 31], amps: 140 },
  { id: 'sw', name: 'Sidewinder', boards: '', r: [45, 60], l: [100, 135], flux: [27, 29], amps: 160 },
  { id: 'baby', name: 'BabyCore', boards: 'Floatwheel Atom', r: [125, 165], l: [290, 350], flux: [25, 31], amps: 95 },
];
// how far past the typical range still counts as "a little off": resistance and
// inductance shift with the controller and temperature; flux linkage must be close
const NEAR = { r: 0.15, l: 0.15, flux: 0.05 };
const QTY = [['r', 'Resistance', 'mΩ', 1], ['l', 'Inductance', 'µH', 1], ['flux', 'Flux linkage', 'mWb', 2]];

// mcconf (mcconf.js McConf, read) -> plain values in the units above
export function readValues(mc) {
  const g = n => mc.get(n);
  return {
    r: (g('foc_motor_r') || 0) * 1000, l: (g('foc_motor_l') || 0) * 1e6, ldlq: (g('foc_motor_ld_lq_diff') || 0) * 1e6,
    flux: (g('foc_motor_flux_linkage') || 0) * 1000, poles: g('si_motor_poles'), motorType: g('motor_type'),
    sensorMode: g('foc_sensor_mode'), hall: [0, 1, 2, 3, 4, 5, 6, 7].map(i => g('foc_hall_table__' + i)),
    iMax: g('l_current_max'), iAbs: g('l_abs_current_max'),
  };
}

// one value against a range -> 'ok' | 'near' | 'off'
export function grade(v, [lo, hi], near) {
  if (v >= lo && v <= hi) return 'ok';
  const edge = v < lo ? lo : hi;
  return Math.abs(v - edge) <= edge * near ? 'near' : 'off';
}

// motors that fit the values, best first: [{ m, miss }] (miss 0 = all in range)
export function matchMotor(v) {
  return MOTORS.map(m => {
    let miss = 0, off = 0;
    for (const [k] of QTY) {
      const [lo, hi] = m[k], x = v[k];
      if (x < lo) miss += (lo - x) / lo / NEAR[k];
      else if (x > hi) miss += (x - hi) / hi / NEAR[k];
      off += Math.abs(x - (lo + hi) / 2) / (hi - lo);  // ties: closest to the middle wins
    }
    return { m, miss, off };
  }).sort((a, b) => a.miss - b.miss || a.off - b.off);
}

// values + chosen motor id -> { level, verdict, rows: [{label, value, range, grade}], notes: [{grade, text}], match }
export function checkMotor(v, motorId) {
  const notes = [];
  const match = matchMotor(v);
  const fits = match.filter(x => x.miss === 0).map(x => x.m);
  if (!(v.r > 0) || !(v.flux > 0)) {
    return { level: 'off', verdict: 'No motor detection saved yet', rows: [], notes: [{ grade: 'off', text: 'Resistance or flux linkage is 0: the motor hasn\'t been detected on this controller. Run motor detection before riding.' }], match: [] };
  }
  const m = MOTORS.find(x => x.id === motorId) || match[0].m;
  const rows = QTY.map(([k, label, unit, dp]) => ({ label, unit, value: v[k].toFixed(dp), range: m[k][0] + '–' + m[k][1], grade: grade(v[k], m[k], NEAR[k]) }));
  if (m.ldlq && v.ldlq) rows.push({ label: 'Ld−Lq', unit: 'µH', value: v.ldlq.toFixed(1), range: m.ldlq[0] + '–' + m.ldlq[1], grade: grade(v.ldlq, m.ldlq, 0.3) === 'off' ? 'near' : grade(v.ldlq, m.ldlq, 0.3) });

  if (v.motorType !== undefined && v.motorType !== 2) notes.push({ grade: 'off', text: 'The motor isn\'t set to FOC. Balance boards run FOC: run motor detection.' });
  if (v.poles !== undefined && v.poles !== 30) notes.push({ grade: 'off', text: 'Motor poles is ' + v.poles + '; every motor in this list has 30. Speed, distance and the speed limit will be wrong.' });
  if (v.sensorMode === 2) {
    const h = v.hall || [];
    const bad = [1, 2, 3, 4, 5, 6].filter(i => h[i] === 255 || h[i] === undefined);
    if (bad.length || (h[0] !== 255 && h[0] !== undefined) || (h[7] !== 255 && h[7] !== undefined)) notes.push({ grade: 'off', text: 'The hall sensor table doesn\'t look right (' + h.join(', ') + '). Re-run detection; if it fails again, check the sensor plug and wires.' });
    else notes.push({ grade: 'ok', text: 'Hall sensors detected: all 6 positions found.' });
  } else if (v.sensorMode !== undefined) {
    notes.push({ grade: 'near', text: 'Not set to use the hall sensors. Most boards start smoother with them.' });
  }
  if (v.iMax > m.amps + 0.5) notes.push({ grade: 'near', text: 'Motor current max is ' + Math.round(v.iMax) + ' A; ' + m.amps + ' A is usual for the ' + m.name + '. More can overheat the motor.' });

  const also = fits.filter(x => x.id !== m.id);
  if (also.length && rows.every(r => r.grade === 'ok')) notes.push({ grade: 'ok', text: 'These values also fit: ' + also.map(x => x.name).join(', ') + '. Pick your motor above if it\'s one of those.' });
  const grades = rows.map(r => r.grade).concat(notes.map(n => n.grade));
  const level = grades.includes('off') ? 'off' : grades.includes('near') ? 'near' : 'ok';
  const verdict = { ok: 'Normal for a ' + m.name, near: 'A little off for a ' + m.name + ': usually fine', off: 'Doesn\'t look right for a ' + m.name }[level];
  if (rows.some(r => r.grade === 'off')) {
    const best = match[0];
    if (best.m.id !== m.id && best.miss < 1) notes.unshift({ grade: 'near', text: 'These values fit a ' + best.m.name + ' better. Is that the motor?' });
    else notes.unshift({ grade: 'off', text: 'Re-run motor detection with the wheel off the ground and spinning freely. If it\'s still off, check the motor plug and phase wires.' });
  }
  return { level, verdict, rows, notes, match: fits, motor: m };
}

export function reportText(r, v, boardName) {
  const L = ['FloPilot motor setup', new Date().toString(), 'Board: ' + (boardName || ''), 'Motor: ' + (r.motor ? r.motor.name : '?'), r.verdict, ''];
  r.rows.forEach(x => L.push(x.label + ': ' + x.value + ' ' + x.unit + ' (typical ' + x.range + ') ' + x.grade.toUpperCase()));
  r.notes.forEach(n => L.push('- ' + n.text));
  L.push('', 'Raw: R ' + v.r.toFixed(2) + ' mΩ, L ' + v.l.toFixed(2) + ' µH, Ld-Lq ' + v.ldlq.toFixed(2) + ' µH, flux ' + v.flux.toFixed(3) + ' mWb, poles ' + v.poles + ', hall ' + (v.hall || []).join(',') + ', I max ' + v.iMax + ' A, abs ' + v.iAbs + ' A');
  return L.join('\n');
}

function share(name, text) {
  const f = new File([text], name, { type: 'text/plain' });
  if (navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: name }).catch(() => {}); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click();
}

export function initMotorCheck(link, mc) {
  const C = { ok: '#39ff7a', near: '#ffb020', off: '#ff2b6e' };
  let vals = null, busy = false, err = '';
  const id = () => link.deviceId || link.name || 'board';
  const picks = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };

  async function run(box) {
    if (busy) return;
    busy = true; err = ''; card(box);
    const ok = await mc.read();
    if (!ok) err = mc.unknown ? 'This firmware\'s motor settings aren\'t supported yet (VESC 6.05 / 6.06 are).' : 'The board didn\'t send its motor settings. Try again.';
    vals = ok ? readValues(mc) : null;
    busy = false; card(box);
  }
  function card(box) {
    let h = '<b>MOTOR SETUP</b><p>Reads the motor detection saved on your board and compares it with typical values for your motor. Read only: nothing is changed.</p>'
      + '<div style="text-align:center"><span class="nb" id="mcRun">' + (busy ? 'READING…' : vals ? 'CHECK AGAIN' : 'CHECK MOTOR') + '</span><span class="nb" id="mcWiz">SETUP WIZARD</span></div>';
    if (err) h += '<p style="color:#ffb020;margin-top:10px">' + esc(err) + '</p>';
    if (vals) {
      const saved = picks()[id()];
      const r = checkMotor(vals, saved);
      const sel = r.motor ? r.motor.id : '';
      h += '<p style="margin:10px 0 4px">My motor: <select id="mcPick" style="background:#0b0f1e;color:#fff;border:1px solid #2bd9ff;border-radius:6px;padding:3px">'
        + MOTORS.map(m => '<option value="' + m.id + '"' + (m.id === sel ? ' selected' : '') + '>' + esc(m.name) + '</option>').join('') + '</select>'
        + (saved ? '' : ' <span style="opacity:.7;font-size:12px">(best guess)</span>') + '</p>';
      if (r.motor && r.motor.boards) h += '<p style="opacity:.7;font-size:12px;margin:0 0 6px">' + esc(r.motor.boards) + '</p>';
      h += '<p style="margin:8px 0 6px;color:' + C[r.level] + ';font-weight:700">' + esc(r.verdict) + '</p>';
      if (r.rows.length) h += '<table style="width:100%;border-collapse:collapse;font-size:13px">'
        + '<tr style="opacity:.7"><td></td><td>YOURS</td><td>TYPICAL</td></tr>'
        + r.rows.map(x => '<tr><td><span style="color:' + C[x.grade] + '">●</span> ' + esc(x.label) + '</td><td>' + x.value + ' ' + x.unit + '</td><td style="opacity:.8">' + x.range + '</td></tr>').join('') + '</table>';
      h += '<ul style="margin:8px 0;padding-left:18px">' + r.notes.map(n => '<li style="margin-bottom:5px"><span style="color:' + C[n.grade] + '">' + esc(n.text) + '</span></li>').join('') + '</ul>'
        + '<div style="text-align:center"><span class="nb" id="mcShare">SHARE REPORT</span></div>'
        + '<p style="opacity:.6;font-size:11px;margin-top:8px">Typical values come from community motor detection results (Float Hub and pev.dev). A value a little outside isn\'t a problem on its own.</p>';
      box.innerHTML = h;
      box.querySelector('#mcPick').onchange = e => { const o = picks(); o[id()] = e.target.value; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (x) {} card(box); };
      box.querySelector('#mcShare').onclick = () => share('motor-setup-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.txt', reportText(r, vals, link.name));
    } else box.innerHTML = h;
    box.querySelector('#mcRun').onclick = () => run(box);
    box.querySelector('#mcWiz').onclick = () => { if (window.RF_MOTOR_WIZ) window.RF_MOTOR_WIZ.open(); };
  }
  const btn = document.getElementById('btnSettings');
  if (btn) btn.addEventListener('click', () => setTimeout(() => {
    if (!link.live) return;
    const ct = document.querySelector('#modalBox #ctCard');
    if (!ct || ct.parentNode.querySelector('#mcCard')) return;
    const box = document.createElement('div');
    box.className = 'card'; box.id = 'mcCard';
    ct.after(box);
    card(box);
  }, 70));
}
