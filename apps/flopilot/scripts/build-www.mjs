// Builds www/ for the app: the simulator page (one source for the simulator and
// the app) with the app layer (www/app.js, bundled by esbuild) added before
// the simulator's own script, so window.RF_LINK exists when it starts.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addRideModes } from './ridemodes.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const sim = readFileSync(join(root, '../../tools/simulator/index.html'), 'utf8');

const marker = '<script>';
const at = sim.lastIndexOf(marker);
if (at < 0) throw new Error('simulator script not found');

// FP_EXPIRES=YYYY-MM-DD: test builds that end (the GitHub test APK only, src/expiry.js)
const exp = process.env.FP_EXPIRES || '';
if (exp && !/^\d{4}-\d{2}-\d{2}$/.test(exp)) throw new Error('FP_EXPIRES must be YYYY-MM-DD');
const app = '<script>window.RF_APP = true;' + (exp ? ' window.FP_EXPIRES = "' + exp + '";' : '') +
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
  .replace('"New Refloat Glow releases show up here and install with one OK. SLCM light modules update here too, over Bluetooth (needs the SLCM base firmware)."', '"SLCM light modules update here, over Bluetooth (needs the SLCM base firmware). New RF Glow releases: gear icon › PACKAGE."')
  // the package: "RF Glow", so package and app are easy to tell apart
  // the app keeps DATA in the gear icon, not in the swipe-up window
  // the app keeps DATA and BOARD STYLE in the gear icon, not in the swipe-up window
  .replace('Drag the sheet up for TUNES, CONTROL, MIXER, DATA, BOARD STYLE and LEDS.', 'Drag the sheet up for TUNES, CONTROL, MIXER and LEDS. DATA and BOARD STYLE are in Settings (gear); PREFERENCES › SWIPE-UP TABS puts them back here.')
  .replace('["◢", "BOARD STYLE", "BOARD STYLE TAB", "Pick rails, tire and colors so the board on screen looks like yours."]', '["◢", "BOARD STYLE", "SETTINGS › BOARD STYLE", "Tap the gear, then BOARD STYLE: pick rails, tire and view so the board on screen looks like yours."]')
  .replace("[4, ['pgStyle']]", "[-1, ['btnSettings']]")
  .replace(/Refloat Glow/g, 'RF Glow');
if (!html.includes('SETTINGS › BOARD STYLE') || !html.includes('DATA and BOARD STYLE are in Settings') || html.includes("[4, ['pgStyle']]")) throw new Error('app: BOARD STYLE tour page was not moved to Settings');
if (!html.includes('New RF Glow releases: gear icon › PACKAGE.')) throw new Error('app naming: the UPDATES tour page was not changed');
if (html === before || /Refloat Glow|REFLOAT GLOW|>GLOW</.test(html)) throw new Error('app naming: something was not renamed');

mkdirSync(join(root, 'www'), { recursive: true });
writeFileSync(join(root, 'www/index.html'), html);
console.log('www/index.html written (' + html.length + ' bytes)');
