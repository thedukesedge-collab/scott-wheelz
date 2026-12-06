// SPDX-License-Identifier: GPL-3.0-or-later
// MAX AIR: air time off jumps. RF Glow rf205+: counted on the controller from
// its accelerometer (air_time.c), polled below. Otherwise (fallback) worked
// out from Refloat's live data (no
// accelerometer in Refloat's realtime data, so it reads the tire). Strict:
// a jump counts only when, the whole time, the board is balancing and a
// footpad is pressed (rider on), the motor was carrying a rider just before
// take-off (amps up in the last second) and still is after landing, Refloat's
// wheelslip flag says the tire spins
// freely, motor current stays low (tire unloaded), it ends in a landing
// (a motor current spike), lasts 0.3-3 s, and no data went
// missing in between. Home screen badge (Settings › PREFERENCES › MAX AIR),
// tap for this trip's total / jumps, hold to reset; per-board trip records.
// Display only: reads data, never writes anything to the board.

export const AIR = { minS: 0.3, maxS: 3.0, lowA: 15, landA: 25, preA: 8, preMs: 1000, postA: 6, gapMs: 300, settleMs: 400 };

// the jump detector (no UI). feed(t ms, s) per realtime sample;
// s = { running, pads (bool), slip (bool), amps, erpm }; returns a jump in
// seconds when one lands, else 0
export class AirDetector {
  constructor(cfg = AIR) { this.c = cfg; this.reset(); }
  reset() { this.st = 'ground'; this.t0 = 0; this.last = 0; this.ok = true; this.land = 0; this.pre = []; this.post = []; }
  feed(t, s) {
    const c = this.c, gap = this.last && t - this.last > c.gapMs;
    this.last = t;
    if (this.st === 'cool') { if (!s.slip) this.st = 'ground'; return 0; }  // wait for the slip to end
    if (this.st === 'ground') {
      if (gap) this.pre = [];
      // the last second on the ground: was the motor carrying a rider?
      const loaded = this.pre.some(([, a]) => a >= c.preA);
      if (s.running && s.pads && s.slip && Math.abs(s.amps) < c.lowA) {
        this.st = 'air'; this.t0 = t; this.ok = loaded; this.land = 0; this.post = [];
        return 0;
      }
      this.pre.push([t, Math.abs(s.amps)]);
      while (this.pre.length && t - this.pre[0][0] > c.preMs) this.pre.shift();
      return 0;
    }
    // in the air (or just landed, waiting for the slip flag to clear)
    if (gap || !s.running || !s.pads) this.ok = false;  // data gap / rider off: doesn't count
    if (this.st === 'air') {
      // STRICT landing: a current spike (the tire hits the ground and the
      // balance loop catches it); ERPM snapping back alone isn't enough (a
      // spin-out regaining grip does that too)
      const spike = Math.abs(s.amps) >= c.landA;
      if (spike && t - this.t0 >= 100) { this.st = 'landed'; this.land = t; }
      else if (!s.slip && Math.abs(s.amps) >= c.lowA && !spike) this.ok = false;  // loaded again without a landing
      else if (!s.slip && t - this.t0 > 200) { this.st = 'ground'; return 0; }  // slip ended, no landing: not air
      if (t - this.t0 > c.maxS * 1000) { this.st = 'cool'; return 0; }  // too long: not a jump
      return 0;
    }
    // landed: the motor must keep carrying a rider; report once things settle
    this.post.push(Math.abs(s.amps));
    if (t - this.land >= c.settleMs) {
      const avg = this.post.reduce((a, b) => a + b, 0) / this.post.length;
      const sec = (this.land - this.t0) / 1000, ok = this.ok && avg >= c.postA && sec >= c.minS && sec <= c.maxS;
      this.st = 'ground'; this.pre = [];
      return ok ? Math.round(sec * 100) / 100 : 0;
    }
    return 0;
  }
}

