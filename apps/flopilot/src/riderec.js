// SPDX-License-Identifier: GPL-3.0-or-later
// RIDE RECORDER (user, 2027-01-01: "a test ride mode that records all data into a shareable
// file ... better yet ride recording which can do both: the ride on a map while also logging
// all the data"). A ● REC button on the Home Screen (with a board connected):
//  - records the board's data 5 times a second (speed, duty, currents, voltage, pitch, roll,
//    balance pitch, temperatures, ERPM, board state, footpads) and the phone's GPS position;
//  - watches the ride like a test log: notes events (engaged / disengaged, footpad changes
//    while riding, duty over 80 %, pitch past 12 degrees while riding, warm controller or
//    motor, link lost / back);
//  - keeps each ride on the phone (saved every 30 s while recording, so a crash loses little);
//  - MY RIDES: a map of the route (colored by speed) with the stats and events, and SHARE:
//    CSV (every sample, with GPS columns) and GPX (the route, for map apps / Strava).
// Read only: it never sends anything to the board. GPS runs while FloPilot is open; the
// phone may stop GPS when the app is in the background (board data keeps recording on iPhone).
import { registerPlugin, Capacitor } from '@capacitor/core';
import { shareFile } from './sharefile.js';

export const SAMPLE_MS = 200;
const SAVE_MS = 30000;
export const COLS = ['t_ms', 'speed_mph', 'duty_pct', 'motor_A', 'batt_A', 'batt_V', 'pitch', 'roll', 'balance_pitch', 'fet_C', 'motor_C', 'erpm', 'state', 'footpads', 'lat', 'lon', 'gps_alt_m', 'gps_mph', 'gps_acc_m'];
const MPS_MPH = 2.2369363;
const fin = x => (Number.isFinite(x) ? x : null);
const r1 = x => (x === null ? null : Math.round(x * 10) / 10), r2 = x => (x === null ? null : Math.round(x * 100) / 100);

// one sample from a board (as board.js keeps it)
export function readSample(b) {
  const v = (b && b.vals) || {}, rt = (b && b.rt) || {};
  const pick = (a, c) => (fin(a) !== null ? a : fin(c));
  return {
    speed: r1(fin(v.speedMs) !== null ? Math.abs(v.speedMs) * MPS_MPH : null),
    duty: r1(fin(v.duty) !== null ? Math.abs(v.duty) * (Math.abs(v.duty) <= 1.5 ? 100 : 1) : null),
    motorA: r1(pick(rt['motor.current'], v.currentMotor)), battA: r1(pick(rt['motor.batt_current'], v.currentIn)),
    volts: r1(pick(rt['motor.batt_voltage'], v.vIn)), pitch: r1(fin(rt['imu.pitch'])), roll: r1(fin(rt['imu.roll'])),
    bal: r1(fin(rt['imu.balance_pitch'])), fet: r1(pick(rt['motor.mosfet_temp'], v.tempMos)), mot: r1(pick(rt['motor.motor_temp'], v.tempMotor)),
    erpm: fin(rt['motor.erpm']) !== null ? Math.round(rt['motor.erpm']) : fin(v.rpm) !== null ? Math.round(v.rpm) : null,
    state: Number.isInteger(b && b.pkgState) ? b.pkgState : null, fp: Number.isInteger(b && b.fpState) ? b.fpState : null,
  };
}

