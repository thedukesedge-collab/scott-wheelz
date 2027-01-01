// SPDX-License-Identifier: GPL-3.0-or-later
// Refloat Glow / FloPilot: turn a user's own MIDI file (.mid) into a Choir song.
//
// Boards play one note at a time from a 16-step table (E4..G5, every sharp), so an
// import has to change the music. What this does, in order:
//  1. read the file (SMF type 0 or 1, tempo changes honoured, drums on channel 10 skipped);
//  2. split it into voices by track + channel and keep the (up to) 3 with the most notes;
//     a file with a single voice (a piano track) is split into its top and bottom notes;
//  3. make each voice one note at a time (highest note for the lead, lowest for the low part);
//  4. move each part by whole octaves to fit E4..G5 best, and fold the notes still outside
//     into the range by octaves;
//  5. round to the 20 ms grid, drop notes under 40 ms, and split notes over 2 s into
//     re-struck 2 s pieces (the boards stop a note at 2 s).
//  6. add short breaths where a part would use up RF Glow's tone budget (songs.js fitBudget).
// Everything it changed is counted in `report`, so the window can say so.

import { fitBudget } from './songs.js';

export const LO = 64, HI = 79;  // E4 .. G5 (MIDI note numbers)
const LEVEL = { 64: 1, 65: 2, 66: 12, 67: 3, 68: 13, 69: 4, 70: 14, 71: 5, 72: 6, 73: 15, 74: 7, 75: 16, 76: 8, 77: 9, 78: 17, 79: 10 };
export const MAX_IMPORT_MS = 5 * 60 * 1000;
const GRID = 20, MIN_MS = 40, MAX_NOTE = 2000;

// ---- 1. file -> notes { t0, t1 (ms), key, voice } ----
export function parseMidi(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let p = 0;
  const u32 = () => { const v = (b[p] << 24 | b[p + 1] << 16 | b[p + 2] << 8 | b[p + 3]) >>> 0; p += 4; return v; };
  const u16 = () => { const v = b[p] << 8 | b[p + 1]; p += 2; return v; };
  const str4 = () => String.fromCharCode(b[p], b[p + 1], b[p + 2], b[p + 3]);
  if (b.length < 14 || str4() !== 'MThd') throw new Error('not a MIDI file (.mid)');
  p += 4;
  const hlen = u32(), fmt = u16(), ntr = u16(), div = u16();
  p = 8 + hlen;
  if (fmt > 1) throw new Error('MIDI type 2 files aren\'t supported');
  const smpte = div & 0x8000;
  const msPerTickSmpte = smpte ? 1000 / ((256 - (div >> 8)) * (div & 0xff)) : 0;
  const tracks = [], tempos = [];  // tempos: { tick, us }
  const names = [];
  for (let tr = 0; tr < ntr && p + 8 <= b.length; tr++) {
    if (str4() !== 'MTrk') { p += 4; const l = u32(); p += l; tr--; if (p >= b.length) break; continue; }
    p += 4;
    const len = u32(), end = Math.min(b.length, p + len);
    let tick = 0, run = 0;
    const ev = [];
    const vlq = () => { let v = 0, c; do { c = b[p++]; v = (v << 7) | (c & 0x7f); } while (c & 0x80 && p < end); return v; };
    while (p < end) {
      tick += vlq();
      let st = b[p];
      if (st & 0x80) p++; else st = run;
      if (st === 0xff) {
        const type = b[p++], l = vlq();
        if (type === 0x51 && l === 3) tempos.push({ tick, us: b[p] << 16 | b[p + 1] << 8 | b[p + 2] });
        if (type === 0x03 && !names[tr]) names[tr] = new TextDecoder().decode(b.subarray(p, p + l)).trim();
        p += l;
        if (type === 0x2f) break;
      } else if (st === 0xf0 || st === 0xf7) {
        p += vlq();
      } else {
        run = st;
        const hi = st & 0xf0, ch = st & 0x0f;
        const d1 = b[p++], d2 = hi === 0xc0 || hi === 0xd0 ? 0 : b[p++];
        if (hi === 0x90 && d2 > 0) ev.push({ tick, on: true, key: d1, ch });
        else if (hi === 0x80 || (hi === 0x90 && d2 === 0)) ev.push({ tick, on: false, key: d1, ch });
      }
    }
    p = end;
    tracks.push(ev);
  }
  // tick -> ms with the tempo map (type 1 keeps tempos in the first track; take them from all)
  tempos.sort((a, c) => a.tick - c.tick);
  const map = [{ tick: 0, ms: 0, us: 500000 }];
  for (const t of tempos) {
    const m = map[map.length - 1];
    const ms = m.ms + (t.tick - m.tick) * m.us / 1000 / div;
    if (t.tick === m.tick) m.us = t.us; else map.push({ tick: t.tick, ms, us: t.us });
  }
  const toMs = tick => {
    if (smpte) return tick * msPerTickSmpte;
    let m = map[0];
    for (const x of map) { if (x.tick <= tick) m = x; else break; }
    return m.ms + (tick - m.tick) * m.us / 1000 / div;
  };
  // pair note on / off per voice
  const voices = new Map();
  tracks.forEach((ev, tr) => {
    const open = new Map();
    for (const e of ev) {
      if (e.ch === 9) continue;  // drums
      const k = e.ch * 128 + e.key;
      if (e.on) { if (!open.has(k)) open.set(k, e.tick); continue; }
      if (!open.has(k)) continue;
      const vid = tr + ':' + e.ch;
      if (!voices.has(vid)) voices.set(vid, { id: vid, name: names[tr] || ('Track ' + (tr + 1)), notes: [] });
      voices.get(vid).notes.push({ t0: toMs(open.get(k)), t1: toMs(e.tick), key: e.key });
      open.delete(k);
    }
  });
  const list = [...voices.values()].filter(v => v.notes.length);
  if (!list.length) throw new Error('No notes found (drum-only files can\'t be sung)');
  return list;
}

