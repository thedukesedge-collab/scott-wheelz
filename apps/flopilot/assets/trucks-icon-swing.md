<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
# TRUCKS icon: swing version (picked 2026-12-31, not built yet)

For the RIDE MODES TRUCKS slider (turn tilt). Replaces the current
one-way lean when built. 32 x 32 viewBox, same truck drawing as
`trucks-icon.svg` (simplified):

- Bold center truck, always drawn (stroke-width 2.4).
- Two ghost copies of the hanger + wheels, rotated equally both ways
  about (16, 19.5), stroke-opacity 0.35, stroke-width 1.6.
- Swing per side = 0.8 + 17.2 x (30 - v) / 30 degrees for slider value
  v 0-30: about 18 deg at loosest, 9.4 at stock (15), still visible at
  29, nearly merged (0.8 deg) at 30.
- Color: amber #ffb020 below 15, green #39ff7a at 15, cyan #2bd9ff
  above 15. Pivot and baseplate stay purple #b14cff.
- No bushing circle.

```js
const HANG = '<rect x="1" y="9" width="5" height="10" rx="2"/><rect x="26" y="9" width="5" height="10" rx="2"/><path d="M6 14h2.5M23.5 14h2.5"/><path d="M9.5 12H22.5L23.5 13.5Q19.5 14.2 18 17L17.2 19.5H14.8L14 17Q12.5 14.2 8.5 13.5Z"/>';
const BASE = '<g stroke="#b14cff"><path d="M16 19.5v2.5"/><path d="M12 22h8l1.2 3.5H10.8z"/></g>';
const col = v => (v < 15 ? '#ffb020' : v > 15 ? '#2bd9ff' : '#39ff7a');
const swing = v => 0.8 + 17.2 * (30 - v) / 30;
function trucksIcon(v) {  // v = slider 0-30
  const c = col(v), a = swing(v).toFixed(1);
  const ghost = ['-', ''].map(s => '<g transform="rotate(' + s + a + ' 16 19.5)" stroke-opacity="0.35" stroke-width="1.6">' + HANG + '</g>').join('');
  return '<g fill="none" stroke="' + c + '" stroke-linecap="round" stroke-linejoin="round">' + ghost + '<g stroke-width="2.4">' + HANG + '</g></g>'
    + '<g fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + BASE + '</g>';
}
```
