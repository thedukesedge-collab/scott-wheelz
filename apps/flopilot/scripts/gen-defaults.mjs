// SPDX-License-Identifier: GPL-3.0-or-later
// Builds src/refloat-defaults.json: Refloat's own default value for every
// setting, from the same settings.xml files as gen-layout.mjs (1.2.3 and the
// vendored 1.3.1). Used by the Tune Archive's "start from stock" (tunecheck.js).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
function defaults(xmlPath) {
  const xml = readFileSync(join(here, xmlPath), 'utf8');
  const names = [...xml.matchAll(/<ser>([^<]+)<\/ser>/g)].map(m => m[1]);
  const out = {};
  for (const n of names) {
    const open = '<' + n + '>', close = '</' + n + '>';
    let at = 0;
    for (;;) {
      const i = xml.indexOf(open, at);
      if (i < 0) break;
      const j = xml.indexOf(close, i), body = xml.slice(i + open.length, j);
      if (body.includes('<type>')) {
        const m = body.match(/<val(Double|Int)>([^<]*)<\/val\1>/);
        if (m) out[n] = +m[2];
        break;
      }
      at = j + close.length;
    }
  }
  return out;
}
const d = { '1.2': defaults('../../../src/conf/settings.xml'), '1.3': defaults('../vendor/refloat/1.3.1/settings.xml') };
writeFileSync(join(here, '../src/refloat-defaults.json'), JSON.stringify(d));
console.log('refloat-defaults.json: 1.2 ' + Object.keys(d['1.2']).length + ', 1.3 ' + Object.keys(d['1.3']).length + ' settings');