// ---- 3. one note at a time: [{ t0, t1, key }] sorted, no overlaps ----
export function monophonic(notes, pick) {
  const cuts = [...new Set(notes.flatMap(n => [n.t0, n.t1]))].sort((a, c) => a - c);
  const out = [];
  let dropped = 0;
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i], z = cuts[i + 1];
    const on = notes.filter(n => n.t0 <= a && n.t1 >= z);
    if (!on.length) continue;
    dropped += on.length - 1;
    const key = pick === 'low' ? Math.min(...on.map(n => n.key)) : Math.max(...on.map(n => n.key));
    // the same note held on: keep one note; a note that starts again re-strikes
    const last = out[out.length - 1];
    const restart = on.some(n => n.key === key && n.t0 === a);
    if (last && last.key === key && last.t1 === a && !restart) last.t1 = z;
    else out.push({ t0: a, t1: z, key });
  }
  return { notes: out, chordNotes: dropped > 0 };
}

// ---- 4. octaves ----
export function fitRange(notes) {
  let best = 0, bestIn = -1;
  for (let s = -60; s <= 60; s += 12) {
    const n = notes.filter(x => x.key + s >= LO && x.key + s <= HI).length;
    if (n > bestIn || (n === bestIn && Math.abs(s) < Math.abs(best))) { best = s; bestIn = n; }
  }
  let folded = 0;
  const out = notes.map(x => {
    let k = x.key + best;
    if (k < LO || k > HI) folded++;
    while (k < LO) k += 12;
    while (k > HI) k -= 12;
    return { ...x, key: k };
  });
  return { notes: out, shift: best, folded };
}

// ---- 5. timeline -> [[level, ms]] on the 20 ms grid ----
export function toParts(notes, total) {
  const q = ms => Math.round(ms / GRID) * GRID;
  const out = [];
  let t = 0, short = 0, split = 0;
  for (const n of notes) {
    const a = Math.max(q(n.t0), t), z = q(n.t1);
    if (z - a < MIN_MS) { short++; continue; }
    if (a > t) out.push([0, a - t]);
    let left = z - a;
    if (left > MAX_NOTE) split++;
    while (left > 0) {
      const piece = Math.min(left, MAX_NOTE);
      // a re-struck piece needs a short gap before it, or the board just holds on
      if (left > MAX_NOTE) { out.push([LEVEL[n.key], piece - GRID], [0, GRID]); }
      else out.push([LEVEL[n.key], piece]);
      left -= piece;
    }
    t = z;
  }
  const end = q(total);
  if (end > t) out.push([0, end - t]);
  return { notes: out, short, split };
}

