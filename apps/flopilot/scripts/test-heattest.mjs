// SPDX-License-Identifier: GPL-3.0-or-later
// CHOIR HEAT TEST (src/heattest.js) on simulated boards: tones, keepalives, cool-down,
// stop conditions and the CSV it makes.
import assert from 'node:assert/strict';
import { makeHeatTest, PLAY_MS, COOL_MS, SAMPLE_MS } from '../src/heattest.js';

function boards(n, opt = {}) {
  return Array.from({ length: n }, (_, i) => {
    const b = { vals: { tempMos: 30 + i, tempMotor: 28, currentMotor: 0, currentIn: 0, vIn: 75.2 }, rt: {}, lv: 0, sends: [] };
    return { id: 'BOARD ' + (i + 1), name: 'B' + (i + 1), board: b,
      send: lv => { b.lv = lv; b.sends.push(lv); b.vals.currentMotor = lv ? 3.5 : 0; b.vals.currentIn = lv ? 0.4 : 0; },
      check: () => (opt.fail && opt.fail(i, b) ? 'Board ' + (i + 1) + ': ' + opt.fail(i, b) : '') };
  });
}
function run(singers, t0, until, tick = 100, warm = true) {
  const t = makeHeatTest(singers, t0);
  let now = t0;
  while (t.step(now) && now < t0 + until) {
    now += tick;
    if (warm) singers.forEach(s => { if (s.board.lv) { s.board.vals.tempMos += 0.002; s.board.vals.tempMotor += 0.003; } else { s.board.vals.tempMos -= 0.001; } });
  }
  return { t, now };
}
// full run, 2 boards
{
  const s = boards(2);
  const { t } = run(s, 0, PLAY_MS + COOL_MS + 1000);
  assert.equal(t.reason, 'end');
  s.forEach(x => assert.equal(x.board.lv, 0, 'silent at the end'));
  const n = Math.floor((PLAY_MS + COOL_MS) / SAMPLE_MS);
  assert.ok(Math.abs(t.rows.length / 2 - n) <= 2, 'samples ' + t.rows.length);
  assert.ok(t.rows.filter(r => r[0] >= PLAY_MS).every(r => r[2] === 0), 'quiet in the cool-down');
  // keepalive: while playing, a send every step (100 ms) so the live tone never times out
  const sends = s[0].board.sends;
  assert.ok(sends.length >= PLAY_MS / 100, 'keepalives ' + sends.length);
  const sm = t.summary();
  assert.equal(sm.length, 2);
  assert.ok(sm[0].fet.peak > sm[0].fet.start && sm[0].motor.peak > sm[0].motor.start);
  assert.ok(Math.abs(sm[0].toneAmps - 3.5) < 0.01 && sm[0].sounding > 0.99);
  const csv = t.text({ app: 'FloPilot test', pkgs: ['Refloat Glow 1.2.3-rf264', 'Refloat Glow 1.3.1-rf37'] });
  assert.match(csv, /^FloPilot CHOIR HEAT TEST\n/);
  assert.match(csv, /result,end/);
  assert.match(csv, /\n1,"B1","Refloat Glow 1.2.3-rf264",,30\.0,/);
  assert.match(csv, /\nt_ms,board,level,fet_C,motor_C,motor_A,batt_A,batt_V\n0,1,1,30\.0,28\.0,3\.50,0\.40,75\.2\n/);
  assert.ok(csv.split('\n').length > 3000);
}
// the package resting (tone sent, no current) counts as not played
{
  const s = boards(1);
  const orig = s[0].send;
  let n = 0;
  s[0].send = lv => { orig(lv); if (lv && (n++ % 3)) s[0].board.vals.currentMotor = 0; };
  const { t } = run(s, 0, 60000);
  t.stop('stopped');
  assert.ok(t.summary()[0].sounding < 0.5);
}
// a board that rolls / warms up / drops stops the test at once, everyone silent
for (const why of ['Rolling: stop the board to sing', 'Controller is warm (66 °C): let it cool']) {
  const s = boards(2, { fail: (i, b) => (i === 1 && b.sends.length > 500 ? why : '') });
  const { t } = run(s, 0, PLAY_MS);
  assert.equal(t.reason, 'Board 2: ' + why);
  s.forEach(x => assert.equal(x.board.lv, 0));
  assert.equal(t.step(1e9), false);
  assert.match(t.text(), /result,Board 2: /);
}
// STOP
{
  const s = boards(1);
  const t = makeHeatTest(s, 0);
  t.step(0); t.step(100);
  t.stop();
  assert.equal(t.reason, 'stopped');
  assert.equal(s[0].board.lv, 0);
}
// count-in before t0: no tone, nothing undefined sent
{
  const s = boards(1);
  const t = makeHeatTest(s, 400);
  t.step(0); t.step(100); t.step(300);
  assert.ok(s[0].board.sends.every(x => x === 0), JSON.stringify(s[0].board.sends));
  assert.equal(t.rows.length, 0);
}
console.log('heattest: all passed');
