// Builds www/ for the app: the simulator page (one source for the simulator and
// the app) with the app layer (www/app.js, bundled by esbuild) added before
// the simulator's own script, so window.RF_LINK exists when it starts.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addRideModes } from './ridemodes.mjs';
import { PACK } from '../src/melody-pack.mjs';
import { latestNews } from './changelog.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const sim = readFileSync(join(root, '../../tools/simulator/index.html'), 'utf8');

const marker = '<script>';
const at = sim.lastIndexOf(marker);
if (at < 0) throw new Error('simulator script not found');

// FP_EXPIRES=YYYY-MM-DD: test builds that end (the GitHub test APK only, src/expiry.js)
const exp = process.env.FP_EXPIRES || '';
if (exp && !/^\d{4}-\d{2}-\d{2}$/.test(exp)) throw new Error('FP_EXPIRES must be YYYY-MM-DD');
// FP_BUILD=N: the GitHub test APK's build number (1.0.N), for Settings › ABOUT › APP UPDATE
const bld = process.env.FP_BUILD || '';
if (bld && !/^\d+$/.test(bld)) throw new Error('FP_BUILD must be a number');
// WHAT'S NEW after an update: the newest day of CHANGELOG.md (scripts/changelog.mjs)
const news = latestNews(readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8'));
if (!news || !news.items.length) throw new Error("CHANGELOG.md: no What's new for the app");
const app = '<script>window.RF_APP = true;' + (exp ? ' window.FP_EXPIRES = "' + exp + '";' : '') + (bld ? ' window.FP_BUILD = ' + bld + ';' : '')
  + ' window.FP_NEWS = ' + JSON.stringify(news).replace(/</g, '\\u003c') + ';' +
  '</script>\n<script src="app.js"></script>\n';
// iPhone: draw under the status bar / home bar, then keep the UI inside the
// safe area (battery bar clear of the camera, swipe-up panel clear of the home bar)
const safe = '<style>#phone { margin-top: env(safe-area-inset-top, 0px); ' +
  'height: calc(100% - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)); }</style>\n';
let html = sim.slice(0, at) + safe + app + sim.slice(at);
html = addRideModes(html);  // RIDE MODES (app only for now)
const vp = 'user-scalable=no">';
if (!html.includes(vp)) throw new Error('viewport meta not found');
html = html.replace(vp, 'user-scalable=no, viewport-fit=cover">');

// App-only naming: the app is FloPilot ("Flo" neon purple, "Pilot" neon
// green); the VESC package is called "RF Glow" in the app (its own name,
// Refloat Glow, is unchanged). Credits to Refloat / Float stay as they are.
const BRAND_OLD = '<span style="color:#b14cff">RE</span><span style="color:#ead6ff">FLOAT</span><span style="color:#7a3fc0"> — </span><span style="color:#39ff7a">GLOW</span>';
const BRAND_NEW = '<span style="color:#b14cff">Flo</span><span style="color:#39ff7a">Pilot</span>';
const before = html;
html = html.split(BRAND_OLD).join(BRAND_NEW)
  .replace('<title>Refloat Glow Simulator</title>', '<title>FloPilot</title>')
  .replace(/"REFLOAT GLOW"/g, '"FLOPILOT"')
  .replace('try the Refloat Glow screen without VESC Tool', 'try the FloPilot screen without a board')
  .replace('"New Refloat Glow releases show up here and install with one OK. SLCM light modules update here too, over Bluetooth (needs the SLCM base firmware)."', '"SLCM light modules update here, over Bluetooth (needs the SLCM base firmware). New RF Glow releases: PACKAGE, in the same place."')
  // the package: "RF Glow", so package and app are easy to tell apart
  // the app keeps DATA in the gear icon, not in the swipe-up window
  // the app keeps DATA and BOARD STYLE in the gear icon, not in the swipe-up window
  // the swipe-up window overlaps the home screen by default in the app (user, 2026-12-31): same
  // height as before, it slides over the home screen instead of shrinking it. Turned on once for
  // existing riders too (P.sheetOverlapV2); they can turn it off in PREFERENCES › UI
  .replace('  if (P.sheetOverlap === undefined) P.sheetOverlap = false;', '  if (P.sheetOverlap === undefined || !P.sheetOverlapV2) { P.sheetOverlap = true; P.sheetOverlapV2 = true; }')
  // melody pack (src/melody-pack.mjs): after the built-in presets, beat 0 = exact ms pairs, kept as they are
  .replace("  ['Charge!', 160, [[3,1],[6,1],[8,1],[10,2],[8,1],[10,4]]]];", "  ['Charge!', 160, [[3,1],[6,1],[8,1],[10,2],[8,1],[10,4]]],\n" + PACK.map(m => '  [' + JSON.stringify(m.name) + ', 0, ' + JSON.stringify(m.notes) + ']').join(',\n') + '];')
  .replace('<div class="pills" id="melPresets"></div>', '<div class="pills" id="melPresets"></div><div class="secTitle neonL" style="font-size:12px;text-align:center;margin-top:8px">MELODY PACK</div><div class="pills" id="melPack"></div>')
  .replace("  $('melPresets').innerHTML = '';\n  MEL_PRESETS.forEach", "  $('melPresets').innerHTML = ''; $('melPack').innerHTML = '';\n  MEL_PRESETS.forEach")
  .replace("    $('melPresets').appendChild(d);\n  });", "    (beat ? $('melPresets') : $('melPack')).appendChild(d);\n  });")
  .replace("      const n = []; seq.forEach(([l, b]) => { n.push([l, Math.min(2000, Math.round(b * beat / 20) * 20 - 40)]); n.push([0, 40]); }); n.pop();", "      const n = []; if (!beat) seq.forEach(x => n.push([x[0], x[1]])); else { seq.forEach(([l, b]) => { n.push([l, Math.min(2000, Math.round(b * beat / 20) * 20 - 40)]); n.push([0, 40]); }); n.pop(); }")
  .replace('Drag the sheet up for TUNES, CONTROL, MIXER, DATA, BOARD STYLE and LEDS.', 'Drag the sheet up for TUNES, CONTROL, MIXER and LEDS. DATA and BOARD STYLE are in the ☰ menu › PREFERENCES; SWIPE-UP TABS there puts them back here.')
  .replace('["◢", "BOARD STYLE", "BOARD STYLE TAB", "Pick rails, tire and colors so the board on screen looks like yours."]', '["◢", "BOARD STYLE", "☰ › PREFERENCES › BOARD STYLE", "Open the ☰ menu, then PREFERENCES › BOARD STYLE: pick rails, tire and view so the board on screen looks like yours."]')
  .replace("[4, ['pgStyle']]", "[-1, ['btnSettings']]")
  // (user, 2027-01-02) Settings moved into the ☰ menu: the tour points there
  .split("['btnSettings']").join("['fpMenuBtn']")
  .replace('"SETTINGS › RIDE", "Tap the gear, then RIDE.', '"☰ › SETUP + SAFETY › RIDE", "Open the ☰ menu, then SETUP + SAFETY › RIDE.')
  .replace('"SETTINGS › RIDE › BEEPER", "Controller beeper, TEST BEEP and PERSISTENT FATAL BEEP: Settings › RIDE.', '"☰ › SETUP + SAFETY › RIDE", "Controller beeper, TEST BEEP and PERSISTENT FATAL BEEP: ☰ menu › SETUP + SAFETY › RIDE.')
  .replace('"SETTINGS › UPDATES"', '"☰ › PACKAGE + UPDATES"')
  .replace('>SETTINGS › UPDATES<', '>☰ › PACKAGE + UPDATES<')
  .replace('"SETTINGS › WATCHDOG"', '"☰ › SETUP + SAFETY › WATCHDOG"')
  .replace('The bulb (next to the gear) switches', 'The bulb (top right) switches')
  .replace('TILT or PUSHBACK) in Settings › PREFERENCES.', 'TILT or PUSHBACK) in the ☰ menu › PREFERENCES.')
  .replace("is in Settings (gear) › RIDE › BEEPER.", "is in the ☰ menu › SETUP + SAFETY › RIDE › BEEPER.")
  .replace(/Refloat Glow/g, 'RF Glow');
if (!html.includes('☰ › PREFERENCES › BOARD STYLE') || !html.includes('DATA and BOARD STYLE are in the ☰ menu') || html.includes("[4, ['pgStyle']]")) throw new Error('app: BOARD STYLE tour page was not moved to Settings');
if (!PACK.every(m => html.includes(JSON.stringify(m.name) + ', 0, ' + JSON.stringify(m.notes))) || !html.includes('if (!beat) seq.forEach') || !html.includes("(beat ? $('melPresets') : $('melPack')).appendChild(d)") || !html.includes("$('melPack').innerHTML = ''") || !html.includes('id="melPack"')) throw new Error('app: melody pack was not added to the presets');
if (!html.includes('P.sheetOverlap = true; P.sheetOverlapV2 = true;')) throw new Error('app: swipe-up cover default was not applied');
if (html.includes("['btnSettings']") || html.includes('Tap the gear') || html.includes('Settings (gear)')) throw new Error('app: a tour page still points at the gear');
if (!html.includes('New RF Glow releases: PACKAGE, in the same place.')) throw new Error('app naming: the UPDATES tour page was not changed');
if (html === before || /Refloat Glow|REFLOAT GLOW|>GLOW</.test(html)) throw new Error('app naming: something was not renamed');

mkdirSync(join(root, 'www'), { recursive: true });
writeFileSync(join(root, 'www/index.html'), html);
console.log('www/index.html written (' + html.length + ' bytes)');
