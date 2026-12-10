// SPDX-License-Identifier: GPL-3.0-or-later
// Part of FloPilot (Refloat Glow), 2026. See CHANGELOG.md.
// CHOIR (MIXER tab): one song, two boards, each playing its own part through
// its motor. Board 1 is the board FloPilot is connected to; board 2 gets its
// own Bluetooth link here (ADD BOARD). The phone runs the song and sends each
// board RF Glow live tones (COMMAND_LIVE_TONE), refreshed every 100 ms. The
// package plays them only while that board is stopped, caps a note at 2 s
// and goes quiet 0.3 s after the last one, so a lost link ends in silence.
// Any board rolling stops the song. No preview needs a board: PREVIEW plays
// both parts on the phone.
import { BleClient } from '@capacitor-community/bluetooth-le';
import { Board } from './board.js';
import { Rf } from './vesc.js';
import { searchBoard, boardName } from './scan.js';
import { SONGS, HZ, partMs, noteAt } from './songs.js';

const NUS = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
const TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
const LIVE_TONE = 125;
const RF_GLOW = 'Refloat Glow';
const SAVED2 = 'fpChoirB2';
const LEAD_MS = 400;  // start this far ahead, so both boards get the first note together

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
#fpChoir .note { font-size: 11px; color: #7d68ab; text-align: center; margin-top: 8px; line-height: 1.4; }`;

const COLORS = ['#39ff7a', '#ff8a1f'];

