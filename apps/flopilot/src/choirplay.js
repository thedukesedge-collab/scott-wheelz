// SPDX-License-Identifier: GPL-3.0-or-later
// Part of FloPilot (Refloat Glow), 2026. See CHANGELOG.md.
// CHOIR player: one shared timeline (the phone's clock) for every board.
// Each singer gets RF Glow live tones (COMMAND_LIVE_TONE) for its own part:
// a new note right away, the same note again every 100 ms while it lasts
// (the package goes quiet 0.3 s after the last one), and 0 a few times for a
// rest. Two notes of the same pitch back to back are sent as stop + note, so
// the second one starts again as its own note (the package would otherwise
// hold one long tone, and stop it at its 2 s cap). Notes are never shortened
// or moved here: what a board can't play (a note over 2 s) is checked before
// the start (songs.js songProblems).
//
// It also keeps timing figures: for every note start, how late the phone
// sent it against the shared timeline ("lag"). Start skew = how far apart the
// boards' first sends were; drift = how the lag changed from the first
// quarter of the song to the last. These are phone-side figures: the radio
// delay to each board can't be measured (the package doesn't echo a time).
import { noteAt, partMs } from './songs.js';

export const KEEPALIVE_MS = 100;
export const LEAD_MS = 400;  // start this far ahead, so every board gets its first note together

// singers: [{ id, notes, send(level), check() -> '' ok | reason to stop }]
export function makePlayer(singers, t0) {
  const len = Math.max(...singers.map(s => partMs(s.notes)));
  const st = singers.map(() => ({ start: -1, level: -1, at: -1e9, zero: 0, lags: [], sent: 0 }));
  let done = false, reason = '';

  function send(k, level, now) {
    singers[k].send(level);
    st[k].sent++;
    st[k].at = now;
  }
  function stop(why, now) {
    if (done) return;
    done = true; reason = why || 'end';
    singers.forEach((s, k) => { try { s.send(0); st[k].sent++; } catch (e) {} });
  }
  // one step of the timeline (call every ~20 ms); returns false once finished
  function step(now) {
    if (done) return false;
    const t = now - t0;
    if (t >= len + 200) { stop('end', now); return false; }
    // safety first: any board that isn't fit to sing stops everyone
    for (const s of singers) {
      const why = s.check();
      if (why) { stop(why, now); return false; }
    }
    if (t < 0) return true;
    singers.forEach((s, k) => {
      const nt = noteAt(s.notes, t), last = st[k];
      const fresh = nt.start !== last.start;
      if (nt.level) {
        if (fresh) {
          if (last.level === nt.level && last.start >= 0) send(k, 0, now);  // same pitch again: a new note
          send(k, nt.level, now);
          last.lags.push({ t: nt.start, lag: now - (t0 + nt.start) });
          last.start = nt.start; last.level = nt.level; last.zero = 0;
        } else if (now - last.at >= KEEPALIVE_MS) send(k, nt.level, now);
      } else if (fresh || (last.zero < 3 && now - last.at >= 60)) {
        send(k, 0, now);
        last.zero = fresh ? 1 : last.zero + 1;
        last.start = nt.start; last.level = 0;
      }
    });
    return true;
  }
  function stats() {
    const firsts = st.map(x => x.lags.length ? t0 + x.lags[0].t + x.lags[0].lag : NaN).filter(x => !isNaN(x));
    const per = st.map((x, k) => {
      const L = x.lags.map(l => l.lag), q = Math.max(1, Math.floor(L.length / 4));
      const avg = a => a.reduce((p, c) => p + c, 0) / (a.length || 1);
      return { id: singers[k].id, notes: L.length, sends: x.sent, maxLag: L.length ? Math.max(...L) : 0, avgLag: avg(L),
        drift: L.length > 1 ? avg(L.slice(-q)) - avg(L.slice(0, q)) : 0 };
    });
    // first sends compared at the same timeline point: each board's first note start
    const firstLag = st.map(x => x.lags.length ? x.lags[0].lag : NaN).filter(x => !isNaN(x));
    return { per, startSkew: firstLag.length > 1 ? Math.max(...firstLag) - Math.min(...firstLag) : 0, firsts: firsts.length };
  }
  return { step, stop: why => stop(why || 'stopped', 0), stats, len, get done() { return done; }, get reason() { return reason; } };
}

// heat watchdog (user, 2027-01-01): the package already rests the motor after 12 s of tones;
// the app also won't start, and stops, a song while a board is warm - well below VESC's own
// thermal limits. With no reading, only the package's limits apply.
export const CHOIR_FET_MAX = 65, CHOIR_MOTOR_MAX = 75;  // °C (user, 2027-01-01: "more neutral"; was 60 / 70)
export function heatProblem(b) {
  const v = (b && b.vals) || {}, rt = (b && b.rt) || {};
  const pick = (a, c) => (Number.isFinite(a) && a > -40 ? a : Number.isFinite(c) && c > -40 ? c : null);
  const fet = pick(rt['motor.mosfet_temp'], v.tempMos), mot = pick(rt['motor.motor_temp'], v.tempMotor);
  if (fet !== null && fet >= CHOIR_FET_MAX) return 'Controller is warm (' + Math.round(fet) + ' °C): let it cool';
  if (mot !== null && mot >= CHOIR_MOTOR_MAX) return 'Motor is warm (' + Math.round(mot) + ' °C): let it cool';
  return '';
}
