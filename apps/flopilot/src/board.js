// The board link: polls Refloat over the VESC link (10 Hz, like the Flutter
// app and the package UI) and turns its realtime data into the simulator's S
// fields. Platform-free: the transport is passed in (send(bytes)).
import { Comm, Rf, Reader, encodePacket, PacketDecoder, parseValuesSetup, cString } from './vesc.js';
import { parseJump } from './jumplog.js';
import { parseDiag } from './lcmdiag.js';

const MPS_TO_MPH = 2.23694;
const KMH_TO_MPH = 0.621371;
const HW_VESC = 0, HW_CUSTOM_MODULE = 2;  // VESC Tool HW_TYPE

// Refloat 1.3 renamed its realtime items; the app keeps the 1.2 names inside
const RT13 = {
  speed: 'motor.speed', erpm: 'motor.erpm', current: 'motor.current', dir_current: 'motor.dir_current',
  filt_current: 'motor.filt_current', duty_cycle: 'motor.duty_cycle', batt_voltage: 'motor.batt_voltage',
  batt_current: 'motor.batt_current', mosfet_temp: 'motor.mosfet_temp', motor_temp: 'motor.motor_temp',
  pitch: 'imu.pitch', balance_pitch: 'imu.balance_pitch', roll: 'imu.roll', yaw: 'imu.yaw',
  adc_left: 'footpad.left', adc_right: 'footpad.right', 'booster.torque': 'booster.current',
};

// the Refloat line from the package version: '1.3' (1.3.x), '' for versions
// newer than FloPilot knows (1.4+, 2.x), else '1.2' (1.2.x and older: the
// formats the app always used)
export function refloatLine(version) {
  const m = /^(\d+)\.(\d+)/.exec(version || '');
  if (!m) return '1.2';
  const maj = +m[1], min = +m[2];
  if (maj === 1 && min === 3) return '1.3';
  if (maj > 1 || (maj === 1 && min > 3)) return '';
  return '1.2';
}

// COMM_FW_VERSION reply: major, minor, hw name, uuid (12), paired, test fw, hw type
export function parseFw(p) {
  let i = 3, hw = '';
  while (i < p.length && p[i]) hw += String.fromCharCode(p[i++]);
  i += 1;
  const uuid = [...p.slice(i, i + 12)].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
  const test = i + 13 < p.length ? p[i + 13] : 0;  // test build (beta firmware)
  i += 12 + 2;
  return { major: p[1], minor: p[2], hw, hwType: i < p.length ? p[i] : HW_VESC, uuid, test };
}

export class Board {
  constructor(transport) {
    this.t = transport;  // { send(Uint8Array) }
    this.decoder = new PacketDecoder(p => this.onPacket(p));
    this.comms = 'info';
    this.idleIds = [];
    this.runtimeIds = [];
    this.rt = {};
    this.vals = null;
    this.pkgState = -1;
    this.pkgMode = 0;
    this.fpState = 0;
    this.wheelslip = false;
    this.lastRt = 0;
    this.started = Date.now();
    this.packageMissing = false;
    this.hornWas = false;
    this.tiltSent = false;
    this.whmi = 0;
    // which device on the Bluetooth link runs Refloat: a VESC Express (Thor and
    // others) is its own device on the CAN bus, so commands are forwarded to
    // the motor controller (COMM_FORWARD_CAN), as VESC Tool does
    this.link = 'fw';      // fw -> (can -> probe) -> ok | nocan
    this.fwd = null;       // CAN id of the motor controller, null = direct
    this.linkAt = 0;
    this.canIds = [];
    this.probe = 0;
  }

  get live() { return this.comms === 'ready' && Date.now() - this.lastRt < 3000; }
  // Refloat line on the board ('1.2' / '1.3' / '' = too new); until INFO answers: '1.2'
  get line() { return this.pkg ? refloatLine(this.pkg.version) : '1.2'; }
  get is13() { return this.line === '1.3'; }
  // a version the app doesn't know: read-only (no motor commands at all)
  get unsupported() { return !!this.pkg && !this.line; }

