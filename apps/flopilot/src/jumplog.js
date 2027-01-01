// SPDX-License-Identifier: GPL-3.0-or-later
// JUMP LOG (needs Refloat Glow rf263+). The controller keeps the last 4 s at
// 50 Hz and, after each jump MAX AIR counts, holds that jump (jump_log.c,
// command 133). The app downloads it in chunks, tells the board it has it,
// and keeps the last 30 jumps per board: takeoff / landing angle, wheel speed
// change, the landing current spike, a chart and a CSV to share.
// First step toward landing behavior: it only reads. Nothing is ever written
// to the board except the download requests.
import { Reader } from './vesc.js';
import { rfNumber } from './compat.js';

const LS = 'fpJumps', KEEP = 30;
export const JL = { F_PADS: 3, F_SLIP: 4, F_AIR: 8, F_RUN: 16 };

// one reply (the bytes after 101, 133)
export function parseJump(bytes) {
  const r = new Reader(bytes, 0);
  const h = { ver: r.u8(), held: r.u8(), seq: r.u16(), airMs: r.u16(), hz: r.u8(), count: r.u16(), off: r.u16(), n: r.u8(), land: r.u16(), s: [] };
  for (let i = 0; i < h.n && r.has(10); i++) {
    h.s.push([r.i16() / 10, r.i16() / 10, r.i16() * 4, r.i16() / 10, r.u8() / 50, r.u8()]);  // pitch, setpoint, ERPM, A, g, flags
  }
  return h;
}

const clampI = (i, s) => Math.max(0, Math.min(s.length - 1, i));
const mean = (s, f, i0, i1) => { let a = 0, n = 0; for (let i = clampI(i0, s); i <= clampI(i1, s); i++) { a += s[i][f]; n++; } return n ? a / n : 0; };

// the numbers that matter for landings. j = { airMs, hz, land, s }
export function summarize(j) {
  const s = j.s, hz = j.hz || 50, land = clampI(j.land, s);
  // the airborne run just before the landing (MAX AIR's flag); else from the air time
  let a0 = -1, a1 = -1;
  for (let i = land; i >= 0; i--) {
    if (s[i][5] & JL.F_AIR) { if (a1 < 0) a1 = i; a0 = i; } else if (a1 >= 0) break;
  }
  if (a0 < 0) { a1 = land - 1; a0 = Math.max(0, land - Math.round(j.airMs / 1000 * hz)); }
  const pre = Math.max(1, Math.round(hz * 0.1));  // 0.1 s before takeoff
  const takeoff = mean(s, 0, a0 - pre, a0 - 1), landing = s[land][0];
  let lo = Infinity, hi = -Infinity;
  for (let i = clampI(a0, s); i <= clampI(a1, s); i++) { lo = Math.min(lo, s[i][0]); hi = Math.max(hi, s[i][0]); }
  const erpmT = mean(s, 2, a0 - pre, a0 - 1), erpmL = mean(s, 2, land, land + 1);
  const wheelPct = Math.abs(erpmT) > 200 ? Math.round((erpmL - erpmT) / Math.abs(erpmT) * 100) : 0;
  let peakA = 0;
  for (let i = clampI(land - 2, s); i <= clampI(land + Math.round(hz * 0.3), s); i++) if (Math.abs(s[i][3]) > Math.abs(peakA)) peakA = s[i][3];
  let swing = 0;  // how far the nose moved in the 0.5 s after touchdown
  for (let i = land; i <= clampI(land + Math.round(hz * 0.5), s); i++) swing = Math.max(swing, Math.abs(s[i][0] - landing));
  return { air: j.airMs / 1000, takeoff, landing, lo, hi, wheelPct, peakA, swing, a0, a1, land };
}

export function toCsv(j) {
  const hz = j.hz || 50;
  let out = 't_s,pitch_deg,setpoint_deg,erpm,current_a,g,footpads,wheelslip,airborne,balancing\n';
  j.s.forEach((x, i) => {
    out += [((i - j.land) / hz).toFixed(2), x[0], x[1], x[2], x[3], x[4].toFixed(2), x[5] & JL.F_PADS, x[5] & JL.F_SLIP ? 1 : 0, x[5] & JL.F_AIR ? 1 : 0, x[5] & JL.F_RUN ? 1 : 0].join(',') + '\n';
  });
  return out;
}

const fmtA = v => (v > 0 ? '+' : '') + v.toFixed(1) + '°';

// ---------- the app ----------
let link, toast, page = null, status = 'wait', openAt = -1;
const boardKey = () => link.deviceId || link.name || 'board';
function load() { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } }
function save(o) { try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) {} }
const mine = () => load()[boardKey()] || [];
function keep(j) {
  const o = load(), k = boardKey(), a = o[k] || [];
  a.unshift(j); o[k] = a.slice(0, KEEP); save(o);
}

function share(name, text) {
  try {
    const f = new File([text], name, { type: 'text/csv' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: name }).catch(() => {}); return; }
  } catch (e) {}
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast('CSV copied'), () => toast('Sharing not available here'));
  else toast('Sharing not available here');
}

