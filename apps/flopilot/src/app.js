// FloPilot app layer: Bluetooth (VESC Express, Nordic UART) +
// a CONNECT button on top of the simulator UI. While a board is connected the
// simulator shows the board's real data (window.RF_LINK.live); otherwise it
// keeps running as the demo board.
import { registerPlugin, Capacitor } from '@capacitor/core';
import { BleClient } from '@capacitor-community/bluetooth-le';
import { initBle } from './bleinit.js';
import { Board } from './board.js';
import { initLock } from './lock.js';
import { searchBoard, boardName, ownName, setBoardName, shownName } from './scan.js';
import { LedSync } from './ledsync.js';
import { Sound } from './sound.js';
import { initPkg } from './pkgui.js';
import { initMixer } from './mixer.js';
import { initChoir } from './choir.js';
import { initLights } from './lights.js';
import { initLcmUi } from './lcmui.js';
import { initControl } from './control.js';
import { initBackup } from './backup.js';
import { initController } from './controller.js';
import { initDataTab } from './datatab.js';
import { initStyleTab } from './styletab.js';
import { initSuwPrefs } from './suwtabs.js';
import { initSettingsMenu } from './settingsmenu.js';
import { initWatchdog } from './watchdog.js';
import { initAir } from './airtime.js';
import { initJumpLog } from './jumplog.js';
import { initProfiles } from './profile.js';
import { checkExpiry } from './expiry.js';
import { initCompat } from './compat.js';
import { initLcmDiag } from './lcmdiag.js';
import { initMotorCheck } from './motorcheck.js';
import { initNewBoard } from './newboard.js';
import { initMotorWiz } from './motorwiz.js';
import { initAbout } from './about.js';
import { initWinAnim } from './winanim.js';
import { initRideRec } from './riderec.js';
import { initDrawer } from './drawer.js';
import { autoCheck as apkAutoCheck } from './appupdate.js';
import { autoNews } from './whatsnew.js';

const NUS = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';  // phone -> VESC
const TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';  // VESC -> phone
const SAVED = 'fpBoard';