  // lights (Refloat's own LIGHTS_CONTROL): mask 1 = all lights, 2 = headlights; mask 0 = just ask
  lightsSet(mask, value) { this.app([Rf.lights, 0, 0, 0, mask & 0xff, value & 0xff]); }
  // Refloat's own config (VESC custom config 0): read / write, see ledsync.js
  getConfig() { this.send([Comm.getCustomConfig, 0]); }
  setConfig(raw) { this.send([Comm.setCustomConfig, 0, ...raw]); }
  app(bytes) { this.send([Comm.customAppData, Rf.pkgId, ...bytes]); }
  send(payload) { this.raw(this.fwd === null ? payload : [Comm.forwardCan, this.fwd, ...payload]); }
  raw(payload) { this.t.send(encodePacket(payload)); }

  // find the motor controller: firmware version first; a VESC Express (hw type
  // "custom module") -> ping the CAN bus -> ask each id for its firmware -> the
  // first motor controller (hw type VESC) gets everything from now on
  discover() {
    const now = Date.now();
    if (this.link === 'fw' && now - this.linkAt > 500) { this.linkAt = now; this.raw([Comm.fwVersion]); }
    else if ((this.link === 'can' || this.link === 'nocan') && now - this.linkAt > 2500) { this.linkAt = now; this.raw([Comm.pingCan]); }
    else if (this.link === 'probe' && now - this.linkAt > 500) {
      if (this.probe >= this.canIds.length) { this.link = 'nocan'; this.linkAt = now; return; }
      this.linkAt = now;
      this.raw([Comm.forwardCan, this.canIds[this.probe++], Comm.fwVersion]);
    }
  }

  onFw(fw) {
    if (this.link === 'fw') {
      if (fw.hwType === HW_CUSTOM_MODULE) { this.link = 'can'; this.linkAt = 0; this.express = fw; return; }
      this.useController(null, fw);
    } else if (this.link === 'probe' && fw.hwType === HW_VESC) {
      this.useController(this.canIds[this.probe - 1], fw);
    }
  }

  useController(id, fw) {
    this.fwd = id;
    this.fw = { major: fw.major, minor: fw.minor, hw: fw.hw, uuid: fw.uuid, test: fw.test, canId: id };
    this.link = 'ok';
    this.started = Date.now();  // the "Refloat not found" wait starts now
  }

  receive(bytes) { this.decoder.add(bytes); }

  // every 100 ms; S = the simulator's state (tilt slider, horn)
  tick(S) {
    if (this.link !== 'ok') { this.discover(); return; }
    this.send([Comm.getValuesSetup]);
    if (this.comms === 'unsupported') return;  // see onAppData: nothing else is sent
    if (this.comms === 'info') this.app([Rf.info, 2]);
    else if (this.comms === 'ids') this.app([Rf.realtimeDataIds]);
    else this.app([Rf.realtimeData]);
    if (this.comms === 'ready' && (this.n = (this.n || 0) + 1) % 20 === 1) this.lightsSet(0, 0);  // light state every 2 s
    if (this.comms === 'ready' && this.n % 50 === 2) this.app([Rf.lcmDeviceInfo]);  // light module name every 5 s
    if (this.comms !== 'ready' && Date.now() - this.started > 5000) this.packageMissing = true;

    if (this.comms !== 'ready' || this.unsupported) return;  // no motor commands before INFO / on unknown versions

    // MOVE slider (CONTROL tab), only with the board not running, resent every
    // 100 ms while held. 1.2: Refloat's RC move, as the package does
    // (ui.qml.in sendRcMove): direction, current 10-80 A, time, checksum.
    // 1.3: RC move is gone; Refloat 1.3's remote command (speed-controlled
    // move while idle, as RF Glow 1.3's Move slider), plus one final 0.
    const mv = S ? S.move || 0 : 0;
    const running = this.pkgState === Rf.sRunning;
    if (this.is13) {
      // TILT on 1.3: the same remote command while engaged (tiltValue() is 0
      // unless running); Refloat 1.3 only moves the wheel 2 s after a ride
      const tilt = S && this.tiltValue ? this.tiltValue(S) : 0;
      const val = running ? tilt : mv;
      if (val !== 0) { this.app([Rf.remote, Math.round(Math.max(-1, Math.min(1, val)) * 127) & 0xff]); this.remoteSent = true; }
      else if (this.remoteSent) { this.app([Rf.remote, 0]); this.remoteSent = false; }
    } else if (mv !== 0 && !running) {
      const cur = Math.abs(Math.round(mv * 70)) + 10;
      this.app([Rf.rcMove, mv > 0 ? 1 : 0, cur, 1, cur + 1]);
    }
    // horn, melodies and (1.2) the tilt slider: sent over the Lisp REPL by sound.js
  }

