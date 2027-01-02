// SPDX-License-Identifier: GPL-3.0-or-later
// Part of FloPilot (Refloat Glow), 2026. See CHANGELOG.md.
// CHOIR (MIXER tab): one song, up to three boards, each playing its own part
// through its motor. Board 1 is the board FloPilot is connected to; boards 2
// and 3 get their own Bluetooth links here (ADD BOARD). The phone runs one
// shared timeline (choirplay.js) and sends each board RF Glow live tones
// (COMMAND_LIVE_TONE), refreshed every 100 ms. The package plays them only
// while that board is stopped (READY), caps a note at 2 s and goes quiet
// 0.3 s after the last one, so a lost link ends in silence.
// A board sings only when it's stopped, nobody is on it (both footpad
// sensors off) and its data is fresh; any board rolling, stepped on, silent
// or disconnected stops the song on every board. The package's own warnings
// (duty, battery, faults) aren't touched and still come first: it plays live
// tones only while READY. PREVIEW plays all parts on the phone, no board needed.
import { BleClient } from '@capacitor-community/bluetooth-le';
import { Board } from './board.js';
import { Rf } from './vesc.js';
import { searchBoard, boardName } from './scan.js';
import { SONGS as BUILT_IN, HZ, partMs, noteAt, songProblems, songWarnings } from './songs.js';
import { midiToSong, reportLines } from './midi.js';
import { makeLightShow, canShow } from './lightshow.js';
import { isSlcm } from './lights.js';
import { hornPacket } from './hornpkt.js';
import { rfNumber } from './compat.js';
import { makeHeatTest, readBoard, PLAY_MS, COOL_MS } from './heattest.js';
import { heatProblem, CHOIR_FET_MAX, CHOIR_MOTOR_MAX, makePlayer, LEAD_MS } from './choirplay.js';

const NUS = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
const TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
const LIVE_TONE = 125;
const RF_GLOW = 'Refloat Glow';
const SAVED = ['', 'fpChoirB2', 'fpChoirB3'];  // last board 2 / board 3
const SONG_KEY = 'fpChoirSong';
const LIGHTS_KEY = 'fpChoirLights';  // status bars follow the song (on unless switched off)
let lightsOn = true; try { lightsOn = localStorage.getItem(LIGHTS_KEY) !== '0'; } catch (e) {}
// a board's light settings as the app knows them: the main board's live ones, else the
// profile it had as the main board (profile.js)
function lightProfile(id, isMain) {
  if (isMain) return window.__simP ? window.__simP() : null;
  try { const all = JSON.parse(localStorage.getItem('fpBoardProfiles') || '{}') || {}; return (id && all[id]) || null; } catch (e) { return null; }
}
// the rider's own MIDI imports, kept on the phone (user, 2027-01-01)
const USER_KEY = 'fpChoirUser', USER_MAX = 20;
let userSongs = [];
try { userSongs = JSON.parse(localStorage.getItem(USER_KEY) || '[]').filter(x => x && x.user && Array.isArray(x.parts)); } catch (e) { userSongs = []; }
const saveUser = () => { try { localStorage.setItem(USER_KEY, JSON.stringify(userSongs)); return true; } catch (e) { return false; } };
let SONGS = [...BUILT_IN, ...userSongs];
const refreshSongs = () => { SONGS = [...BUILT_IN, ...userSongs]; };
const FRESH_MS = 1500;  // a board's data must be this recent to sing

