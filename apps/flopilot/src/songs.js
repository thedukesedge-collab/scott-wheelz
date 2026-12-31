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
      { name: 'THEME', notes: marsHigh },
      { name: 'DRIVE', notes: marsLow },
    ],
  },
];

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
export const SONGS = [...MARS, ...trios()];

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
