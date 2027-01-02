// VESC packet framing + byte helpers (ported from the Flutter app's
// lib/vesc/packet.dart and buffers.dart). No platform code here, so it can be
// tested with plain node (scripts/test-protocol.mjs).

export const Comm = {
  fwVersion: 0,
  getValuesSetup: 47,
  customAppData: 36,
  lispReplCmd: 138,
  forwardCan: 34,
  pingCan: 62,
  qmlErase: 120,
  qmlWrite: 121,
  lispWrite: 131,
  lispErase: 132,
  lispSetRunning: 133,
  lispStats: 134,
  lispPrint: 135,
  setDuty: 5,  // motor setup wizard: direction test (motorwiz.js)
  setCurrent: 6,
  detectAllFoc: 58,  // COMM_DETECT_APPLY_ALL_FOC
  appDisableOutput: 63,  // COMM_APP_DISABLE_OUTPUT: pauses the package's motor output (RAM, times out)
  setMcconf: 13,
  getMcconf: 14,
  setAppconf: 16,  // app settings (IMU, CAN, UART, Bluetooth...)
  getAppconf: 17,
  terminalCmd: 20,  // the firmware's terminal (VESC Tool's Terminal page)
  print: 21,  // its text output
  getCustomConfig: 93,
  setCustomConfig: 95,
};

// Refloat custom app data (package id 101), as in the package UI
export const Rf = {
  pkgId: 101,
  info: 0,
  realtimeData: 31,
  realtimeDataIds: 32,
  lcmDeviceInfo: 27,  // Refloat COMMAND_LCM_DEVICE_INFO (stock 1.2.3): the LCM's name
  lcmVpSettings: 126,  // RF Glow COMMAND_LCM_VP_SETTINGS: SLCM light settings
  rcMove: 7,   // Refloat COMMAND_RC_MOVE (1.2 only): move the wheel while idle
  remote: 15,  // Refloat COMMAND_REMOTE (1.3): int8 input; tilt while running, speed move while idle
  lights: 20,  // Refloat COMMAND_LIGHTS_CONTROL (stock 1.2.3): u32 mask, u8 value -> u8 state
  horn: 120,
  sDisabled: 0, sStartup: 1, sReady: 2, sRunning: 3,
  mNormal: 0, mHandtest: 1, mFlywheel: 2,
};

