// SPDX-License-Identifier: GPL-3.0-or-later
// Test builds that end (src/expiry.js): days left from the build's end date.
import assert from 'node:assert/strict';
import { daysLeft } from '../src/expiry.js';

const at = s => Date.parse(s);
assert.equal(daysLeft(''), null);                 // store builds: no end date
assert.equal(daysLeft(undefined), null);
assert.equal(daysLeft('soon'), null);
assert.equal(daysLeft('2027-02-17', at('2027-02-17T12:00:00Z')), 1);   // last day still works
assert.ok(daysLeft('2027-02-17', at('2027-02-18T00:00:01Z')) <= 0);   // ended
assert.equal(daysLeft('2027-02-17', at('2027-02-10T23:59:59Z')), 7);   // warning starts
assert.ok(daysLeft('2027-02-17', at('2027-03-01T00:00:00Z')) < 0);
console.log('expiry: all tests passed');
