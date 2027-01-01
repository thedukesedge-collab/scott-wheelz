// SPDX-License-Identifier: GPL-3.0-or-later
// CHOIR: the trio pack (src/choir-pack.mjs) and the shared-timeline player
// (src/choirplay.js), played on simulated boards only (no hardware).
// The board model follows RF Glow's live tone (haptic_feedback.c): a level
// sounds while keepalives arrive (quiet 0.3 s after the last), a new pitch or a
// stop restarts the 2 s cap, and the cap silences a held tone.
import assert from 'node:assert/strict';
import { TRIO_LINES, TRIO_TOTALS, parseTrioLine } from '../src/choir-pack.mjs';
import { SONGS, songProblems, partMs, noteAt, HZ } from '../src/songs.js';
import { makePlayer, LEAD_MS, heatProblem } from '../src/choirplay.js';

// ---- the data, exactly as supplied ----
assert.equal(TRIO_LINES.length, 30);
const trios = SONGS.filter(s => s.id.startsWith('trio'));
assert.equal(trios.length, 10);
assert.deepEqual(trios.map(s => s.name), Object.keys(TRIO_TOTALS));  // pack order
for (const s of trios) {
  assert.deepEqual(s.parts.map(p => p.name), ['LEAD', 'HARMONY', 'LOW']);
  s.parts.forEach((p, k) => {
    const line = TRIO_LINES.find(l => l.startsWith('RFMELODY ' + s.name + ' B' + (k + 1) + ' '));
    assert.ok(line, s.name + ' B' + (k + 1));
    assert.equal(JSON.stringify(p.notes), line.slice(line.indexOf('[')), s.name + ' B' + (k + 1) + ' pairs kept exactly');
    assert.equal(partMs(p.notes), TRIO_TOTALS[s.name], s.name + ' B' + (k + 1) + ' total');
    for (const [id, ms] of p.notes) { assert.ok(id === 0 || HZ[id], 'id ' + id); assert.ok(ms > 0 && ms % 20 === 0); }
  });
}
assert.equal(SONGS[0].id, 'mars');  // the existing song stays first
assert.deepEqual(parseTrioLine('RFMELODY Hyperspace B2 [[3,40]]'), { title: 'Hyperspace', part: 2, notes: [[3, 40]] });
assert.throws(() => parseTrioLine('RFMELODY Hyperspace B4 [[3,40]]'));
// what can't play on boards: only Twin Suns (two 2.88 s LOW notes over the 2 s cap); nothing is cut
const blocked = SONGS.filter(s => songProblems(s).length).map(s => [s.name || s.id, songProblems(s)]);
assert.deepEqual(blocked, [['Twin Suns', ['LOW: a 2.88 s note (boards stop a note at 2 s)']]]);

// ---- simulated boards ----
function boardModel() {
  const ev = [];  // [time, level]
  return { ev, send: lv => ev.push([clock.now, lv]) };
}
const clock = { now: 0 };
// what a board sounds at time t, from what it received (RF Glow live tone rules)
function heard(ev, t) {
  let hz = 0, start = 0, timer = -1e9;
  for (const [at, lv] of ev) {
    if (at > t) break;
    const h = lv ? HZ[lv] : 0;
    if (h !== hz || at - timer > 300) start = at;
    hz = h; timer = at;
  }
  if (!hz || t - timer > 300 || t - start > 2000) return 0;
  return hz;
}
// run a song: tick every 20 ms with up to 8 ms of scheduling jitter
function run(song, { until = Infinity, checks = [] } = {}) {
  clock.now = 1000;
  const bs = song.parts.map(() => boardModel());
  const singers = song.parts.map((p, k) => ({ id: 'B' + (k + 1), notes: p.notes, send: bs[k].send, check: () => (checks[k] ? checks[k](clock.now) : '') }));
  const t0 = clock.now + LEAD_MS;
  const pl = makePlayer(singers, t0);
  let seed = 7;
  const jit = () => (seed = (seed * 1103515245 + 12345) % 2147483648) % 9;
  while (pl.step(clock.now) && clock.now < t0 + until) clock.now += 20 + (jit() > 6 ? jit() : 0);
  if (!pl.done) pl.stop('stopped');
  return { pl, bs, t0 };
}

