// SPDX-License-Identifier: GPL-3.0-or-later
// Part of FloPilot (Refloat Glow), 2026. See CHANGELOG.md.
// CHOIR songs: one part per board. Public-domain or original music only.
// MARS is arranged here; the trios come from choir-pack.mjs exactly as supplied.
// A part is a list of [level, ms]: level = RF Glow live tone (1-10 white keys
// E4 ... G5, 12-17 the sharps F#4 G#4 A#4 C#5 D#5 F#5), 0 = rest. A note
// lasts at most 2 s (the package caps it); a short rest between two equal
// notes makes the second one sound as a new note.

// note name -> live tone level
export const LEVEL = { E4: 1, F4: 2, G4: 3, A4: 4, B4: 5, C5: 6, D5: 7, E5: 8, F5: 9, G5: 10,
  'F#4': 12, 'G#4': 13, 'A#4': 14, 'C#5': 15, 'D#5': 16, 'F#5': 17 };
// level -> Hz (phone preview)
export const HZ = { 1: 330, 2: 349, 3: 392, 4: 440, 5: 494, 6: 523, 7: 587, 8: 659, 9: 698, 10: 784,
  12: 370, 13: 415, 14: 466, 15: 554, 16: 622, 17: 740 };
export const NOTE_MAX_MS = 2000;
export const TONE_BUDGET_S = 12, TONE_REFILL = 0.5, TONE_RESUME_S = 3;
export const BREATH_KEEP_S = 1.5;

import { TRIO_LINES, TRIO_TOTALS, parseTrioLine } from './choir-pack.mjs';

const n = (name, ms, gap) => gap ? [[LEVEL[name], ms - gap], [0, gap]] : [[LEVEL[name], ms]];

// ---- MARS, THE BRINGER OF WAR (Gustav Holst, The Planets, 1914; public domain).
// FloPilot's own two-board arrangement: 5/4, a bar = 2 s (crotchet = 150).
const BAR = 2000;
// the famous 5/4 rhythm: triplet, two quavers, three crotchets
function ostinato(name) {
  return [...n(name, 133, 33), ...n(name, 133, 33), ...n(name, 134, 34),
    ...n(name, 200, 50), ...n(name, 200, 50),
    ...n(name, 400, 110), ...n(name, 400, 110), ...n(name, 400, 110)];
}
const rest = ms => [[0, ms]];
const hold = name => n(name, BAR, 60);  // a whole bar
const half = name => n(name, BAR / 2, 40);
const times = (k, f) => Array.from({ length: k }, f).flat();

const marsLow = [
  ...times(16, () => ostinato('G4')),             // bars 1-16: the drive on G
  ...ostinato('G4'), ...ostinato('G4'),           // 17-18: hammer, with the top part
  ...n('G4', 1800, 0), ...rest(200),              // 19: last chord
];
const marsHigh = [
  ...rest(4 * BAR),                               // 1-4: the drive alone
  ...hold('G4'), ...hold('G4'),                   // 5-12: the long theme over it
  ...hold('D5'), ...hold('D5'),
  ...hold('C#5'), ...hold('C5'),
  ...hold('G4'), ...hold('G4'),
  ...half('D5'), ...half('C#5'),                  // 13-16: creeping down
  ...half('C5'), ...half('B4'),
  ...half('A#4'), ...half('A4'),
  ...half('G#4'), ...half('G4'),
  ...ostinato('D5'), ...ostinato('D5'),           // 17-18: both boards hammer the 5/4 (G + D)
  ...n('D5', 1800, 0), ...rest(200),              // 19: last chord
];

const MARS = [
  {
    id: 'mars',
    title: 'MARS',
    by: 'Holst, The Planets (1914)',
    parts: [
      // short breaths so both boards last the whole 38 s inside RF Glow's tone budget (user,
      // 2027-01-01: without them both parts went quiet about 20 s in)
      { name: 'THEME', notes: fitBudget(marsHigh).notes },
      { name: 'DRIVE', notes: fitBudget(marsLow).notes },
    ],
  },
];

// ---- two more 2-part songs, arranged here from the public-domain scores (user, 2027-01-01) ----
// The boards cover E4-G5 with every sharp, so everything is folded into that span. Parts are
// kept detached (a short gap after each note) so a board stays inside RF Glow's tone budget.
const ID = { E4: 1, F4: 2, 'F#4': 12, G4: 3, 'G#4': 13, A4: 4, 'A#4': 14, B4: 5, C5: 6, 'C#5': 15, D5: 7, 'D#5': 16, E5: 8, F5: 9, 'F#5': 17, G5: 10 };
// "E5 D#5 E5:2 r:3" -> [[id, on], [0, gap], ...]: units of u ms, each note sounds u*n - gap
function line(txt, u, gap) {
  const out = [];
  for (const tok of txt.trim().split(/\s+/)) {
    const [nm, k] = tok.split(':'), len = u * (+k || 1);
    if (nm === 'r') { out.push([0, len]); continue; }
    if (!ID[nm]) throw new Error('note ' + nm);
    out.push([ID[nm], len - gap], [0, gap]);
  }
  return out;
}

