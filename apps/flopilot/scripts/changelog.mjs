// SPDX-License-Identifier: GPL-3.0-or-later
// CHANGELOG.md -> what's new in the app (user, 2027-01-01: "every time the app updates
// please include a change log"). The newest day's section, one short line per entry
// (its first sentence). Used by build-www (WHAT'S NEW in the app) and the Android
// workflow (the APK's release notes, shown by APP UPDATE).
import { readFileSync } from 'node:fs';

export function latestNews(md, max = 30) {
  const lines = md.split('\n');
  let start = -1;
  for (let i = lines.length - 1; i >= 0; i--) if (/^## \d{4}-\d{2}-\d{2}/.test(lines[i])) { start = i; break; }
  if (start < 0) return null;
  const date = lines[start].slice(3).trim();
  const items = [];
  let cur = null;
  for (let i = start + 1; i < lines.length && !/^## /.test(lines[i]); i++) {
    const l = lines[i];
    if (/^- /.test(l)) { if (cur) items.push(cur); cur = l.slice(2).trim(); }
    else if (cur !== null && /^\s+\S/.test(l)) cur += ' ' + l.trim();
    else if (cur !== null && !l.trim()) { items.push(cur); cur = null; }
  }
  if (cur) items.push(cur);
  // a day with a "### What's new" list: those lines, as written for riders
  const wn = lines.findIndex((l, i) => i > start && /^### what.s new/i.test(l));
  const end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  if (wn > 0 && (end < 0 || wn < end)) {
    const out = [];
    for (let i = wn + 1; i < lines.length && !/^#{2,3} /.test(lines[i]); i++) if (/^- /.test(lines[i])) out.push(lines[i].slice(2).trim());
    if (out.length) return { date, items: out.slice(0, max) };
  }
  const short = t => {
    t = t.replace(/\*\*/g, '').replace(/`/g, '');
    const m = /^(.+?[.!?])(\s|$)/.exec(t);
    let s = (m ? m[1] : t).trim();
    if (s.length > 170) s = s.slice(0, 167).replace(/\s+\S*$/, '') + '…';
    return s;
  };
  return { date, items: items.map(short).slice(0, max) };
}

// node scripts/changelog.mjs -> the lines for release notes
if (/changelog\.mjs$/.test(process.argv[1] || '')) {
  const n = latestNews(readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8'));
  if (n) console.log("What's new (" + n.date + '):\n' + n.items.map(x => '- ' + x).join('\n'));
}
