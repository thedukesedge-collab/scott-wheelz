// SPDX-License-Identifier: GPL-3.0-or-later
// Part of FloPilot (Refloat Glow), 2026. See CHANGELOG.md.
// CHOIR songs: one part per board. Public-domain music only, arranged here.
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

export const SONGS = [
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
