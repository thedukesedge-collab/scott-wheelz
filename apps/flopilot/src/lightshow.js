// SPDX-License-Identifier: GPL-3.0-or-later
// CHOIR › LIGHTS (user, 2027-01-01, "option 1": app only, no firmware change): while a song
// plays, each singing board's SLCM status bar follows its part - a pulse in the part's color
// (LEAD green, HARMONY purple, LOW cyan), shifted by the note's pitch, restarting on new notes.
//
// How, with what boards already understand: the app sends the board's own light settings
// (RF Glow COMMAND_LCM_VP_SETTINGS, the same packet the LEDS tab sends) with only the idle
// status bar changed: animation PULSE OUT, the color, and the idle row's own colors off so the
// color is used. The board is parked (READY) during a song, so the idle row is what shows.
//
// Saving: RF Glow saves light settings 2 s after the last change and the SLCM 3 s after it,
// and both only write what differs from what's stored. So the show changes something at
// least every 1.2 s while it runs, and at the end puts the rider's own settings back: then
// nothing new is ever written. (If the link drops mid-song, the last look may be saved once;
// the app's normal light sync puts the rider's settings back on the next connect.)
//
// Only boards whose light settings the app knows (RF Glow + an SLCM, LEDS tab used: the main
// board, or another board that was once the main one) - others keep their own lights.
import { Rf } from './vesc.js';
import { vpSettings, isSlcm } from './lights.js';

export const PART_HUE = [130, 280, 185];  // LEAD green, HARMONY purple, LOW cyan
const NOTE_MIN_MS = 350;   // at most ~3 restarts a second
const KEEP_MS = 1200;      // something changes at least this often (saves come after 2 s / 3 s)
const PULSE = 7;           // PULSE OUT (uses the personal color)

// the look for a part and a note: the part's hue, shifted by the note (pitch level 1..17)
export function hueFor(part, level, nudge = 0) {
  const base = PART_HUE[part % PART_HUE.length];
  const off = level ? ((level * 7) % 50) - 25 : 0;
  return ((base + off + nudge) % 360 + 360) % 360;
}
// the rider's settings with only the idle status bar changed
export function showPacket(P, hue) {
  const q = Object.assign({}, P, { ledAnimIdle: PULSE, ledAnimDoze: PULSE, ledColor: hue, ledBar: true });  // dozing too: a board left still a while shows its dozing row
  if (Array.isArray(P.slcmStyle) && P.slcmStyle.length === 15) { q.slcmStyle = P.slcmStyle.slice(); q.slcmStyle[2] = 0; q.slcmStyle[8] = 0; }  // idle and dozing rows: no own colors
  else q.slcmStyle = undefined;
  return vpSettings(q);
}
// can this board take part: RF Glow, an SLCM, and its light settings known
export function canShow(board, P) {
  return !!(board && board.pkg && board.pkg.name === 'Refloat Glow' && isSlcm(board.lcmName) && P && P.ledCfg && !P.ledPending);
}

// cast: [{ id, board, part, notes, P }]; noteAt(notes, t) -> { i, level }
export function makeLightShow(cast, noteAt) {
  const on = cast.filter(c => canShow(c.board, c.P)).map(c => ({ ...c, last: -1, sentAt: 0, hue: -1, nudge: 0 }));
  const active = new Set(on.map(c => c.id));
  window.RF_LIGHTSHOW = active;  // lights.js holds its own sync for these boards meanwhile
  const send = (c, hue, now) => {
    if (hue === c.hue) hue = (hue + 3) % 360;  // must differ, or it isn't a change
    c.hue = hue; c.sentAt = now;
    try { c.board.app([Rf.lcmVpSettings, ...showPacket(c.P, hue)]); } catch (e) {}
  };
  return {
    count: on.length,
    // every player step: t = song time (ms), now = clock
    step(t, now = Date.now()) {
      for (const c of on) {
        const n = t < 0 ? { i: -1, level: 0 } : noteAt(c.notes, t);
        const fresh = n.level && n.i !== c.last;
        if (fresh && now - c.sentAt >= NOTE_MIN_MS) { c.last = n.i; c.nudge = 0; send(c, hueFor(c.part, n.level), now); }
        else if (now - c.sentAt >= KEEP_MS) { c.nudge = (c.nudge + 9) % 40; send(c, hueFor(c.part, n.level, c.nudge), now); }
      }
    },
    // the rider's own settings back (twice: a packet can cross a poll), then the sync resumes
    stop() {
      for (const c of on) {
        const d = vpSettings(c.P);
        try { c.board.app([Rf.lcmVpSettings, ...d]); } catch (e) {}
        setTimeout(() => { try { c.board.app([Rf.lcmVpSettings, ...d]); } catch (e) {} }, 150);
      }
      setTimeout(() => { if (window.RF_LIGHTSHOW === active) window.RF_LIGHTSHOW = null; }, 400);
    },
  };
}
