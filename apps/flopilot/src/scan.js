// SPDX-License-Identifier: GPL-3.0-or-later
// SEARCH FOR BOARD window (Neon Future). Scans like VESC Tool: Bluetooth LE
// devices advertising the VESC Express UART service (6e400001-...); SHOW ALL
// lists every named device, for boards whose advertising leaves the service out.
import { BleClient } from '@capacitor-community/bluetooth-le';
import { initBle } from './bleinit.js';

const NAMES = 'fpNames';  // your own names for boards, by device id
const SCAN_MS = 10000;

const css = `
#fpScan { position: fixed; inset: 0; z-index: 80; background: rgba(4,2,10,.78); display: flex; align-items: center; justify-content: center; }
#fpScan .box { width: min(92vw, 400px); max-height: 78vh; display: flex; flex-direction: column; background: #0b0718;
  border: 2px solid #b14cff; border-radius: 14px; box-shadow: 0 0 22px rgba(177,76,255,.55); padding: 14px; color: #ead6ff;
  font-family: -apple-system, system-ui, sans-serif; }
#fpScan h3 { margin: 0 0 4px; font: 700 15px Orbitron, monospace; letter-spacing: 2px; color: #39ff7a; text-shadow: 0 0 8px rgba(57,255,122,.7); text-align: center; }
#fpScan .sub { text-align: center; font: 700 10px Orbitron, monospace; letter-spacing: 1px; color: #b98cff; margin-bottom: 10px; min-height: 14px; }
#fpScan .list { overflow: auto; flex: 1; min-height: 120px; }
#fpScan .dev { display: flex; align-items: center; gap: 10px; padding: 11px 12px; margin: 7px 0; border: 1.5px solid #7a3fc0;
  border-radius: 10px; background: rgba(177,76,255,.08); }
#fpScan .dev:active { background: rgba(57,255,122,.18); border-color: #39ff7a; }
#fpScan .dev .n { flex: 1; font: 700 13px Orbitron, monospace; color: #39ff7a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#fpScan .dev small { display: block; font: 600 9px -apple-system, system-ui, sans-serif; color: #b98cff; letter-spacing: .5px; margin-top: 2px; }
#fpScan .dev .tag { font: 700 8px Orbitron, monospace; color: #0b0718; background: #39ff7a; border-radius: 6px; padding: 2px 5px; margin-left: 6px; }
#fpScan .bars { display: flex; align-items: flex-end; gap: 2px; height: 16px; }
#fpScan .bars i { width: 4px; background: #3a2566; border-radius: 1px; }
#fpScan .bars i.on { background: #39ff7a; box-shadow: 0 0 5px #39ff7a; }
#fpScan .ren { font: 700 9px Orbitron, monospace; color: #b98cff; border: 1px solid #7a3fc0; border-radius: 999px; padding: 4px 8px; }
#fpScan .empty { text-align: center; color: #7d68ab; font-size: 12px; padding: 26px 8px; line-height: 1.5; }
#fpScan .row { display: flex; gap: 8px; margin-top: 10px; }
#fpScan .btn { flex: 1; text-align: center; padding: 10px 6px; border-radius: 999px; font: 700 11px Orbitron, monospace; letter-spacing: 1px;
  border: 2px solid #b14cff; color: #ead6ff; }
#fpScan .btn.go { border-color: #39ff7a; color: #39ff7a; box-shadow: 0 0 10px rgba(57,255,122,.35); }
#fpScan .btn.on { background: rgba(57,255,122,.15); }
#fpScan .radar { width: 10px; height: 10px; border-radius: 50%; background: #39ff7a; display: inline-block; margin-right: 6px;
  box-shadow: 0 0 0 0 rgba(57,255,122,.7); animation: fpPing 1.2s infinite; vertical-align: middle; }
@keyframes fpPing { to { box-shadow: 0 0 0 12px rgba(57,255,122,0); } }`;

