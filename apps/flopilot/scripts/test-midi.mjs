// SPDX-License-Identifier: GPL-3.0-or-later
// MIDI import (src/midi.js) and the two new built-in songs.
import { midiToSong, parseMidi, reportLines } from '../src/midi.js';
import { SONGS, songProblems, songWarnings, partMs, budgetOut, NOTE_MAX_MS } from '../src/songs.js';

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };

// ---- build a small type-1 file: 480 ticks / beat, 120 bpm, then 60 bpm at beat 4 ----
const vlq = n => { const o = [n & 0x7f]; while ((n >>= 7)) o.unshift((n & 0x7f) | 0x80); return o; };
const trk = evs => { const d = evs.flat(); return [0x4d, 0x54, 0x72, 0x6b, d.length >>> 24, (d.length >> 16) & 255, (d.length >> 8) & 255, d.length & 255, ...d]; };
const on = (dt, ch, k) => [...vlq(dt), 0x90 | ch, k, 100];
const off = (dt, ch, k) => [...vlq(dt), 0x80 | ch, k, 0];
const B = 480;
const tempo = trk([[0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20], [...vlq(4 * B), 0xff, 0x51, 3, 0x0f, 0x42, 0x40], [0, 0xff, 0x2f, 0]]);
// melody: C5 D5 E5 (a beat each, 500 ms), then a C-major chord C5 E5 G5 held a beat (500 ms),
// then at 60 bpm a C6 (out of range) for 3 beats = 3 s (long -> re-struck), running status on the last off
const mel = trk([[0, 0xff, 0x03, 4, ...Buffer.from('Lead')],
  on(0, 0, 72), off(B, 0, 72), on(0, 0, 74), off(B, 0, 74), on(0, 0, 76), off(B, 0, 76),
  on(0, 0, 72), on(0, 0, 76), on(0, 0, 79), off(B, 0, 72), off(0, 0, 76), off(0, 0, 79),
  on(0, 0, 84), [...vlq(3 * B), 84, 0], [0, 0xff, 0x2f, 0]]);
// bass far below range (C3), one per beat; plus drums on channel 10 that must be ignored
const bass = trk([...[0, 1, 2, 3].map(i => [...on(0, 1, 48), ...off(B, 1, 48)]), on(0, 9, 36), off(B, 9, 36), [0, 0xff, 0x2f, 0]]);
const file = new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 3, B >> 8, B & 255, ...tempo, ...mel, ...bass]);

const voices = parseMidi(file);
ok(voices.length === 2, 'two voices (drums skipped), got ' + voices.length);
const lead = voices.find(v => v.name === 'Lead');
ok(lead && Math.abs(lead.notes[4 + 2].t1 - 5000) < 1, 'tempo change: C6 ends at 2 s + 3 s');
const { song, report } = midiToSong(file, 'test tune');
ok(song.title === 'TEST TUNE' && song.user && song.grid, 'song meta');
ok(!songProblems(song).length, 'import passes songProblems: ' + songProblems(song).join('; '));
ok(song.parts.length === 2 && song.parts[0].name === 'LEAD' && song.parts[1].name === 'LOW', 'parts LEAD/LOW');
const L = song.parts[0].notes;
ok(L[0][0] === 6 && L[0][1] === 500, 'C5 first, 500 ms: ' + JSON.stringify(L[0]));
ok(L[3][0] === 10 && L[3][1] === 500, 'chord -> its top note G5: ' + JSON.stringify(L[3]));
ok(L.every(n => n[1] % 20 === 0 && n[1] <= NOTE_MAX_MS), 'grid + 2 s');
const c6 = L.slice(4).filter(n => n[0] === 6);
ok(c6.length === 2, 'C6 folded to C5 and re-struck (3 s -> 2 pieces): ' + JSON.stringify(L.slice(4)));
ok(song.parts[1].notes.filter(n => n[0]).every(n => n[0] === 6), 'bass C3 moved up 2 octaves to C5');
ok(partMs(song.parts[0].notes) === partMs(song.parts[1].notes), 'parts line up');
const lines = reportLines(report).join(' | ');
ok(/chords made single notes/.test(lines) && /octave/.test(lines) && /re-struck/.test(lines), 'report: ' + lines);
let threw = false; try { parseMidi(new Uint8Array([1, 2, 3])); } catch (e) { threw = true; }
ok(threw, 'garbage rejected');

// ---- one-track piano file: top and bottom notes become two parts ----
const solo = new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, B >> 8, B & 255,
  ...trk([on(0, 0, 60), on(0, 0, 76), off(B, 0, 60), off(0, 0, 76), [0, 0xff, 0x2f, 0]])]);
const s2 = midiToSong(solo, 'x').song;
ok(s2.parts.length === 2 && s2.parts[0].notes[0][0] === 8 && s2.parts[1].notes[0][0] === 6, 'piano split top E5 / bottom C4->C5');

// ---- new built-ins ----
for (const id of ['furelise', 'bumblebee']) {
  const sg = SONGS.find(x => x.id === id);
  ok(sg, id + ' listed');
  if (!sg) continue;
  ok(!songProblems(sg).length, id + ' problems: ' + songProblems(sg).join('; '));
  ok(!songWarnings(sg).length, id + ' fits the tone budget');
  ok(sg.parts.length === 2 && sg.parts.every(p => p.notes.some(n => n[0])), id + ' two real parts');
}
ok(budgetOut([[1, 11000], [0, 4000], [1, 2000]]) === null, 'budget refills during rests');
ok(Math.round(budgetOut([[1, 13000]])) === 12000, 'budget runs out at 12 s');

// ---- a single melody line (no chords): one part, not the same tune twice ----
const line1 = new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, B >> 8, B & 255,
  ...trk([on(0, 0, 72), off(B, 0, 72), on(0, 0, 74), off(B, 0, 74), on(0, 0, 76), off(B, 0, 76), [0, 0xff, 0x2f, 0]])]);
const r1 = midiToSong(line1, 'solo');
ok(r1.song.parts.length === 1 && r1.song.parts[0].name === 'MELODY', 'one line -> one part: ' + r1.song.parts.map(p => p.name));
ok(/Only one part/.test(reportLines(r1.report).join(' ')), 'report says one part');
// ---- a bass that doubles the melody an octave down folds onto it: left out ----
const dbl = new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 2, B >> 8, B & 255,
  ...trk([on(0, 0, 72), off(B, 0, 72), on(0, 0, 76), off(B, 0, 76), [0, 0xff, 0x2f, 0]]),
  ...trk([on(0, 1, 60), off(B, 1, 60), on(0, 1, 64), off(B, 1, 64), [0, 0xff, 0x2f, 0]])]);
const r2 = midiToSong(dbl, 'dbl');
ok(r2.song.parts.length === 1, 'octave double left out: ' + r2.song.parts.length);
ok(/same notes as/.test(reportLines(r2.report).join(' ')), 'report names the left-out part');
// the real 2-part test file keeps both, and they differ
ok(song.parts.length === 2, 'different parts kept');

console.log(fails ? fails + ' MIDI test(s) FAILED' : 'midi: all passed');
process.exit(fails ? 1 : 0);