const link = {
  live: false,
  board: null,
  deviceId: null,
  name: '',
  chunk: 20,
  writing: Promise.resolve(),
  poll: null,
  S: null,
  demo: false,  // no board: run the demo board (DEMO pill), otherwise all zeros
  snap: null,   // last readings from the board, kept while the link is down
  get blank() { return !this.live && !this.demo; },
  get held() { return this.blank && !!this.snap; },
  get status() { return this.held ? (this.deviceId ? 'CONNECTING' : 'RECONNECTING') : 'NO BOARD'; },
  apply(S, now) {
    this.S = S;
    if (this.live && this.board) { this.board.apply(S, now); takeSnap(S); }
    else if (this.held) Object.assign(S, this.snap, MOTION_ZERO);
    else if (this.blank) blankBoard(S);
  },
};
window.RF_LINK = link;
// name at the top left: the one you gave it (pencil); until then, with a
// board connected, its Bluetooth name instead of the demo's "Growler"
// connected: your name for this board (by its id), else the dashboard name you
// set, else its Bluetooth name ('Growler' is only the simulator's default name)
link.displayName = name => shownName(link.live, link.live && ownName(link.deviceId), name, link.name);
// the BOARD NAME dialog while connected: saved for this board, so "Growler"
// (or any name) sticks and each board keeps its own
link.setName = v => {
  if (!link.live || !link.deviceId) return false;
  setBoardName(link.deviceId, v);
  link.name = v || link.bleName || link.name;
  return true;
};
// LEDS tab <-> Refloat's own LED settings on the board (stock Refloat 1.2.3 too)
const ledSync = new LedSync({
  getP: () => (window.__simP ? window.__simP() : null),
  render: () => { try { window.__simRender && window.__simRender(); } catch (e) { console.warn(e); } },
  toast: m => toastMsg(m),
});
setInterval(() => ledSync.tick(link.live && !link.installing), 1000);
// horn / melodies / MIXER tiles through the motor (VESC firmware tones)
const sound = new Sound(link, m => toastMsg(m));
sound.ledSync = ledSync;  // the tilt slider reads the board's Input Tilt settings
window.RF_SOUND = sound;
// ALL LIGHTS / HEAD-TAIL with a board: Refloat's own LIGHTS_CONTROL (stock
// 1.2.3 too): bit 0 = lights on, bit 1 = headlights on
window.RF_LIGHTS = P => {
  const b = link.board;
  if (!b || !link.live) return;
  const on = P.lightsOn !== false && !!(P.ledHead || P.ledBar);
  const v = (on ? 1 : 0) | (P.ledHead ? 2 : 0);
  b.lightsSet(3, v);
  b.lights = v;
  lightsSentAt = Date.now();
};
let lightsSentAt = 0, lightsSeen = null;
// the board's light state (asked every 2 s) shown on the LEDS tab
setInterval(() => {
  const b = link.board, P = window.__simP ? window.__simP() : null;
  if (!b || !link.live || !P || b.lights === undefined || Date.now() - lightsSentAt < 3000) return;
  if (b.lights === lightsSeen) return;
  lightsSeen = b.lights;
  P.lightsOn = !!(b.lights & 1);
  P.ledHead = !!(b.lights & 2);
  try { window.__simRender && window.__simRender(); } catch (e) {}
}, 1000);
// connected: no simulator-only bits; the version line shows the board's package
setInterval(() => {
  const live = !!link.live, b = link.board;
  for (const id of ['simSetupHint', 'simSetup']) { const e = document.getElementById(id); if (e) e.style.display = live ? 'none' : ''; }
  const ver = document.getElementById('ver');
  if (!ver) return;
  if (!ver.dataset.sim) ver.dataset.sim = ver.innerHTML;
  const p = live && b && b.pkg;
  ver.innerHTML = p ? '<span style="color:#b14cff">Flo</span><span style="color:#39ff7a">Pilot</span><span style="color:#7d68ab">&nbsp; board: '
    + (p.name === 'Refloat Glow' ? 'RF Glow' : p.name) + ' ' + p.version + '</span>' : ver.dataset.sim;
}, 1000);
// TEST BEEP / MIXER BEEP with a board connected: RF Glow's beep command
// (COMMAND_LCM_TEST_BEEP: [1] = the controller's beeper, none = the light
// module's). Stock Refloat 1.2.3 has no command to beep from an app.
window.RF_BEEP = (which, quiet) => {
  const b = link.board;
  if (!b || !link.live) return false;  // no board: the simulator's sound
  if (!(b.pkg && b.pkg.name === 'Refloat Glow')) {
    if (!quiet) toastMsg('Test beep needs RF Glow on the board (☰ › PACKAGE + UPDATES)');
    return !quiet;
  }
  if (b.pkgState === 3) { if (!quiet) toastMsg('Stop the board to test the beeper'); return true; }
  b.app(which === 'ctrl' ? [127, 1] : [127]);
  if (!quiet) toastMsg(which === 'ctrl' ? 'Beep sent to the controller' : 'Beep sent to the light module');
  return true;
};
// after a package install: read the config again, set the horn helper up again
link.onPackageChanged = () => { ledSync.reset(link.board); sound.reset(link.board); };
const DEMO = 'fpDemo';
// DEMO always starts off: the app opens on the CONNECT BOARD screen
try { localStorage.removeItem(DEMO); } catch (e) {}

// link lost: keep the board's last readings (trip, battery, temps...) on screen
// and saved on the phone, but show it standing still. Top speed / max duty are
// the app's own ride peaks (saved by the UI), so they carry on too.
const LAST = 'fpLast';
const KEEP = ['volts', 'battPct', 'motorT', 'escT', 'trip', 'life', 'whmi'];
const MOTION_ZERO = {
  mode: 'ready', speed: 0, erpm: 0, duty: 0, motorA: 0, battA: 0, pitch: 0, balance: 0, roll: 0,
  setpoint: 0, fpL: false, fpR: false, wheelslip: false, auto: false, scen: null, nose: false,
};
let snapSaved = 0;
function takeSnap(S) {
  const o = {};
  for (const k of KEEP) o[k] = S[k];
  link.snap = o;
  if (Date.now() - snapSaved > 2000) {
    snapSaved = Date.now();
    try { localStorage.setItem(LAST, JSON.stringify({ t: snapSaved, id: link.deviceId, snap: o })); } catch (e) {}
  }
}
try {
  const l = JSON.parse(localStorage.getItem(LAST) || 'null');
  if (l && l.snap && Date.now() - l.t < 12 * 3600 * 1000) link.snap = l.snap;  // from the last 12 h
} catch (e) {}

// no board connected: every reading at zero, nothing moving
function blankBoard(S) {
  Object.assign(S, {
    mode: 'ready', speed: 0, erpm: 0, duty: 0, motorA: 0, battA: 0, volts: 0, battPct: 0,
    pitch: 0, balance: 0, roll: 0, setpoint: 0, tilt: 0, fpL: false, fpR: false, wheelslip: false,
    motorT: 0, escT: 0, trip: 0, life: 0, whmi: 0, auto: false, scen: null, nose: false,
  });
}