function names() { try { return JSON.parse(localStorage.getItem(NAMES) || '{}'); } catch (e) { return {}; } }
export function boardName(id, fallback) { return names()[id] || fallback || 'VESC BOARD'; }
// what the dashboard shows: your name for the connected board, else the
// dashboard name (unless it's the simulator's default 'Growler'), else Bluetooth's
export function shownName(live, own, dashName, linkName) {
  if (!live) return dashName;
  if (own) return own;
  return !dashName || dashName === 'Growler' ? linkName || dashName : dashName;
}
export function ownName(id) { return (id && names()[id]) || ''; }
// your name for a board ('' = back to its Bluetooth name)
export function setBoardName(id, name) {
  const o = names();
  if (name) o[id] = name; else delete o[id];
  try { localStorage.setItem(NAMES, JSON.stringify(o)); } catch (e) {}
}

function bars(rssi) {
  if (rssi === null) rssi = -50;  // connected: full bars
  const n = rssi >= -60 ? 4 : rssi >= -70 ? 3 : rssi >= -80 ? 2 : rssi >= -90 ? 1 : 0;
  return '<div class="bars">' + [6, 9, 12, 16].map((h, i) => '<i class="' + (i < n ? 'on' : '') + '" style="height:' + h + 'px"></i>').join('') + '</div>';
}

