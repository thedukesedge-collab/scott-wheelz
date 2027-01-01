// SPDX-License-Identifier: GPL-3.0-or-later
// FloPilot CHOIR › HEAT TEST (user, 2027-01-01): how warm do tones make a board?
//
// Plays tones on every ready Choir board for PLAY_MS (changing pitch every NOTE_MS, the way
// a busy song does), then stays quiet for COOL_MS and keeps recording, so heat that soaks
// in after the tones shows up too. Every SAMPLE_MS it records, per board: the tone sent,
// controller and motor temperature, motor and battery current, battery voltage.
// All the package's own limits stay on (12 s tone limit with rests, 2 s per note, READY
// only); the rests show up in the data as tone sent but no current. The test stops at once
// if a board rolls, gets stepped on, drops its link or reaches the Choir heat limits.
// Nothing is written to the board: tones only.

export const PLAY_MS = 5 * 60 * 1000, COOL_MS = 2 * 60 * 1000, SAMPLE_MS = 250, NOTE_MS = 1500;
const LEVELS = [1, 3, 5, 7, 9, 10, 8, 6, 4, 2, 12, 13, 14, 15, 16, 17];

const fin = x => (Number.isFinite(x) && x > -40 && x < 200 ? x : null);
export function readBoard(b) {
  const v = (b && b.vals) || {}, rt = (b && b.rt) || {};
  const pick = (a, c) => fin(a) ?? fin(c);
  return {
    fet: pick(rt['motor.mosfet_temp'], v.tempMos),
    motor: pick(rt['motor.motor_temp'], v.tempMotor),
    amps: Number.isFinite(v.currentMotor) ? v.currentMotor : null,
    battA: Number.isFinite(v.currentIn) ? v.currentIn : null,
    volts: Number.isFinite(v.vIn) ? v.vIn : null,
  };
}

// singers: [{ id, name, board, send(level), check() -> '' or why }]
export function makeHeatTest(singers, t0, opt = {}) {
  const play = opt.playMs ?? PLAY_MS, cool = opt.coolMs ?? COOL_MS;
  const rows = [];  // [ms, boardIndex, level, fet, motor, amps, battA, volts]
  let next = t0, done = false, reason = '', lastLv = -1, endAt = null;
  const lvAt = t => (t < 0 ? 0 : t < play ? LEVELS[Math.floor(t / NOTE_MS) % LEVELS.length] : 0);
  function step(now) {
    if (done) return false;
    const t = now - t0;
    for (const s of singers) {
      const why = s.check();
      if (why) return finish(now, why);
    }
    const lv = lvAt(t);
    // live tones need a keepalive: send every step while playing, a few stops after
    if (lv || lastLv !== 0) singers.forEach(s => s.send(lv));
    lastLv = lv;
    if (now >= next) {
      next += SAMPLE_MS;
      singers.forEach((s, i) => {
        const r = readBoard(s.board);
        rows.push([t, i, lv, r.fet, r.motor, r.amps, r.battA, r.volts]);
      });
    }
    if (t >= play + cool) return finish(now, 'end');
    return true;
  }
  function finish(now, why) {
    if (done) return false;
    done = true; reason = why; endAt = now - t0;
    singers.forEach(s => { try { s.send(0); } catch (e) {} });
    return false;
  }
  const stop = why => finish(Date.now(), why || 'stopped');
  const phase = now => (done ? 'DONE' : now - t0 < play ? 'TONES' : 'COOL-DOWN');

  function summary() {
    return singers.map((s, i) => {
      const r = rows.filter(x => x[1] === i);
      const first = r.find(x => x[3] !== null || x[4] !== null) || [];
      const toneEnd = [...r].reverse().find(x => x[0] < play) || [];
      const last = r[r.length - 1] || [];
      const max = k => { const v = r.map(x => x[k]).filter(x => x !== null); return v.length ? Math.max(...v) : null; };
      const on = r.filter(x => x[2] && x[5] !== null && Math.abs(x[5]) > 0.3);
      const avg = (a, k) => (a.length ? a.reduce((t, x) => t + Math.abs(x[k]), 0) / a.length : null);
      const sent = r.filter(x => x[2]).length;
      return {
        name: s.name, id: s.id,
        fet: { start: first[3] ?? null, peak: max(3), toneEnd: toneEnd[3] ?? null, end: last[3] ?? null },
        motor: { start: first[4] ?? null, peak: max(4), toneEnd: toneEnd[4] ?? null, end: last[4] ?? null },
        toneAmps: avg(on, 5), peakAmps: on.length ? Math.max(...on.map(x => Math.abs(x[5]))) : null,
        toneBattA: avg(on, 6), volts: r.length ? r[0][7] : null,
        sounding: sent ? on.length / sent : null,  // share of tone time the board actually played
      };
    });
  }
  const f1 = x => (x === null || x === undefined ? '' : (+x).toFixed(1));
  const f2 = x => (x === null || x === undefined ? '' : (+x).toFixed(2));
  function text(meta = {}) {
    const lines = ['FloPilot CHOIR HEAT TEST', 'date,' + new Date(meta.date || Date.now()).toISOString(),
      'app,' + (meta.app || ''), 'result,' + (reason || 'running'), 'length_s,' + Math.round((endAt ?? 0) / 1000),
      'tones_s,' + play / 1000 + ',cool_down_s,' + cool / 1000 + ',note_ms,' + NOTE_MS + ',sample_ms,' + SAMPLE_MS, ''];
    lines.push('SUMMARY');
    lines.push('board,name,package,melody_volume,fet_start,fet_peak,fet_at_tone_end,fet_end,motor_start,motor_peak,motor_at_tone_end,motor_end,tone_motor_A_avg,tone_motor_A_peak,tone_batt_A_avg,batt_V,played_share');
    summary().forEach((x, i) => lines.push([i + 1, JSON.stringify(x.name || ''), JSON.stringify((meta.pkgs || [])[i] || ''), (meta.vols || [])[i] ?? '',
      f1(x.fet.start), f1(x.fet.peak), f1(x.fet.toneEnd), f1(x.fet.end), f1(x.motor.start), f1(x.motor.peak), f1(x.motor.toneEnd), f1(x.motor.end),
      f2(x.toneAmps), f2(x.peakAmps), f2(x.toneBattA), f1(x.volts), x.sounding === null ? '' : x.sounding.toFixed(2)].join(',')));
    lines.push('', 'DATA', 't_ms,board,level,fet_C,motor_C,motor_A,batt_A,batt_V');
    for (const x of rows) lines.push([x[0], x[1] + 1, x[2], f1(x[3]), f1(x[4]), f2(x[5]), f2(x[6]), f1(x[7])].join(','));
    return lines.join('\n') + '\n';
  }
  return { step, stop, phase, summary, text, rows, get done() { return done; }, get reason() { return reason; } };
}