// ---------- transport ----------
function send(bytes) {
  if (!link.deviceId) return;
  const id = link.deviceId;
  for (let i = 0; i < bytes.length; i += link.chunk) {
    const part = bytes.slice(i, i + link.chunk), dv = new DataView(part.buffer, part.byteOffset, part.byteLength);
    link.writing = link.writing
      .then(() => (link.safeWrite ? BleClient.write(id, NUS, RX, dv) : BleClient.writeWithoutResponse(id, NUS, RX, dv)))
      .catch(e => console.warn('write failed', e));
  }
}

let connecting = false, connectingAt = 0;
async function connect(deviceId, name) {
  // (user, iPhone, 2027-01-01: back from another app, stuck on RECONNECTING) a connect that
  // was running when iOS paused the app may never finish: after 15 s it no longer blocks
  if (connecting && Date.now() - connectingAt < 15000) throw new Error('busy');
  connecting = true; connectingAt = Date.now();
  try {
    await connectOnce(deviceId, name);
  } finally {
    connecting = false;
  }
}
async function connectOnce(deviceId, name) {
  setPill('CONNECTING…', 'busy');
  await BleClient.connect(deviceId, () => onDisconnected(true), { timeout: 8000 });
  link.deviceId = deviceId;
  link.name = boardName(deviceId, name);
  link.bleName = name;
  try {
    const mtu = await BleClient.getMtu(deviceId);
    link.chunk = Math.max(20, Math.min(244, mtu - 3));
  } catch (e) {
    link.chunk = 20;
  }
  // (user, 2027-01-01: a new board sat on STARTING - nothing came back) a board that
  // worked only with small, confirmed writes before gets them straight away
  let safeIds = {}; try { safeIds = JSON.parse(localStorage.getItem(SAFE_KEY) || '{}') || {}; } catch (e) {}
  link.safeWrite = !!safeIds[deviceId];
  if (link.safeWrite) link.chunk = 20;
  link.board = new Board({ send });
  ledSync.reset(link.board);
  link.lastRx = Date.now();
  link.connectAt = Date.now(); link.rxCount = 0; link.silentStep = 0; link.safeSaved = false;
  const onRx = dv => {
    link.lastRx = Date.now(); link.rxCount++;
    link.board && link.board.receive(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength));
  };
  await BleClient.startNotifications(deviceId, NUS, TX, onRx);
  link.onRx = onRx;
  try { localStorage.setItem(SAVED, JSON.stringify({ deviceId, name: link.name })); } catch (e) {}
  link.poll = setInterval(() => {
    const b = link.board;
    if (!b || link.installing) return;  // package install: only its own packets
    b.tick(link.S || window.__sim);
    silentCheck(deviceId);
    const was = link.live;
    link.live = b.live;
    if (link.live !== was || !link.live) updatePill();
  }, 100);
  updatePill();
}

// nothing at all back from the board after connecting: step by step, (1) at 3 s small,
// confirmed writes (some Bluetooth modules drop large or unconfirmed ones), (2) at 7 s
// listen again, (3) at 12 s drop the link and connect again
const SAFE_KEY = 'fpSafeWrite';
function silentCheck(deviceId) {
  if (link.deviceId !== deviceId) return;
  if (link.rxCount > 0) {
    silentDrops = 0;
    if (link.safeWrite && link.silentStep && !link.safeSaved) {  // that fixed it: remember for this board
      link.safeSaved = true;
      try { const m = JSON.parse(localStorage.getItem(SAFE_KEY) || '{}') || {}; m[deviceId] = 1; localStorage.setItem(SAFE_KEY, JSON.stringify(m)); } catch (e) {}
    }
    return;
  }
  const t = Date.now() - link.connectAt;
  if (link.silentStep < 1 && t > 3000) { link.silentStep = 1; link.safeWrite = true; link.chunk = 20; console.warn('no answer: small confirmed writes'); }
  else if (link.silentStep < 2 && t > 7000) {
    link.silentStep = 2;
    BleClient.stopNotifications(deviceId, NUS, TX).catch(() => {})
      .then(() => BleClient.startNotifications(deviceId, NUS, TX, link.onRx)).catch(e => console.warn('re-listen failed', e));
  } else if (link.silentStep < 3 && t > 12000) { link.silentStep = 3; silentDrops++; dropStale('board not answering'); }
}
let silentDrops = 0;