// resolves { deviceId, name } or null (closed)
// exclude: device ids not to offer (the main board when adding a CHOIR board, boards already in it)
export function searchBoard({ lastId, toast, exclude = [] }) {
  return new Promise(resolve => {
    if (!document.getElementById('fpScanCss')) {
      const st = document.createElement('style'); st.id = 'fpScanCss'; st.textContent = css; document.head.appendChild(st);
    }
    const wrap = document.createElement('div');
    wrap.id = 'fpScan';
    wrap.innerHTML = '<div class="box"><h3>SEARCH FOR BOARD</h3><div class="sub" id="fsSub"></div><div class="list" id="fsList"></div>'
      + '<div class="row"><div class="btn" id="fsAll">SHOW ALL</div><div class="btn go" id="fsAgain">SCAN AGAIN</div></div>'
      + '<div class="row"><div class="btn" id="fsClose">CLOSE</div></div></div>';
    document.body.appendChild(wrap);
    const $ = id => wrap.querySelector('#' + id);
    const found = new Map();  // id -> { name, rssi, nus, seen }
    let order = 0, shownSig = '';
    let all = false, scanning = false, timer = null, done = false;

    // The list is rebuilt only when boards appear / go or a name changes, and keeps its order
    // (last used first, then as found): rebuilding it on every signal update (and re-sorting by
    // signal) swallowed taps and moved rows under the finger. Signal bars update in place.
    const draw = () => {
      const list = [...found.entries()].filter(([id, d]) => !exclude.includes(id) && (all ? d.name || d.nus : d.nus))
        .sort((a, b) => (b[0] === lastId) - (a[0] === lastId) || a[1].seen - b[1].seen);
      $('fsSub').innerHTML = scanning ? '<span class="radar"></span>SCANNING…' : (list.length ? 'TAP YOUR BOARD' : 'SCAN FINISHED');
      $('fsAll').classList.toggle('on', all);
      if (!list.length) {
        $('fsList').innerHTML = '<div class="empty">' + (scanning ? 'Looking for VESC boards…' :
          'No board found.<br>Power the board on, keep the phone close, and make sure VESC Tool isn\'t connected to it.') + '</div>';
        return;
      }
      const nm = names();
      const sig = list.map(([id, d]) => id + '|' + (nm[id] || d.name) + '|' + d.nus).join(',');
      if (sig === shownSig && $('fsList').querySelector('[data-id]')) {
        // same boards: only the signal numbers and bars change, in place
        list.forEach(([id, d]) => {
          const row = $('fsList').querySelector('[data-id="' + id + '"]');
          if (!row) return;
          const sm = row.querySelector('small'); if (sm) sm.textContent = (nm[id] && d.name ? d.name + ' · ' : '') + (d.nus ? 'VESC BOARD' : 'OTHER DEVICE') + (d.rssi === null ? ' · ALREADY CONNECTED TO THIS PHONE' : ' · ' + d.rssi + ' dBm');
          const b0 = row.firstElementChild; if (b0 && b0.outerHTML !== bars(d.rssi)) { const t = document.createElement('div'); t.innerHTML = bars(d.rssi); if (t.firstElementChild) b0.replaceWith(t.firstElementChild); }
        });
        return;
      }
      shownSig = sig;
      $('fsList').innerHTML = list.map(([id, d]) => '<div class="dev" data-id="' + id + '">' + bars(d.rssi)
        + '<div class="n">' + escape(nm[id] || d.name || 'VESC BOARD') + (id === lastId ? '<span class="tag">LAST USED</span>' : '')
        + '<small>' + escape(nm[id] && d.name ? d.name + ' · ' : '') + (d.nus ? 'VESC BOARD' : 'OTHER DEVICE') + (d.rssi === null ? ' · ALREADY CONNECTED TO THIS PHONE' : ' · ' + d.rssi + ' dBm') + '</small></div>'
        + '<span class="ren" data-ren="' + id + '">RENAME</span></div>').join('');
      wrap.querySelectorAll('[data-id]').forEach(x => x.onclick = e => {
        if (e.target.dataset.ren) return;
        const id = x.dataset.id;
        finish({ deviceId: id, name: names()[id] || found.get(id).name || 'VESC BOARD' });
      });
      wrap.querySelectorAll('[data-ren]').forEach(x => x.onclick = () => {
        const id = x.dataset.ren, nm2 = names();
        const v = prompt('Board name', nm2[id] || found.get(id).name || '');
        if (v === null) return;
        if (v.trim()) nm2[id] = v.trim().slice(0, 24); else delete nm2[id];
        try { localStorage.setItem(NAMES, JSON.stringify(nm2)); } catch (e2) {}
        shownSig = ''; draw();
      });
    };
    const escape = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    const stop = async () => {
      clearTimeout(timer);
      if (scanning) { scanning = false; try { await BleClient.stopLEScan(); } catch (e) {} }
    };
    const scan = async () => {
      await stop();
      try {
        await initBle();
        scanning = true; draw();
        // boards this phone is already connected to don't advertise, so a scan can't see them
        // (user, 2027-01-01: the second board didn't show up): list them too
        try {
          const con = await BleClient.getConnectedDevices(['6e400001-b5a3-f393-e0a9-e50e24dcca9e']);
          (con || []).forEach(d => { const old = found.get(d.deviceId);
            found.set(d.deviceId, { name: d.name || (old && old.name) || '', rssi: old ? old.rssi : null, nus: true, linked: true, seen: old ? old.seen : ++order }); });
          drawSoon();
        } catch (e) {}
        // no service filter, so SHOW ALL works; VESC boards are picked out by their UART service (VESC Express
        // and plain BLE UART modules like Floatwheel's both use it, so the list says VESC BOARD)
        await BleClient.requestLEScan({ allowDuplicates: true }, r => {
          const id = r.device.deviceId;
          const nus = (r.uuids || []).some(u => u.toLowerCase().startsWith('6e400001'));
          const old = found.get(id);
          found.set(id, { name: r.localName || r.device.name || (old && old.name) || '', rssi: r.rssi ?? -99, nus: nus || !!(old && old.nus), linked: !!(old && old.linked), seen: old ? old.seen : ++order });
          drawSoon();
        });
        timer = setTimeout(() => { stop().then(draw); }, SCAN_MS);
      } catch (e) {
        scanning = false; draw();
        toast('Bluetooth: ' + (e && e.message || e));
      }
    };
    let pending = false;
    const drawSoon = () => { if (!pending) { pending = true; setTimeout(() => { pending = false; if (!done) draw(); }, 250); } };
    const finish = async v => { if (done) return; done = true; await stop(); wrap.remove(); resolve(v); };

    $('fsAll').onclick = () => { all = !all; shownSig = ''; draw(); };
    $('fsAgain').onclick = () => { found.clear(); shownSig = ''; scan(); };
    $('fsClose').onclick = () => finish(null);
    wrap.onclick = e => { if (e.target === wrap) finish(null); };
    draw();
    scan();
  });
}
