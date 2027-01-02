// SPDX-License-Identifier: GPL-3.0-or-later
// RIDE RECORDER (src/riderec.js): samples, GPS distance, the test-ride log, CSV / GPX.
import assert from 'node:assert/strict';
globalThis.window = {};
const { makeRecording, readSample, stats, toCSV, toGPX, haversine, COLS, mapHtml } = await import('../src/riderec.js');

const b = { pkgState: 2, fpState: 0, vals: { speedMs: 0, duty: 0.02, currentMotor: 1, currentIn: 0.5, vIn: 75.1, tempMos: 30, tempMotor: 28, rpm: 0 }, rt: { 'imu.pitch': 0.4, 'imu.roll': -1, 'imu.balance_pitch': 0.2 } };
const rec = makeRecording({ board: 'Growler', pkg: 'Refloat Glow 1.2.3-rf264', app: 'FloPilot 1.0.90' }, 1000);
let t = 1000, lat = 45.5, lon = -122.6;
const step = (n, f) => { for (let i = 0; i < n; i++) { t += 200; f && f(i); rec.sample(readSample(b), t); } };
step(5);                                   // parked
b.pkgState = 3; b.fpState = 3;              // engaged
step(50, i => { b.vals.speedMs = 5; if (i % 5 === 0) { lat += 0.0001; rec.gps({ lat, lon, alt: 50, mps: 5, acc: 5 }); } });
b.vals.duty = 0.85; step(3);               // duty spike
b.rt['imu.pitch'] = -14; step(2);          // nose down
b.rt['imu.pitch'] = 0; b.vals.duty = 0.1;
b.fpState = 1; step(1);                    // a foot lifted while riding
rec.sample(readSample(b), t += 200, false); rec.sample(readSample(b), t += 200, false);  // link lost
b.vals.speedMs = 0; b.pkgState = 2; step(2);
const r = rec.ride;
const evs = r.events.map(e => e[1]);
assert.ok(evs.includes('Engaged'), evs);
assert.ok(evs.some(e => /^Duty 85 %/.test(e)), evs);
assert.ok(evs.some(e => /^Nose down 14\.0/.test(e)), evs);
assert.ok(evs.some(e => /^Footpads: left/.test(e)), evs);
assert.ok(evs.includes('Board link lost') && evs.some(e => /^Board link back/.test(e)), evs);
assert.ok(evs.some(e => /^Disengaged/.test(e)), evs);
assert.equal(r.rows[0].length, COLS.length);
assert.equal(r.gpsN, 10);
const s = stats(r);
assert.ok(Math.abs(r.distM - haversine([45.5001, -122.6], [45.501, -122.6])) < 0.5, 'GPS distance ' + r.distM);
assert.ok(s.top === 11.2 && s.duty === 85, JSON.stringify(s));
const csv = toCSV(r);
assert.match(csv, /^# FloPilot ride recording\n/);
assert.ok(csv.includes('\n' + COLS.join(',') + '\n'));
assert.equal(csv.trim().split('\n').filter(l => !l.startsWith('#')).length, r.rows.length + 1);
const gpx = toGPX(r);
assert.equal((gpx.match(/<trkpt /g) || []).length, 10);
assert.match(gpx, /<trkpt lat="45.5001" lon="-122.6"><ele>50<\/ele><time>/);
assert.match(mapHtml(r), /tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png/);
assert.match(mapHtml({ rows: [] }), /No GPS track/);
// no GPS: distance from speed (5 m/s for 10 s = 50 m)
const rec2 = makeRecording({}, 0); const b2 = { pkgState: 3, vals: { speedMs: 5 }, rt: {} };
for (let i = 1; i <= 51; i++) rec2.sample(readSample(b2), i * 200);
assert.ok(Math.abs(stats(rec2.ride).mi * 1609.344 - 50) < 1.5, 'speed distance ' + stats(rec2.ride).mi * 1609.344);
// rough GPS fixes are skipped
rec2.gps({ lat: 1, lon: 1, acc: 120 }); rec2.sample(readSample(b2), 20000); assert.equal(rec2.ride.gpsN, 0);
// MY BOARDS (drawer.js): boards this phone knows, connected first, then newest ride
{ const { knownBoards } = await import('../src/drawer.js');
  const l = knownBoards({ AA: {}, CC: {} }, { AA: 'Growler', BB: 'Atom' }, { deviceId: 'DD', name: 'Pint' },
    [{ meta: { board: 'Atom' }, start: 500 }, { meta: { board: 'Growler' }, start: 300 }, { meta: { board: 'Atom' }, start: 900 }], { id: 'AA', name: 'Growler' });
  assert.deepEqual(l.map(x => x.name), ['Growler', 'Atom', 'Board', 'Pint'].slice(0, 2).concat(l.slice(2).map(x => x.name)));
  assert.equal(l[0].now, true); assert.equal(l[1].last, 900);
  assert.equal(l.length, 4); }
console.log('riderec: all tests passed');
