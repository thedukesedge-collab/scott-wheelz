<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
# BRAKING icon: performance rotor + caliper (picked 2026-12-31, not built yet)

For the RIDE MODES BRAKING slider. The slider keeps its name BRAKING
(user, 2026-12-31: not "BRAKES"). Original drawing, 32 x 32 viewBox.

- Rotor (green #39ff7a), center (15, 17): outer ring r 11, inner ring
  r 5.2, hub r 2.2, five tiny hub bolts on r 3.7. Thin outlines
  (1.1 large, 1.5 at app size).
- Large: two staggered rings of tiny drilled holes (r 8.9 every 30 deg,
  r 7.0 offset 15 deg) and six curved slots; none under the caliper.
  App size (26 px): eight dots on r 8 instead, so it stays clean.
- Caliper (purple #b14cff) at the top-right angle, from -82 to -8 deg,
  radius 7.4 to 13.2 (well over the rotor face), one inner pad line.
  No bolt dots.

```js
function brakingIcon(small) {  // small = the 26 px slider icon
  const cx = 15, cy = 17, G = '#39ff7a', P = '#b14cff', w = small ? 1.5 : 1.1;
  const p = (r, deg) => { const a = deg * Math.PI / 180; return (cx + r * Math.cos(a)).toFixed(2) + ' ' + (cy + r * Math.sin(a)).toFixed(2); };
  const under = d => { d = ((d % 360) + 360) % 360; return d >= 278 && d <= 352; };
  const dot = (r, d, rr, filled) => '<circle cx="' + (cx + r * Math.cos(d * Math.PI / 180)).toFixed(2) + '" cy="' + (cy + r * Math.sin(d * Math.PI / 180)).toFixed(2) + '" r="' + rr + '"' + (filled ? ' fill="' + G + '" stroke="none"' : ' stroke="' + G + '" stroke-width="0.6"') + '/>';
  let s = '<g fill="none" stroke-linecap="round" stroke-linejoin="round">';
  s += '<circle cx="15" cy="17" r="11" stroke="' + G + '" stroke-width="' + w + '"/>';
  s += '<circle cx="15" cy="17" r="5.2" stroke="' + G + '" stroke-width="' + w * 0.9 + '"/>';
  s += '<circle cx="15" cy="17" r="2.2" stroke="' + G + '" stroke-width="' + w * 0.9 + '"/>';
  for (let i = 0; i < 5; i++) s += dot(3.7, i * 72 - 90, 0.45, true);
  if (!small) {
    for (let i = 0; i < 12; i++) { if (!under(i * 30)) s += dot(8.9, i * 30, 0.42); if (!under(i * 30 + 15)) s += dot(7.0, i * 30 + 15, 0.42); }
    for (let i = 0; i < 6; i++) {
      const a1 = i * 60 + 20, a2 = i * 60 + 44;
      if (!under(a1) && !under(a2)) s += '<path d="M' + p(6.2, a1) + ' Q' + p(8.4, (a1 + a2) / 2 - 8) + ' ' + p(10.1, a2) + '" stroke="' + G + '" stroke-width="0.55" stroke-opacity="0.8"/>';
    }
  } else for (let i = 0; i < 8; i++) { const d = i * 45 + 22; if (!under(d)) s += dot(8, d, 0.6, true); }
  const a0 = -82, a1 = -8, ro = 13.2, ri = 7.4;
  s += '<path d="M' + p(ri, a0) + ' L' + p(ro, a0) + ' A' + ro + ' ' + ro + ' 0 0 1 ' + p(ro, a1) + ' L' + p(ri, a1) + ' A' + ri + ' ' + ri + ' 0 0 0 ' + p(ri, a0) + ' Z" stroke="' + P + '" stroke-width="' + (small ? 2 : 1.6) + '"/>';
  if (!small) s += '<path d="M' + p(ri + 1.4, a0 + 9) + ' A' + (ri + 1.4) + ' ' + (ri + 1.4) + ' 0 0 1 ' + p(ri + 1.4, a1 - 9) + '" stroke="' + P + '" stroke-width="0.9" stroke-opacity="0.8"/>';
  return s + '</g>';
}
```