// whole import: file bytes + title -> { song, report }
export function midiToSong(buf, title) {
  const voices = parseMidi(buf).sort((a, c) => c.notes.length - a.notes.length);
  let picks;
  if (voices.length === 1) picks = [{ v: voices[0], mode: 'high', name: 'LEAD' }, { v: voices[0], mode: 'low', name: 'LOW' }];
  else picks = voices.slice(0, 3).map((v, i) => ({ v, mode: i === 0 ? 'high' : 'low', name: ['LEAD', 'HARMONY', 'LOW'][i] }));
  // the lowest-sounding voice takes the LOW part
  if (picks.length === 3) {
    const avg = v => v.notes.reduce((s, n) => s + n.key, 0) / v.notes.length;
    const rest = picks.slice(1).sort((a, c) => avg(c.v) - avg(a.v));
    picks = [picks[0], { ...rest[0], mode: 'high', name: 'HARMONY' }, { ...rest[1], mode: 'low', name: 'LOW' }];
  }
  if (picks.length === 2 && voices.length > 1) picks[1].name = 'LOW';
  const total = Math.min(MAX_IMPORT_MS, Math.max(...voices.flatMap(v => v.notes.map(n => n.t1))));
  const report = { voices: voices.length, cut: total >= MAX_IMPORT_MS, parts: [] };
  const parts = picks.map(({ v, mode, name }) => {
    const mono = monophonic(v.notes.filter(n => n.t0 < total).map(n => ({ ...n, t1: Math.min(n.t1, total) })), mode);
    const fit = fitRange(mono.notes);
    const tp = toParts(fit.notes, total);
    // short breaths where the part would run out of RF Glow's tone budget
    const br = fitBudget(tp.notes);
    report.parts.push({ name, from: v.name, chords: mono.chordNotes, shift: fit.shift / 12, folded: fit.folded, short: tp.short, split: tp.split, breaths: br.k < 1 });
    return { name, notes: br.notes };
  });
  // parts that come out the same (a single melody line split into "top" and "bottom", or a
  // part that doubles another one an octave away) would have both boards play one tune
  // (user, 2027-01-01: "not sure it was splitting the parts"): keep only parts that differ
  const keep = [];
  parts.forEach((pt, i) => {
    const twin = keep.find(k => sameShare(parts[k].notes, pt.notes) >= SAME_MAX);
    if (twin === undefined) keep.push(i);
    else report.parts[i].dropped = parts[twin].name;
  });
  report.kept = keep.length;
  const finalParts = keep.map((i, j) => ({ name: keep.length === 2 && j === 1 ? 'LOW' : keep.length === 1 ? 'MELODY' : parts[i].name, notes: parts[i].notes }));
  keep.forEach((i, j) => { report.parts[i].name = finalParts[j].name; });
  const id = 'user-' + Date.now().toString(36);
  return { song: { id, title: String(title || 'MY SONG').slice(0, 40).toUpperCase(), by: 'Your MIDI file', grid: true, user: true, parts: finalParts }, report };
}

// share of sounding time (20 ms steps) where two parts play the same note
export const SAME_MAX = 0.8;
export function sameShare(a, b) {
  const at = ns => { const o = []; for (const [lv, ms] of ns) for (let t = 0; t < ms; t += 20) o.push(lv); return o; };
  const x = at(a), y = at(b);
  let on = 0, same = 0;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const p = x[i] || 0, q = y[i] || 0;
    if (p || q) { on++; if (p === q) same++; }
  }
  return on ? same / on : 1;
}

export function reportLines(report) {
  const out = [];
  if (report.cut) out.push('Cut to the first 5 minutes');
  if (report.kept === 1) out.push('Only one part in this file: one board sings, the others sit out');
  for (const p of report.parts) {
    if (p.dropped) { out.push(p.from + ': same notes as ' + p.dropped + ', left out'); continue; }
    const bits = [];
    if (p.chords) bits.push('chords made single notes');
    if (p.shift) bits.push('moved ' + Math.abs(p.shift) + ' octave' + (Math.abs(p.shift) > 1 ? 's' : '') + (p.shift > 0 ? ' up' : ' down'));
    if (p.folded) bits.push(p.folded + ' notes folded into range');
    if (p.short) bits.push(p.short + ' very short notes dropped');
    if (p.split) bits.push(p.split + ' long notes re-struck every 2 s');
    if (p.breaths) bits.push('short breaths added so the board doesn\'t need a rest');
    out.push(p.name + ' (' + p.from + '): ' + (bits.join(', ') || 'as written'));
  }
  return out;
}