// ---------------------------------------------------------------- app part
let link, toast;
const LS = 'fpAir', LS_ON = 'fpAirOn';
const load = () => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } };
const keep = o => { try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) {} };
export const airOn = () => { try { return localStorage.getItem(LS_ON) === '1'; } catch (e) { return false; } };
const key = () => (link.live ? link.deviceId || link.name || 'board' : 'demo');
const fresh = () => ({ max: 0, total: 0, jumps: 0, start: Date.now() });
function board(o = load()) { const k = key(); if (!o[k]) o[k] = { name: link.live ? link.name || 'Board' : 'Demo', cur: fresh(), trips: [], best: 0 }; return o[k]; }
const fmt = s => s.toFixed(2) + 's';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// trip over (board power-cycled, trip went back to 0): keep it in the records
function closeTrip(o, b) {
  if (b.cur.jumps) { b.trips.unshift(Object.assign({ end: Date.now() }, b.cur)); b.trips = b.trips.slice(0, 50); }
  b.cur = fresh();
}

function landed(sec) {
  const o = load(), b = board(o);
  b.cur.jumps++; b.cur.total = Math.round((b.cur.total + sec) * 100) / 100;
  const rec = sec > b.cur.max;
  if (rec) b.cur.max = sec;
  const best = sec > (b.best || 0);
  if (best) b.best = sec;
  keep(o);
  if (airOn()) toast('Air ' + fmt(sec) + (best ? ' · new board record!' : rec ? ' · new trip max' : ''));
  draw();
}

