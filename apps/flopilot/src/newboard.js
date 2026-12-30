// SPDX-License-Identifier: GPL-3.0-or-later
// NEW BOARD: a short setup the first time FloPilot connects to a board it
// hasn't set up before (and again from Settings › SETUP › NEW BOARD SETUP).
// Steps: name -> rails -> tire -> done. Rails and tire only change how the
// board looks on screen (BOARD STYLE); nothing about the wheel size is
// written. The board's current tune is kept as the starting point.
// Motor and battery are only brought up when the board's motor settings
// still look like VESC's factory values (never set up). The setup itself
// writes nothing to the board.

const DONE = 'fpSetupDone';  // device ids that have been through NEW BOARD (or were known before it existed)
const RAILS = [['STRAIGHT', 'Flat rails (stock XR / Pint style)'], ['WTF', 'Rails with a kick at the ends'], ['ATOM', 'Floatwheel Atom rails'], ['X7', 'Funwheel X7 rails']];
const TIRES = [['TREADED', 'Treaded / off-road'], ['SLICK', 'Slick / street']];

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

// VESC factory motor / battery settings (as shipped, before any setup) -> what still needs doing
// v: { r (mOhm), flux (mWb), poles, cells, cutStart (V) }
export function needsSetup(v) {
  if (!v) return { motor: false, battery: false };
  const motor = !(v.r > 0) || !(v.flux > 0) || (v.r <= 15.5 && v.flux <= 2.5) || (v.poles === 14 && v.flux <= 2.5);
  // every balance board pack is 15s or more; VESC's default is 3 cells, cut-off around 10 V
  const battery = !(v.cells >= 10) || !(v.cutStart >= 30);
  return { motor, battery };
}

// boards already known before NEW BOARD existed (named or with saved settings) count as set up
export function seedDone(done, profiles, names) {
  if (done) return done;
  const ids = {};
  for (const id of Object.keys(profiles || {})) ids[id] = 1;
  for (const id of Object.keys(names || {})) ids[id] = 1;
  return ids;
}