export function haversine(a, b) {
  const R = 6371000, rad = x => x * Math.PI / 180;
  const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// the recording itself (pure: time and readings come in)
export function makeRecording(meta, t0) {
  const ride = { id: 'ride-' + t0, start: t0, end: t0, meta, rows: [], events: [], gpsN: 0, distM: 0, topMph: 0, maxDuty: 0 };
  let fix = null, lastFix = null, last = null, dutyAt = -1e9, pitchAt = -1e9, warmAt = -1e9, lostAt = null;
  const ev = (t, text) => ride.events.push([t, text]);
  return {
    ride,
    gps(p) {  // { lat, lon, alt, mps, acc }
      if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) return;
      if (p.acc !== undefined && p.acc > 50) return;  // too rough to draw
      fix = p;
    },
    sample(s, now, linked = true) {
      const t = now - t0;
      ride.end = now;
      if (!linked) { if (lostAt === null) { lostAt = t; ev(t, 'Board link lost'); } return; }
      if (lostAt !== null) { ev(t, 'Board link back (' + ((t - lostAt) / 1000).toFixed(1) + ' s)'); lostAt = null; }
      const f = fix; fix = null;
      if (f) {
        if (lastFix) { const d = haversine([lastFix.lat, lastFix.lon], [f.lat, f.lon]); if (d < 200) ride.distM += d; }
        lastFix = f; ride.gpsN++;
      }
      ride.rows.push([t, s.speed, s.duty, s.motorA, s.battA, s.volts, s.pitch, s.roll, s.bal, s.fet, s.mot, s.erpm, s.state, s.fp,
        f ? Math.round(f.lat * 1e6) / 1e6 : null, f ? Math.round(f.lon * 1e6) / 1e6 : null, f && Number.isFinite(f.alt) ? Math.round(f.alt) : null,
        f && Number.isFinite(f.mps) ? r1(f.mps * MPS_MPH) : null, f && Number.isFinite(f.acc) ? Math.round(f.acc) : null]);
      if (s.speed !== null && s.speed > ride.topMph) ride.topMph = s.speed;
      if (s.duty !== null && s.duty > ride.maxDuty) ride.maxDuty = s.duty;
      // test-ride watchdog: what happened, when
      const running = s.state === 3;
      if (last) {
        if (running && last.state !== 3) ev(t, 'Engaged');
        if (!running && last.state === 3) ev(t, 'Disengaged at ' + (s.speed ?? 0).toFixed(1) + ' mph');
        if (running && last.state === 3 && s.fp !== last.fp && s.fp !== null && last.fp !== null) ev(t, 'Footpads: ' + ['none', 'left', 'right', 'both'][s.fp & 3]);
      }
      if (running && s.duty !== null && s.duty >= 80 && t - dutyAt > 2000) { dutyAt = t; ev(t, 'Duty ' + Math.round(s.duty) + ' %'); }
      if (running && s.pitch !== null && Math.abs(s.pitch) >= 12 && t - pitchAt > 2000) { pitchAt = t; ev(t, (s.pitch > 0 ? 'Nose up ' : 'Nose down ') + Math.abs(s.pitch).toFixed(1) + '°'); }
      if (((s.fet ?? 0) >= 70 || (s.mot ?? 0) >= 80) && t - warmAt > 30000) { warmAt = t; ev(t, 'Warm: controller ' + (s.fet ?? '–') + ' °C, motor ' + (s.mot ?? '–') + ' °C'); }
      last = s;
    },
  };
}

// no GPS: distance from the board's speed
export function stats(ride) {
  let dist = ride.distM;
  if (!ride.gpsN) { for (let i = 1; i < ride.rows.length; i++) { const v = ride.rows[i][1]; if (v) dist += v / MPS_MPH * (ride.rows[i][0] - ride.rows[i - 1][0]) / 1000; } }
  return { mi: dist / 1609.344, min: (ride.end - ride.start) / 60000, top: ride.topMph, duty: ride.maxDuty, events: ride.events.length, gps: ride.gpsN };
}

export function toCSV(ride) {
  const m = ride.meta || {}, st = stats(ride);
  const head = ['# FloPilot ride recording', '# start,' + new Date(ride.start).toISOString(), '# board,' + JSON.stringify(m.board || ''),
    '# package,' + JSON.stringify(m.pkg || ''), '# app,' + JSON.stringify(m.app || ''), '# miles,' + st.mi.toFixed(2) + ',minutes,' + st.min.toFixed(1) + ',top_mph,' + st.top + ',max_duty,' + st.duty,
    '# events', ...ride.events.map(e => '# ' + (e[0] / 1000).toFixed(1) + ' s,' + JSON.stringify(e[1])), COLS.join(',')];
  return head.join('\n') + '\n' + ride.rows.map(r => r.map(x => (x === null ? '' : x)).join(',')).join('\n') + '\n';
}

export function toGPX(ride) {
  const pts = ride.rows.filter(r => r[14] !== null);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="FloPilot" xmlns="http://www.topografix.com/GPX/1/1">\n'
    + '<trk><name>' + esc((ride.meta && ride.meta.board) || 'Ride') + ' ' + new Date(ride.start).toISOString().slice(0, 16).replace('T', ' ') + '</name><type>onewheel</type><trkseg>\n'
    + pts.map(r => '<trkpt lat="' + r[14] + '" lon="' + r[15] + '">' + (r[16] !== null ? '<ele>' + r[16] + '</ele>' : '') + '<time>' + new Date(ride.start + r[0]).toISOString() + '</time></trkpt>').join('\n')
    + '\n</trkseg></trk>\n</gpx>\n';
}

