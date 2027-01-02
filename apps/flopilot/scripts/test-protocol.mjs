// Protocol self-test (no phone needed): framing round trip, CRC, and a fake
// Refloat board answering INFO / IDS / REALTIME, checked against S.
import assert from 'node:assert/strict';
import { crc16, encodePacket, PacketDecoder, Comm, Rf } from '../src/vesc.js';
import { Board } from '../src/board.js';

// CRC-16/XMODEM check value
assert.equal(crc16([...'123456789'].map(c => c.charCodeAt(0))), 0x31c3);

// framing round trip, split into BLE-sized chunks with noise in front
const got = [];
const dec = new PacketDecoder(p => got.push([...p]));
const pkt = encodePacket([1, 2, 3, 250]);
dec.add([0, 7, 9]);
dec.add(pkt.slice(0, 3));
dec.add(pkt.slice(3));
assert.deepEqual(got, [[1, 2, 3, 250]]);

// half floats as Refloat sends them
function half(v) {
  const f = new Float32Array([v]), x = new Uint32Array(f.buffer)[0];
  const sign = (x >> 16) & 0x8000; let e = ((x >> 23) & 0xff) - 127 + 15; const m = x & 0x7fffff;
  if (e <= 0) return sign;
  return sign | (e << 10) | ((m + 0x1000) >> 13);
}
const lenStr = s => [s.length, ...[...s].map(c => c.charCodeAt(0))];

// fake board: answers the app's polls
const sent = [];
let board;
const answer = payload => board.receive(encodePacket(payload));
board = new Board({ send: b => sent.push(b) });
const S = { tilt: 0, horn: false, volts: 80, motorT: 20, escT: 25 };

board.tick(S);
answer([Comm.customAppData, Rf.pkgId, Rf.info, 2, 0, ...new Array(47).fill(0), 0, 0, 0x27, 0x10]);
assert.equal(board.comms, 'ids');
board.tick(S);
const idle = ['motor.speed', 'motor.duty_cycle', 'imu.pitch', 'imu.roll'];
answer([Comm.customAppData, Rf.pkgId, Rf.realtimeDataIds, idle.length, ...idle.flatMap(lenStr), 1, ...lenStr('setpoint')]);
assert.equal(board.comms, 'ready');
const vals = [5, 0.5, 3, -2, 1.5].map(half);
const u16 = v => [(v >> 8) & 0xff, v & 0xff];
answer([Comm.customAppData, Rf.pkgId, Rf.realtimeData, 1, 0, 0, 0, 0, 1, (Rf.mNormal << 4) | Rf.sRunning, 3 << 6, 0, 0, ...vals.flatMap(u16)]);
assert.ok(board.live);
board.apply(S);
assert.equal(S.mode, 'running');
assert.ok(Math.abs(S.speed - 5 * 0.621371) < 0.01);  // Refloat's motor.speed is km/h (no VESC values yet)
assert.equal(S.duty, 0.5);
assert.equal(S.pitch, 3);
assert.equal(S.roll, -2);
assert.equal(S.setpoint, 1.5);
assert.ok(S.fpL && S.fpR);

// RF Glow rf205 COMMAND_AIR_TIME reply (air_time_pack): seq 3, best 0.72 s, total 1.5 s, newest 0.72 s first
answer([Comm.customAppData, Rf.pkgId, 131, 1, 0, 3, ...u16(720), 0, 0, 0x05, 0xdc, ...[720, 410, 370, 0, 0, 0, 0, 0].flatMap(u16)]);
assert.equal(board.air.seq, 3); assert.equal(board.air.best, 720); assert.equal(board.air.total, 1500);
assert.deepEqual(board.air.ring.slice(0, 3), [720, 410, 370]);

// RF Glow rf224 COMMAND_KICK_HORN reply: on + MED, 2 kicks, dip -1.5 deg, threshold 4.5, riding
answer([Comm.customAppData, Rf.pkgId, 132, 1, 3, 2, 0xf1, 45, 1]);
assert.equal(board.kick.cfg, 3); assert.equal(board.kick.count, 2); assert.equal(board.kick.dip, -1.5);
assert.equal(board.kick.thr, 4.5); assert.equal(board.kick.riding, true);