export function crc16(data) {
  let crc = 0;
  for (const b of data) {
    crc ^= (b & 0xff) << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

export function encodePacket(payload) {
  const len = payload.length;
  const head = len < 256 ? [2, len] : len < 65536 ? [3, (len >> 8) & 0xff, len & 0xff] : [4, (len >> 16) & 0xff, (len >> 8) & 0xff, len & 0xff];
  const crc = crc16(payload);
  return Uint8Array.from([...head, ...payload, (crc >> 8) & 0xff, crc & 0xff, 3]);
}

export class PacketDecoder {
  constructor(onPacket, maxLen = 8192, waitMs = 2500) {
    this.onPacket = onPacket;
    this.maxLen = maxLen;
    this.waitMs = waitMs;
    this.buf = [];
    this.waitFrom = 0;  // when the packet at the front started waiting for the rest of its bytes
  }

  reset() { this.buf = []; this.waitFrom = 0; }

  // a whole, valid packet starting at buf[i]: its total length, else 0
  validAt(i) {
    const buf = this.buf, start = buf[i];
    if (start !== 2 && start !== 3 && start !== 4) return 0;
    const hdr = start;
    if (buf.length < i + hdr) return 0;
    const len = start === 2 ? buf[i + 1] : start === 3 ? (buf[i + 1] << 8) | buf[i + 2] : (buf[i + 1] << 16) | (buf[i + 2] << 8) | buf[i + 3];
    if (len === 0 || len > this.maxLen) return 0;
    const total = hdr + len + 3;
    if (buf.length < i + total || buf[i + total - 1] !== 3) return 0;
    const payload = buf.slice(i + hdr, i + hdr + len);
    return ((buf[i + hdr + len] << 8) | buf[i + hdr + len + 1]) === crc16(payload) ? total : 0;
  }

  add(bytes, now = Date.now()) {
    for (const b of bytes) this.buf.push(b);
    const buf = this.buf;
    while (buf.length) {
      const start = buf[0];
      if (start !== 2 && start !== 3 && start !== 4) { buf.shift(); this.waitFrom = 0; continue; }
      const hdr = start;  // 2, 3 or 4 bytes of header
      if (buf.length < hdr) return;
      const len = start === 2 ? buf[1] : start === 3 ? (buf[1] << 8) | buf[2] : (buf[1] << 16) | (buf[2] << 8) | buf[3];
      if (len === 0 || len > this.maxLen) { buf.shift(); this.waitFrom = 0; continue; }
      const total = hdr + len + 3;
      if (buf.length < total) {
        // (user, 2027-01-01: a new board stuck on STARTING after the motor settings were read)
        // bytes lost from a long reply, or a data byte that only looks like a packet start,
        // can leave a "packet" that never completes - and everything after it waits. After
        // waitMs, or as soon as a whole valid packet follows it, skip to that packet.
        if (!this.waitFrom) this.waitFrom = now;
        if (now - this.waitFrom < this.waitMs) {
          let next = 0;
          for (let i = 1; i < buf.length && !next; i++) if (this.validAt(i)) next = i;
          if (!next) return;
          buf.splice(0, next); this.waitFrom = 0; continue;
        }
        let next = 0;
        for (let i = 1; i < buf.length && !next; i++) if (this.validAt(i)) next = i;
        buf.splice(0, next || Math.max(1, buf.length - 3)); this.waitFrom = 0; continue;
      }
      const payload = buf.slice(hdr, hdr + len);
      const crc = (buf[hdr + len] << 8) | buf[hdr + len + 1];
      if (buf[hdr + len + 2] !== 3 || crc !== crc16(payload)) { buf.shift(); this.waitFrom = 0; continue; }  // resync
      buf.splice(0, total);
      this.waitFrom = 0;
      this.onPacket(Uint8Array.from(payload));
    }
  }
}

export function halfToFloat(h) {
  const s = (h >> 15) & 1, e = (h >> 10) & 0x1f, m = h & 0x3ff;
  let v;
  if (e === 0) v = m * Math.pow(2, -24);
  else if (e === 31) v = m === 0 ? Infinity : NaN;
  else v = (1 + m / 1024) * Math.pow(2, e - 15);
  return s ? -v : v;
}

export class Reader {
  constructor(bytes, pos = 0) {
    this.b = bytes;
    this.dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.pos = pos;
  }
  get remaining() { return this.b.length - this.pos; }
  has(n) { return this.remaining >= n; }
  u8() { return this.dv.getUint8(this.pos++); }
  i8() { return this.dv.getInt8(this.pos++); }
  u16() { const v = this.dv.getUint16(this.pos); this.pos += 2; return v; }
  i16() { const v = this.dv.getInt16(this.pos); this.pos += 2; return v; }
  u32() { const v = this.dv.getUint32(this.pos); this.pos += 4; return v; }
  i32() { const v = this.dv.getInt32(this.pos); this.pos += 4; return v; }
  f16() { return halfToFloat(this.u16()); }
  d16(scale) { return this.i16() / scale; }
  d32(scale) { return this.i32() / scale; }
  lenString() {
    const n = this.u8();
    let s = '';
    for (let i = 0; i < n; i++) s += String.fromCharCode(this.b[this.pos + i]);
    this.pos += n;
    return s;
  }
}

export function cString(s) {
  return [...new TextEncoder().encode(s), 0];
}

// COMM_GET_VALUES_SETUP reply (after the command byte)
export function parseValuesSetup(r) {
  if (!r.has(65)) return null;
  const out = {};
  out.tempMos = r.d16(10);
  out.tempMotor = r.d16(10);
  out.currentMotor = r.d32(100);
  out.currentIn = r.d32(100);
  out.duty = r.d16(1000);
  out.rpm = r.d32(1);
  out.speedMs = r.d32(1000);
  out.vIn = r.d16(10);
  out.batteryLevel = r.d16(1000);
  r.d32(1e4); r.d32(1e4); r.d32(1e4); r.d32(1e4);  // Ah, Ah charged, Wh, Wh charged
  out.tach = r.d32(1000);
  out.tachAbsM = r.d32(1000);
  r.d32(1e6);  // position
  out.fault = r.i8(); r.u8(); r.u8();  // fault, id, number of VESCs
  r.d32(1000);  // battery Wh
  out.odometerM = r.has(4) ? r.u32() : NaN;
  return out;
}