export function initChoir(link, toast) {
  // ---- board 2: its own link ----
  const b2 = { id: null, name: '', board: null, poll: null, chunk: 20, writing: Promise.resolve(), state: 'none' };
  const send2 = bytes => {
    if (!b2.id) return;
    const id = b2.id;
    for (let i = 0; i < bytes.length; i += b2.chunk) {
      const part = bytes.slice(i, i + b2.chunk);
      b2.writing = b2.writing.then(() => BleClient.writeWithoutResponse(id, NUS, RX, new DataView(part.buffer, part.byteOffset, part.byteLength)))
        .catch(e => console.warn('choir write failed', e));
    }
  };
  const drop2 = () => {
    clearInterval(b2.poll);
    b2.poll = null; b2.board = null; b2.id = null;
    b2.state = 'none';
    draw();
  };
  async function connect2(dev) {
    if (link.deviceId === dev.deviceId) { toast('That board is already board 1'); return; }
    b2.state = 'connecting'; draw();
    try {
      await BleClient.connect(dev.deviceId, () => { if (b2.id === dev.deviceId) { stopSong(); drop2(); toast('Board 2 disconnected'); } }, { timeout: 8000 });
      b2.id = dev.deviceId;
      b2.name = boardName(dev.deviceId, dev.name);
      try { b2.chunk = Math.max(20, Math.min(244, (await BleClient.getMtu(dev.deviceId)) - 3)); } catch (e) { b2.chunk = 20; }
      b2.board = new Board({ send: send2 });
      await BleClient.startNotifications(dev.deviceId, NUS, TX, dv => {
        b2.board && b2.board.receive(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength));
      });
      b2.poll = setInterval(() => { if (b2.board) b2.board.tick(null); }, 100);
      b2.state = 'on';
      try { localStorage.setItem(SAVED2, JSON.stringify({ deviceId: dev.deviceId, name: b2.name })); } catch (e) {}
    } catch (e) {
      console.warn(e);
      b2.id = null; b2.state = 'none';
      toast('Board 2: could not connect (' + (e && e.message || e) + '). Is its own phone still connected?');
    }
    draw();
  }
  async function remove2() {
    stopSong();
    const id = b2.id;
    drop2();
    if (id) try { await BleClient.disconnect(id); } catch (e) {}
  }

  // ---- who plays what ----
  let swap = false;
  const boards = () => [
    { label: 'BOARD 1', board: link.live ? link.board : null, name: link.live ? (link.name || 'BOARD 1') : '' },
    { label: 'BOARD 2', board: b2.board && b2.board.live ? b2.board : null, name: b2.id ? b2.name : '' },
  ];
  const partOf = k => (k === 0) !== swap ? 0 : 1;  // board k -> part index
  const glow = b => !!(b && b.pkg && b.pkg.name === RF_GLOW);
  const rolling = b => !!(b && b.pkgState === Rf.sRunning);
  function status(k) {
    const x = boards()[k];
    if (k === 1 && b2.state === 'connecting') return 'CONNECTING…';
    if (!x.name) return k === 0 ? 'Connect a board first (CONNECT at the top)' : 'Not added yet';
    if (!x.board) return 'Waiting for the board…';
    if (!glow(x.board)) return 'Needs Refloat Glow to sing';
    if (rolling(x.board)) return 'Rolling: stop the board to sing';
    return 'Ready to sing';
  }
  const ready = k => { const x = boards()[k]; return !!x.board && glow(x.board) && !rolling(x.board); };

  // ---- the song ----
  const song = SONGS[0];
  const len = Math.max(...song.parts.map(p => partMs(p.notes)));
  let play = null;  // { t0, phone, sent: [{level, at}], timer, ac, osc }
  function tone(b, level) { if (b) b.app([LIVE_TONE, level]); }
  function startSong(phone) {
    stopSong();
    const singers = [0, 1].filter(ready);
    if (!phone && !singers.length) { toast('No board ready to sing'); return; }
    play = { t0: Date.now() + LEAD_MS, phone, singers, last: [{}, {}], timer: null, ac: null, osc: [] };
    if (phone) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        play.ac = new AC();
        play.osc = song.parts.map((p, i) => {
          const o = play.ac.createOscillator(), g = play.ac.createGain();
          o.type = i ? 'square' : 'sawtooth';
          g.gain.value = 0;
          o.connect(g); g.connect(play.ac.destination); o.start();
          return { o, g };
        });
      } catch (e) { toast('Phone sound not available'); }
    }
    play.timer = setInterval(stepSong, 20);
    draw();
  }
  function stepSong() {
    if (!play) return;
    const now = Date.now(), t = now - play.t0;
    if (t >= len + 200) { stopSong(); return; }
    if (t < 0) return;
    if (play.phone) {
      song.parts.forEach((p, i) => {
        const nt = noteAt(p.notes, t), v = play.osc[i];
        if (!v) return;
        if (nt.level) v.o.frequency.setValueAtTime(HZ[nt.level], play.ac.currentTime);
        v.g.gain.setTargetAtTime(nt.level ? (i ? 0.05 : 0.07) : 0, play.ac.currentTime, 0.008);
      });
    } else {
      const bs = boards();
      for (const k of play.singers) {
        const b = bs[k].board;
        if (!b || rolling(b)) { stopSong(); toast('A board is rolling: CHOIR stopped'); return; }
        const nt = noteAt(song.parts[partOf(k)].notes, t), last = play.last[k];
        const fresh = nt.start !== last.start || nt.level !== last.level;
        // a new note right away; the same one again every 100 ms (keepalive);
        // a rest: 0 a few times, then quiet
        if (nt.level) {
          if (fresh || now - last.at >= 100) { tone(b, nt.level); play.last[k] = { start: nt.start, level: nt.level, at: now, zero: 0 }; }
        } else if (fresh || (last.zero < 3 && now - last.at >= 60)) {
          tone(b, 0);
          play.last[k] = { start: nt.start, level: 0, at: now, zero: fresh ? 1 : last.zero + 1 };
        }
      }
    }
    const bar = document.querySelector('#fpChoir .bar i');
    if (bar) bar.style.width = Math.min(100, 100 * t / len) + '%';
  }
  function stopSong() {
    if (!play) return;
    clearInterval(play.timer);
    const p = play;
    play = null;
    if (p.ac) try { p.ac.close(); } catch (e) {}
    if (!p.phone) {
      const bs = boards();
      // silence, sent a few times
      for (let i = 0; i < 3; i++) setTimeout(() => p.singers.forEach(k => tone(bs[k].board, 0)), i * 60);
    }
    draw();
  }
  function chirp(k) {
    const b = boards()[k].board;
    if (!ready(k)) { toast(status(k)); return; }
    [7, 0, 10, 0].forEach((lv, i) => setTimeout(() => tone(b, lv), i * 140));
  }

  // ---- window ----
  let wrap = null;
  function draw() {
    if (!wrap) return;
    const bs = boards();
    const rows = [0, 1].map(k => {
      const pi = partOf(k), c = COLORS[pi];
      const right = k === 1 ? (b2.id || b2.state === 'connecting' ? '<span class="sm" data-rm>REMOVE</span>' : '<span class="sm" data-add style="color:#39ff7a;border-color:#39ff7a">ADD BOARD</span>') : '';
      return '<div class="bd" data-k="' + k + '"><span class="dot" style="background:' + c + ';box-shadow:0 0 8px ' + c + '"></span>'
        + '<div class="n">' + (bs[k].name ? esc(bs[k].name) : bs[k].label) + ' <span class="part" style="background:' + c + '">' + song.parts[pi].name + '</span>'
        + '<small>' + status(k) + (ready(k) ? ' · tap to find it' : '') + '</small></div>' + right + '</div>';
    }).join('');
    const can = [0, 1].some(ready);
    wrap.querySelector('#fcBody').innerHTML = rows
      + '<div class="row"><div class="btn" id="fcSwap">⇅ SWAP PARTS</div></div>'
      + '<div class="song"><b>♪ ' + song.title + '</b><small>' + song.by + ' · ' + Math.round(len / 1000) + ' s · two parts</small><div class="bar"><i></i></div></div>'
      + '<div class="row">' + (play
        ? '<div class="btn go" id="fcStop">■ STOP</div>'
        : '<div class="btn" id="fcPrev">PREVIEW ON PHONE</div><div class="btn go' + (can ? '' : ' off') + '" id="fcPlay">▶ PLAY ON BOARDS</div>') + '</div>'
      + '<div class="note">Boards stopped (READY) only: a board that starts rolling stops the song. Keep this window open while it plays.</div>'
      + '<div class="row"><div class="btn" id="fcClose">CLOSE</div></div>';
    const $ = id => wrap.querySelector('#' + id);
    wrap.querySelectorAll('.bd').forEach(r => r.onclick = e => {
      if (e.target.dataset.add !== undefined) { addBoard(); return; }
      if (e.target.dataset.rm !== undefined) { remove2(); return; }
      chirp(+r.dataset.k);
    });
    $('fcSwap').onclick = () => { if (play) return; swap = !swap; draw(); };
    if ($('fcStop')) $('fcStop').onclick = stopSong;
    if ($('fcPrev')) $('fcPrev').onclick = () => startSong(true);
    if ($('fcPlay')) $('fcPlay').onclick = () => startSong(false);
    $('fcClose').onclick = close;
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  async function addBoard() {
    let last = null;
    try { last = JSON.parse(localStorage.getItem(SAVED2) || 'null'); } catch (e) {}
    const dev = await searchBoard({ lastId: last && last.deviceId, toast });
    if (dev) await connect2(dev);
  }
  let tick = null;
  function open() {
    if (wrap) return;
    if (!document.getElementById('fpChoirCss')) {
      const st = document.createElement('style'); st.id = 'fpChoirCss'; st.textContent = css; document.head.appendChild(st);
    }
    wrap = document.createElement('div');
    wrap.id = 'fpChoir';
    wrap.innerHTML = '<div class="box"><h3>CHOIR</h3><div class="sub">One song, two boards. Each board sings its own part.</div><div id="fcBody"></div></div>';
    document.body.appendChild(wrap);
    draw();
    tick = setInterval(() => { if (!play) draw(); }, 1000);  // board status
  }
  function close() {
    stopSong();
    clearInterval(tick);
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
