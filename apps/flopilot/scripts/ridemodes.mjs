// SPDX-License-Identifier: GPL-3.0-or-later
// RIDE MODES in the app (FloPilot only, not in the RF Glow package yet): the
// approved mock-up (src/ridemodes) added to the simulator page at build time.
// The TUNES tab becomes swipeable tiles (2026-12-28: one per saved tune, each
// with a picture you pick, then MY TUNES = the old tune page); hold a tile for its
// sliders. Every anchor below must exist once, or the build stops.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../src/ridemodes');
const read = f => readFileSync(join(dir, f), 'utf8');

function swap(html, from, to) {
  const n = html.split(from).length - 1;
  if (n !== 1) throw new Error('ride modes: anchor found ' + n + 'x: ' + from.slice(0, 60));
  return html.replace(from, () => to);
}

export function addRideModes(html) {
  html = swap(html, '</head>', '<style>' + read('rm.css') + '</style>\n</head>');
  html = swap(html,
    '<div class="page on" id="pgTunes"><div class="pills" style="justify-content:flex-end;margin:0 0 6px"><div class="pill" id="taOpen">TUNE ARCHIVE &#8615;</div></div><div class="tunes" id="tunes"></div></div>',
    '<div class="page on" id="pgTunes"><div id="slotView"><div class="pills" style="justify-content:flex-end;margin:0 0 6px"><div class="pill" id="taOpen">TUNE ARCHIVE &#8615;</div></div><div class="tunes" id="tunes"></div></div>' + read('rm.html') + '</div>');
  // the rider's BOARD STYLE board, drawn into the tile pictures / stance view
  html = swap(html,
    `function drawPitch() {
  const ctx = ctxPitch, s = pitchS; ctx.clearRect(0, 0, s, s);
  const sc = s * 0.88 / 200 * Math.min(1, 0.4 / Math.max(0.01, Math.abs(Math.sin(S.pitch * Math.PI / 180)))), uu = 1 / sc, flip = P.flip ? -1 : 1;`,
    `window.__drawBoard = (c, sz, a) => drawPitch(c, sz, a);
function drawPitch(cx, sz, pit) {  // RIDE MODES: cx / sz / pit = draw the board into another canvas
  const ctx = cx || ctxPitch, s = sz || pitchS, PIT = pit === undefined ? S.pitch : pit; ctx.clearRect(0, 0, s, s);
  const sc = s * 0.88 / 200 * Math.min(1, 0.4 / Math.max(0.01, Math.abs(Math.sin(PIT * Math.PI / 180)))), uu = 1 / sc, flip = P.flip ? -1 : 1;`);
  html = swap(html,
    "  ctx.save(); frame(S.balance); railPath(ctx); ctx.lineWidth = 2 * uu; ctx.strokeStyle = '#6a4a9e'; ctx.stroke(); ctx.restore();\n  // board\n  ctx.save(); frame(S.pitch);",
    "  if (!cx) { ctx.save(); frame(S.balance); railPath(ctx); ctx.lineWidth = 2 * uu; ctx.strokeStyle = '#6a4a9e'; ctx.stroke(); ctx.restore(); }\n  // board\n  ctx.save(); frame(PIT);");
  html = swap(html, '  // setpoint lines\n  if (running()) {', '  // setpoint lines\n  if (!cx && running()) {');
  html = swap(html,
    "  ctx.fillStyle = GREEN; ctx.fillText('NOSE', -70 * flip, 26);\n  ctx.fillStyle = PURPLE; ctx.fillText('TAIL', 70 * flip, 26);",
    "  if (!(cx && window.__noLbl)) {\n  ctx.fillStyle = GREEN; ctx.fillText('NOSE', -70 * flip, 26);\n  ctx.fillStyle = PURPLE; ctx.fillText('TAIL', 70 * flip, 26);\n  }");
  // what rm.js needs from the simulator (window.__rm; window.__sim is the app's live data)
  html = swap(html, "function renderTunes() {\n  const box = $('tunes'); box.innerHTML = '';",
    "window.__rm = { get P() { return P; }, save: () => save(), modal: (h, f) => modal(h, f), NEON, tuneColorIdx: s => tuneColorIdx(s), editTune: s => editTune(s) };\n"
    + "function renderTunes() {\n  const box = $('tunes'); box.innerHTML = '';\n  if (window.__rmList) setTimeout(window.__rmList);");
  // the tune you're on: a small stamp by the board name
  html = swap(html, '<div id="boardName"></div>', '<div id="boardName"></div><div id="tuneStamp"></div><div id="ssStamp"></div>');
  html = swap(html, 'function toast(msg) {', 'window.toast = m => toast(m);\nfunction toast(msg) {');
  // 2026-12-28: tune colors from a neon color wheel (any hue, kept as P.tuneHex[slot]);
  // the eight swatches stay in RF Glow and its simulator
  html = swap(html, "const tuneColorIdx = slot => {",
    "const tuneColor = slot => (P.tuneHex && P.tuneHex[slot]) || NEON[tuneColorIdx(slot)];\nconst tuneColorIdx = slot => {");
  html = swap(html, "const name = P.tunes[slot], col = NEON[tuneColorIdx(slot)], active", "const name = P.tunes[slot], col = tuneColor(slot), active");
  html = swap(html, "tuneColorIdx: s => tuneColorIdx(s), editTune", "tuneColorIdx: s => tuneColorIdx(s), tuneColor: s => tuneColor(s), editTune");
  html = swap(html, "  drawSw();\n  if ($('mErase'))", "  if (window.__colorWheel) window.__colorWheel(slot, () => renderTunes()); else drawSw();\n  if ($('mErase'))");
  // Onboarding Tour: a RIDE MODES page after PULL-UP SHEET, spotlighting the tiles
  html = swap(html, '  ["♫", "HORN", "HOME + CONTROL",',
    '  ["⇄", "RIDE MODES", "TUNES TAB", "Each tune you save, and each tune you add from the TUNE ARCHIVE (+ TILE), gets its own tile: swipe to the one you want to ride (saved to the board only while it\'s stopped); its name shows by the board name. Hold a tile to pick its picture (a scene or your own photo) and adjust its sliders: 15 = your board\'s stock tune; on an archive tile an orange line shows where that tune itself sits. MY TUNES, the last tile, is where you save and manage tunes."],\n'
    + '  ["♫", "HORN", "HOME + CONTROL",');
  html = swap(html, "const TOUR_STEPS = [null, [-1, ['speedoWrap']], [0, ['tabs']], [-1, ['horn']],",
    "const TOUR_STEPS = [null, [-1, ['speedoWrap']], [0, ['tabs']], [0, ['rail']], [-1, ['horn']],");
  const end = html.lastIndexOf('</body>');
  if (end < 0) throw new Error('ride modes: </body> not found');
  return html.slice(0, end) + '<script>' + read('rm.js') + '</script>\n' + html.slice(end);
}