// horn / melody / tilt through the Lisp REPL (sound.js), against the firmware's
// rules: one command at a time, >= 0.5 s apart, memory checked first
const { Sound, REPL_GAP, INSTALL_CMDS } = await import('../src/sound.js');
const body = b => b.slice(b[0] === 2 ? 2 : 3);  // payload (2- or 3-byte header)
const repl = () => sent.map(b => body([...b])).filter(p => p[0] === Comm.lispReplCmd)
  .map(p => String.fromCharCode(...p.slice(1, p.indexOf(0, 1))));
const statsAsks = () => sent.map(b => [...b]).filter(b => b[2] === Comm.lispStats).length;
let HP = { hAdv: true, hBeep: 9, hBeepHz: 50 };
globalThis.window = { __simP: () => HP };
let now = 1e7;
const realNow = Date.now;
Date.now = () => now;
const link = { live: true, board, S };
const run = (snd, ms) => { for (let t = 0; t < ms; t += 50) { now += 50; snd.tick(); } };
const f16 = v => [(Math.round(v * 100) >> 8) & 0xff, Math.round(v * 100) & 0xff];
const stats = (mem, heap) => board.onPacket(Uint8Array.from([Comm.lispStats, ...f16(3), ...f16(heap), ...f16(mem), 0, 0, 0]));
const print = t => board.onPacket(Uint8Array.from([Comm.lispPrint, ...[...t].map(c => c.charCodeAt(0))]));
S.mode = 'ready'; S.horn = false; S.tilt = 0;

// old firmware: nothing at all
board.fw = { major: 6, minor: 2 };
let warn = '';
let snd = new Sound(link, m => (warn = m));
clearInterval(snd.timer);
sent.length = 0; S.horn = true; run(snd, 500); S.horn = false;
assert.equal(repl().length + statsAsks(), 0);
assert.ok(warn.includes('6.05') && warn.includes('6.02'));

// memory too full (like the Thor 301 in Floaty: 69% would be fine, 90% is not)
board.fw = { major: 6, minor: 5 };
warn = '';
snd = new Sound(link, m => (warn = m)); clearInterval(snd.timer);
sent.length = 0; run(snd, 100);
assert.equal(statsAsks(), 1);
stats(90, 40); S.horn = true; run(snd, 2000); S.horn = false;
assert.equal(repl().length, 0);
assert.ok(warn.includes('memory') && warn.includes('90%'));

