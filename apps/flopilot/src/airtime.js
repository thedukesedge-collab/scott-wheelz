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
const LS = 'fpAir';
const load = () => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } };
const keep = o => { try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) {} };
export const airOn = () => { const P = window.__simP ? window.__simP() : null; return !P || P.airShow !== false; };  // RF Glow's MAX AIR switch (Settings › PREFERENCES)
const key = () => (link.live ? link.deviceId || link.name || 'board' : 'demo');
const fresh = () => ({ max: 0, total: 0, jumps: 0, start: Date.now() });
function board(o = load()) { const k = key(); if (!o[k]) o[k] = { name: link.live ? link.name || 'Board' : 'Demo', cur: fresh(), trips: [], best: 0 }; return o[k]; }
const fmt = s => s.toFixed(2) + 's';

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

// The home screen box, its place (rf254: in the TOP SPEED row), the toggle and
// AIR RECORDS are RF Glow's own (the simulator's rf182 MAX AIR, P.air /
// P.airShow). The app only counts the jumps and keeps them per board: it
// mirrors this board's records into P.air and takes back changes made there
// (CLEAR RECORDS, hold to reset max air).
let mirrored = '';
function draw() {
  const P = window.__simP ? window.__simP() : null;
  if (!P || !link || !(link.live || link.demo)) return;
  const o = load(), b = board(o);
  if (mirrored && P.air && JSON.stringify(P.air) !== mirrored) {  // changed on screen
    b.cur = P.air.cur; b.trips = P.air.trips || []; b.best = P.air.best || 0; keep(o);
  }
  P.air = { cur: b.cur, trips: b.trips, best: b.best || 0 };
  mirrored = JSON.stringify(P.air);
  if (window.airDraw) window.airDraw();
}

export function initAir(l, toastFn) {
  link = l; toast = toastFn;
  const det = new AirDetector();
  let lastRt = 0, lastTrip = null, lastKey = null, demoT = 0;
  // samples: each new realtime packet (live), or every 50 ms (demo)
  setInterval(() => {
    const S = link.S || window.__sim, b = link.board;
    if (!S) return;
    const k = link.live || link.demo ? key() : null;
    if (k !== lastKey) { lastKey = k; det.reset(); lastTrip = null; mirrored = ''; draw(); }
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

}