// lost = the board dropped (pocket, range...): keep trying the same board
let retry = null;
let userOff = false;
function onDisconnected(lost) {
  clearInterval(link.poll);
  link.poll = null;
  link.live = false;
  link.board = null;
  ledSync.reset(null);
  { const S = link.S || window.__sim; if (S) { delete S.adc1; delete S.adc2; } }
  link.deviceId = null;
  if (lost && !userOff) {
    setPill('RECONNECTING…', 'busy');
    scheduleRetry();
  } else setPill('CONNECT BOARD', 'off');
}
function scheduleRetry() {
  clearTimeout(retry);
  retry = setTimeout(async () => {
    if (link.deviceId || userOff) return;
    if (!(await reconnectSaved())) scheduleRetry();
  }, 4000);
}
// back from the pocket / lock screen: try right away
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || userOff) return;
  if (!link.deviceId) {
    // a connect left hanging while the app was away: let it go, close the phone's side of the
    // old link, and connect fresh
    if (connecting && Date.now() - connectingAt > 9000) connecting = false;
    clearTimeout(retry);
    staleCleared = false;
    reconnectSaved().then(ok => ok || scheduleRetry());
    return;
  }
  // (tester, Android, 2027-01-01) back in the app after minimizing it, stuck on CONNECTING:
  // the link still looks connected but nothing arrives. After 4 s of silence, drop it and
  // connect again.
  setTimeout(() => {
    if (document.visibilityState !== 'visible' || userOff || !link.deviceId || link.installing) return;
    if (Date.now() - (link.lastRx || 0) > 4000) dropStale('no data after coming back');
  }, 4000);
});
// a link that says connected but sends nothing: close it on the phone's side too (Android
// otherwise keeps the old connection, and the board - one connection at a time - stays
// invisible to the new one), then reconnect as after a drop
async function dropStale(why) {
  const id = link.deviceId;
  console.warn('stale link:', why);
  onDisconnected(true);
  if (id) try { await BleClient.disconnect(id); } catch (e) {}
}

// Android's back button: minimize instead of closing FloPilot (user, 2027-01-01: after
// backing out, the reopened app couldn't reach the board until it was force-closed - the
// closed app's Bluetooth connection stayed open). Needs the App plugin (@capacitor/app);
// without it (web, older builds) nothing changes.
try {
  const AppP = registerPlugin('App');
  if (Capacitor.getPlatform() === 'android') {
    AppP.addListener('backButton', () => {
      const m = document.getElementById('modal');
      if (m && m.classList.contains('on')) { m.classList.remove('on'); return; }  // close a window first
      AppP.minimizeApp().catch(() => {});
    }).catch(() => {});
  }
} catch (e) {}

async function disconnect() {
  const id = link.deviceId;
  userOff = true;
  clearTimeout(retry);
  if (link.onUserDisconnect) link.onUserDisconnect();
  onDisconnected(false);
  if (id) try { await BleClient.disconnect(id); } catch (e) {}
  setPill('CONNECT BOARD', 'off');
}

async function pickAndConnect() {
  try {
    let last = null;
    try { last = JSON.parse(localStorage.getItem(SAVED) || 'null'); } catch (e) {}
    const dev = await searchBoard({ lastId: last && last.deviceId, toast: toastMsg });
    if (!dev) return;
    userOff = false;
    clearTimeout(retry);
    await connect(dev.deviceId, dev.name);
  } catch (e) {
    console.warn(e);
    if (!link.deviceId) setPill('CONNECT BOARD', 'off');
    toastMsg('Could not connect: ' + (e && e.message || e));
  }
}

// MY BOARDS (drawer.js): switch to a board this phone knows, without a scan
window.RF_CONNECT_TO = async (id, name) => {
  try {
    if (link.deviceId) await disconnect();
    userOff = false; clearTimeout(retry);
    await initBle();
    setPill('CONNECTING…', 'busy');
    await connect(id, name);
  } catch (e) {
    console.warn(e);
    if (!link.deviceId) setPill('CONNECT BOARD', 'off');
    toastMsg('Could not reach ' + (name || 'that board') + ': is it on and nearby? (or use CONNECT BOARD)');
  }
};

let staleCleared = false;
async function reconnectSaved() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(SAVED) || 'null'); } catch (e) {}
  if (!saved) return false;
  try {
    await initBle();  // also asks for location: the manifest has no neverForLocation flag
    // first try of this app session: a connection left open by the app's last run (Android
    // keeps it after the app is closed with Back) hides the board: close it first
    if (!staleCleared) { staleCleared = true; try { await BleClient.disconnect(saved.deviceId); } catch (e) {} }
    await connect(saved.deviceId, saved.name);
    return true;
  } catch (e) {
    // a failed try can leave a half-open connection on Android: close it before the next
    try { if (!link.deviceId) await BleClient.disconnect(saved.deviceId); } catch (e2) {}
    if (!link.deviceId) setPill(link.held && !userOff ? 'RECONNECTING… · TAP TO PICK' : 'CONNECT BOARD', link.held ? 'busy' : 'off');
    return false;
  }
}