function chart(c, j, sm) {
  const g = c.getContext('2d'), W = c.width, H = c.height, s = j.s, n = s.length;
  g.clearRect(0, 0, W, H);
  const x = i => 6 + (W - 12) * i / Math.max(1, n - 1);
  // airborne: shaded
  g.fillStyle = 'rgba(0,240,255,.10)';
  g.fillRect(x(sm.a0), 0, x(sm.a1) - x(sm.a0), H);
  g.strokeStyle = 'rgba(201,166,255,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(6, H / 2); g.lineTo(W - 6, H / 2); g.stroke();  // level
  const line = (f, sc, col, dash) => {
    g.strokeStyle = col; g.lineWidth = 2; g.setLineDash(dash || []); g.beginPath();
    s.forEach((v, i) => { const y = H / 2 - f(v) * sc; i ? g.lineTo(x(i), y) : g.moveTo(x(i), y); }); g.stroke(); g.setLineDash([]);
  };
  const pmax = Math.max(10, ...s.map(v => Math.abs(v[0])), ...s.map(v => Math.abs(v[1])));
  const amax = Math.max(20, ...s.map(v => Math.abs(v[3])));
  const e0 = Math.max(500, Math.abs(s[clampI(sm.a0 - 1, s)][2]));
  line(v => v[3], (H / 2 - 4) / amax, '#ffb02e');  // current
  line(v => (v[2] - e0) / e0 * 100, (H / 2 - 4) / 100, '#00f0ff');  // wheel speed vs takeoff (%)
  line(v => v[1], (H / 2 - 4) / pmax, '#b14cff', [5, 4]);  // setpoint
  line(v => v[0], (H / 2 - 4) / pmax, '#39ff7a');  // pitch
  g.strokeStyle = '#ff2bd6'; g.lineWidth = 2; g.beginPath(); g.moveTo(x(sm.land), 0); g.lineTo(x(sm.land), H); g.stroke();  // landing
}

function draw() {
  if (!page) return;
  const list = mine();
  const st = status === 'old' ? 'This board doesn\'t record jumps: it needs Refloat Glow rf263 or newer.'
    : status === 'nomem' ? 'The controller has no memory free for the log (riding is not affected).'
      : status === 'ok' ? 'Recording: every jump MAX AIR counts lands here.' : 'Connect a board with Refloat Glow rf263+.';
  let h = '<div class="card"><b>JUMP LOG</b><div class="hint" style="margin-top:4px">' + st + '</div>'
    + '<div class="hint" style="margin-top:4px">Takeoff / landing = nose angle (+ up). Wheel = speed change from takeoff to touchdown. Peak = motor current at touchdown.</div></div>';
  if (!list.length) h += '<div class="hint" style="text-align:center;margin:14px 0">No jumps yet.</div>';
  list.forEach((j, i) => {
    const sm = summarize(j), t = new Date(j.at);
    h += '<div class="card jl" data-i="' + i + '" style="cursor:pointer"><div style="display:flex;justify-content:space-between"><b style="color:#39ff7a">' + sm.air.toFixed(2) + ' s</b><span class="hint">'
      + t.toLocaleDateString() + ' ' + t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '</span></div>'
      + '<div class="hint" style="margin-top:3px">takeoff ' + fmtA(sm.takeoff) + ' · landing ' + fmtA(sm.landing) + ' · wheel ' + (sm.wheelPct > 0 ? '+' : '') + sm.wheelPct + '% · peak ' + Math.round(sm.peakA) + ' A</div>'
      + (openAt === i ? '<canvas class="jlC" width="600" height="260" style="width:100%;margin-top:8px;border:1px solid #b14cff55;border-radius:8px"></canvas>'
        + '<div class="hint" style="margin-top:4px"><span style="color:#39ff7a">pitch</span> · <span style="color:#b14cff">aim</span> · <span style="color:#00f0ff">wheel %</span> · <span style="color:#ffb02e">amps</span> · <span style="color:#ff2bd6">touchdown</span> · shaded = air. In the air: ' + fmtA(sm.lo) + ' to ' + fmtA(sm.hi) + '; nose moved ' + sm.swing.toFixed(1) + '° after touchdown.</div>'
        + '<div class="pills" style="margin-top:8px"><div class="pill jlS">SHARE CSV</div><div class="pill jlD">DELETE</div></div>' : '') + '</div>';
  });
  if (list.length) h += '<div class="pills" style="justify-content:center;margin:8px 0"><div class="pill" id="jlAll">SHARE ALL</div><div class="pill" id="jlClr">CLEAR</div></div>';
  page.innerHTML = h;
  page.querySelectorAll('.jl').forEach(e => {
    const i = +e.dataset.i;
    e.onclick = ev => { if (ev.target.closest('.pill')) return; openAt = openAt === i ? -1 : i; draw(); };
    const c = e.querySelector('.jlC'); if (c) chart(c, list[i], summarize(list[i]));
    const sh = e.querySelector('.jlS'); if (sh) sh.onclick = () => share('jump-' + new Date(list[i].at).toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.csv', toCsv(list[i]));
    const del = e.querySelector('.jlD'); if (del) del.onclick = () => { const o = load(); (o[boardKey()] || []).splice(i, 1); save(o); openAt = -1; draw(); };
  });
  const all = page.querySelector('#jlAll');
  if (all) all.onclick = () => share('jumps.csv', list.map((j, i) => '# jump ' + (i + 1) + ' ' + new Date(j.at).toISOString() + ' air ' + j.airMs + ' ms\n' + toCsv(j)).join('\n'));
  const clr = page.querySelector('#jlClr');
  if (clr) clr.onclick = () => { if (!confirm('Delete every logged jump for this board?')) return; const o = load(); delete o[boardKey()]; save(o); openAt = -1; draw(); };
}

function addTab() {
  const box = document.getElementById('modalBox');
  const tabs = box && box.querySelector('.tabs');
  if (!tabs || !box.querySelector('[data-pg="2"]') || box.querySelector('[data-tab="jl"]')) return;
  const t = document.createElement('div');
  t.className = 'pill'; t.dataset.tab = 'jl'; t.textContent = 'JUMPS';
  tabs.appendChild(t);
  const pg = document.createElement('div');
  pg.dataset.pg = 'jl';
  pg.style.cssText = 'display:none;max-height:52vh;overflow:auto';
  box.querySelector('[data-pg="2"]').after(pg);
  t.onclick = () => {
    box.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === t));
    box.querySelectorAll('[data-pg]').forEach(g => (g.style.display = g === pg ? '' : 'none'));
    page = pg; openAt = -1; draw();
  };
  box.querySelectorAll('[data-tab]').forEach(x => x !== t && x.addEventListener('click', () => { pg.style.display = 'none'; t.classList.remove('on'); page = null; }));
}