export function initNewBoard(link) {
  const P = () => (window.__simP ? window.__simP() : null);
  let done = seedDone(read(DONE), read('fpBoardProfiles'), read('fpNames'));
  write(DONE, done);
  let open = false, shownFor = null;

  function mark(id) { done[id] = 1; write(DONE, done); }

  async function check() {
    const mc = window.RF_MC;
    if (!mc || !(await mc.read())) return null;
    const g = n => mc.get(n);
    return needsSetup({ r: (g('foc_motor_r') || 0) * 1000, flux: (g('foc_motor_flux_linkage') || 0) * 1000, poles: g('si_motor_poles'), cells: g('si_battery_cells'), cutStart: g('l_battery_cut_start') });
  }

  function start(manual) {
    const p = P();
    if (open || !p || !link.live || !link.deviceId) return;
    open = true; shownFor = link.deviceId;
    const id = link.deviceId;
    const st = { step: 0, name: link.displayName ? link.displayName(p.name) : (link.name || ''), rail: p.rail || 0, tire: p.tire || 0, need: null };
    check().then(n => { st.need = n || { motor: false, battery: false }; if (st.step === 3) draw(); });

    const ov = document.createElement('div');
    ov.id = 'nbOv';
    ov.style.cssText = 'position:fixed;inset:0;z-index:9000;background:rgba(5,6,18,.86);display:flex;align-items:center;justify-content:center;padding:16px';
    const box = document.createElement('div');
    box.className = 'card';
    box.style.cssText = 'max-width:380px;width:100%;max-height:90vh;overflow:auto;border:1px solid #b44bff;box-shadow:0 0 24px #b44bff66;padding:16px';
    ov.appendChild(box); document.body.appendChild(ov);

    const close = finished => {
      if (finished) {
        const q = P();
        if (q) { q.rail = st.rail; q.tire = st.tire; }
        const v = st.name.trim();
        if (v && link.setName) link.setName(v);
        try { window.__simRender && window.__simRender(); } catch (e) {}
      }
      mark(id); ov.remove(); open = false;
    };
    const pills = (items, cur, key) => items.map(([t, d], i) => '<div class="pill' + (cur === i ? ' on' : '') + '" data-' + key + '="' + i + '" style="display:block;margin:6px 0;text-align:left;padding:8px 10px"><b>' + t + '</b><br><span style="font-size:12px;opacity:.75">' + esc(d) + '</span></div>').join('');
    const dots = () => '<div style="text-align:center;margin:10px 0 2px">' + [0, 1, 2, 3].map(i => '<span style="display:inline-block;width:7px;height:7px;border-radius:50%;margin:0 3px;background:' + (i === st.step ? '#2bd9ff' : '#3a3f5c') + '"></span>').join('') + '</div>';

    function draw() {
      let h = '<div style="font-weight:700;letter-spacing:2px;color:#2bd9ff;text-align:center">NEW BOARD</div>';
      if (st.step === 0) {
        h += '<p style="text-align:center">' + (manual ? 'Set up this board again.' : 'First time FloPilot sees this board. A few quick picks.') + '</p>'
          + '<b>NAME</b><input id="nbName" type="text" maxlength="30" placeholder="NAME YOUR BOARD" value="' + esc(st.name) + '" style="width:100%;box-sizing:border-box;margin:6px 0;padding:8px;background:#0b0f1e;color:#fff;border:1px solid #2bd9ff;border-radius:8px">';
      } else if (st.step === 1) {
        h += '<p><b>RAILS</b> — how the board looks on screen</p>' + pills(RAILS, st.rail, 'r');
      } else if (st.step === 2) {
        h += '<p><b>TIRE</b> — how the board looks on screen</p>' + pills(TIRES, st.tire, 't')
          + '<p style="font-size:12px;opacity:.7">Wheel size for speed and distance stays as set on the board.</p>';
      } else {
        h += '<p><b>ALL SET</b></p><ul style="padding-left:18px;margin:6px 0">'
          + '<li>Name: ' + esc(st.name.trim() || '(Bluetooth name)') + '</li><li>Rails: ' + RAILS[st.rail][0] + ' · Tire: ' + TIRES[st.tire][0] + '</li>'
          + '<li>Tune: your board\'s current tune stays as it is. It\'s the starting point in RIDE MODES.</li></ul>';
        if (!st.need) h += '<p style="opacity:.7;font-size:12px">Checking the motor and battery settings…</p>';
        else if (st.need.motor || st.need.battery) {
          h += '<p style="color:#ffb020;font-weight:700;margin-bottom:4px">This board isn\'t set up yet</p><ul style="padding-left:18px;margin:4px 0;color:#ffb020">'
            + (st.need.motor ? '<li>Motor: no motor detection saved (factory values). Don\'t ride until the motor is detected.</li>' : '')
            + (st.need.battery ? '<li>Battery: cell count and cut-off voltages are still factory values. Set them before riding.</li>' : '')
            + '</ul><p style="font-size:12px;opacity:.8">For now set these up in VESC Tool (motor wizard, Motor Settings › Additional Info and battery). Motor detection and battery setup in FloPilot are coming next. Settings › SETUP › MOTOR SETUP shows the motor\'s state.</p>';
        }
      }
      h += dots() + '<div style="display:flex;justify-content:space-between;gap:8px;margin-top:8px">'
        + '<span class="nb" id="nbBack" style="padding:7px 16px;border:1px solid #2bd9ff;border-radius:16px;color:#2bd9ff;box-shadow:0 0 8px #2bd9ff55">' + (st.step ? 'BACK' : 'SKIP') + '</span>'
        + '<span class="nb" id="nbNext" style="padding:7px 16px;border:1px solid #2bd9ff;border-radius:16px;color:#2bd9ff;box-shadow:0 0 8px #2bd9ff55">' + (st.step === 3 ? 'DONE' : 'NEXT') + '</span></div>';
      box.innerHTML = h;
      const nm = box.querySelector('#nbName');
      if (nm) nm.oninput = () => (st.name = nm.value);
      box.querySelectorAll('[data-r]').forEach(x => (x.onclick = () => { st.rail = +x.dataset.r; draw(); }));
      box.querySelectorAll('[data-t]').forEach(x => (x.onclick = () => { st.tire = +x.dataset.t; draw(); }));
      box.querySelector('#nbBack').onclick = () => { if (st.step) { st.step--; draw(); } else close(false); };
      box.querySelector('#nbNext').onclick = () => { if (st.step === 3) close(true); else { st.step++; draw(); } };
    }
    draw();
  }

  // first connect to a board not set up before: wait for its profile and the Onboarding Tour
  setInterval(() => {
    if (open || !link.live || !link.deviceId) return;
    const id = link.deviceId;
    if (done[id] || shownFor === id || window.RF_PROFILE_ID !== id) return;
    if (document.querySelector('#tour.on')) return;
    start(false);
  }, 1000);

  window.RF_NEW_BOARD = () => start(true);
  const btn = document.getElementById('btnSettings');
  if (btn) btn.addEventListener('click', () => setTimeout(() => {
    if (!link.live) return;
    const mc = document.querySelector('#modalBox #mcCard');
    if (!mc || mc.parentNode.querySelector('#nbCard')) return;
    const box = document.createElement('div');
    box.className = 'card'; box.id = 'nbCard';
    box.innerHTML = '<b>NEW BOARD SETUP</b><p>Name, rails and tire for this board.</p><div style="text-align:center"><span class="nb" id="nbAgain">SET UP AGAIN</span></div>';
    mc.after(box);
    box.querySelector('#nbAgain').onclick = () => { document.getElementById('modal')?.classList.remove('on'); start(true); };
  }, 120));
}
