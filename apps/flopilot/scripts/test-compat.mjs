// SPDX-License-Identifier: GPL-3.0-or-later
// GET EVERY FEATURE (src/compat.js): what a board's firmware / package is missing.
import assert from 'node:assert/strict';
import { checkCompat, rfNumber } from '../src/compat.js';

const fw = (major, minor) => ({ major, minor });
const glow = (v, line = '1.2') => ({ fw: fw(6, 5), pkg: { name: 'Refloat Glow', version: v }, line });

assert.equal(rfNumber('1.2.3-rf263'), 263); assert.equal(rfNumber('1.3.1-rf36'), 36); assert.equal(rfNumber('1.2.3'), null);
// up to date: nothing to say
assert.deepEqual(checkCompat(glow('1.2.3-rf263')), []);
assert.deepEqual(checkCompat(glow('1.3.1-rf36', '1.3')), []);
assert.deepEqual(checkCompat({ ...glow('1.2.3-rf263'), fw: fw(6, 6) }), []);
// old RF Glow: the features it lacks, fix = package
let r = checkCompat(glow('1.2.3-rf210'));
assert.equal(r.length, 1); assert.equal(r[0].fix, 'package'); assert.match(r[0].what, /Kick horn, Jump log don't work/);
r = checkCompat(glow('1.2.3-rf150'));
assert.match(r[0].what, /Air time, Kick horn, Jump log/);
r = checkCompat(glow('1.3.1-rf20', '1.3'));
assert.match(r[0].what, /Jump log doesn't work/);
// stock Refloat: what needs RF Glow
r = checkCompat({ fw: fw(6, 5), pkg: { name: 'Refloat', version: '1.2.1' }, line: '1.2' });
assert.equal(r.length, 1); assert.equal(r[0].fix, 'package'); assert.match(r[0].what, /need RF Glow/);
// old firmware: horn needs 6.05 (the Android tester's case), plus the package line
r = checkCompat({ fw: fw(6, 2), pkg: { name: 'Refloat', version: '1.1.0' }, line: '', unsupported: true }, 'fw');
assert.equal(r.length, 2); assert.equal(r[0].fix, 'firmware'); assert.match(r[0].what, /6\.05 or newer \(this board: 6\.02\)/);
assert.match(r[1].what, /isn't supported/);
// horn off for another reason (Lisp memory): the horn's own message, no fix button
r = checkCompat(glow('1.2.3-rf263'), 'memory', "The board's Lisp memory is too full");
assert.equal(r.length, 1); assert.equal(r[0].fix, ''); assert.match(r[0].what, /Lisp memory/);
// no package at all
r = checkCompat({ fw: fw(6, 5), pkg: null, packageMissing: true });
assert.match(r[0].what, /No Refloat package/);
console.log('compat: all tests passed');

// which RF Glow line a board gets offered: only boards already on Refloat 1.3
// get 1.3; Float / Refloat 1.1, 1.2.x and unknown-format versions get 1.2.3
const { refloatLine } = await import('../src/board.js');
assert.equal(refloatLine('1.1.0'), '1.2');      // Float / Refloat 1.1
assert.equal(refloatLine('1.0.2'), '1.2');
assert.equal(refloatLine('1.2.1'), '1.2');
assert.equal(refloatLine('1.3.1'), '1.3');
r = checkCompat({ fw: fw(6, 5), pkg: { name: 'Refloat', version: '1.1.0' }, line: '1.2' });
assert.match(r[0].what, /Recommended: RF Glow 1\.2\.3/);
r = checkCompat({ fw: fw(6, 5), pkg: { name: 'Refloat', version: '1.3.1' }, line: '1.3' });
assert.doesNotMatch(r[0].what, /Recommended/);
console.log('compat: line choice tests passed');
