// SPDX-License-Identifier: GPL-3.0-or-later
// Settings › SETUP › CONTROLLER: the firmware's "faults" output in plain words; firmware info.
import assert from 'node:assert/strict';
import { parseFaults, faultWords } from '../src/controller.js';
import { parseFw } from '../src/board.js';

assert.deepEqual(parseFaults('No faults registered since startup\n'), { none: true, list: [] });
const text = [
  'The following faults were registered since start:',
  '',
  'Fault            : FAULT_CODE_OVER_TEMP_FET',
  'Motor            : 1',
  'Current          : 42.3',
  'Current filtered : 40.1',
  'Voltage          : 71.25',
  'Duty             : 0.812',
  'RPM              : 3123.5',
  'Temperature      : 86.40',
  '',
  'Fault            : FAULT_CODE_UNDER_VOLTAGE',
  'Current          : -12.0',
  'Voltage          : 54.10',
].join('\n');
const r = parseFaults(text);
assert.equal(r.none, false); assert.equal(r.list.length, 2);
assert.equal(r.list[0].code, 'OVER_TEMP_FET'); assert.equal(r.list[0].words, 'Controller got too hot');
assert.equal(r.list[0].current, 42.3); assert.equal(r.list[0].voltage, 71.25); assert.equal(r.list[0].duty, 0.812); assert.equal(r.list[0].temp, 86.4);
assert.equal(r.list[1].code, 'UNDER_VOLTAGE'); assert.equal(r.list[1].current, -12);
assert.equal(faultWords('FAULT_CODE_SOMETHING_NEW'), 'something new');  // unknown names still readable

// COMM_FW_VERSION: 0, major, minor, hw name, uuid (12), paired, test build, hw type
const p = [0, 6, 5, ...Array.from('UBOX_SINGLE_75', c => c.charCodeAt(0)), 0, ...Array.from({ length: 12 }, (_, i) => i * 17), 0, 1, 0];
const fw = parseFw(p);
assert.equal(fw.major, 6); assert.equal(fw.minor, 5); assert.equal(fw.hw, 'UBOX_SINGLE_75');
assert.equal(fw.uuid, '00112233445566778899AABB'); assert.equal(fw.test, 1); assert.equal(fw.hwType, 0);
console.log('controller: all tests passed');
