// SPDX-License-Identifier: GPL-3.0-or-later
// CHOIR songs: every note a real level, at most 2 s, no empty entries, and
// all parts of a song the same length. A song with a longer note is allowed
// only as phone preview: songProblems() must report it (boards won't play it).
import { SONGS, HZ, NOTE_MAX_MS, partMs, noteAt, songProblems } from '../src/songs.js';
let bad = 0;
const fail = m => { console.log('FAIL', m); bad++; };
for (const s of SONGS) {
  const lens = s.parts.map(p => partMs(p.notes));
  if (new Set(lens).size !== 1) fail(s.id + ' part lengths ' + lens);
  for (const p of s.parts) p.notes.forEach(([l, ms], i) => {
    if (!(ms > 0)) fail(s.id + ' ' + p.name + ' #' + i + ' empty');
    if (l && !HZ[l]) fail(s.id + ' ' + p.name + ' #' + i + ' level ' + l);
    if (l && ms > NOTE_MAX_MS && !songProblems(s).some(x => x.includes('boards stop a note at 2 s'))) fail(s.id + ' ' + p.name + ' #' + i + ' note ' + ms + ' ms');
  });
}
const m = SONGS[0].parts[1].notes;
if (noteAt(m, 0).level !== 3 || noteAt(m, 110).level !== 0 || noteAt(m, 1e9).i !== -1) fail('noteAt');
if (bad) process.exit(1);
console.log('songs OK (' + SONGS.length + ')');