function badge() {
  let el = document.getElementById('pkAir');
  if (!el) {
    const wrap = document.getElementById('speedoWrap'), ref = document.getElementById('pkSpeed');
    if (!wrap || !ref) return null;
    el = document.createElement('div');
    el.className = 'peak nf'; el.id = 'pkAir';
    el.innerHTML = '<div class="v"></div><div class="l">MAX AIR</div>';
    wrap.appendChild(el);
    let t = null, held = false;
    el.addEventListener('pointerdown', () => { held = false; t = setTimeout(() => { held = true; resetTrip(); }, 550); });
    el.addEventListener('pointerup', () => { clearTimeout(t); if (!held) details(); });
    el.addEventListener('pointerleave', () => clearTimeout(t));
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  return el;
}
// same size as TOP SPEED / MAX DUTY, centered above the speedo (in the gap
// under the board name)
function place(el) {
  const ref = document.getElementById('pkSpeed'), wrap = document.getElementById('speedoWrap'), name = document.getElementById('nameRow');
  if (!ref || !wrap) return;
  const cs = getComputedStyle(ref);
  el.style.width = cs.width; el.style.height = cs.height; el.style.paddingTop = cs.paddingTop;
  el.style.left = '50%'; el.style.transform = 'translateX(-50%)';
  for (const k of ['.v', '.l']) {
    const a = ref.querySelector(k), b = el.querySelector(k), s = getComputedStyle(a);
    b.style.fontSize = s.fontSize; b.style.lineHeight = s.lineHeight;
  }
  // layout units (offsetTop / offsetHeight ignore the HUD's scaling and the
  // swipe-up window's animation, so the badge doesn't jump around)
  const h = ref.offsetHeight, wt = wrap.offsetTop;
  const nb = name ? name.offsetTop + name.offsetHeight : wt - h - 12;
  // rf210: right above the SPEED CAP note, which sits a small gap above the
  // dial's ticks (never over the name row); the note moves just under it
  const cap = ['msBadge', 'msOffBadge'].map(id => document.getElementById(id)).find(m => m && m.style.display !== 'none');
  const capH = cap ? cap.offsetHeight + 2 : 0;
  const capTop = typeof window.RF_CAPTOP === 'function' ? window.RF_CAPTOP() : -6;
  el.style.top = Math.round(Math.max(nb + 2 - wt, capTop - capH - h)) + 'px';
  for (const id of ['msBadge', 'msOffBadge']) { const m = document.getElementById(id); if (m) m.style.top = (el.offsetTop + el.offsetHeight + 2) + 'px'; }
}
function draw() {
  const el = badge();
  if (!el) return;
  const on = airOn();
  el.style.display = on ? '' : 'none';
  if (!on) return;
  place(el);
  el.querySelector('.v').textContent = fmt(board().cur.max);
}
function resetTrip() { const o = load(), b = board(o); b.cur.max = 0; keep(o); draw(); toast('Max air reset'); }

function overlay(html) {
  let o = document.getElementById('airOv');
  if (!o) {
    o = document.createElement('div'); o.id = 'airOv';
    o.style.cssText = 'position:fixed;inset:0;z-index:85;background:rgba(4,2,10,.85);display:flex;align-items:center;justify-content:center';
    document.body.appendChild(o);
  }
  o.innerHTML = '<div style="width:min(92vw,380px);max-height:80vh;overflow:auto;background:#0b0718;border:2px solid #b14cff;border-radius:14px;box-shadow:0 0 22px rgba(177,76,255,.55);padding:14px;color:#ead6ff;font:13px/1.45 -apple-system,system-ui,sans-serif">' + html + '</div>';
  o.onclick = e => { if (e.target === o || e.target.dataset.x) o.remove(); };
  return o;
}
const H3 = t => '<h3 style="margin:0 0 10px;text-align:center;font:700 15px Orbitron,monospace;letter-spacing:2px;color:#39ff7a;text-shadow:0 0 8px rgba(57,255,122,.7)">' + t + '</h3>';
const STAT = (v, l) => '<div style="flex:1;text-align:center;border:2px solid #b14cff;border-radius:8px;padding:6px 2px"><div style="font:700 17px Orbitron,monospace;color:#39ff7a">' + v + '</div><div style="font:10px Orbitron,monospace;color:#c98bff">' + l + '</div></div>';
function details() {
  const b = board(), c = b.cur;
  overlay(H3('AIR TIME') + '<div style="display:flex;gap:6px">' + STAT(fmt(c.max), 'MAX AIR') + STAT(fmt(c.total), 'TOTAL AIR') + STAT(c.jumps, 'JUMPS') + '</div>'
    + '<p style="text-align:center;font-size:11px;color:#b98cff;margin:8px 0 0">This trip. Board record: ' + fmt(b.best || 0) + '. Hold the badge to reset max air; past trips: Settings › PREFERENCES › AIR RECORDS.</p>'
    + '<div style="text-align:center;margin-top:10px"><span data-x="1" style="display:inline-block;padding:8px 22px;border-radius:999px;border:2px solid #39ff7a;color:#39ff7a;font:700 11px Orbitron,monospace">CLOSE</span></div>');
}

// Settings › PREFERENCES: MAX AIR on/off + AIR RECORDS (per board)
function addPrefs() {
  const box = document.getElementById('modalBox');
  const pg = box && box.querySelector('[data-pg="1"]');
  if (!pg || pg.querySelector('#airCard')) return;
  const card = document.createElement('div');
  card.className = 'card'; card.id = 'airCard';
  pg.appendChild(card);
  const paint = () => {
    const o = load();
    const boards = Object.values(o).filter(b => b.trips.length || b.cur.jumps);
    card.innerHTML = '<b>MAX AIR</b><div class="row"><div class="l">Show MAX AIR on the home screen</div><div class="sw' + (airOn() ? ' on' : '') + '" id="airSw"></div></div>'
      + '<p>Air time off jumps, counted by the board itself (Refloat Glow rf205 / 1.3.1-rf5 and up): free fall on its motion sensor while balancing, then a landing. 0.25 s and up, even with the phone away (shown when you reconnect, until the board is turned off). Stock Refloat: a guess from the tire that can miss jumps. Just for fun.</p>'
      + '<b style="margin-top:6px">AIR RECORDS</b>'
      + (boards.length ? boards.map(b => '<div style="margin:6px 0 2px;font:700 11px Orbitron,monospace;color:#39ff7a">' + esc(b.name) + ' · BEST ' + fmt(b.best || 0) + '</div>'
        + [b.cur.jumps ? Object.assign({ now: true }, b.cur) : null, ...b.trips].filter(Boolean).slice(0, 20).map(t => '<div style="display:flex;justify-content:space-between;font-size:11px;border-top:1px solid #3a2266;padding:3px 0"><span>' + (t.now ? 'This trip' : new Date(t.start).toLocaleDateString([], { month: 'short', day: 'numeric' })) + '</span><span>max ' + fmt(t.max) + '</span><span>total ' + fmt(t.total) + '</span><span>' + t.jumps + ' jumps</span></div>').join('')).join('')
        : '<p>No jumps yet.</p>')
      + (boards.length ? '<div style="text-align:center;margin-top:6px"><span class="nb" id="airClr">CLEAR RECORDS</span></div>' : '');
    card.querySelector('#airSw').onclick = () => { try { localStorage.setItem(LS_ON, airOn() ? '0' : '1'); } catch (e) {} paint(); if (window.simLayout) window.simLayout(); draw(); };
    const clr = card.querySelector('#airClr');
    if (clr) clr.onclick = () => { if (clr.dataset.sure) { keep({}); paint(); draw(); toast('Air records cleared'); } else { clr.dataset.sure = 1; clr.textContent = 'TAP AGAIN TO CLEAR'; } };
  };
  paint();
}

export function initAir(l, toastFn) {
  link = l; toast = toastFn;
  window.RF_AIRON = airOn;  // the simulator makes room above the speedo
  if (window.simLayout) window.simLayout();
  const det = new AirDetector();
  const btn = document.getElementById('btnSettings');
  if (btn) btn.addEventListener('click', () => setTimeout(addPrefs, 0));
  let lastRt = 0, lastTrip = null, lastKey = null, demoT = 0;
  // samples: each new realtime packet (live), or every 50 ms (demo)
  setInterval(() => {
    const S = link.S || window.__sim, b = link.board;
    if (!S) return;
    const k = link.live || link.demo ? key() : null;
    if (k !== lastKey) { lastKey = k; det.reset(); lastTrip = null; draw(); }
    if (!k) return;
    let t;
    if (link.live && b) { if (!b.lastRt || b.lastRt === lastRt) return; t = lastRt = b.lastRt; }
    else t = demoT += 50;
    // trip went back to zero (board power-cycled): new trip
    if (Number.isFinite(S.trip)) {
      if (lastTrip !== null && S.trip < lastTrip - 0.05) { const o = load(); closeTrip(o, board(o)); keep(o); draw(); }
      lastTrip = S.trip;
    }
    if (onBoard) return;  // RF Glow rf205: the controller counts them (below)
    const sec = det.feed(t, { running: S.mode === 'running', pads: !!(S.fpL || S.fpR), slip: !!S.wheelslip, amps: S.motorA || 0, erpm: S.erpm || 0 });
    if (sec) landed(sec);
  }, 50);

  // RF Glow rf205: jumps counted on the controller from its accelerometer
  // (air_time.c, COMMAND_AIR_TIME 131), asked every 0.5 s. A board that
  // doesn't answer 4 times (stock Refloat, older RF Glow) isn't asked again
  // until it reconnects (stock Refloat logs unknown commands), and the
  // phone-side guess above is used instead.
  let onBoard = false, seq = -1, unanswered = 0, pollBoard = null, seenAt = 0;
  setInterval(() => {
    const b = link.board;
    const ok = !!(b && link.live && !link.installing && b.comms === 'ready' && b.pkg && b.pkg.name === 'Refloat Glow');
    if (b !== pollBoard || !ok) {
      if (b !== pollBoard) { pollBoard = b; onBoard = false; seq = -1; unanswered = 0; seenAt = 0; }
      if (!ok) return;
    }
    const a = b.air;
    if (a && a.at !== seenAt) {
      seenAt = a.at; onBoard = true; unanswered = 0;
      if (seq < 0) seq = a.seq;
      else {
        let n = a.seq >= seq ? a.seq - seq : (seq - a.seq > 32768 ? a.seq + 65536 - seq : Math.min(a.seq, 8));  // wrap / power cycle
        n = Math.min(n, 8);
        for (let k = n - 1; k >= 0; k--) if (a.ring[k] > 0) landed(Math.round(a.ring[k] / 10) / 100);
        seq = a.seq;
      }
    }
    if (!onBoard && unanswered >= 4) return;
    unanswered++;
    b.app([131]);
  }, 500);
  setInterval(draw, 1000);
  // re-place right away whenever the simulator lays the screen out again
  window.RF_AFTER_LAYOUT = () => { try { const el = document.getElementById('pkAir'); if (el && el.style.display !== 'none') place(el); } catch (e) {} };

  window.addEventListener('resize', () => setTimeout(draw, 50));
}