// ---- all ten trios, start to end ----
for (const s of trios) {
  const ok = !songProblems(s).length;
  const { pl, bs, t0 } = run(s);
  assert.equal(pl.reason, 'end', s.name);
  s.parts.forEach((p, k) => {
    const ev = bs[k].ev;
    // every sounding moment matches the score, apart from a little scheduling lag at note edges
    let wrong = 0, total = 0, maxGap = 0;
    const edges = [];
    let acc = 0; for (const [, ms] of p.notes) { edges.push(acc); acc += ms; }
    for (let t = 0; t < partMs(p.notes); t += 10) {
      if (edges.some(e => t >= e && t < e + 50)) continue;  // next to a note start / end
      const want = noteAt(p.notes, t).level, got = heard(ev, t0 + t);
      total++;
      if ((want ? HZ[want] : 0) !== got) wrong++;
    }
    const over = p.notes.some(([lv, ms]) => lv && ms > 2000);
    if (!over) assert.equal(wrong, 0, s.name + ' ' + p.name + ': ' + wrong + ' of ' + total + ' samples off');
    else assert.ok(wrong > 0, 'Twin Suns LOW would be cut on a board: that is why it is blocked');
    assert.ok(ok || s.name === 'Twin Suns');
    // keepalives during notes never leave a 300 ms hole
    for (let i = 1; i < ev.length; i++) if (ev[i - 1][1]) maxGap = Math.max(maxGap, ev[i][0] - ev[i - 1][0]);
    assert.ok(maxGap <= 140, s.name + ' ' + p.name + ' keepalive gap ' + maxGap);
    // ends in silence
    assert.equal(ev[ev.length - 1][1], 0);
    // same pitch twice in a row: a stop right before the second
    p.notes.forEach(([lv], i) => {
      if (!i || !lv || p.notes[i - 1][0] !== lv) return;
      const at = t0 + edges[i];
      const near = ev.filter(e => e[0] >= at && e[0] < at + 60);
      assert.ok(near.length >= 2 && near[0][1] === 0 && near[1][1] === lv, s.name + ' ' + p.name + ' re-start at ' + edges[i]);
    });
  });
  // timing figures: boards share one clock, so skew and drift stay within a tick
  const st = pl.stats();
  assert.ok(st.startSkew <= 30, s.name + ' skew ' + st.startSkew);
  st.per.forEach(x => { assert.ok(x.maxLag <= 30 && Math.abs(x.drift) <= 20, s.name + ' ' + JSON.stringify(x)); });
}

// ---- STOP in the middle: everyone silent, nothing after ----
{
  const s = trios[0];
  const { pl, bs } = run(s, { until: 3000 });
  assert.equal(pl.reason, 'stopped');
  const at = clock.now;
  bs.forEach(b => assert.equal(b.ev[b.ev.length - 1][1], 0));
  assert.ok(bs.every(b => b.ev.every(e => e[0] <= at)));
  assert.equal(pl.step(at + 100), false);  // finished: no more sends
  assert.ok(bs.every(b => b.ev[b.ev.length - 1][0] <= at));
}
// ---- a board disconnects / rolls / gets stepped on: the song stops on every board ----
for (const why of ['Board 2: Waiting for the board…', 'Board 3: Rolling: stop the board to sing', 'Board 1: Someone is on it: step off to sing', 'Board 2: Controller is warm (61 °C): let it cool']) {
  const s = trios[4];
  const k = +why[6] - 1;
  let at = 0;
  const checks = [0, 1, 2].map(j => now => (j === k && now >= 1000 + LEAD_MS + 2500 ? (at = at || now, why) : ''));
  const { pl, bs } = run(s, { checks });
  assert.equal(pl.reason, why);
  bs.forEach((b, j) => {
    assert.equal(b.ev[b.ev.length - 1][1], 0, 'board ' + (j + 1) + ' silent after: ' + why);
    assert.ok(b.ev.filter(e => e[0] > at).every(e => e[1] === 0), 'nothing but stops after ' + why);
  });
}
// a board unfit before the start never gets a note
{
  const { pl, bs } = run(trios[1], { checks: [() => '', () => 'Board 2: No fresh data from the board', () => ''] });
  assert.equal(pl.reason, 'Board 2: No fresh data from the board');
  bs.forEach(b => assert.ok(b.ev.every(e => e[1] === 0)));
}
// heat watchdog readings
assert.equal(heatProblem({ vals: { tempMos: 64, tempMotor: 74 } }), '');
assert.equal(heatProblem({ vals: { tempMos: 66, tempMotor: 30 } }), 'Controller is warm (66 °C): let it cool');
assert.equal(heatProblem({ rt: { 'motor.motor_temp': 76 }, vals: {} }), 'Motor is warm (76 °C): let it cool');
assert.equal(heatProblem({ vals: { tempMos: NaN } }), '');  // no reading: package limits only
assert.equal(heatProblem({}), '');
// Mars has short breaths: both parts last the whole song inside the tone budget
{ const { budgetLow, songWarnings } = await import('../src/songs.js');
  assert.deepEqual(songWarnings(SONGS[0]), []);
  SONGS[0].parts.forEach(p => assert.ok(budgetLow(p.notes) > 0, 'mars ' + p.name)); }
console.log('choir: all tests passed (10 trios simulated, stop, disconnect, rolling, footpad, heat)');
