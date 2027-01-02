// SPDX-License-Identifier: GPL-3.0-or-later
// APP UPDATE (src/appupdate.js): the build number in the GitHub release title
import assert from 'node:assert/strict';
globalThis.window = {};
const { buildOf, available, mine } = await import('../src/appupdate.js');
assert.equal(buildOf({ name: 'FloPilot Android 1.0.123 (test build)' }), 123);
assert.equal(buildOf({ name: 'FloPilot Android (test build)', body: 'FloPilot Android test build 1.0.87 from abc1234' }), 87);
assert.equal(buildOf({ name: 'FloPilot Android (test build)' }), null);
assert.equal(buildOf(null), null);
assert.equal(available(), false);  // store builds / web: no card
window.FP_BUILD = 120;
assert.equal(available(), true); assert.equal(mine(), 120);
console.log('appupdate: all tests passed');
// WHAT'S NEW from CHANGELOG.md
{
  const { latestNews } = await import('./changelog.mjs');
  const md = '# log\n\n## 2026-12-31 (Thu)\n- old entry.\n\n## 2027-01-01 (Fri)\n\n### What\'s new\n- New: a thing.\n- Fixed: b thing.\n\n### Details\n- Long technical entry that goes on.\n  More lines.\n';
  const n = latestNews(md);
  assert.equal(n.date, '2027-01-01 (Fri)');
  assert.deepEqual(n.items, ['New: a thing.', 'Fixed: b thing.']);
  const n2 = latestNews('## 2027-01-02 (Sat)\n- First sentence here. Second one.\n  wraps.\n- Other.\n');
  assert.deepEqual(n2.items, ['First sentence here.', 'Other.']);
  const { readFileSync } = await import('node:fs');
  const real = latestNews(readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8'));
  assert.ok(real && real.items.length >= 1 && real.items.length <= 30, 'CHANGELOG.md has a What\'s new for the app');
  const { newsKey } = await import('../src/whatsnew.js');
  assert.notEqual(newsKey(n), newsKey(n2));
  const { notesOf } = await import('../src/appupdate.js');
  assert.deepEqual(notesOf({ body: 'FloPilot Android test build 1.0.9.\n\nWhat\'s new (2027-01-01 (Fri)):\n- New: a.\n- Fixed: b.' }), ['New: a.', 'Fixed: b.']);
  assert.deepEqual(notesOf({ body: 'no list' }), []);
}
console.log('whatsnew: all tests passed');
