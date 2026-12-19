// SPDX-License-Identifier: GPL-3.0-or-later
// Settings › SETUP › CONTROLLER (roadmap phase 1, "backups + health"): what
// the motor controller is (firmware, hardware, id, package, VESC Express) and
// its fault log in plain words. The log comes from the firmware's own
// terminal command "faults" (what VESC Tool's Terminal page shows); it lists
// faults since the controller was last powered on. Read only.
import { Comm } from './vesc.js';
import { checkCompat, showCompat } from './compat.js';

// mc_fault_code names (VESC firmware datatypes.h) in plain words
export const FAULTS = {
  OVER_VOLTAGE: 'Battery voltage went too high (often hard braking on a full battery)',
  UNDER_VOLTAGE: 'Battery voltage dropped too low (empty battery or big current draw)',
  DRV: 'The motor driver chip reported a fault',
  ABS_OVER_CURRENT: 'Motor current spiked past the hard limit',
  OVER_TEMP_FET: 'Controller got too hot',
  OVER_TEMP_MOTOR: 'Motor got too hot',
  GATE_DRIVER_OVER_VOLTAGE: 'Gate driver voltage too high (controller hardware)',
  GATE_DRIVER_UNDER_VOLTAGE: 'Gate driver voltage too low (controller hardware or very low battery)',
  MCU_UNDER_VOLTAGE: 'Controller logic voltage too low',
  BOOTING_FROM_WATCHDOG_RESET: 'Controller restarted after its software froze (watchdog)',
  ENCODER_SPI: 'Motor position sensor (SPI encoder) error',
  ENCODER_SINCOS_BELOW_MIN_AMPLITUDE: 'Motor position sensor signal too weak',
  ENCODER_SINCOS_ABOVE_MAX_AMPLITUDE: 'Motor position sensor signal too strong',
  FLASH_CORRUPTION: 'Controller memory check failed (reflash the firmware)',
  FLASH_CORRUPTION_APP_CFG: 'Saved app settings were corrupted (defaults loaded)',
  FLASH_CORRUPTION_MC_CFG: 'Saved motor settings were corrupted (defaults loaded)',
  HIGH_OFFSET_CURRENT_SENSOR_1: 'Current sensor 1 reads off at rest (hardware or a motor wire)',
  HIGH_OFFSET_CURRENT_SENSOR_2: 'Current sensor 2 reads off at rest (hardware or a motor wire)',
  HIGH_OFFSET_CURRENT_SENSOR_3: 'Current sensor 3 reads off at rest (hardware or a motor wire)',
  UNBALANCED_CURRENTS: 'Motor phase currents don\'t add up (motor wire, connector or sensor)',
  BRK: 'Hardware fault input triggered',
  RESOLVER_LOT: 'Resolver lost tracking',
  RESOLVER_DOS: 'Resolver signal degraded',
  RESOLVER_LOS: 'Resolver signal lost',
  ENCODER_NO_MAGNET: 'Motor position sensor sees no magnet',
  ENCODER_MAGNET_TOO_STRONG: 'Motor position sensor magnet too strong',
  PHASE_FILTER: 'Phase voltage filter fault',
  ENCODER_FAULT: 'Motor position sensor fault',
  LV_OUTPUT_FAULT: 'Low-voltage output (accessory power) fault',
};
export const faultWords = name => {
  const k = String(name || '').trim().replace(/^FAULT_CODE_/, '');
  return FAULTS[k] || (k ? k.replace(/_/g, ' ').toLowerCase() : 'unknown');
};