// ---- storage: IndexedDB (rides are too big for localStorage) ----
function idb() {
  return new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error('no storage'));
    const q = indexedDB.open('flopilot-rides', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('rides', { keyPath: 'id' });
    q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
  });
}
async function tx(mode, fn) {
  const db = await idb();
  return new Promise((res, rej) => { const t = db.transaction('rides', mode), s = t.objectStore('rides'); const r = fn(s); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); });
}
export const saveRide = ride => tx('readwrite', s => s.put(ride));
export const deleteRide = id => tx('readwrite', s => s.delete(id));
export const getRide = id => tx('readonly', s => s.get(id));
export async function listRides() {
  const all = await tx('readonly', s => s.getAll());
  return (all || []).sort((a, b) => b.start - a.start);
}

// ---- GPS ----
const Geo = registerPlugin('Geolocation');
async function gpsStart(onFix) {
  const native = Capacitor.getPlatform && Capacitor.getPlatform() !== 'web';
  const conv = p => p && p.coords && onFix({ lat: p.coords.latitude, lon: p.coords.longitude, alt: p.coords.altitude, mps: p.coords.speed, acc: p.coords.accuracy });
  if (native) {
    try {
      const perm = await Geo.requestPermissions().catch(() => null);
      if (perm && perm.location === 'denied') return { stop() {}, ok: false };
      const id = await Geo.watchPosition({ enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }, (p, err) => { if (!err) conv(p); });
      return { stop() { Geo.clearWatch({ id }).catch(() => {}); }, ok: true };
    } catch (e) { console.warn('GPS', e); return { stop() {}, ok: false }; }
  }
  if (!navigator.geolocation) return { stop() {}, ok: false };
  const id = navigator.geolocation.watchPosition(conv, () => {}, { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 });
  return { stop() { navigator.geolocation.clearWatch(id); }, ok: true };
}

// ---- UI ----
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CSS = `
#rrBtn { position: fixed; top: calc(env(safe-area-inset-top, 0px) + 116px); left: 12px; z-index: 61; font: 700 10px Orbitron, monospace;
  letter-spacing: 1px; padding: 5px 10px; border-radius: 999px; border: 1.5px solid #ff3c6e; color: #ff8aa8; background: rgba(10,6,20,.85); display: none; }
body.rmLive #rrBtn, #rrBtn.on { display: block; }
#rrBtn.on { color: #fff; background: #ff3c6e; box-shadow: 0 0 12px rgba(255,60,110,.7); animation: rrBlink 1.2s steps(2) infinite; }
@keyframes rrBlink { 50% { box-shadow: 0 0 2px rgba(255,60,110,.3); } }
body.rmModal #rrBtn, body.rmTour #rrBtn { display: none !important; }
#rrWin { position: fixed; inset: 0; z-index: 9400; background: rgba(6,2,14,.88); display: flex; align-items: center; justify-content: center; padding: 14px; }
#rrWin .box { width: min(94vw, 440px); max-height: 88vh; overflow: auto; border: 2px solid #b14cff; border-radius: 14px; background: #0b0718;
  box-shadow: 0 0 24px rgba(177,76,255,.55); padding: 14px; color: #ead6ff; font: 13px/1.45 -apple-system, system-ui, sans-serif; }
#rrWin h3 { margin: 0 0 8px; text-align: center; font: 700 15px Orbitron, monospace; letter-spacing: 2px; color: #39ff7a; text-shadow: 0 0 8px rgba(57,255,122,.7); }
#rrWin .b { display: inline-block; cursor: pointer; font: 700 10px Orbitron, monospace; letter-spacing: 1px; padding: 7px 12px; border-radius: 999px; border: 1.5px solid #b14cff; color: #ead6ff; margin: 3px; }
#rrWin .b.go { border-color: #39ff7a; color: #39ff7a; } #rrWin .b.red { border-color: #ff3c6e; color: #ff8aa8; }
#rrWin .ride { border: 1px solid #3d2266; border-radius: 10px; padding: 8px; margin: 6px 0; }
#rrWin .dim { color: #9a86c8; font-size: 11px; }
#rrWin .map { position: relative; width: 100%; aspect-ratio: 1; overflow: hidden; border-radius: 10px; background: #120624; margin: 8px 0; }
#rrWin .map img { position: absolute; width: 256px; height: 256px; image-rendering: auto; filter: invert(1) hue-rotate(180deg) brightness(.75) saturate(.6); }
#rrWin .map svg { position: absolute; inset: 0; width: 100%; height: 100%; }
#rrWin .attr { position: absolute; right: 4px; bottom: 2px; font-size: 9px; color: #ccc; background: rgba(0,0,0,.5); padding: 0 4px; border-radius: 4px; }`;

