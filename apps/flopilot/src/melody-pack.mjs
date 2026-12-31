// SPDX-License-Identifier: GPL-3.0-or-later
// Melody pack (user-supplied, 2026-12-30): original presets in the app's own
// RFMELODY format, added after the built-in presets (Ode to Joy ... Charge!).
// The lines are the source of truth: names, note IDs (1-17 pitch, 0 = rest),
// order and 20 ms durations are kept exactly. scripts/build-www.mjs puts them
// in the MIXER preset list (MEL_PRESETS, beat 0 = exact milliseconds);
// scripts/test-melodypack.mjs checks them.
// "Low Rider Bounce" from the same pack is left out: its opening follows the
// riff of War's "Low Rider" (1975), and presets must be public domain or
// original (project rule: no copyrighted melodies).
export const PACK_LINES = [
  'RFMELODY Kickflip Funk [[4,120],[0,120],[8,80],[0,40],[10,180],[0,60],[8,100],[0,20],[6,200],[0,40],[4,100],[0,140],[4,100],[0,20],[7,120],[8,240],[6,120],[4,360]]',
  'RFMELODY Night Drive [[1,180],[0,60],[5,100],[0,20],[7,100],[0,20],[8,300],[0,60],[5,120],[3,180],[0,60],[5,100],[0,20],[7,100],[0,20],[12,240],[1,480]]',
  'RFMELODY Pixel Boost [[6,80],[0,20],[8,80],[0,20],[7,80],[0,20],[10,200],[0,100],[8,80],[0,20],[6,80],[0,20],[3,100],[5,100],[7,100],[9,100],[8,200],[10,400]]',
  'RFMELODY Iron Fleet March [[1,280],[0,80],[2,100],[0,80],[5,140],[0,40],[4,320],[0,40],[1,140],[0,40],[3,140],[0,40],[12,280],[0,80],[2,140],[0,40],[1,540]]',
  'RFMELODY Sky Squadron [[7,300],[0,60],[4,120],[5,120],[15,120],[7,360],[17,240],[0,120],[8,120],[15,240],[4,120],[7,480]]',
  'RFMELODY Cantina Shuffle [[5,160],[0,40],[6,100],[15,100],[7,160],[0,40],[10,160],[0,40],[8,100],[6,200],[0,100],[14,100],[5,200],[3,100],[4,200],[7,100],[3,400]]',
  'RFMELODY Droid Signal [[8,60],[0,40],[7,60],[0,40],[10,180],[0,180],[5,80],[0,60],[15,80],[0,60],[17,240],[0,120],[10,60],[17,60],[8,100],[5,100],[8,300]]',
];

// "RFMELODY <name> [[id, ms], ...]" -> { name, notes } (name = text up to the first "[", trimmed)
export function parseMelodyLine(line) {
  const s = String(line).trim();
  if (!s.startsWith('RFMELODY ')) throw new Error('not an RFMELODY line');
  const i = s.indexOf('[');
  const name = s.slice(9, i).trim(), notes = JSON.parse(s.slice(i));
  if (!name || !Array.isArray(notes)) throw new Error('bad RFMELODY line');
  return { name, notes };
}

export const PACK = PACK_LINES.map(parseMelodyLine);