// The "faults" output: "No faults registered since startup", or blocks of
// "Fault            : FAULT_CODE_..." followed by "Current : ...", "Voltage : ..." lines.
export function parseFaults(text) {
  if (/No faults registered/i.test(text)) return { none: true, list: [] };
  const list = [];
  let cur = null;
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z][A-Za-z ]*?)\s*:\s*(.+?)\s*$/);
    if (!m) continue;
    const key = m[1].toLowerCase(), val = m[2];
    if (key === 'fault') { cur = { code: val.replace(/^FAULT_CODE_/, ''), words: faultWords(val) }; list.push(cur); continue; }
    if (!cur) continue;
    const num = parseFloat(val);
    if (key === 'current') cur.current = num;
    else if (key === 'voltage') cur.voltage = num;
    else if (key === 'duty') cur.duty = num;
    else if (key === 'rpm') cur.rpm = num;
    else if (key === 'temperature') cur.temp = num;
  }
  return { none: false, list };
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function initController(link, toast) {
  let last = null;  // last fault check { at, res }
  function ask(b) {
    return new Promise(done => {
      let text = '', t = 0;
      const finish = () => { b.onPrint = null; done(text); };
      b.onPrint = s => { text += s + '\n'; clearTimeout(t); t = setTimeout(finish, 700); };  // the log comes as several lines
      t = setTimeout(finish, 2500);
      b.send([Comm.terminalCmd, ...Array.from('faults', c => c.charCodeAt(0))]);
    });
  }
  function card(box) {
    const b = link.board, fw = b && b.fw;
    if (!fw) { box.innerHTML = '<b>CONTROLLER</b><p>Connect your board to see it.</p>'; return; }
    const row = (l, v) => '<div class="row"><div class="l">' + l + '</div><div style="text-align:right">' + esc(v) + '</div></div>';
    const snd = window.RF_SOUND, miss = checkCompat(b, snd ? snd.unavailable : '', snd ? snd.msg : '');
    let h = '<b>CONTROLLER</b>'
      + row('Firmware', fw.major + '.' + String(fw.minor).padStart(2, '0') + (fw.test ? ' (test build)' : ''))
      + row('Hardware', fw.hw || '?')
      + (b.pkg ? row('Package', b.pkg.name + ' ' + (b.pkg.version || '')) : row('Package', 'none found'))
      + row('Link', b.express ? 'VESC Express → CAN' + (fw.canId !== null && fw.canId !== undefined ? ' id ' + fw.canId : '') : 'direct')
      + (fw.uuid ? row('Controller ID', fw.uuid.match(/.{1,4}/g).join(' ')) : '')
      + '<div class="row" id="ctFeat"' + (miss.length ? ' style="cursor:pointer"' : '') + '><div class="l">Features</div><div style="text-align:right;color:'
      + (miss.length ? '#ff2b6e">' + miss.length + ' need an update ›' : '#39ff7a">All available') + '</div></div>'
      + '<div style="text-align:center;margin-top:8px"><span class="nb" id="ctFaults">CHECK FAULTS</span></div>';
    if (last) {
      const r = last.res;
      h += '<p style="opacity:.75;margin:8px 0 4px">Since the controller was turned on (checked ' + esc(new Date(last.at).toLocaleTimeString()) + '):</p>';
      if (r === null) h += '<p>No answer from the controller.</p>';
      else if (r.none) h += '<p style="color:#39ff7a">No faults.</p>';
      else h += r.list.map(f => '<div class="row"><div class="l" style="color:#ff2b6e">' + esc(f.words)
        + '<small>' + esc([f.code, Number.isFinite(f.current) ? f.current.toFixed(1) + ' A' : '', Number.isFinite(f.voltage) ? f.voltage.toFixed(1) + ' V' : '',
          Number.isFinite(f.duty) ? Math.round(f.duty * 100) + '% duty' : '', Number.isFinite(f.temp) ? f.temp.toFixed(0) + '°C' : ''].filter(Boolean).join(' · ')) + '</small></div></div>').join('')
        + (r.list.length ? '' : '<p>The controller answered, but no faults could be read from it.</p>');
    }
    box.innerHTML = h;
    if (miss.length) box.querySelector('#ctFeat').onclick = () => showCompat(miss);
    box.querySelector('#ctFaults').onclick = () => {
      const bb = link.board;
      if (!bb || !link.live) return toast('Connect your board first');
      toast('Asking the controller…');
      ask(bb).then(text => { last = { at: Date.now(), res: text.trim() ? parseFaults(text) : null }; card(box); });
    };
  }
  const btn = document.getElementById('btnSettings');
  if (btn) btn.addEventListener('click', () => setTimeout(() => {
    if (!link.live) return;
    const bk = document.querySelector('#modalBox [data-t="Backed up (simulated)"]');
    const anchor = bk && bk.closest('.card');
    if (!anchor || anchor.parentNode.querySelector('#ctCard')) return;
    const box = document.createElement('div');
    box.className = 'card'; box.id = 'ctCard';
    anchor.before(box);
    card(box);
  }, 20));
}