// the route over map tiles (OpenStreetMap), colored by speed
export function mapHtml(ride, px = 400) {
  const pts = ride.rows.filter(r => r[14] !== null).map(r => [r[14], r[15], r[1] || 0]);
  if (pts.length < 2) return '<div class="dim" style="text-align:center;margin:10px 0">No GPS track in this ride (GPS off, no permission, or no fix).</div>';
  const lat = pts.map(p => p[0]), lon = pts.map(p => p[1]);
  const X = (lo, z) => (lo + 180) / 360 * 256 * 2 ** z;
  const Y = (la, z) => { const s = Math.sin(la * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * 2 ** z; };
  let z = 18;
  while (z > 3 && (X(Math.max(...lon), z) - X(Math.min(...lon), z) > px * 0.8 || Y(Math.min(...lat), z) - Y(Math.max(...lat), z) > px * 0.8)) z--;
  const cx = (X(Math.max(...lon), z) + X(Math.min(...lon), z)) / 2, cy = (Y(Math.min(...lat), z) + Y(Math.max(...lat), z)) / 2;
  const ox = cx - px / 2, oy = cy - px / 2;
  let tiles = '';
  for (let tx = Math.floor(ox / 256); tx <= Math.floor((ox + px) / 256); tx++)
    for (let ty = Math.floor(oy / 256); ty <= Math.floor((oy + px) / 256); ty++)
      tiles += '<img alt="" loading="lazy" referrerpolicy="no-referrer" src="https://tile.openstreetmap.org/' + z + '/' + tx + '/' + ty + '.png" style="left:' + (tx * 256 - ox) / px * 100 + '%;top:' + (ty * 256 - oy) / px * 100 + '%;width:' + 256 / px * 100 + '%;height:' + 256 / px * 100 + '%" onerror="this.remove()">';
  const top = Math.max(1, ...pts.map(p => p[2]));
  const col = v => { const t = Math.min(1, v / top); return 'hsl(' + Math.round(190 - t * 190) + ',100%,55%)'; };
  let segs = '';
  for (let i = 1; i < pts.length; i++)
    segs += '<line x1="' + (X(pts[i - 1][1], z) - ox).toFixed(1) + '" y1="' + (Y(pts[i - 1][0], z) - oy).toFixed(1) + '" x2="' + (X(pts[i][1], z) - ox).toFixed(1) + '" y2="' + (Y(pts[i][0], z) - oy).toFixed(1) + '" stroke="' + col(pts[i][2]) + '" stroke-width="4" stroke-linecap="round"/>';
  const s = pts[0], e = pts[pts.length - 1];
  return '<div class="map">' + tiles + '<svg viewBox="0 0 ' + px + ' ' + px + '">' + segs
    + '<circle cx="' + (X(s[1], z) - ox).toFixed(1) + '" cy="' + (Y(s[0], z) - oy).toFixed(1) + '" r="6" fill="#39ff7a" stroke="#000"/>'
    + '<circle cx="' + (X(e[1], z) - ox).toFixed(1) + '" cy="' + (Y(e[0], z) - oy).toFixed(1) + '" r="6" fill="#ff3c6e" stroke="#000"/></svg>'
    + '<div class="attr">© OpenStreetMap contributors</div></div>'
    + '<div class="dim" style="text-align:center">Line color: slow (cyan) → fast (red) · green dot = start, red = end</div>';
}

// a small drawing of the route for the ride list (no map tiles)
export function routeThumb(ride, w = 64, h = 48) {
  const pts = ride.rows.filter(r => r[14] !== null).map(r => [r[15] * Math.cos(r[14] * Math.PI / 180), r[14]]);
  if (pts.length < 2) return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><path d="M8 ' + h / 2 + 'h' + (w - 16) + '" stroke="#3d2266" stroke-width="2" stroke-dasharray="3 4"/></svg>';
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), sp = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0) || 1e-9;
  const k = Math.min(w, h) - 8, ox = (w - k * (Math.max(...xs) - x0) / sp) / 2, oy = (h + k * (Math.max(...ys) - y0) / sp) / 2;
  const step = Math.max(1, Math.floor(pts.length / 120));
  const d = pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map((p, i) => (i ? 'L' : 'M') + (ox + (p[0] - x0) / sp * k).toFixed(1) + ' ' + (oy - (p[1] - y0) / sp * k).toFixed(1)).join(' ');
  return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><path d="' + d + '" fill="none" stroke="#00f0ff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>';
}