// ---------- CONNECT pill (top of the screen) ----------
let pill;
function setPill(text, look) {
  if (!pill) return;
  pill.textContent = text;
  pill.dataset.look = look;
}
function updatePill() {
  const b = link.board;
  if (!link.deviceId) return setPill('CONNECT BOARD', 'off');
  if (link.live) return setPill('●', 'on');  // connected: a small dot next to the board name (tap: disconnect)
  if (b && (b.link === 'can' || b.link === 'probe')) return setPill(link.name.toUpperCase() + ' · FINDING CONTROLLER…', 'busy');
  if (b && b.link === 'nocan') return setPill(link.name.toUpperCase() + ' · NO CONTROLLER ON CAN', 'warn');
  if (b && b.comms === 'unsupported') return setPill(link.name.toUpperCase() + ' · REFLOAT ' + (b.pkg.version.match(/^\d+\.\d+/) || [''])[0] + ' NOT SUPPORTED YET', 'warn');
  if (b && b.packageMissing) return setPill(link.name.toUpperCase() + ' · REFLOAT NOT FOUND', 'warn');
  if (b && b.link === 'fw' && !link.rxCount && Date.now() - (link.connectAt || 0) > 3000)
    return setPill(link.name.toUpperCase() + (silentDrops >= 2 ? ' · NOT ANSWERING: IN USE BY ANOTHER APP?' : ' · NO ANSWER YET, RETRYING…'), silentDrops >= 2 ? 'warn' : 'busy');
  setPill(link.name.toUpperCase() + ' · STARTING…', 'busy');
}
function toastMsg(m) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = m; t.style.opacity = 1;
  clearTimeout(toastMsg.h); toastMsg.h = setTimeout(() => (t.style.opacity = 0), 2200);
}