// Beethoven, Für Elise (WoO 59, 1810): the A section twice (first and second ending).
// MELODY = the right hand; the low C4 of the Am pick-ups is below the boards' range and is
// left out (ARPEGGIO plays the C). ARPEGGIO = the left-hand broken chords, folded up:
// Am = E4 A4 C5, E = E4 G#4 B4. One unit = a sixteenth, 150 ms.
const FE_A = 'E5 D#5 E5 B4 D5 C5  A4:2 r:2 E4 A4  B4:2 r E4 G#4 B4  C5:2 r E4 E5 D#5  E5 D#5 E5 B4 D5 C5  A4:2 r:2 E4 A4  B4:2 r E4 C5 B4';
const FE_L = 'r:6  E4 A4 C5 r:3  E4 G#4 B4 r:3  E4 A4 C5 r:3  r:6  E4 A4 C5 r:3  E4 G#4 B4 r:3';
const FUR_ELISE = {
  id: 'furelise', title: 'FÜR ELISE', by: 'Beethoven (1810)',
  parts: [
    { name: 'MELODY', notes: line('E5 D#5 ' + FE_A + '  A4:2 r:2 E5 D#5  ' + FE_A + '  A4:6', 150, 30) },
    { name: 'ARPEGGIO', notes: line('r:2 ' + FE_L + '  E4 A4 C5 r:3  ' + FE_L + '  E4 A4 C5:4', 150, 30) },
  ],
};

// Rimsky-Korsakov, Flight of the Bumblebee (1900): the opening chromatic run, the buzzing
// theme and the climb back up, folded into E4-G5. BEE = the running line (sixteenths,
// 100 ms); STRINGS = short off-beat stabs under it, two per bar.
const BB_L = [
  'E5 D#5 D5 C#5 D5 C#5 C5 B4', 'C5 B4 A#4 A4 G#4 G4 F#4 F4', 'E5 D#5 D5 C#5 C5 F5 E5 D#5', 'E5 D#5 D5 C#5 C5 F5 E5 D#5',
  'A4 G#4 G4 F#4 F4 A#4 A4 G#4', 'A4 G#4 G4 F#4 F4 F#4 G4 G#4', 'A4 G#4 G4 F#4 F4 A#4 A4 G#4', 'A4 G#4 G4 F#4 F4 F#4 G4 G#4',
  'A4 A#4 A4 G#4 A4 D5 C#5 C5', 'B4 C5 B4 A#4 B4 E5 D#5 D5', 'C5 C#5 C5 B4 C5 F5 E5 D#5', 'E5 F5 E5 D#5 E5 F5 E5 D#5',
  'E5 D#5 D5 C#5 C5 B4 A#4 A4', 'A4:4 r:4',
].join('  ');
const stab = (a, b) => [[ID[a], 120], [0, 280], [ID[b], 120], [0, 280]];
const BUMBLEBEE = {
  id: 'bumblebee', title: 'FLIGHT OF THE BUMBLEBEE', by: 'Rimsky-Korsakov (1900)',
  parts: [
    { name: 'BEE', notes: line(BB_L, 100, 25) },
    { name: 'STRINGS', notes: [
      ...stab('E4', 'E4'), ...stab('E4', 'E4'), ...stab('E4', 'G#4'), ...stab('E4', 'G#4'),
      ...stab('E4', 'C5'), ...stab('E4', 'C5'), ...stab('E4', 'C5'), ...stab('E4', 'B4'),
      ...stab('D5', 'F4'), ...stab('E4', 'G#4'), ...stab('A4', 'C5'), ...stab('E4', 'G#4'),
      ...stab('A4', 'E4'), [ID.A4, 300], [0, 500],
    ] },
  ],
};