export function initJumpLog(l, toastFn) {
  link = l; toast = toastFn;
  const btn = document.getElementById('btnSettings');
  if (btn) btn.addEventListener('click', () => setTimeout(addTab, 0));
  let board = null, unanswered = 0, dl = null, done = new Set();
  const ask = (b, bytes) => { try { b.app([133, ...bytes]); } catch (e) {} };
  const chunk = b => { dl.askedAt = Date.now(); ask(b, [dl.seq >> 8, dl.seq & 255, dl.off >> 8, dl.off & 255]); };
  const onReply = (b, h) => {
    if (b !== link.board) return;
    unanswered = 0;
    status = h.held === 0xFF ? 'nomem' : 'ok';
    if (dl) {
      if (h.seq !== dl.seq || h.held !== 1) { dl = null; return; }  // let go / a new jump: drop it
      if (h.off !== dl.off || !h.n) return;
      dl.s.push(...h.s); dl.off += h.n; dl.tries = 0;
      if (dl.off < dl.count) { chunk(b); return; }
      ask(b, [dl.seq >> 8, dl.seq & 255, 0xFF, 0xFF]);  // the app has it: the board records again
      done.add(dl.seq);
      keep({ at: Date.now(), airMs: dl.airMs, hz: dl.hz, land: dl.land, s: dl.s });
      toast('Jump logged: ' + (dl.airMs / 1000).toFixed(2) + ' s (Settings › JUMPS)');
      dl = null; draw();
      return;
    }
    if (h.held === 1 && h.count > 0 && !done.has(h.seq)) {
      dl = { seq: h.seq, count: h.count, land: h.land, airMs: h.airMs, hz: h.hz || 50, s: [], off: 0, tries: 0 };
      chunk(b);
    }
  };
  setInterval(() => {
    const b = link.board;
    // only packages that have the jump log (RF Glow 1.2.3 rf263+, 1.3 rf36+): asking an older one
    // made Refloat print "Unknown command received: 133" on the board's console, which broke the
    // horn's start-up check (it reads the same console)
    const n = b && b.pkg ? rfNumber(b.pkg.version) : null;
    const has = n !== null && n >= (b.line === '1.3' ? 36 : 263);
    const ok = !!(b && link.live && !link.installing && b.comms === 'ready' && b.pkg && b.pkg.name === 'Refloat Glow' && has);
    if (b && b.pkg && b.pkg.name === 'Refloat Glow' && !has && status !== 'old') { status = 'old'; if (page) draw(); }
    if (b !== board) { board = b; unanswered = 0; dl = null; done = new Set(); status = 'wait'; if (b) b.onJump = h => onReply(b, h); }
    if (!ok) { if (page) draw(); return; }
    if (dl) {  // a chunk that got no answer: ask again, give up after 3 tries
      if (Date.now() - dl.askedAt > 1500) { if (++dl.tries > 3) dl = null; else chunk(b); }
      return;
    }
    if (status !== 'ok' && status !== 'nomem' && unanswered >= 4) { status = 'old'; if (page) draw(); return; }  // older package: stop asking
    unanswered++;
    ask(b, []);
    if (page) draw();
  }, 1000);
}
