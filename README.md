# Onewheel drop-top fender bases

3D-printable fender bases that carry an XR drop-top style wing, so a stock XR
drop-top center fender clips onto Pint-format boards. This branch only holds
the print files; it is separate from the Refloat Glow firmware on `main`.

All files are STL, oriented flat (baseplate level, screw holes vertical) and
ready to slice.

## XR / Atom (`xrwing_atom.pint_base/`) - front v85, rear v83

| Folder | Wing tilt (inward) | For |
|---|---|---|
| `straight-rail/` | 4.0° front and rear | Straight rails (e.g. Floatwheel Atom) |
| `wtf-rail/` | 0.5° front and rear | WTF rails (3.5° bend at each end) |

- Wing, ribs and bar from the XR drop-top base, kept in their original
  positions so the center fender clips on.
- Screw holes: countersunk, slotted ±0.75 mm side to side (1.5 mm travel).
  Front holes 197 mm apart, rear 198.5 mm.
- Front: light bar notch 1.8 mm deep; cable guard 31.8 mm below the rail top,
  its tire-side face 4.75 mm (middle) to 20.95 mm (corners) from the screw
  line (v85: tucked 1 mm further from the tire, side to side); wing set 1.25 mm toward the light bar notch.
- Front v84: footpad end face extended 0.85 mm (bottom) to 0.6 mm (top) to
  close the gap to the footpad; plate top sloped down 0.8 mm at the footpad
  edge between the screw holes and the light bar notch.
- Rear: splash lip 3.75 mm.
- Rail strips 18 mm wide at the tire end, flush with the rail.

## Pint ext adapter (`pint-ext-adapter/`) - front v9, rear v7

Fits the same center fender on extended rails (12.6" hole to hole instead of
11.5") with a 1/2" taller tire: wing raised 7 mm and moved 14 mm toward the
tire on each side, 1° inward tilt.

Built on the same base as XR / Atom v83 (slotted holes, 1.8 mm light bar
notch, moved and longer front cable guard, 3.75 mm rear splash lip, 18 mm
rail strips); only the wing differs.

## Pint wing on the Atom base (`pintwing_atom.pint_base/`) - v1

For a Pint center fender on the XR / Atom base. The Pint wing (from the
aftermarket Pint DTF model) is placed so its clip bar sits exactly where the
XR wing's bar is (same height, same distance from the light bar notch / footpad,
same lean), with its contour continued down to the base.

| Folder | Matches |
|---|---|
| `straight-rail/` | XR / Atom straight-rail wing (4.0°) |
| `wtf-rail/` | XR / Atom WTF wing (0.5°) |

Same base as XR / Atom front v85 / rear v83 (slotted holes, footpad fixes,
cable guard 4.75 mm from the screw line, 3.75 mm rear lip).