const css = `
#fpChoir { position: fixed; inset: 0; z-index: 70; background: rgba(4,2,10,.8); display: flex; align-items: center; justify-content: center; }
#fpChoir .box { width: min(92vw, 400px); max-height: 86vh; overflow: auto; background: #0b0718; border: 2px solid #b14cff; border-radius: 14px;
  box-shadow: 0 0 22px rgba(177,76,255,.55); padding: 14px; color: #ead6ff; font-family: -apple-system, system-ui, sans-serif; }
#fpChoir h3 { margin: 0 0 2px; text-align: center; font: 700 16px Orbitron, monospace; letter-spacing: 3px; color: #39ff7a; text-shadow: 0 0 8px rgba(57,255,122,.7); }
#fpChoir .sub { text-align: center; font-size: 12px; color: #b98cff; margin-bottom: 10px; }
#fpChoir .bd { display: flex; align-items: center; gap: 10px; padding: 10px 12px; margin: 7px 0; border: 1.5px solid #7a3fc0; border-radius: 10px; background: rgba(177,76,255,.08); }
#fpChoir .dot { width: 12px; height: 12px; border-radius: 50%; flex: none; }
#fpChoir .bd .n { flex: 1; min-width: 0; font: 700 12px Orbitron, monospace; color: #ead6ff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#fpChoir .bd small { display: block; font: 600 10px -apple-system, system-ui, sans-serif; color: #b98cff; margin-top: 2px; white-space: normal; }
#fpChoir .part { font: 700 9px Orbitron, monospace; letter-spacing: 1px; border-radius: 6px; padding: 3px 6px; color: #0b0718; }
#fpChoir .sm { font: 700 9px Orbitron, monospace; color: #b98cff; border: 1px solid #7a3fc0; border-radius: 999px; padding: 5px 9px; }
#fpChoir .song { margin: 10px 0 4px; padding: 10px 12px; border: 1.5px solid #39ff7a; border-radius: 10px; background: rgba(57,255,122,.08); }
#fpChoir .song b { font: 700 13px Orbitron, monospace; color: #39ff7a; letter-spacing: 2px; }
#fpChoir .song small { display: block; color: #b98cff; font-size: 11px; margin-top: 2px; }
#fpChoir .bar { height: 6px; border-radius: 3px; background: #2a1a48; margin-top: 8px; overflow: hidden; }
#fpChoir .bar i { display: block; height: 100%; width: 0; background: #39ff7a; box-shadow: 0 0 6px #39ff7a; }
#fpChoir .row { display: flex; gap: 8px; margin-top: 10px; }
#fpChoir .btn { flex: 1; text-align: center; padding: 10px 6px; border-radius: 999px; font: 700 11px Orbitron, monospace; letter-spacing: 1px; border: 2px solid #b14cff; color: #ead6ff; }
#fpChoir .btn.go { border-color: #39ff7a; color: #0b0718; background: #39ff7a; box-shadow: 0 0 10px rgba(57,255,122,.45); }
#fpChoir .btn.off { opacity: .35; }
#fpChoir .pick { display: flex; align-items: center; gap: 8px; }
#fpChoir .pick .ar { font: 700 16px Orbitron, monospace; color: #39ff7a; padding: 2px 10px; border: 1.5px solid #39ff7a; border-radius: 8px; }
#fpChoir .pick .mid { flex: 1; min-width: 0; }
#fpChoir .warn { color: #ffb020; font-size: 11px; margin-top: 6px; }
#fpChoir .tm { font-size: 10px; color: #7d68ab; margin-top: 6px; text-align: center; }
#fpChoir .note { font-size: 11px; color: #7d68ab; text-align: center; margin-top: 8px; line-height: 1.4; }`;

const COLORS = ['#39ff7a', '#ff8a1f', '#2bd9ff'];