// normal: stats ok -> probe -> 3 install steps (each waits for its answer) -> ready
snd = new Sound(link, m => (warn = m)); clearInterval(snd.timer);
sent.length = 0; run(snd, 100); stats(69, 50);
run(snd, 100);
assert.deepEqual(repl(), ['fp-d']);
print('32.199501 [refloat] Error: Unknown command received: 133');  // a package log line in between: ignored
print('***\tError: variable_not_bound fp-d');
for (const [k, mark] of [[0, 'fpi1'], [1, 'fpi2'], [2, 'fpok']]) {
  run(snd, REPL_GAP + 50);
  assert.equal(repl()[repl().length - 1], INSTALL_CMDS[k]);
  print('> ' + mark);
}
assert.equal(snd.state, 'ready');
assert.ok(INSTALL_CMDS.every(c => c.length < 500), 'each install command fits a VESC packet');
// note table: 17 levels, 11 (controller beep) silent, sharps as RF Glow (haptic_feedback.c)
const hzList = INSTALL_CMDS[1].match(/fp-hz '\(([^)]*)\)/)[1].split(' ').map(Number);
assert.deepEqual(hzList, [330, 349, 392, 440, 494, 523, 587, 659, 698, 784, 0, 370, 415, 466, 554, 622, 740]);
assert.ok(hzList.every(h => h === 0 || (h >= 300 && h <= 1000)), 'inside the safe tone range');
assert.ok(INSTALL_CMDS[1].includes('(< (abs (get-speed)) 0.5)'), 'melodies still only on a stopped board');
assert.ok(!INSTALL_CMDS[0].includes('fp-hz') && INSTALL_CMDS[2].includes('spawn'));
// already installed this boot (an older helper too): only the melody part again, no second watchdog
{
  const s2 = new Sound(link, () => {}); clearInterval(s2.timer);
  sent.length = 0; run(s2, 100); stats(50, 40); run(s2, 100);
  assert.deepEqual(repl(), ['fp-d']);
  print('> 1');
  run(s2, REPL_GAP + 50); assert.equal(repl()[repl().length - 1], INSTALL_CMDS[1]); print('> fpi2');
  run(s2, REPL_GAP + 50); assert.equal(repl()[repl().length - 1], INSTALL_CMDS[2]); print('> fpok');
  assert.equal(s2.state, 'ready');
  assert.ok(!repl().includes(INSTALL_CMDS[0]), 'state reset (fp-d 0) not sent again');
  assert.ok(INSTALL_CMDS[2].startsWith('(progn (if (= fp-d 0)'), 'watchdog spawns only when fp-d is 0');
}

// horn: keepalives never closer than the firmware's 0.5 s, then a stop
sent.length = 0; S.mode = 'running'; S.horn = true; run(snd, 2000); S.horn = false; run(snd, 1000);
const ex = repl();
const horns = ex.filter(e => e.startsWith('(fp-t'));
assert.ok(horns.length >= 3 && horns.length <= 4, 'keepalive count ' + horns.length);
assert.equal(horns[0], '(fp-t 300 4.00 3.0)');  // clamped to 300 Hz / 4 V, riding cap 3 s
assert.ok(ex.includes('(foc-play-stop)'));
const times = sent.filter(b => body([...b])[0] === Comm.lispReplCmd).length;
assert.ok(times === ex.length);
// SIMPLE horn settings: VOLUME 5 = 2 V, PITCH 10 = 1000 Hz, idle cap 2 s
HP = { hAdv: false, hsVol: 5, hsPitch: 10 };
S.mode = 'ready'; sent.length = 0; S.horn = true; run(snd, 700); S.horn = false; run(snd, 700);
assert.equal(repl()[0], '(fp-t 1000 2.00 2.0)');
// melody: one command, sent whole, nothing else while it plays
sent.length = 0;
assert.equal(snd.melody([[3, 200], [0, 100], [11, 200], [10, 2000]], 9), true);
run(snd, 700);
assert.deepEqual(repl(), ["(fp-m 2.50 '(3 10 0 5 0 10 10 100))"]);
S.tilt = 0.5; run(snd, 900);
assert.equal(repl().length, 1, 'REPL left alone while the melody plays');
run(snd, 2500);
assert.ok(repl().some(e => e.startsWith('(set-remote-state 0.280')));
// tilt back to 0 is sent (and repeated)
sent.length = 0; S.tilt = 0; run(snd, 3000);
assert.ok(repl().filter(e => e === '(set-remote-state 0.000 0 0 0 0)').length >= 2);
// sharps go to the board as they are (12-17); 11 and anything past 17 = rest
sent.length = 0;
assert.equal(snd.melody([[12, 100], [17, 100], [11, 100], [18, 100], [15, 100]], 2), true);
run(snd, 700);
assert.deepEqual(repl(), ["(fp-m 2.00 '(12 5 17 5 0 5 0 5 15 5))"]);
run(snd, 1200);
// a 64-entry MIXER take still fits one command
sent.length = 0;
snd.melody(Array.from({ length: 64 }, (_, k) => [k % 2 ? 0 : 10, 2000]), 1);
run(snd, 700);
assert.ok(repl()[0].length < 500);
// MIXER live tiles: RF Glow board = its live tone every 100 ms, then level 0;
// LIVE ON PHONE = the phone plays it; LIVE ON BOARD is the default
const glowTones = () => sent.map(b => body([...b])).filter(p => p[0] === Comm.customAppData && p[2] === 125).map(p => p[3]);
S.mode = 'ready'; S.horn = false;
globalThis.localStorage = { getItem: () => 'phone', setItem() {} };  // LIVE ON PHONE
board.pkg = { name: 'Refloat', version: '1.2.3' };
assert.equal(snd.live(392, 1, 3), false);
board.pkg = { name: 'Refloat Glow', version: '1.2.3-rf181' };
assert.equal(snd.live(392, 1, 3), false);
delete globalThis.localStorage;  // default: LIVE ON BOARD
sent.length = 0;
assert.equal(snd.live(392, 1, 3), true);
run(snd, 500); snd.liveStop(); run(snd, 300);
const g = glowTones();
assert.ok(g.filter(x => x === 3).length >= 4 && g.filter(x => x === 3).length <= 6, 'tone every 100 ms: ' + g.join());
assert.equal(g[g.length - 1], 0);
board.pkg = null;
delete globalThis.localStorage;
Date.now = realNow;
delete globalThis.window;

// LEDS view + SLCM settings (lights.js), checked against RF Glow's ledSender.send()
const { vpSettings, pickSetup, isSlcm } = await import('../src/lights.js');
assert.ok(isSlcm('VPBL-r37fc707') && isSlcm('VP-abc') && !isSlcm('Float LCM') && !isSlcm(''));
assert.equal(pickSetup({ hw: 2, lcmName: 'VPBL-r37', rfGlow: true }), 'slcm');
assert.equal(pickSetup({ hw: 2, lcmName: 'VPBL-r37', rfGlow: false }), 'lcm');  // stock: SLCM features need RF Glow; brightness only
assert.equal(pickSetup({ hw: 2, lcmName: 'GTV_1_2_0', rfGlow: true }), 'lcm');  // Dado's Floatwheel firmware
assert.equal(pickSetup({ hw: 3, lcmName: '', rfGlow: false }), 'lcm');
assert.equal(pickSetup({ hw: 1, lcmName: '', rfGlow: false }), 'refloat');
assert.equal(pickSetup({ hw: 1, lcmName: '', rfGlow: false, rgb: true }), 'refloat');
assert.equal(pickSetup({ hw: 3, lcmName: 'VPBL-r37', rfGlow: true, rgb: true }), 'refloat');  // SLCM + strips: Refloat's strips view
assert.equal(pickSetup({ hw: 2, lcmName: 'VPBL-r37', rfGlow: true, rgb: false, status: false }), 'slcm');
assert.equal(pickSetup({ hw: 0, lcmName: '', rfGlow: false }), 'none');
assert.equal(pickSetup({ hw: null }), null);
const vp = vpSettings({ ledHead: true, ledBar: true, ledBeep: true, snzStyle: 2, ledHeadPct: 80, ledIdlePct: 70, ledRidePct: 60,
  ledAnimIdle: 3, ledAnimRide: 1, ledAnimDoze: 0, ledAnimBoot: 11, ledAnimShut: 0, ledColor: 300, ledHeadIdlePct: 50,
  ledSnoozeMin: 5, rideMode: 2, stSnz: 4, ride: { c1: 4, c2: 0, speed: 1.5 }, snz: { c1: 6, c2: 1, speed: 2 }, snzAdv: true });
assert.deepEqual([...vp].slice(0, 30), [39, 80, 70, 60, 3, 1, 0, 11, 0, 1, 44, 50, 0x24, 1, 0, 150, 39, 29, 60, 0, 5, 2, 2, 4, 4, 0, 15, 6, 1, 20]);
// rf203 layout (as the package's ledSender.send): 46 bytes, SIMPLE = speed 0, duty not set = 0 (SLCM: 70 %)
assert.equal(vp.length, 46);
assert.deepEqual([...vp].slice(30), [4, 25, 0, 4, 25, 0, 4, 25, 0, 4, 25, 0, 4, 25, 0, 0]);
const vp2 = vpSettings({ ledAnimIdle: 128, ledAnimRide: 14, ledAnimDoze: 15, ledAnimBoot: 11, ledAnimShut: 0, slcmAdv: true,
  slcmStyle: [1, 2, 30, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14], slcmDuty: 60 });
assert.deepEqual([...vp2].slice(4, 9), [13, 0, 13, 11, 0], 'old follow-Refloat / CUSTOM values mapped as the package does');
assert.deepEqual([...vp2].slice(30), [1, 2, 30, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 60]);
assert.equal(vpSettings({ slcmDuty: 99 })[45], 85, 'duty capped below the danger floor');
// the light module's name from COMMAND_LCM_DEVICE_INFO
board.onPacket(Uint8Array.from([Comm.customAppData, Rf.pkgId, 27, ...[...'VPBL-r37'].map(c => c.charCodeAt(0)), 0]));
assert.equal(board.lcmName, 'VPBL-r37');

// finding the motor controller behind a VESC Express (Thor etc.)
{
  const { Board, parseFw } = await import('../src/board.js');
  const fwReply = (hw, type) => Uint8Array.from([Comm.fwVersion, 6, 5, ...[...hw].map(c => c.charCodeAt(0)), 0, ...Array(12).fill(7), 0, 0, type]);
  assert.deepEqual(parseFw(fwReply('VESC Express T', 2)), { major: 6, minor: 5, hw: 'VESC Express T', hwType: 2, uuid: '070707070707070707070707', test: 0 });
  const pl = b => (b[0] === 2 ? b.slice(2, 2 + b[1]) : b.slice(3, 3 + ((b[1] << 8) | b[2])));
  const out = [];
  const tb = new Board({ send: b => out.push(pl([...b])) });
  const realNow2 = Date.now; let t2 = 5e6; Date.now = () => t2;
  const step = () => { t2 += 600; tb.tick(null); };
  step();
  assert.deepEqual(out.pop(), [Comm.fwVersion]);            // who's there?
  tb.onPacket(fwReply('VESC Express T', 2));                 // an Express
  step();
  assert.deepEqual(out.pop(), [Comm.pingCan]);               // ping the CAN bus
  tb.onPacket(Uint8Array.from([Comm.pingCan, 3, 10]));       // ids 3 and 10
  step();
  assert.deepEqual(out.pop(), [Comm.forwardCan, 3, Comm.fwVersion]);
  tb.onPacket(fwReply('BMS', 1));                            // 3 is a BMS: next
  step();
  assert.deepEqual(out.pop(), [Comm.forwardCan, 10, Comm.fwVersion]);
  tb.onPacket(fwReply('THOR400', 0));                        // 10 is the controller
  assert.equal(tb.link, 'ok'); assert.equal(tb.fwd, 10); assert.deepEqual([tb.fw.major, tb.fw.minor], [6, 5]);
  out.length = 0; step();
  assert.ok(out.length > 0 && out.every(p => p[0] === Comm.forwardCan && p[1] === 10), 'everything forwarded to id 10');
  // a plain controller: direct, nothing forwarded
  const out2 = [];
  const db = new Board({ send: b => out2.push(pl([...b])) });
  t2 += 600; db.tick(null); db.onPacket(fwReply('60_MK6', 0));
  assert.equal(db.fwd, null); assert.equal(db.link, 'ok');
  out2.length = 0; t2 += 600; db.tick(null);
  assert.ok(out2.every(p => p[0] !== Comm.forwardCan));
  Date.now = realNow2;
}

console.log('protocol tests passed');

// tilt slider: the same angle on every board (Refloat: angle = invert(deadband(input)) x limit)
{
  const { Sound } = await import('../src/sound.js');
  const s = new Sound({}, () => {});
  clearInterval(s.timer);
  s.board = { pkgState: Rf.sRunning };  // tilt only while engaged
  const angle = (cfg, t) => {
    s.ledSync = { get: n => cfg[n] };
    const raw = s.tiltValue({ tilt: t });
    let v = Math.abs(raw) < cfg.inputtilt_deadband ? 0 : Math.sign(raw) * (Math.abs(raw) - cfg.inputtilt_deadband) / (1 - cfg.inputtilt_deadband);
    if (cfg.inputtilt_invert_throttle) v = -v;
    return v * cfg.inputtilt_angle_limit;
  };
  const stock = { inputtilt_angle_limit: 10, inputtilt_deadband: 0.1, inputtilt_invert_throttle: true };
  for (const cfg of [stock, { inputtilt_angle_limit: 5, inputtilt_deadband: 0.5, inputtilt_invert_throttle: false },
    { inputtilt_angle_limit: 20, inputtilt_deadband: 0, inputtilt_invert_throttle: 1 }]) {
    assert.ok(Math.abs(angle(cfg, 1) - angle(stock, 1)) < 1e-6, 'same angle at full slider');
    assert.ok(Math.abs(Math.abs(angle(cfg, 1)) - 4) < 1e-6, '4 deg at full slider');
    assert.ok(Math.abs(angle(cfg, -0.5) + angle(cfg, 0.5)) < 1e-6);
  }
  assert.ok(angle(stock, 1) < 0, 'direction as before on stock settings');
  // Refloat 1.3: remote command, no deadband / invert: the same angle and direction
  for (const cfg of [stock, { inputtilt_angle_limit: 5 }, { inputtilt_angle_limit: 20 }]) {
    s.ledSync = { get: n => cfg[n] };
    const a13 = t => s.tiltValue13({ tilt: t }) * cfg.inputtilt_angle_limit;
    assert.ok(Math.abs(a13(1) - angle(stock, 1)) < 1e-6, '1.3: same angle as 1.2 at full slider');
    assert.ok(Math.abs(a13(-0.5) + a13(0.5)) < 1e-6);
  }
  // not engaged: no tilt at all (1.3 would move an idle wheel with it)
  s.board = { pkgState: Rf.sReady };
  s.ledSync = { get: n => stock[n] };
  assert.equal(s.tiltValue({ tilt: 1 }), 0);
  assert.equal(s.tiltValue13({ tilt: 1 }), 0);
  s.ledSync = null;
  assert.equal(s.tiltValue({ tilt: 0 }), 0);
}
console.log('tilt slider tests passed');

// Refloat 1.3: version from INFO, the 1.3 realtime format, 1.3 item names,
// the footpad ADC swap, MOVE / TILT through COMMAND_REMOTE
{
  const { refloatLine } = await import('../src/board.js');
  assert.equal(refloatLine('1.2.3-rf201'), '1.2');
  assert.equal(refloatLine('1.3.1-rf1'), '1.3');
  assert.equal(refloatLine('1.3.0'), '1.3');
  assert.equal(refloatLine('1.1.0'), '1.2');
  assert.equal(refloatLine('1.4.0'), '');
  assert.equal(refloatLine('2.0.0'), '');
  const out = [];
  const b = new Board({ send: x => out.push([...x]) });
  b.link = 'ok';
  const ans = p => b.receive(encodePacket(p));
  const info = (maj, min, pat, suffix) => [Comm.customAppData, Rf.pkgId, Rf.info, 2, 0,
    ...[...'Refloat Glow'].map(c => c.charCodeAt(0)), ...new Array(8).fill(0), maj, min, pat,
    ...[...suffix].map(c => c.charCodeAt(0)), ...new Array(20 - suffix.length).fill(0), 0, 0, 0x27, 0x10];
  const S3 = { tilt: 0, move: 0, volts: 80, motorT: 20, escT: 25 };
  b.tick(S3); ans(info(1, 3, 1, '-rf1'));
  assert.equal(b.pkg.version, '1.3.1-rf1');
  assert.ok(b.is13 && b.comms === 'ids');
  // what the package really sends: the suffix without its dash ("rf264", src/Makefile's cut)
  for (const [suf, want] of [['rf264', '1.2.3-rf264'], ['', '1.2.3'], ['-beta2', '1.2.3-beta2']]) {
    const b2 = new Board({ send: () => {} }); b2.link = 'ok';
    b2.tick({ tilt: 0, move: 0, volts: 80, motorT: 20, escT: 25 }); b2.receive(encodePacket(info(1, 2, 3, suf)));
    assert.equal(b2.pkg.version, want, 'INFO suffix "' + suf + '"');
  }
  { const { rfNumber } = await import('../src/compat.js');
    assert.equal(rfNumber('1.2.3-rf264'), 264); assert.equal(rfNumber('1.2.3rf264'), 264); assert.equal(rfNumber('1.3.1-rf36'), 36); assert.equal(rfNumber('1.2.3'), null); }
  const idle = ['control.dt', 'speed', 'duty_cycle', 'pitch', 'roll', 'adc_left', 'adc_right', 'current'];
  ans([Comm.customAppData, Rf.pkgId, Rf.realtimeDataIds, idle.length, ...idle.flatMap(lenStr), 1, ...lenStr('setpoint')]);
  assert.equal(b.comms, 'ready');
  const u16 = v => [(v >> 8) & 0xff, v & 0xff];
  const u32 = v => [(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff];
  // running, normal mode, both pads, wheelslip off, sat 2, stop 0, beep 0
  const flags = (Rf.mNormal << 28) | (Rf.sRunning << 24) | (3 << 22) | (2 << 12);
  const vals = [0.001, 20, 0.4, 2, -1, 3.1, 0.2, 12, 1.25].map(half);
  ans([Comm.customAppData, Rf.pkgId, Rf.realtimeData, 1 | 4, 0, 0, 0, 0, 9, ...u32(flags), ...vals.flatMap(u16), 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.ok(b.live);
  b.apply(S3);
  assert.equal(S3.mode, 'running');
  assert.ok(Math.abs(S3.speed - 20 * 0.621371) < 0.02, 'speed from 1.3 "speed" (km/h)');
  assert.ok(Math.abs(S3.duty - 0.4) < 0.01);
  assert.equal(S3.pitch, 2);
  assert.equal(S3.roll, -1);
  assert.equal(S3.motorA, 12);
  assert.equal(S3.setpoint, 1.25);
  assert.ok(S3.fpL && S3.fpR && !S3.wheelslip);
  assert.ok(Math.abs(S3.adc1 - 3.1) < 0.01 && Math.abs(S3.adc2 - 0.2) < 0.01, 'ADC1 = left without the swap');
  b.swapAdcs = true; b.apply(S3);
  assert.ok(Math.abs(S3.adc1 - 0.2) < 0.01 && Math.abs(S3.adc2 - 3.1) < 0.01, 'swapped: ADC1 = right');
  // MOVE while running: nothing; TILT while running: COMMAND_REMOTE
  const remotes = () => out.map(x => x.slice(2, -3)).filter(p => p[0] === Comm.customAppData && p[1] === Rf.pkgId && p[2] === Rf.remote).map(p => (p[3] << 24) >> 24);
  const rcmoves = () => out.map(x => x.slice(2, -3)).filter(p => p[0] === Comm.customAppData && p[2] === Rf.rcMove).length;
  b.tiltValue = () => -0.4;
  out.length = 0; S3.move = 1; b.tick(S3);
  assert.deepEqual(remotes(), [Math.round(-0.4 * 127)], 'running: tilt only, never move');
  b.tiltValue = () => 0;
  out.length = 0; b.tick(S3);
  assert.deepEqual(remotes(), [0], 'one final 0');
  out.length = 0; b.tick(S3);
  assert.deepEqual(remotes(), []);
  // stopped: MOVE through COMMAND_REMOTE, never RC move
  const ready = (Rf.mNormal << 28) | (Rf.sReady << 24);
  ans([Comm.customAppData, Rf.pkgId, Rf.realtimeData, 4, 0, 0, 0, 0, 9, ...u32(ready), ...vals.slice(0, 8).flatMap(u16), 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(b.pkgState, Rf.sReady);
  out.length = 0; S3.move = 0.5; b.tick(S3);
  assert.deepEqual(remotes(), [64]);
  assert.equal(rcmoves(), 0);
  // a version FloPilot doesn't know: nothing but the INFO read, ever
  const b2 = new Board({ send: x => out.push([...x]) });
  b2.link = 'ok';
  b2.tick(S3); b2.receive(encodePacket(info(1, 4, 0, '')));
  assert.equal(b2.comms, 'unsupported');
  out.length = 0; S3.move = 1; for (let i = 0; i < 5; i++) b2.tick(S3);
  assert.ok(out.every(x => x[2] !== Comm.customAppData), 'no package commands to an unknown version');
  // 1.2 board: RC move as before, no COMMAND_REMOTE
  const b1 = new Board({ send: x => out.push([...x]) });
  b1.link = 'ok';
  b1.tick(S3); b1.receive(encodePacket(info(1, 2, 3, '-rf201')));
  b1.receive(encodePacket([Comm.customAppData, Rf.pkgId, Rf.realtimeDataIds, 1, ...lenStr('motor.speed'), 0]));
  b1.receive(encodePacket([Comm.customAppData, Rf.pkgId, Rf.realtimeData, 0, 0, 0, 0, 0, 1, (Rf.mNormal << 4) | Rf.sReady, 0, 0, 0, ...u16(half(0))]));
  out.length = 0; S3.move = 1; b1.tick(S3);
  assert.equal(rcmoves(), 1);
  assert.deepEqual(remotes(), []);
}
console.log('refloat 1.3 tests passed');