  onPacket(p) {
    if (!p.length) return;
    const r = new Reader(p, 1);
    try {
      if (p[0] === Comm.getValuesSetup) {
        const v = parseValuesSetup(r);
        if (v) {
          this.vals = v;
          const mph = Math.abs(v.speedMs * MPS_TO_MPH);
          const wh = Math.max(-60, Math.min(60, v.currentIn * v.vIn / Math.max(mph, 1e-6)));
          this.whmi += (wh - this.whmi) * 0.1;
        }
      } else if (p[0] === Comm.fwVersion && p.length >= 3) {
        this.onFw(parseFw(p));
      } else if (p[0] === Comm.pingCan) {
        if (this.link === 'can' || this.link === 'nocan') {
          this.canIds = [...p.slice(1)];
          this.probe = 0;
          this.link = this.canIds.length ? 'probe' : 'nocan';
          this.linkAt = 0;
        }
      } else if (p[0] === Comm.qmlErase || p[0] === Comm.qmlWrite || p[0] === Comm.lispErase || p[0] === Comm.lispWrite) {
        if (this.onInstallReply) this.onInstallReply(p);
      } else if (p[0] === Comm.lispPrint) {
        if (this.onLispPrint) this.onLispPrint(String.fromCharCode(...p.slice(1)));
      } else if (p[0] === Comm.lispStats && p.length >= 7) {
        const f16 = i => ((p[i] << 8 | p[i + 1]) << 16 >> 16) / 100;
        if (this.onLispStats) this.onLispStats({ cpu: f16(1), heap: f16(3), mem: f16(5) });
      } else if (p[0] === Comm.getAppconf) {
        if (this.onAppconf) this.onAppconf(p.slice(1));  // app settings, as the firmware sent them (backup.js)
      } else if (p[0] === Comm.setAppconf) {
        if (this.onAppconfAck) this.onAppconfAck();
      } else if (p[0] === Comm.print) {
        if (this.onPrint) this.onPrint(String.fromCharCode(...p.slice(1)));  // terminal output (controller.js)
      } else if (p[0] === Comm.getMcconf) {
        if (this.onMcconf) this.onMcconf(p.slice(1));  // motor config: signature + fields (mcconf.js)
      } else if (p[0] === Comm.detectAllFoc && p.length >= 3) {
        if (this.onDetect) this.onDetect(((p[1] << 8) | p[2]) << 16 >> 16);  // FOC detection result (motorwiz.js)
      } else if (p[0] === Comm.setMcconf) {
        if (this.onMcconfAck) this.onMcconfAck();
      } else if (p[0] === Comm.getCustomConfig) {
        if (p[1] === 0 && this.onConfig) this.onConfig(p.slice(2));
      } else if (p[0] === Comm.setCustomConfig) {
        if (this.onConfigAck) this.onConfigAck();
      } else if (p[0] === Comm.customAppData && p[1] === Rf.pkgId && p[2] === 128) {
        if (this.onLcmFw) this.onLcmFw(p.slice(2));  // RF Glow COMMAND_LCM_FW status (lcmfw.js)
      } else if (p[0] === Comm.customAppData) {
        this.onAppData(r);
      }
    } catch (e) {
      console.warn('packet parse error', e);
    }
  }

