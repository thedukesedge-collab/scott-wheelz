// SPDX-License-Identifier: GPL-3.0-or-later
// Settings per board (as RF Glow rf204's boardProfile in ui.qml.in): the
// light module, horn / boot melody, battery gauge and peak values the app
// keeps for each board (by its Bluetooth device id), so changing them on one
// board doesn't follow you to the next one.
// - A board seen before: its own values come back.
// - The first board ever: keeps what the app had.
// - A new board (when others are known): the app doesn't push the last
//   board's lights (ledCfg off until the LEDS tab is used) or horn tones
//   (window.RF_HORN_HOLD until changed); peaks start at 0. The battery pick
//   comes from the board itself (control.js).
// Other modules wait until window.RF_PROFILE_ID is the connected board.

const KEY = 'fpBoardProfiles';
const MAX = 20;
export const PROFILE_KEY = k =>
  /^(led|slcm|snz|bat|peak)/.test(k) || k === 'stSnz' ||
  ['hAdv', 'hBeep', 'hBeepHz', 'hBootCustom', 'hBuzz', 'hBuzzHz', 'hMelody', 'bootVol', 'rec', 'melLen',
    'rail', 'tire', 'flip'].includes(k);  // + BOARD STYLE (rail, tire, mirrored view)

export function initProfiles(link) {
  const P = () => (window.__simP ? window.__simP() : null);
  const render = () => { try { window.__simRender && window.__simRender(); } catch (e) {} };
  const all = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
  const keep = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} };
  let cur = null, lastSaved = '';
  window.RF_PROFILE_ID = null;
  window.RF_HORN_HOLD = false;

  function snapshot(p) {
    const o = {};
    for (const k of Object.keys(p)) if (PROFILE_KEY(k) && k !== 'ledPending') o[k] = p[k];
    return o;
  }
  function store(id, p) {
    const s = snapshot(p), js = JSON.stringify(s);
    if (id === cur && js === lastSaved) return;
    const o = all();
    o[id] = { t: Date.now(), v: s };
    const ids = Object.keys(o).sort((a, b) => o[b].t - o[a].t);
    for (const x of ids.slice(MAX)) delete o[x];
    keep(o);
    if (id === cur) lastSaved = js;
  }
  function load(id, p) {
    const o = all();
    if (o[id] && o[id].v) {
      Object.assign(p, o[id].v);
      window.RF_HORN_HOLD = false;
    } else if (Object.keys(o).length) {
      p.ledCfg = false; p.ledPending = false;
      p.peakSpeed = 0; p.peakDuty = 0;
      window.RF_HORN_HOLD = true;
    } else {
      window.RF_HORN_HOLD = false;  // first board: what the app had is its own
    }
  }

  setInterval(() => {
    const p = P();
    if (!p) return;
    const id = link.live ? link.deviceId : null;
    if (id && id !== cur) {
      if (cur) store(cur, p);
      load(id, p);
      cur = id; lastSaved = '';
      store(id, p);
      window.RF_PROFILE_ID = id;
      render();
    } else if (cur && id === cur) {
      store(cur, p);
    } else if (!id && cur) {
      // link gone: its values are saved (above, every 300 ms). Forget which
      // board this is, so what happens without it (DEMO rides, the
      // simulator) is never saved into its profile; reconnecting loads it
      // again. (Fixes a DEMO top speed / max duty showing up on the board.)
      cur = null; lastSaved = '';
      window.RF_PROFILE_ID = null;
    }
  }, 300);
}