// RF Glow (1.2.3) rests a board's motor after 12 s of tones: it earns 0.5 s back per second of
// silence and plays again at 3 s. Where a part would run out, the window says so (older
// packages have no budget). Returns the first time (ms) a part would go quiet, or null.
export function budgetOut(notes) {
  let b = TONE_BUDGET_S, t = 0;
  for (const [lv, ms] of notes) {
    const s = ms / 1000;
    if (lv) { if (b - s <= 0) return t + b * 1000; b -= s; } else b = Math.min(TONE_BUDGET_S, b + TONE_REFILL * s);
    t += ms;
  }
  return null;
}
// the least tone budget a part leaves (s); below 0 = it would go quiet
export function budgetLow(notes) {
  let b = TONE_BUDGET_S, low = b;
  for (const [lv, ms] of notes) {
    const x = ms / 1000;
    if (lv) { b -= x; if (b < low) low = b; if (b < 0) return b; } else b = Math.min(TONE_BUDGET_S, b + TONE_REFILL * x);
  }
  return low;
}
// short breaths: every note ends a little early (at least 40 ms of quiet, more for long
// notes) so the board earns tone time back. Note starts and the song length don't move.
// Finds the gentlest cut that keeps BREATH_KEEP_S of budget in hand; parts that already fit
// come back unchanged.
export function breathe(notes, k) {
  const out = [];
  const push = (lv, ms) => { if (ms <= 0) return; const l = out[out.length - 1]; if (!lv && l && !l[0]) l[1] += ms; else out.push([lv, ms]); };
  for (const [lv, ms] of notes) {
    if (!lv || ms <= 80) { push(lv, ms); continue; }
    const on = Math.max(60, Math.round((ms - Math.max(40, ms * (1 - k))) / 20) * 20);
    push(lv, Math.min(on, ms)); push(0, ms - Math.min(on, ms));
  }
  return out;
}
export function fitBudget(notes) {
  if (budgetLow(notes) >= BREATH_KEEP_S) return { notes, k: 1 };
  let lo = 0.2, hi = 1, best = null;
  for (let i = 0; i < 14; i++) {
    const k = (lo + hi) / 2, n = breathe(notes, k);
    if (budgetLow(n) >= BREATH_KEEP_S) { best = { notes: n, k }; lo = k; } else hi = k;
  }
  return best || { notes: breathe(notes, 0.2), k: 0.2 };
}
export function songWarnings(song) {
  return song.parts.map(p => { const at = budgetOut(p.notes); return at === null ? null : p.name + ' may pause about ' + Math.round(at / 1000) + ' s in on RF Glow 1.2.3 boards (motor tone rest after 12 s of tones)'; }).filter(Boolean);
}

// the trio pack, grouped by title in the pack's order: B1 LEAD, B2 HARMONY, B3 LOW
export const PART_NAMES = ['LEAD', 'HARMONY', 'LOW'];
function trios() {
  const by = new Map();
  for (const line of TRIO_LINES) {
    const t = parseTrioLine(line);
    if (!by.has(t.title)) by.set(t.title, []);
    by.get(t.title)[t.part - 1] = t.notes;
  }
  return [...by].map(([title, ps], i) => ({
    id: 'trio' + String(i + 1).padStart(2, '0'),
    title: title.toUpperCase(),
    name: title,
    by: 'Original trio',
    grid: true,  // RFMELODY data: every duration on the 20 ms grid
    total: TRIO_TOTALS[title],
    parts: ps.map((notes, k) => ({ name: PART_NAMES[k], notes })),
  }));
}
export const SONGS = [...MARS, FUR_ELISE, BUMBLEBEE, ...trios()];

// what keeps a song off the boards (nothing is ever cut or changed to fit):
// a note longer than the package's 2 s live-tone cap, an unknown note ID,
// a duration off the 20 ms grid (RFMELODY songs), parts of different lengths or not the listed
// length. [] = fine.
export function songProblems(song) {
  const out = [];
  const lens = song.parts.map(p => partMs(p.notes));
  song.parts.forEach((p, k) => {
    for (const [id, ms] of p.notes) {
      if (!(id === 0 || HZ[id])) out.push(p.name + ': note ID ' + id + ' isn\'t in the pitch table');
      if (!(ms > 0) || (song.grid && ms % 20)) out.push(p.name + ': ' + ms + ' ms is off the 20 ms grid');
      if (id && ms > NOTE_MAX_MS) out.push(p.name + ': a ' + (ms / 1000).toFixed(2) + ' s note (boards stop a note at 2 s)');
    }
    if (song.total && lens[k] !== song.total) out.push(p.name + ': ' + lens[k] + ' ms, listed ' + song.total + ' ms');
  });
  if (new Set(lens).size > 1 && !song.id.startsWith('mars')) out.push('parts have different lengths');
  return [...new Set(out)];
}

export const partMs = notes => notes.reduce((t, x) => t + x[1], 0);

// the note sounding at t ms into a part: { i, level, start } (level 0 = rest,
// i = -1 after the end)
export function noteAt(notes, t) {
  let s = 0;
  for (let i = 0; i < notes.length; i++) {
    if (t < s + notes[i][1]) return { i, level: notes[i][0], start: s };
    s += notes[i][1];
  }
  return { i: -1, level: 0, start: s };
}