  onAppData(r) {
    if (r.u8() !== Rf.pkgId) return;
    const msg = r.u8();
    if (msg === Rf.info) {
      this.comms = 'ids';
      this.packageMissing = false;
      // COMMAND_INFO v2: name (20), major, minor, patch, suffix (20)
      try {
        if (r.u8() === 2) {
          r.u8();  // flags
          const str = n => { let t = ''; for (let i = 0; i < n; i++) { const c = r.u8(); if (c) t += String.fromCharCode(c); } return t.replace(/\0.*$/, ''); };
          const name = str(20);
          // the package sends the suffix without its dash ("rf264" from "1.2.3-rf264", the
          // Makefile's cut): put it back, so the version reads as the release does and
          // rfNumber() finds the build number (user, 2027-01-01: PACKAGE offered INSTALL
          // for the same 1.2.3-rf264 the board already had, and the jump log never polled)
          const base = r.u8() + '.' + r.u8() + '.' + r.u8(), suf = str(20);
          const ver = base + (suf && !/^[-.+]/.test(suf) ? '-' + suf : suf);
          this.pkg = { name, version: ver };
        }
      } catch (e) {}
      // a Refloat version FloPilot doesn't know (not 1.2 / 1.3): stop here -
      // its data can't be read safely and no commands are sent
      if (this.unsupported) this.comms = 'unsupported';
    } else if (msg === Rf.realtimeDataIds) {
      if (this.comms !== 'ids') return;
      const n1 = r.u8(); this.idleIds = Array.from({ length: n1 }, () => r.lenString());
      const n2 = r.u8(); this.runtimeIds = Array.from({ length: n2 }, () => r.lenString());
      this.comms = 'ready';
    } else if (msg === Rf.lcmDeviceInfo) {
      // the light module's own name, as it gives it in its polls ('' = none / not polling)
      let n = '';
      try { for (;;) { const c = r.u8(); if (!c) break; n += String.fromCharCode(c); } } catch (e) {}
      this.lcmName = n;
    } else if (msg === 129) {
      // RF Glow COMMAND_LCM_BATTERY reply: 0, enabled, resistance, 11 points, cells, volts (u16 0.1 V), %,
      // then (rf204+) the pick u16 the board keeps (cell, P, size, style, auto sag; 0 = none)
      try {
        if (r.u8() === 0) {
          const on = r.u8() !== 0, res = r.u8();
          const points = []; for (let i = 0; i < 11; i++) points.push(r.u8());
          const cells = r.u8();
          let pick = null;
          try { r.u16(); r.u8(); pick = r.u16(); } catch (e) {}  // older RF Glow: no pick
          this.battery = { on, res, cells, points, pick };
        }
      } catch (e) {}
    } else if (msg === 131) {
      // RF Glow rf205 COMMAND_AIR_TIME: version, seq u16, best u16 ms, total u32 ms,
      // last 8 jumps u16 ms (newest first) - counted on the controller (air_time.c)
      try {
        r.u8();
        const seq = r.u16(), best = r.u16(), total = r.u32();
        const ring = []; for (let i = 0; i < 8; i++) ring.push(r.u16());
        this.air = { seq, best, total, ring, at: Date.now() };
      } catch (e) {}
    } else if (msg === 132) {
      // RF Glow rf224 COMMAND_KICK_HORN: version, cfg, count, dip (0.1 deg s8),
      // threshold (0.1 deg), riding - the hands-free horn (kick_horn.c)
      try {
        r.u8();
        const cfg = r.u8(), count = r.u8(), dip = ((r.u8() << 24) >> 24) / 10, thr = r.u8() / 10, riding = r.u8() !== 0;
        this.kick = { cfg, count, dip, thr, riding, at: Date.now() };
      } catch (e) {}
    } else if (msg === 134) {
      // RF Glow 1.2.3-rf264 COMMAND_LCM_DIAG (lcmdiag.js)
      try { const d = parseDiag(r.b.subarray(r.pos)); if (this.onLcmDiag) this.onLcmDiag(d); } catch (e) {}
    } else if (msg === 133) {
      // RF Glow rf263 COMMAND_JUMP_LOG: header + up to 32 samples (jumplog.js)
      try { const h = parseJump(r.b.subarray(r.pos)); if (this.onJump) this.onJump(h); } catch (e) {}
    } else if (msg === Rf.lights) {
      this.lights = r.u8();  // bit 0 = lights on, bit 1 = headlights on
    } else if (msg === Rf.realtimeData) {
      if (this.comms !== 'ready') return;
      this.lastRt = Date.now();
      const mask = r.u8();
      r.u8();  // extra flags
      r.u32();  // time
      if (this.is13) {
        // 1.3: one u32 of state flags (mode 28, state 24, footpad 22, flags 16,
        // sat 12, stop condition 8, beep reason 0)
        const f = r.u32();
        this.pkgMode = (f >>> 28) & 3;
        this.pkgState = (f >>> 24) & 3;
        this.fpState = (f >>> 22) & 3;
        this.wheelslip = !!((f >>> 16) & 1);
      } else {
        const ms = r.u8();
        this.pkgMode = ms >> 4;
        this.pkgState = ms & 0xf;
        const sf = r.u8();
        this.fpState = sf >> 6;
        this.wheelslip = !!(sf & 1);
        r.u8();  // sat / stop condition
        r.u8();  // beep reason
      }
      const rt = {};
      const key = id => (this.is13 && RT13[id]) || id;
      for (const id of this.idleIds) rt[key(id)] = r.f16();
      if (mask & 1) for (const id of this.runtimeIds) rt[key(id)] = r.f16();
      this.rt = rt;
    }
  }