export function initRideRec(link, toast) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const btn = document.createElement('div'); btn.id = 'rrBtn'; btn.textContent = '● REC'; document.body.appendChild(btn);
  let rec = null;  // { r, timer, gps, saveAt, wake }

  async function start() {
    const b = link.board;
    if (!b || !link.live) { toast('Connect a board first'); return; }
    const t0 = Date.now();
    const r = makeRecording({ board: link.name || '', pkg: b.pkg ? b.pkg.name + ' ' + b.pkg.version : '', app: ((document.getElementById('ver') || {}).textContent || 'FloPilot').trim() }, t0);
    rec = { r, saveAt: t0, gps: null, wake: null };
    rec.timer = setInterval(() => {
      const bb = link.board;
      rec.r.sample(readSample(bb), Date.now(), !!(bb && link.live));
      if (Date.now() - rec.saveAt > SAVE_MS) { rec.saveAt = Date.now(); saveRide(rec.r.ride).catch(() => {}); }
      paint();
    }, SAMPLE_MS);
    gpsStart(p => rec && rec.r.gps(p)).then(g => { if (!rec) { g.stop(); return; } rec.gps = g; if (!g.ok) toast('Recording without GPS (no permission): no map for this ride'); });
    try { if (navigator.wakeLock) rec.wake = await navigator.wakeLock.request('screen'); } catch (e) {}
    toast('Recording: tap ● to stop');
    paint();
  }
  async function stop() {
    if (!rec) return;
    const x = rec; rec = null;
    clearInterval(x.timer); if (x.gps) x.gps.stop(); try { x.wake && x.wake.release(); } catch (e) {}
    const s = stats(x.r.ride);
    if (x.r.ride.rows.length < 5) { deleteRide(x.r.ride.id).catch(() => {}); toast('Too short to keep'); paint(); return; }
    try { await saveRide(x.r.ride); toast('Saved: ' + s.mi.toFixed(2) + ' mi, ' + s.min.toFixed(1) + ' min · MY RIDES'); }
    catch (e) { toast('Could not save the ride: ' + (e && e.message || e)); }
    paint();
  }
  function paint() {
    btn.classList.toggle('on', !!rec);
    if (rec) { const t = Math.floor((Date.now() - rec.r.ride.start) / 1000); btn.textContent = '● ' + Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }
    else btn.textContent = '● REC';
  }
  btn.onclick = () => { if (rec) { if (confirm('Stop recording and save this ride?')) stop(); } else menu(); };

  function win(html) {
    let w = document.getElementById('rrWin');
    if (!w) { w = document.createElement('div'); w.id = 'rrWin'; document.body.appendChild(w); w.onclick = e => { if (e.target === w) w.remove(); }; }
    w.innerHTML = '<div class="box">' + html + '</div>';
    return w;
  }
  async function menu() {
    const w = win('<h3>MY RIDES</h3><div id="rrTot" class="dim" style="text-align:center">Loading…</div>'
      + '<div style="text-align:center;margin:8px 0"><span class="b red" id="rrGo">● START RECORDING</span></div>'
      + '<div class="dim" style="margin-bottom:6px">Records your ride on a map (phone GPS) and all the board\'s data, 5 times a second, with a log of what happened. Keep FloPilot open while you ride.</div>'
      + '<div id="rrList"></div><div style="text-align:center;margin-top:10px"><span class="b" id="rrX">CLOSE</span></div>');
    w.querySelector('#rrGo').onclick = () => { w.remove(); start(); };
    w.querySelector('#rrX').onclick = () => w.remove();
    let rides = [];
    try { rides = await listRides(); } catch (e) {}
    const l = w.querySelector('#rrList'); if (!l) return;
    const all = rides.map(stats);
    const tot = w.querySelector('#rrTot');
    tot.outerHTML = '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:2px 0 4px">'
      + [['RIDES', rides.length], ['MILES', all.reduce((a, x) => a + x.mi, 0).toFixed(1)], ['HOURS', (all.reduce((a, x) => a + x.min, 0) / 60).toFixed(1)]]
        .map(([k, v]) => '<div style="border:1px solid #3d2266;border-radius:10px;padding:6px 8px"><div class="dim">' + k + '</div><div style="font:700 17px Orbitron,monospace;color:#39ff7a">' + v + '</div></div>').join('') + '</div>';
    if (!rides.length) { l.innerHTML = '<div class="dim" style="text-align:center;margin:10px 0">No rides yet: tap ● START RECORDING before your next ride.</div>'; return; }
    let month = '', h = '';
    rides.forEach((rd, i) => {
      const m = new Date(rd.start).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }).toUpperCase();
      if (m !== month) { month = m; h += '<div class="dim" style="margin:10px 2px 4px;font:700 10px Orbitron,monospace;letter-spacing:1px">' + m + '</div>'; }
      const st = all[i], d = new Date(rd.start);
      h += '<div class="ride" data-view="' + rd.id + '" style="display:flex;gap:8px;align-items:center;cursor:pointer"><div style="flex:1;min-width:0">'
        + '<b style="color:#ead6ff">' + d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' · ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) + '</b>'
        + '<div class="dim">' + esc((rd.meta && rd.meta.board) || 'Board') + ' · ' + st.mi.toFixed(1) + ' mi · top ' + st.top + ' mph</div>'
        + '<div class="dim" style="color:' + (st.events ? '#ffb020' : '#9a86c8') + '">' + (st.events ? st.events + ' event' + (st.events > 1 ? 's' : '') : 'nothing notable') + '</div></div>'
        + routeThumb(rd) + '</div>';
    });
    l.innerHTML = h;
    l.querySelectorAll('[data-view]').forEach(e => e.onclick = () => view(e.dataset.view));
  }
  async function view(id) {
    const rd = await getRide(id).catch(() => null);
    if (!rd) return;
    const s = stats(rd);
    const w = win('<h3>' + esc((rd.meta && rd.meta.board) || 'RIDE') + '</h3><div class="dim" style="text-align:center">' + new Date(rd.start).toLocaleString() + '</div>'
      + mapHtml(rd)
      + '<div>' + s.mi.toFixed(2) + ' mi · ' + s.min.toFixed(1) + ' min · top ' + s.top + ' mph · max duty ' + Math.round(s.duty) + ' % · ' + rd.rows.length + ' samples' + (s.gps ? ' · ' + s.gps + ' GPS points' : '') + '</div>'
      + '<p style="margin:8px 0 2px"><b style="color:#ffb020;font-family:Orbitron,monospace;font-size:11px">LOG</b></p>'
      + (rd.events.length ? '<div style="font-size:12px">' + rd.events.map(e => '<div>' + Math.floor(e[0] / 60000) + ':' + String(Math.floor(e[0] / 1000) % 60).padStart(2, '0') + ' · ' + esc(e[1]) + '</div>').join('') + '</div>' : '<div class="dim">Nothing notable.</div>')
      + '<div style="text-align:center;margin-top:10px"><span class="b go" id="rrSh">SHARE</span><span class="b red" id="rrDel">DELETE</span><span class="b" id="rrBack">‹ MY RIDES</span></div>');
    w.querySelector('#rrSh').onclick = () => share(id);
    w.querySelector('#rrDel').onclick = async () => { if (!confirm('Delete this ride?')) return; await deleteRide(id).catch(() => {}); menu(); };
    w.querySelector('#rrBack').onclick = () => menu();
  }
  async function share(id) {
    const rd = await getRide(id).catch(() => null);
    if (!rd) return;
    const base = 'flopilot-ride-' + new Date(rd.start).toISOString().slice(0, 16).replace(/[:T]/g, '-');
    const r = await shareFile(base + '.csv', toCSV(rd), 'text/csv');
    if (r === 'failed') { toast('Sharing not available here'); return; }
    if (rd.gpsN && r !== 'cancelled' && confirm('Also share the route as GPX (for map apps / Strava)?')) await shareFile(base + '.gpx', toGPX(rd), 'application/gpx+xml');
  }
  window.RF_RIDE_REC = { start, stop, open: menu, get recording() { return !!rec; } };
}
