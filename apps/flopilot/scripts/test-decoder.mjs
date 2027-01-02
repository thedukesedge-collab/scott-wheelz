// SPDX-License-Identifier: GPL-3.0-or-later
// VESC packet decoder (src/vesc.js): a long reply that lost bytes, or a data byte that
// only looks like a packet start, must not hold up the packets behind it
// (user, 2027-01-01: a new board stuck on STARTING after its motor settings were read).
import assert from 'node:assert/strict';
import { PacketDecoder, encodePacket } from '../src/vesc.js';

const got = [];
const d = new PacketDecoder(p => got.push(Array.from(p)));
const small = n => encodePacket(Uint8Array.from([50, n, 1, 2, 3]));
const big = Uint8Array.from({ length: 700 }, (_, i) => (i * 7 + 3) & 255);
const bigPkt = encodePacket(big);
const feed = (bytes, t, step = 20) => { for (let i = 0; i < bytes.length; i += step) d.add(bytes.slice(i, i + step), t); };

// 1. normal packets
feed(small(1), 0); feed(small(2), 0);
assert.deepEqual(got.map(p => p[1]), [1, 2]);

// 2. a long reply arriving slowly in 20-byte pieces (1 s): delivered whole
got.length = 0;
for (let i = 0, t = 1000; i < bigPkt.length; i += 20, t += 28) d.add(bigPkt.slice(i, i + 20), t);
assert.equal(got.length, 1); assert.equal(got[0].length, 700);

// 3. the same reply with 60 bytes lost in the middle, then live data: the live data gets
// through straight away, not after seconds
got.length = 0;
const cut = Uint8Array.from([...bigPkt.slice(0, 300), ...bigPkt.slice(360)]);
feed(cut, 5000);
feed(small(7), 5010); feed(small(8), 5110);
assert.deepEqual(got.map(p => p[1]), [7, 8], 'live packets after a broken long one: ' + JSON.stringify(got.map(p => p.length)));

// 4. a lone false start with nothing valid after it: dropped after the wait, then all is normal
got.length = 0;
d.add(Uint8Array.from([3, 0x10, 0x00, 9, 9, 9]), 20000);  // claims 4096 bytes
d.add(Uint8Array.from([1, 1]), 21000);
assert.equal(got.length, 0);
d.add(Uint8Array.from([1]), 22600);  // past the 2.5 s wait
feed(small(9), 22700);
assert.deepEqual(got.map(p => p[1]), [9]);
console.log('decoder: all tests passed');