  // realtime values -> the simulator's state
  apply(S) {
    const rt = this.rt, v = this.vals || {};
    const num = (x, d = 0) => (Number.isFinite(x) ? x : d);
    S.mode = this.pkgMode === Rf.mFlywheel ? 'flywheel' : this.pkgState === Rf.sRunning ? 'running' : 'ready';
    // speed and duty: the VESC's own values (COMM_GET_VALUES_SETUP, m/s and
    // raw duty - what VESC Tool and Floaty show); Refloat's realtime data only
    // as a fallback - its motor.speed is km/h (mc_get_speed() * 3.6), and
    // its duty is smoothed
    S.speed = Number.isFinite(v.speedMs) ? Math.abs(v.speedMs) * MPS_TO_MPH
      : Math.abs(num(rt['motor.speed'])) * KMH_TO_MPH;
    S.erpm = num(rt['motor.erpm'], num(v.rpm));
    S.duty = Math.abs(Number.isFinite(v.duty) ? v.duty : num(rt['motor.duty_cycle']));
    S.motorA = num(rt['motor.current'], num(v.currentMotor));
    S.battA = num(rt['motor.batt_current'], num(v.currentIn));
    S.volts = num(rt['motor.batt_voltage'], num(v.vIn, S.volts));
    S.pitch = num(rt['imu.pitch']);
    S.balance = num(rt['imu.balance_pitch'], S.pitch);
    S.roll = num(rt['imu.roll']);
    S.setpoint = num(rt['setpoint']);
    // footpad volts by physical ADC (home screen, watchdog: fault_adc1 / 2).
    // 1.3 sends left / right, swapped from ADC1 / ADC2 when the board's
    // hardware.swap_footpad_adcs is on (this.swapAdcs, from its config)
    if (this.is13) {
      const l = num(rt['footpad.left'], NaN), r = num(rt['footpad.right'], NaN);
      S.adc1 = this.swapAdcs ? r : l;
      S.adc2 = this.swapAdcs ? l : r;
    } else {
      S.adc1 = num(rt['footpad.adc1'], NaN);
      S.adc2 = num(rt['footpad.adc2'], NaN);
    }
    S.fpL = !!(this.fpState & 1);
    S.fpR = !!(this.fpState & 2);
    S.wheelslip = this.wheelslip;
    S.motorT = num(rt['motor.motor_temp'], num(v.tempMotor, S.motorT));
    S.escT = num(rt['motor.mosfet_temp'], num(v.tempMos, S.escT));
    if (Number.isFinite(v.batteryLevel)) S.battPct = Math.max(0, Math.min(100, v.batteryLevel * 100));
    if (Number.isFinite(v.tachAbsM)) S.trip = v.tachAbsM / 1609.34;  // since power-on, like the package
    if (Number.isFinite(v.odometerM)) S.life = v.odometerM / 1609.34;
    S.whmi = this.whmi;
    S.auto = false;
    S.scen = null;
  }
}