export function initChoir(link, toast) {
  // ---- boards 2 and 3: their own links ----
  const mk = k => ({ k, id: null, name: '', board: null, poll: null, chunk: 20, writing: Promise.resolve(), state: 'none' });
  const extra = [null, mk(1), mk(2)];
  function sender(x) {
    return bytes => {
      if (!x.id) return;
      const id = x.id;
      for (let i = 0; i < bytes.length; i += x.chunk) {
        const part = bytes.slice(i, i + x.chunk);
        x.writing = x.writing.then(() => BleClient.writeWithoutResponse(id, NUS, RX, new DataView(part.buffer, part.byteOffset, part.byteLength)))
          .catch(e => console.warn('choir write failed', e));
      }
    };
  }
  const drop = x => {
    clearInterval(x.poll);
    x.poll = null; x.board = null; x.id = null;
    x.state = 'none';
    draw();
  };
  // (user, 2027-01-01) a CHOIR board that became the main board (disconnect the main one,
  // connect to the CHOIR board): it's the main board now - take it out of the CHOIR without
  // closing its link (the main board uses it), so the old main board can be added instead
  setInterval(() => {
    for (const x of extra) {
      if (!x || !x.id || x.id !== link.deviceId) continue;
      const nm = x.name;
      stopSong();
      drop(x);
      toast((nm || 'That board') + ' is the main board now: add another board to the CHOIR');
    }
  }, 1000);
  async function connect(x, dev) {
    if (link.deviceId === dev.deviceId || extra.some(e => e && e !== x && e.id === dev.deviceId)) { toast('That board is already in the CHOIR'); return; }
    x.state = 'connecting'; draw();
    try {
      const onLost = () => { if (x.id === dev.deviceId) { stopSong('Board ' + (x.k + 1) + ' disconnected'); drop(x); } };
      try { await BleClient.connect(dev.deviceId, onLost, { timeout: 8000 }); }
      catch (e1) {  // a connection left open earlier (e.g. the last CHOIR): close it and try once more
        try { await BleClient.disconnect(dev.deviceId); } catch (e2) {}
        await BleClient.connect(dev.deviceId, onLost, { timeout: 8000 });
      }
      x.id = dev.deviceId;
      x.name = boardName(dev.deviceId, dev.name);
      try { x.chunk = Math.max(20, Math.min(244, (await BleClient.getMtu(dev.deviceId)) - 3)); } catch (e) { x.chunk = 20; }
      x.board = new Board({ send: sender(x) });
      await BleClient.startNotifications(dev.deviceId, NUS, TX, dv => {
        x.board && x.board.receive(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength));
      });
      x.poll = setInterval(() => { if (x.board) x.board.tick(null); }, 100);
      x.state = 'on';
      try { localStorage.setItem(SAVED[x.k], JSON.stringify({ deviceId: dev.deviceId, name: x.name })); } catch (e) {}
    } catch (e) {
      console.warn(e);
      x.id = null; x.state = 'none';
      toast('Board ' + (x.k + 1) + ': could not connect (' + (e && e.message || e) + '). Is its own phone still connected?');
    }
    draw();
  }
  async function remove(x) {
    stopSong();
    const id = x.id;
    drop(x);
    if (id) try { await BleClient.disconnect(id); } catch (e) {}
  }

  // ---- the songs ----
  let si = 0;
  try { const id = localStorage.getItem(SONG_KEY); const j = SONGS.findIndex(x => x.id === id); if (j >= 0) si = j; } catch (e) {}
  const song = () => SONGS[si];
  const len = () => Math.max(...song().parts.map(p => partMs(p.notes)));

  // ---- who plays what ----
  let rot = 0;  // ROTATE PARTS
  const boards = () => [
    { label: 'BOARD 1', board: link.live ? link.board : null, name: link.live ? (link.name || 'BOARD 1') : '', on: !!link.live },
    ...[1, 2].map(k => ({ label: 'BOARD ' + (k + 1), board: extra[k].board && extra[k].board.live ? extra[k].board : null, name: extra[k].id ? extra[k].name : '', on: !!extra[k].id })),
  ];
  const nParts = () => song().parts.length;
  const partOf = k => (k + rot) % 3 < nParts() ? (k + rot) % 3 : -1;  // board k -> part index, -1 = sits out
  const glow = b => !!(b && b.pkg && b.pkg.name === RF_GLOW);
  // why board k can't sing right now ('' = it can)
  function unfit(k) {
    const x = boards()[k];
    if (!x.board) return 'Waiting for the board…';
    if (!glow(x.board)) return 'Needs Refloat Glow to sing';
    // (user, 2027-01-01) RF Glow too old for CHOIR: live tones came in 1.2.3-rf42, sharp
    // notes (levels 12-17) in 1.2.3-rf213 / 1.3.1-rf13
    { const n = rfNumber(x.board.pkg && x.board.pkg.version), l13 = x.board.is13;
      if (n !== null) {
        if (!l13 && n < 42) return 'RF Glow too old to sing: update it in Settings › PACKAGE';
        const sg = SONGS[si];
        if (sg && sg.parts.some(p => p.notes.some(nn => nn[0] >= 12)) && (l13 ? n < 13 : n < 213)) return 'RF Glow too old for this song\'s sharp notes: update it in Settings › PACKAGE';
      } }
    if (Date.now() - (x.board.lastRt || 0) > FRESH_MS) return 'No fresh data from the board';
    if (x.board.pkgState === Rf.sRunning) return 'Rolling: stop the board to sing';
    if (x.board.fpState) return 'Someone is on it: step off to sing';
    const hot = heatProblem(x.board);
    if (hot) return hot;
    return '';
  }
  function status(k) {
    const x = boards()[k];
    if (k && extra[k].state === 'connecting') return 'CONNECTING…';
    if (!x.name) return k === 0 ? 'Connect a board first (CONNECT at the top)' : 'Not added yet';
    if (partOf(k) < 0) return 'Sits out this song (' + nParts() + ' parts)';
    return unfit(k) || 'Ready to sing';
  }
  const ready = k => !unfit(k);

  // ---- playing ----
  let play = null;  // { player, phone, timer, ac, osc, singers }
  let lastStats = null;
  function tone(b, level) { if (b) b.app([LIVE_TONE, level]); }
  function startSong(phone) {
    if (heat) return;
    stopSong();
    const sg = song();
    const bs = boards();
    if (!phone) {
      const bad = songProblems(sg);
      if (bad.length) { toast(sg.title + ' can\'t play on boards: ' + bad[0]); return; }
      // every connected board that has a part must be fit, before anything starts
      const cast = [0, 1, 2].filter(k => bs[k].on && partOf(k) >= 0);
      if (!cast.length) { toast('No board ready to sing'); return; }
      const notFit = cast.find(k => unfit(k));
      if (notFit !== undefined) { toast('Board ' + (notFit + 1) + ': ' + unfit(notFit)); return; }
    }
    const t0 = Date.now() + LEAD_MS;
    if (phone) {
      play = { phone: true, t0, timer: null, ac: null, osc: [] };
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        play.ac = new AC();
        play.osc = sg.parts.map((p, i) => {
          const o = play.ac.createOscillator(), g = play.ac.createGain();
          o.type = ['sawtooth', 'square', 'triangle'][i % 3];
          g.gain.value = 0;
          o.connect(g); g.connect(play.ac.destination); o.start();
          return { o, g };
        });
      } catch (e) { toast('Phone sound not available'); }
      play.timer = setInterval(stepPhone, 20);
    } else {
      // all parts prepared before the start: one shared timeline, each board's notes fixed now
      const cast = [0, 1, 2].filter(k => bs[k].on && partOf(k) >= 0);
      const singers = cast.map(k => {
        const b = bs[k].board;
        return { id: 'BOARD ' + (k + 1), k, notes: sg.parts[partOf(k)].notes, send: lv => tone(b, lv),
          check: () => { const why = unfit(k); return why ? 'Board ' + (k + 1) + ': ' + why : ''; } };
      });
      singers.forEach(s => s.send(0));  // wake every link before the count-in
      const player = makePlayer(singers, t0);
      // LIGHTS: each singing board's SLCM status bar follows its part (lightshow.js)
      const show = lightsOn ? makeLightShow(cast.map(k => ({ id: k ? extra[k].id : link.deviceId, board: bs[k].board, part: partOf(k),
        notes: sg.parts[partOf(k)].notes, P: lightProfile(k ? extra[k].id : link.deviceId, !k) })), noteAt) : null;
      play = { phone: false, t0, player, singers, timer: null, show };
      play.timer = setInterval(() => {
        if (!play || !play.player) return;
        const go = play.player.step(Date.now());
        if (play.show && go) play.show.step(Date.now() - play.t0);
        bar(Date.now() - play.t0);
        if (!go) {
          const p = play.player;
          lastStats = p.stats();
          const why = p.reason;
          if (play.show) play.show.stop();
          clearInterval(play.timer); play = null;
          if (why !== 'end') toast(why + ': CHOIR stopped');
          draw();
        }
      }, 20);
    }
    draw();
  }
  function bar(t) { const el = document.querySelector('#fpChoir .bar i'); if (el) el.style.width = Math.max(0, Math.min(100, 100 * t / len())) + '%'; }
  function stepPhone() {
    if (!play) return;
    const t = Date.now() - play.t0;
    if (t >= len() + 200) { stopSong(); return; }
    if (t < 0) return;
    song().parts.forEach((p, i) => {
      const nt = noteAt(p.notes, t), v = play.osc[i];
      if (!v) return;
      if (nt.level) v.o.frequency.setValueAtTime(HZ[nt.level], play.ac.currentTime);
      // a short dip at each note start, so repeated notes are heard
      const into = t - nt.start;
      v.g.gain.setTargetAtTime(nt.level && into > 15 ? [0.07, 0.05, 0.06][i % 3] : 0, play.ac.currentTime, 0.008);
    });
    bar(t);
  }
  function stopSong(why) {
    if (!play) return;
    clearInterval(play.timer);
    const p = play;
    play = null;
    if (p.ac) try { p.ac.close(); } catch (e) {}
    if (p.show) p.show.stop();
    if (p.player) {
      p.player.stop(why);
      lastStats = p.player.stats();
      // silence again, a few times (a stop can cross a keepalive)
      for (let i = 1; i < 3; i++) setTimeout(() => p.singers.forEach(s => { try { s.send(0); } catch (e) {} }), i * 60);
      if (why) toast(why + ': CHOIR stopped');
    }
    draw();
  }
  function chirp(k) {
    const b = boards()[k].board;
    if (!ready(k)) { toast(status(k)); return; }
    [7, 0, 10, 0].forEach((lv, i) => setTimeout(() => tone(b, lv), i * 140));
  }

  // ---- HEAT TEST (user, 2027-01-01): tones for 5 min, then 2 min quiet, all recorded ----
  let heat = null;  // { test, timer, t0, names }
  let heatDone = null;  // { test, meta } after it ends, for SHARE
  function startHeat() {
    if (play || heat) return;
    const bs = boards();
    const cast = [0, 1, 2].filter(k => bs[k].on);
    if (!cast.length) { toast('Connect a board first'); return; }
    const notFit = cast.find(k => unfit(k));
    if (notFit !== undefined) { toast('Board ' + (notFit + 1) + ': ' + unfit(notFit)); return; }
    if (!confirm('HEAT TEST: tones on ' + cast.length + ' board' + (cast.length > 1 ? 's' : '') + ' for 5 min, then 2 min quiet while it keeps recording. Boards stay parked with nobody on them. Keep this window open. Start?')) return;
    const singers = cast.map(k => ({ id: 'BOARD ' + (k + 1), name: bs[k].name, board: bs[k].board, send: lv => tone(bs[k].board, lv),
      check: () => { const why = unfit(k); return why ? 'Board ' + (k + 1) + ': ' + why : ''; } }));
    const t0 = Date.now() + LEAD_MS;
    const test = makeHeatTest(singers, t0);
    const meta = { pkgs: cast.map(k => { const p = bs[k].board.pkg || {}; return (p.name || '') + ' ' + (p.version || ''); }) };
    heat = { test, t0, meta, singers };
    heatDone = null;
    heat.timer = setInterval(() => {
      if (!heat) return;
      if (!test.step(Date.now())) endHeat();
    }, 100);
    draw();
  }
  function endHeat(why) {
    if (!heat) return;
    const h = heat;
    clearInterval(h.timer);
    if (why) h.test.stop(why);
    heat = null;
    for (let i = 1; i < 3; i++) setTimeout(() => h.singers.forEach(s => { try { s.send(0); } catch (e) {} }), i * 60);
    heatDone = { test: h.test, meta: h.meta };
    if (h.test.reason !== 'end') toast(h.test.reason + ': HEAT TEST stopped');
    draw();
  }
  function heatLive() {
    const el = wrap && wrap.querySelector('#fcHeatLive');
    if (!el || !heat) return;
    const t = Math.max(0, Date.now() - heat.t0), all = PLAY_MS + COOL_MS;
    const f = x => (x === null ? '–' : Math.round(x) + '°');
    el.textContent = heat.test.phase(Date.now()) + ' · ' + Math.floor(t / 60000) + ':' + String(Math.floor(t / 1000) % 60).padStart(2, '0') + ' / 7:00 · '
      + heat.singers.map(s => { const r = readBoard(s.board); return s.id + ' ' + f(r.fet) + ' ctrl ' + f(r.motor) + ' motor'; }).join(' · ');
    const b = wrap.querySelector('#fcHeatBar');
    if (b) b.style.width = Math.min(100, 100 * t / all) + '%';
  }
  function heatHtml() {
    if (heat) return '<div class="song"><b>HEAT TEST running</b><div class="tm" id="fcHeatLive"></div><div class="bar"><i id="fcHeatBar"></i></div></div>'
      + '<div class="row"><div class="btn go" id="fcHeatStop">■ STOP TEST</div></div>';
    let out = '<div class="row"><div class="btn" id="fcHeat">HEAT TEST</div>' + (heatDone ? '<div class="btn go" id="fcHeatShare">SHARE RESULTS</div>' : '') + '</div>';
    if (heatDone) {
      const f = x => (x === null ? '–' : x.toFixed(1));
      out += '<div class="tm">Last test (' + esc(heatDone.test.reason === 'end' ? 'complete' : heatDone.test.reason) + '): '
        + heatDone.test.summary().map(x => esc(x.name || x.id) + ': controller ' + f(x.fet.start) + '→' + f(x.fet.peak) + ' °C, motor ' + f(x.motor.start) + '→' + f(x.motor.peak) + ' °C, tone ' + f(x.toneAmps) + ' A').join(' · ') + '</div>';
    }
    return out;
  }
  function shareHeat() {
    if (!heatDone) return;
    const txt = heatDone.test.text({ ...heatDone.meta, app: ((document.getElementById('ver') || {}).textContent || 'FloPilot').trim() });
    const name = 'flopilot-heat-test-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.csv';
    try {
      const f = new File([txt], name, { type: 'text/csv' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: name }).catch(() => {}); return; }
    } catch (e) {}
    if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast('Results copied'), () => toast('Sharing not available here'));
    else toast('Sharing not available here');
  }

  // ---- window ----
  let wrap = null, touchUntil = 0, redrawLater = null, touching = false;
  const fingerDown = () => { touching = true; touchUntil = Date.now() + 10000; };
  const fingerUp = () => { if (touching) { touching = false; touchUntil = Date.now() + 350; } };
  // VOLUME knob (user, 2027-01-01): each board's MELODY VOLUME (1-10, the same setting as in
  // CONTROL › MY MELODIES, also used for the boot melody). Tones read it live, so it changes
  // mid-song too. Boards whose horn settings the app doesn't know keep their own volume.
  function volOf() { const P = window.__simP ? window.__simP() : null; return Math.max(1, Math.min(10, (P && P.bootVol) || 6)); }
  function setVol(v) {
    v = Math.max(1, Math.min(10, v));
    const bs = boards(), skipped = [];
    [0, 1, 2].forEach(k => {
      if (!bs[k].on || !bs[k].board || !glow(bs[k].board)) return;
      if (k === 0) {  // the main board: its settings; control.js sends them on the change
        const P = window.__simP ? window.__simP() : null;
        if (P) { P.bootVol = v; try { window.__simRender && window.__simRender(); } catch (e) {} }
        return;
      }
      const id = extra[k].id;
      let all = {}; try { all = JSON.parse(localStorage.getItem('fpBoardProfiles') || '{}') || {}; } catch (e) {}
      const pr = id && all[id];
      if (!pr) { skipped.push(k + 1); return; }
      pr.bootVol = v;
      try { localStorage.setItem('fpBoardProfiles', JSON.stringify(all)); } catch (e) {}
      try { bs[k].board.app(hornPacket(pr, bs[k].board.kick)); } catch (e) {}
    });
    volNote = skipped.length ? 'BOARD ' + skipped.join(', ') + ' keeps its own volume (connect it as the main board once to change it here)' : '';
    draw();
  }
  let volNote = '';
  function volRow() {
    const v = volOf(), a0 = -135, a = a0 + (v - 1) * 30;  // 10 steps over 270 degrees
    const pt = (deg, r) => { const t = (deg - 90) * Math.PI / 180; return (30 + r * Math.cos(t)).toFixed(1) + ' ' + (30 + r * Math.sin(t)).toFixed(1); };
    const arc = (d0, d1, col) => '<path d="M' + pt(d0, 24) + ' A24 24 0 ' + (d1 - d0 > 180 ? 1 : 0) + ' 1 ' + pt(d1, 24) + '" stroke="' + col + '" stroke-width="4" fill="none" stroke-linecap="round"/>';
    const knob = '<svg viewBox="0 0 60 60" width="60" height="60">' + arc(a0, 135, '#3d2266') + (v > 1 ? arc(a0, a, '#39ff7a') : '<circle cx="' + pt(a0, 24).split(' ')[0] + '" cy="' + pt(a0, 24).split(' ')[1] + '" r="2" fill="#39ff7a"/>')
      + '<circle cx="30" cy="30" r="15" fill="#120624" stroke="#b14cff" stroke-width="2"/><path d="M' + pt(a, 6) + ' L' + pt(a, 13) + '" stroke="#39ff7a" stroke-width="3" stroke-linecap="round"/></svg>';
    return '<div class="row" style="align-items:center;justify-content:center;gap:10px"><div class="btn" id="fcVolDn" style="flex:0 0 44px">−</div>'
      + '<div style="text-align:center">' + knob + '<div style="font:700 10px Orbitron,monospace;letter-spacing:1px;color:#ead6ff">VOLUME ' + v + '/10</div></div>'
      + '<div class="btn" id="fcVolUp" style="flex:0 0 44px">+</div></div>'
      + (volNote ? '<div class="tm">' + esc(volNote) + '</div>' : '');
  }
  // why a board's status bar can't follow the song ('' = it can)
  function lightWhy(k, bs) {
    const b = bs[k].board; if (!b) return 'not connected';
    if (!glow(b)) return 'needs RF Glow';
    if (!isSlcm(b.lcmName)) return b.lcmName ? 'light module isn\'t an SLCM' : 'no SLCM light module found';
    const P = lightProfile(k ? extra[k].id : link.deviceId, !k);
    if (!P) return 'connect it as the main board once';
    if (!P.ledCfg) return k ? 'set its lights up in LEDS (as the main board) first' : 'set your lights up in LEDS first';
    return '';
  }
  function lightsRow(bs) {
    const on = [0, 1, 2].filter(k => bs[k].on);
    return '<div class="row"><div class="btn' + (lightsOn ? ' go' : '') + '" id="fcLights">' + (lightsOn ? '✦ LIGHTS: ON' : 'LIGHTS: OFF') + '</div></div>'
      + (lightsOn ? '<div class="tm">During PLAY ON BOARDS, status bars pulse with each board\'s part. '
        + on.map(k => { const w = lightWhy(k, bs); return 'BOARD ' + (k + 1) + ': ' + (w ? '<span style="color:#ffb020">' + w + '</span>' : '<span style="color:#39ff7a">ready</span>'); }).join(' · ')
        + '. Your own lights come back when the song ends.</div>' : '');
  }
  function timing() {
    const s = lastStats;
    if (!s || !s.per.length) return '';
    return '<div class="tm">Last play, phone timing: start skew ' + Math.round(s.startSkew) + ' ms · '
      + s.per.map(x => x.id + ' late ≤' + Math.round(x.maxLag) + ' ms, drift ' + (x.drift >= 0 ? '+' : '') + Math.round(x.drift) + ' ms').join(' · ')
      + '. Radio delay to each board isn\'t measured.</div>';
  }
  function draw(fromTick) {
    if (!wrap) return;
    const bs = boards(), sg = song(), bad = songProblems(sg);
    const rows = [0, 1, 2].map(k => {
      const pi = partOf(k), c = pi >= 0 ? COLORS[pi] : '#555';
      const x = extra[k];
      const right = k ? (x.id || x.state === 'connecting' ? '<span class="sm" data-rm>REMOVE</span>' : '<span class="sm" data-add style="color:#39ff7a;border-color:#39ff7a">ADD BOARD</span>') : '';
      return '<div class="bd" data-k="' + k + '"><span class="dot" style="background:' + c + ';box-shadow:0 0 8px ' + c + '"></span>'
        + '<div class="n">' + (bs[k].name ? esc(bs[k].name) : bs[k].label) + ' <span class="part" style="background:' + c + '">' + (pi >= 0 ? sg.parts[pi].name : 'SITS OUT') + '</span>'
        + '<small>' + status(k) + (bs[k].name && pi >= 0 && ready(k) ? ' · tap to find it' : '') + '</small></div>' + right + '</div>';
    }).join('');
    const cast = [0, 1, 2].filter(k => bs[k].on && partOf(k) >= 0);
    const can = !bad.length && cast.length && cast.every(ready);
    const missing = sg.parts.map((p, i) => i).filter(i => ![0, 1, 2].some(k => bs[k].on && partOf(k) === i)).map(i => sg.parts[i].name);
    const html = rows
      + '<div class="row"><div class="btn" id="fcSwap">⇅ ROTATE PARTS</div></div>'
      + '<div class="song"><div class="pick"><span class="ar" id="fcPrevSong">‹</span><div class="mid"><b>♪ ' + esc(sg.title) + '</b><small>' + esc(sg.by) + ' · ' + (len() / 1000).toFixed(1) + ' s · ' + sg.parts.length + ' parts · ' + (si + 1) + ' / ' + SONGS.length + '</small></div><span class="ar" id="fcNextSong">›</span></div>'
      + (bad.length ? '<div class="warn">Phone preview only: ' + esc(bad.join('; ')) + '. Notes are never cut to fit.</div>' : '')
      + (!bad.length && cast.length && missing.length ? '<div class="warn">No board for: ' + missing.join(', ') + ' (that part stays silent)</div>' : '')
      + songWarnings(sg).map(w => '<div class="warn">' + esc(w) + '</div>').join('')
      + (imported && imported.id === sg.id ? imported.lines.map(l => '<div class="tm">' + esc(l) + '</div>').join('') : '')
      + '<div class="bar"><i></i></div></div>'
      + '<div class="row"><div class="btn" id="fcImport">+ ADD MIDI FILE</div>' + (sg.user ? '<div class="btn" id="fcDelSong">DELETE SONG</div>' : '') + '</div>'
      + (heat ? '' : '<div class="row">' + (play
        ? '<div class="btn go" id="fcStop">■ STOP</div>'
        : '<div class="btn" id="fcPrev">PREVIEW ON PHONE</div><div class="btn go' + (can ? '' : ' off') + '" id="fcPlay">▶ PLAY ON BOARDS</div>') + '</div>')
      + (play ? '' : heatHtml())
      + volRow()
      + lightsRow(bs)
      + timing()
      + '<div class="note">Boards stopped (READY) with nobody on them only: a board that starts rolling, gets stepped on or drops its link stops the song on every board. Two notes of the same pitch in a row get a tiny re-start, so they sound as two. A board over ' + CHOIR_FET_MAX + ' °C (controller) or ' + CHOIR_MOTOR_MAX + ' °C (motor) stops singing. Keep this window open while it plays.</div>'
      + '<div class="row"><div class="btn" id="fcClose">CLOSE</div></div>';
    // rebuild only when something changed: the window refreshes every second for board status,
    // and a tap that landed during a rebuild was lost (ADD BOARD needed several taps)
    const body = wrap.querySelector('#fcBody');
    if (body.dataset.html === html) { heatLive(); return; }
    // the once-a-second status rebuild under a finger loses the tap (the button is replaced
    // before the click): it waits until the finger is up. Rebuilds from a tap happen at once.
    if (fromTick === true && Date.now() < touchUntil) { heatLive(); clearTimeout(redrawLater); redrawLater = setTimeout(() => draw(true), touchUntil - Date.now() + 20); return; }
    body.dataset.html = html;
    body.innerHTML = html;
    const $ = id => wrap.querySelector('#' + id);
    wrap.querySelectorAll('.bd').forEach(r => r.onclick = e => {
      const k = +r.dataset.k;
      if (e.target.dataset.add !== undefined) { addBoard(extra[k]); return; }
      if (e.target.dataset.rm !== undefined) { remove(extra[k]); return; }
      chirp(k);
    });
    $('fcSwap').onclick = () => { if (play) return; rot = (rot + 1) % 3; draw(); };
    const pickSong = d => { if (play) return; si = (si + d + SONGS.length) % SONGS.length; try { localStorage.setItem(SONG_KEY, song().id); } catch (e) {} lastStats = null; draw(); };
    $('fcPrevSong').onclick = () => pickSong(-1);
    $('fcNextSong').onclick = () => pickSong(1);
    if ($('fcStop')) $('fcStop').onclick = () => stopSong();
    if ($('fcPrev')) $('fcPrev').onclick = () => startSong(true);
    if ($('fcPlay')) $('fcPlay').onclick = () => { if (!can) { const k = cast.find(j => !ready(j)); toast(bad.length ? 'Phone preview only: ' + bad[0] : k !== undefined ? 'Board ' + (k + 1) + ': ' + unfit(k) : 'No board ready to sing'); return; } startSong(false); };
    $('fcImport').onclick = () => { if (play || heat) return; pickMidi(); };
    $('fcVolDn').onclick = () => setVol(volOf() - 1);
    $('fcVolUp').onclick = () => setVol(volOf() + 1);
    $('fcLights').onclick = () => { if (play) return; lightsOn = !lightsOn; try { localStorage.setItem(LIGHTS_KEY, lightsOn ? '1' : '0'); } catch (e) {} draw(); };
    if ($('fcHeat')) $('fcHeat').onclick = () => startHeat();
    if ($('fcHeatStop')) $('fcHeatStop').onclick = () => endHeat('stopped');
    if ($('fcHeatShare')) $('fcHeatShare').onclick = () => shareHeat();
    heatLive();
    if ($('fcDelSong')) $('fcDelSong').onclick = () => {
      if (play || !sg.user) return;
      if (!confirm('Delete ' + sg.title + ' from this phone?')) return;
      userSongs = userSongs.filter(x => x.id !== sg.id); saveUser(); refreshSongs();
      si = Math.min(si, SONGS.length - 1); imported = null; draw();
    };
    $('fcClose').onclick = close;
  }
  let imported = null;  // { id, lines }: what the last import changed
  // one file input that stays in the page (user, 2027-01-01: the picker only worked on the
  // 3rd try). A new input made per tap and never put in the page can be thrown away by iOS
  // before it reports the file, and an "accept" list can grey out .mid files in iOS Files
  // (it knows MIDI by its own type names), so any file can be picked and the file itself is
  // checked instead.
  let midiInput = null;
  function pickMidi() {
    if (!midiInput) {
      midiInput = document.createElement('input');
      midiInput.type = 'file';
      midiInput.id = 'fcMidiInput';
      midiInput.style.cssText = 'position:fixed;left:-1000px;top:0;width:1px;height:1px;opacity:0';
      midiInput.addEventListener('change', onMidiFile);
      document.body.appendChild(midiInput);
    }
    midiInput.value = '';  // the same file picked again still counts
    midiInput.click();
  }
  async function onMidiFile() {
    const inp = midiInput;
    {
      const f = inp.files && inp.files[0];
      if (!f) return;
      if (f.size > 512 * 1024) { toast('That file is too big (512 KB max)'); return; }
      try {
        const { song: sg, report } = midiToSong(new Uint8Array(await f.arrayBuffer()), f.name.replace(/\.(mid|midi)$/i, ''));
        const bad = songProblems(sg);
        if (bad.length) { toast('Can\'t use that file: ' + bad[0]); return; }
        if (userSongs.length >= USER_MAX) { toast('20 songs max: delete one first'); return; }
        userSongs.push(sg);
        if (!saveUser()) { userSongs.pop(); toast('Not enough room on the phone for that song'); return; }
        refreshSongs();
        si = SONGS.findIndex(x => x.id === sg.id);
        try { localStorage.setItem(SONG_KEY, sg.id); } catch (e) {}
        imported = { id: sg.id, lines: ['Added from ' + f.name + ':', ...reportLines(report), 'Try PREVIEW ON PHONE first.'] };
        lastStats = null; draw();
      } catch (e) { toast('Can\'t read that file: ' + (e && e.message || e)); }
      inp.value = '';
    }
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  async function addBoard(x) {
    let last = null;
    try { last = JSON.parse(localStorage.getItem(SAVED[x.k]) || 'null'); } catch (e) {}
    // the main board and the other CHOIR board aren't offered
    const dev = await searchBoard({ lastId: last && last.deviceId, toast, exclude: [link.deviceId, ...extra.filter(e => e && e !== x && e.id).map(e => e.id)].filter(Boolean) });
    if (dev) await connect(x, dev);
  }
  let tick = null;
  function open() {
    if (wrap) return;
    if (!document.getElementById('fpChoirCss')) {
      const st = document.createElement('style'); st.id = 'fpChoirCss'; st.textContent = css; document.head.appendChild(st);
    }
    wrap = document.createElement('div');
    wrap.id = 'fpChoir';
    wrap.addEventListener('pointerdown', fingerDown, true);
    wrap.addEventListener('touchstart', fingerDown, { capture: true, passive: true });
    ['pointerup', 'pointercancel', 'touchend', 'touchcancel'].forEach(ev => wrap.addEventListener(ev, fingerUp, true));
    wrap.innerHTML = '<div class="box"><h3>CHOIR</h3><div class="sub">One song, up to three boards. Each board sings its own part.</div><div id="fcBody"></div></div>';
    document.body.appendChild(wrap);
    draw();
    tick = setInterval(() => { if (!play) draw(true); }, 1000);  // board status (and the HEAT TEST readout)
  }
  function close() {
    stopSong();
    endHeat('window closed');
    clearInterval(tick);
    clearTimeout(redrawLater);
    if (wrap) wrap.remove();
    wrap = null;
  }

  // CHOIR pill: a second MIXER row (with LIVE ON BOARD), so the first row
  // keeps fitting a phone
  const notes = document.getElementById('mxNotes');
  if (notes) {
    const row2 = document.createElement('div');
    row2.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:8px;margin-top:6px';
    notes.parentElement.after(row2);
    const where = document.getElementById('mxWhere');
    if (where) row2.appendChild(where);
    const pill = document.createElement('div');
    pill.className = 'pill';
    pill.id = 'mxChoir';
    pill.textContent = '\u266B CHOIR';
    pill.onclick = open;
    row2.appendChild(pill);
  }
  return { open, close, get playing() { return !!play; } };
}