let demoPill = null;
function addUi() {
  const style = document.createElement('style');
  style.textContent = `
    #rmConnect { position: fixed; top: calc(env(safe-area-inset-top, 0px) + 80px); left: 50%; transform: translateX(-50%);
      z-index: 60; font: 700 11px Orbitron, monospace; letter-spacing: 1px; padding: 6px 14px; border-radius: 999px;
      border: 2px solid #b14cff; color: #ead6ff; background: rgba(10,6,20,.85); white-space: nowrap; }
    #rmConnect[data-look=on] { border-color: #39ff7a; color: #39ff7a; box-shadow: 0 0 10px rgba(57,255,122,.45); }
    #rmConnect[data-look=busy] { border-color: #ffd23f; color: #ffd23f; }
    #rmConnect[data-look=warn] { border-color: #ff8a1f; color: #ff8a1f; }
    /* no board: a bigger CONNECT prompt */
    /* no board (or reconnecting) and no demo: Home Screen and swipe-up window
       dimmed, no board name, taps go to #rmShield */
    body.rmBlank #hud > * { opacity: .28; filter: saturate(.4); transition: opacity .3s; }
    body.rmBlank #mainBg { opacity: .45; }
    body.rmBlank #sheet { opacity: .35; filter: saturate(.4); }
    body.rmBlank #boardName, body.rmBlank #lightsOverride { visibility: hidden; }
    #rmShield { display: none; position: absolute; inset: 0; z-index: 15; }
    body.rmBlank #rmShield { display: block; }
    body.rmModal #rmConnect, body.rmModal #rmDemo, body.rmSim #rmConnect, body.rmSim #rmDemo, body.rmTour #rmConnect, body.rmTour #rmDemo { display: none; }
    #rmDemo { font-size: 12px !important; padding: 7px 16px !important; border-color: #39ff7a !important; color: #39ff7a !important; }
    /* settings tabs: wrap onto two rows instead of running off the window */
    .modal .tabs { flex-wrap: wrap; gap: 6px !important; }
    .modal .tabs .pill { padding: 6px 10px; font-size: 11px; }
    body.rmLive #rmConnect { padding: 3px 8px; font-size: 13px; line-height: 1; }
    body.rmBlank #rmConnect { font-size: 15px; padding: 12px 26px; border-color: #39ff7a; color: #39ff7a;
      box-shadow: 0 0 14px rgba(57,255,122,.5); }
    #rmDemo { position: fixed; left: 50%; transform: translateX(-50%); z-index: 60; font: 700 10px Orbitron, monospace;
      letter-spacing: 1px; padding: 4px 12px; border-radius: 999px; border: 1px solid #7a3fc0; color: #b98cff;
      background: rgba(10,6,20,.85); white-space: nowrap; }
    body.rmLive #rmDemo { display: none; }
    /* DEMO on: both pills small, side by side under the speedo (clear of the badges) */
    body.rmDemoOn #rmConnect, body.rmDemoOn #rmDemo { font-size: 8px !important; padding: 4px 8px !important; }
    /* the simulator's drive panel is for the demo board only */
    body.rmStock #ledsSnzCard, body.rmStock #headSnzTitle, body.rmStock #ledBreathBox, body.rmStock #rfStSnz { display: none !important; }
    #rmSnzNote { display: none; text-align: center; }
    #lightsTopBox:not(:empty) { margin-bottom: 8px; } #lightsBotBox { margin-top: 8px; }  /* LEDS: ALL LIGHTS clear of the row below/above */
    body.rmStock.rmRfView #rmSnzNote { display: block; }
    body.rmLive #simBtn, body.rmLive #sim, body.rmBlank #simBtn, body.rmBlank #sim { display: none !important; }`;
  document.head.appendChild(style);
  pill = document.createElement('div');
  pill.id = 'rmConnect';
  pill.onclick = () => (link.deviceId ? (confirm('Disconnect from ' + link.name + '?') && disconnect()) : pickAndConnect());
  document.body.appendChild(pill);
  setPill('CONNECT BOARD', 'off');
  // sit just under the board name row (clear of the battery bar and the buttons)
  demoPill = document.createElement('div');
  demoPill.id = 'rmDemo';
  demoPill.onclick = () => {
    link.demo = !link.demo;
    if (link.demo && link.S) Object.assign(link.S, { battPct: 90, motorT: 19.5, escT: 27.7 });  // demo start values
    refresh();
    // DEMO brings up the simulator's drive panel; stopping it closes the panel
    const sim = document.getElementById('sim');
    if (sim) sim.classList.toggle('on', link.demo);
    toastMsg(link.demo ? 'Demo board: drive it with the SIMULATOR panel' : 'Demo off');
  };
  document.body.appendChild(demoPill);
  // no board and no demo: only CONNECT BOARD and DEMO work; a tap anywhere
  // else on the Home Screen / swipe-up window says so (dialogs, the tour and
  // the board search stay on top and usable)
  const shield = document.createElement('div');
  shield.id = 'rmShield';
  shield.onclick = () => toastMsg('Connect your board, or tap DEMO to try the app');
  (document.getElementById('phone') || document.body).appendChild(shield);
  // the pills stay out of the way while a dialog is open
  const modalEl = document.getElementById('modal');
  const modalOpen = () => !!(modalEl && modalEl.classList.contains('on'));
  if (modalEl) new MutationObserver(() => document.body.classList.toggle('rmModal', modalOpen())).observe(modalEl, { attributes: true, attributeFilter: ['class'] });
  // the Onboarding Tour (#tour.on) hides them too: they'd sit on top of its card
  const tourEl = document.getElementById('tour');
  if (tourEl) new MutationObserver(() => document.body.classList.toggle('rmTour', tourEl.classList.contains('on'))).observe(tourEl, { attributes: true, attributeFilter: ['class'] });
  // ...and while the SIMULATOR panel is open (close it to see them again)
  const simEl = document.getElementById('sim');
  const simSync = () => document.body.classList.toggle('rmSim', !!(simEl && simEl.classList.contains('on')));
  if (simEl) new MutationObserver(simSync).observe(simEl, { attributes: true, attributeFilter: ['class'] });
  const placePill = () => {
    const row = document.getElementById('nameRow');
    if (!row) return;
    if (link.live) {
      // connected: out of the speedo's way, right after the board name
      const nm = document.getElementById('boardName'), r = (nm || row).getBoundingClientRect(), rr = row.getBoundingClientRect();
      const stp = document.getElementById('tuneStamp'), sr = stp && stp.offsetWidth ? stp.getBoundingClientRect() : null;  // RIDE MODES stamp
      pill.style.left = Math.round(sr ? sr.right + 10 : r.left + (nm ? Math.min(nm.scrollWidth, r.width) : 0) + 10) + 'px';
      pill.style.transform = 'none';
      pill.style.top = Math.round(rr.top + rr.height / 2 - pill.offsetHeight / 2) + 'px';
      return;
    }
    if (link.demo) {
      // demo board running: out of the way - in the board name row when they
      // fit between the name and the edit button, else in the gap under the speedo
      // the name row's buttons: the leftmost visible one (bulb, pencil, gear) is the limit
      const nm = document.getElementById('boardName'), ed = ['btnBulb', 'btnEdit', 'btnSettings'].map(id => document.getElementById(id)).find(x => x && x.offsetWidth);
      if (nm && ed) {
        const r = nm.getBoundingClientRect(), e = ed.getBoundingClientRect(), rr = row.getBoundingClientRect();
        const w1 = pill.offsetWidth, w2 = demoPill.offsetWidth, h = Math.max(pill.offsetHeight, demoPill.offsetHeight);
        let tw = r.width;
        try { const rg = document.createRange(); rg.selectNodeContents(nm); tw = Math.min(r.width, rg.getBoundingClientRect().width); } catch (x) {}
        const stp = document.getElementById('tuneStamp'), sr = stp && stp.offsetWidth ? stp.getBoundingClientRect() : null;
        const from = Math.max(r.left + tw, sr ? sr.right : 0) + 10, to = e.left - 8;
        if (to - from >= w1 + w2 + 6) {
          const x = Math.round(to - w1 - w2 - 6), top = Math.round(rr.top + rr.height / 2 - h / 2);
          pill.style.transform = demoPill.style.transform = 'none';
          pill.style.left = x + 'px'; demoPill.style.left = (x + w1 + 6) + 'px';
          pill.style.top = demoPill.style.top = top + 'px';
          return;
        }
      }
      const sp = document.getElementById('speedoWrap'), hr = document.getElementById('hudRow');
      if (sp && hr) {
        const a = sp.getBoundingClientRect(), b = hr.getBoundingClientRect();
        const w1 = pill.offsetWidth, w2 = demoPill.offsetWidth, h = Math.max(pill.offsetHeight, demoPill.offsetHeight);
        const top = Math.round(Math.max(a.bottom + 2, (a.bottom + b.top) / 2 - h / 2));
        const x = Math.round(window.innerWidth / 2 - (w1 + w2 + 8) / 2);
        pill.style.transform = demoPill.style.transform = 'none';
        pill.style.left = x + 'px'; demoPill.style.left = (x + w1 + 8) + 'px';
        pill.style.top = demoPill.style.top = top + 'px';
        return;
      }
    }
    demoPill.style.left = '50%';
    demoPill.style.transform = 'translateX(-50%)';
    pill.style.left = '50%';
    pill.style.transform = 'translateX(-50%)';
    const top = Math.round(row.getBoundingClientRect().bottom + 6);
    pill.style.top = top + 'px';
    demoPill.style.top = (top + pill.offsetHeight + 6) + 'px';
  };
  const refresh = () => {
    document.body.classList.toggle('rmLive', !!link.live);
    document.body.classList.toggle('rmBlank', link.blank);
    document.body.classList.toggle('rmDemoOn', !!link.demo && !link.live);
    // stock Refloat has no snooze: those rows hide, with a note (RF Glow has it)
    const bd = link.board, simP = window.__simP ? window.__simP() : null;
    document.body.classList.toggle('rmStock', !!(link.live && bd && bd.pkg && bd.pkg.name !== 'Refloat Glow'));
    document.body.classList.toggle('rmRfView', !!(simP && simP.simSetup === 'refloat'));
    if (!document.getElementById('rmSnzNote')) {
      const card = document.getElementById('ledsSnzCard');
      if (card) {
        const n = document.createElement('p');
        n.id = 'rmSnzNote';
        n.className = 'ledHint';
        n.textContent = 'SNOOZE (lights dim before the board powers off) needs RF Glow: ☰ › PACKAGE + UPDATES.';
        card.after(n);
      }
    }
    demoPill.textContent = link.demo ? '■ STOP' : '▶ DEMO';
    placePill();
  };
  // HAPTIC OFF note: placed by RF Glow's own screen (rf182: top left, under the board name)
  refresh();
  setInterval(refresh, 500);
  window.addEventListener('resize', placePill);
  initLock(link, toastMsg);
  initPkg(link, toastMsg);
  initMixer(link, toastMsg);
  initChoir(link, toastMsg);
  initProfiles(link);
  initLights(link, ledSync, toastMsg);
  initLcmUi(link, toastMsg);
  initControl(link, ledSync, toastMsg);
  initBackup(link, ledSync, toastMsg);
  initController(link, toastMsg);  // Settings › SETUP › CONTROLLER
  initMotorCheck(link, window.RF_MC);  // Settings › SETUP › MOTOR SETUP (read only)
  initMotorWiz(link, toastMsg);  // ☰ › MOTOR SETUP: presets, FOC detection, direction test
  initNewBoard(link);  // NEW BOARD setup on first connect (name, rails, tire)
  initLcmDiag(link, toastMsg);  // Settings › SETUP › WON'T TURN OFF? (full: RF Glow rf264+, basic: 1.3)
  initAbout();  // Settings › ABOUT: thanks, donate to Refloat, license
  initWinAnim();  // windows pop in / shrink out
  initRideRec(link, toastMsg);  // ● REC: ride on a map + all data, MY RIDES, share
  initDrawer(link, toastMsg);  // ☰ menu (RIDE / BOARD / APP)
  initCompat(link);  // GET EVERY FEATURE: firmware / package too old for a feature
  initWatchdog(link, ledSync, toastMsg);
  initAir(link, toastMsg);
  initJumpLog(link, toastMsg);  // RF Glow rf263+: Settings › JUMPS
  // Settings › PREFERENCES › UI › overlap: RF Glow's own switch now
  // (P.sheetOverlap, rf182). The app's old setting (fpSheetOver, on unless
  // turned off) carries over once.
  try {
    const P = window.__simP ? window.__simP() : null;
    if (P && !localStorage.getItem('fpOverMoved')) {
      P.sheetOverlap = localStorage.getItem('fpSheetOver') !== '0';
      localStorage.setItem('fpOverMoved', '1');
      if (window.__simRender) window.__simRender();
    }
  } catch (e) {}
  if (typeof window.applySheet === 'function') window.applySheet();
  // Settings (RF Glow rf182 / rf247 tabs) next to the app's own: the app's
  // WATCHDOG (data-tab "wd", the real board) replaces the simulator's (tab 3);
  // with a board, UPDATES opens the real light module check / update
  // (lcmui.js; RF Glow package updates: the PACKAGE tab).
  document.getElementById('btnSettings')?.addEventListener('click', () => setTimeout(() => {
    const box = document.getElementById('modalBox');
    if (!box) return;
    const simWd = [...box.querySelectorAll('[data-tab="3"]')].find(x => x.textContent === 'WATCHDOG');
    if (simWd && box.querySelector('[data-tab="wd"]')) simWd.style.display = 'none';
    const upd = [...box.querySelectorAll('[data-tab="4"]')].find(x => x.textContent === 'UPDATES');
    if (upd && !upd.dataset.fp) {
      upd.dataset.fp = '1';
      upd.addEventListener('click', e => {
        if (!link.live || typeof window.RF_LCMUI !== 'function') return;  // DEMO: the simulator's page
        e.stopImmediatePropagation();
        document.getElementById('modal')?.classList.remove('on');
        window.RF_LCMUI('updates');
      }, true);
    }
  }, 120));
  // HORN above the swipe-up window: done in the simulator's applySheet().
  // Its layout measures the screen once per window resize, but on the iPhone
  // the safe-area insets (#phone's margin / height) can arrive after the first
  // layout without a resize: the Home Screen and HORN were then laid out for a
  // screen ~90 px taller, the HORN ending up under the swipe-up window. Lay
  // out again whenever the screen area itself changes size.
  const phoneEl = document.getElementById('phone');
  if (phoneEl && typeof ResizeObserver === 'function' && typeof window.simLayout === 'function') {
    let lastW = phoneEl.clientWidth, lastH = phoneEl.clientHeight;
    new ResizeObserver(() => {
      const w = phoneEl.clientWidth, h = phoneEl.clientHeight;
      if (w === lastW && h === lastH) return;
      lastW = w; lastH = h;
      window.simLayout();
    }).observe(phoneEl);
  }
  initDataTab();
  initStyleTab();  // BOARD STYLE in Settings, not the swipe-up window
  initSuwPrefs();  // PREFERENCES › SWIPE-UP TABS: put DATA / BOARD STYLE back in the swipe-up window
  initSettingsMenu();  // the gear opens a grouped list (or grid) instead of a row of pill tabs
  reconnectSaved().then(ok => ok || (link.snap && scheduleRetry()));
}

// Test APKs from GitHub end on a date (src/expiry.js): checked only at start.
function start() {
  if (checkExpiry(toastMsg)) return;
  apkAutoCheck(toastMsg);  // GitHub test APK: a newer test build out? (Settings › ABOUT)
  autoNews();  // first start after an update: WHAT'S NEW
  addUi();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
