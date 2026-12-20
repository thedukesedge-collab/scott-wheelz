# Onewheel drop-top fender bases

3D-printable fender bases that carry an XR drop-top style wing, so a stock XR
drop-top center fender clips onto Pint-format boards. This branch only holds
the print files; it is separate from the Refloat Glow firmware on `main`.

All files are STL, oriented flat (baseplate level, screw holes vertical) and
ready to slice.

## XR / Atom (`xrwing_atom.pint_base/`) - front v104 / rear v87 (straight + WTF)

| Folder | Wing tilt (inward) | For |
|---|---|---|
| `straight-rail/` | 4.0° front and rear | Straight rails (e.g. Floatwheel Atom) |
| `wtf-rail/` | 0.5° front and rear | WTF rails (3.5° bend at each end) |

- Wing, ribs and bar from the XR drop-top base, kept in their original
  positions so the center fender clips on.
- Screw holes: countersunk, slotted ±0.75 mm side to side (1.5 mm travel).
  Front holes 197 mm apart, rear 198.5 mm.
- Front: light bar notch 1.8 mm deep, measured from the (extended) footpad end
  face; footpad end face extended 0.85 mm (bottom) to 0.6 mm (top).
- Front: whole plate top 1 mm lower, flat edge to edge (no slope or steps);
  countersinks re-cut 1 mm deeper to match.
- Front cable guard: 34.8 mm below the rail top, tire-side face 1.75 mm
  (middle) to 17.95 mm (corners) from the screw line, sloping smoothly up into
  the wing (no rib); v88 re-surfaces the inside of the wing base as one faired surface: no crease at the wing bend, no fin at the guard ends, rounded rib bottoms; v89 also straightens the inside of the wing corners (no line from the rib to the wing edge) and smooths out the bump at the top of the straight wing-end edges; v91 fairs the wing-end edges so they run smoothly from the straight section into the top of the wing; v92 removes a 0.06 mm ledge where the wing fillet meets the plate top (footpad side); v93 trims the curled lip at the top of each wing end so the end edge is straight and vertical all the way up (no overhang).
- Front wing set 2.25 mm toward the light bar notch.
- Rear: splash lip 3.75 mm. Rear v84: wing-end overhang trimmed so the end edges are straight to the top, matching front v93. Rear v85: plate top lowered 0.8 mm to 7.0 mm above the rail, flat edge to edge, countersinks re-cut to match (wing height unchanged).
- Rail strips 18 mm wide at the tire end, flush with the rail.

## Pint ext adapter (`pint-ext-adapter/`) - front v9, rear v7

Fits the same center fender on extended rails (12.6" hole to hole instead of
11.5") with a 1/2" taller tire: wing raised 7 mm and moved 14 mm toward the
tire on each side, 1° inward tilt.

Built on the same base as XR / Atom v83 (slotted holes, 1.8 mm light bar
notch, moved and longer front cable guard, 3.75 mm rear splash lip, 18 mm
rail strips); only the wing differs.

## Pint wing on the Atom base (`pintwing_atom.pint_base/`) - front v10 (straight) / v10 (WTF), rear v1

For a Pint center fender on the XR / Atom base. The Pint wing (from the
aftermarket Pint DTF model) is placed so its clip bar sits exactly where the
XR wing's bar is (same height, same distance from the light bar notch / footpad,
same lean), with its contour continued down to the base.

| Folder | Matches |
|---|---|
| `straight-rail/` | XR / Atom straight-rail wing (4.0°) |
| `wtf-rail/` | XR / Atom WTF wing (0.5°) |

Same base as XR / Atom front v104 / rear v87 (slotted holes, footpad fixes,
1 mm lower plate, cable guard 1.75 mm from the screw line, 3.75 mm rear lip).
Front v2 wing moved 1 mm toward the light bar notch along with the XR wing; front v3 removes the wing-to-plate fillet ledge; straight front v4 trims the wing-end overhang flush (WTF had none).

### Front v95 (XR) / Pint wing front v5 (straight) + v4 (WTF)
- Cable guard back at the v85 position in the middle (tire face 4.75 mm from the screw line); corners 2 mm further from the tire than v85.
- Cable guard bottom 2.8 mm longer than v85 (34.6 mm below the rail top), clearing the bumper's light bar bracket.
- Cable guard 2 mm longer side to side at each end (ends at x 27.2 / 194.8).
- Light bar notch narrowed 0.5 mm per side (59 mm wide), still 1.8 mm deep.
- Everything else kept: faired wing, no guard-to-wing rib, 1 mm lower plate, trimmed wing ends, fillet-ledge fix.

### Front v96 (XR) / Pint wing front v6 (straight) + v5 (WTF)
- Cable guard bottom corners rounded to a larger radius (~12 mm), similar to the stock Pint guard. Nothing else changed from v95.

### Front v97 (XR) / Pint wing front v7 (straight) + v6 (WTF)
- Cable guard corners back at the exact v85 position (the extra 2 mm corner pull-back from v95 is reverted); middle still at v85.
- Cable guard 1.3 mm shorter than v95/v96: bottom 1.5 mm below v85 (33.3 mm below the rail top).
- Keeps the 2 mm longer guard ends, larger rounded guard corners, 59 mm notch and all wing/plate work.

### Front v98 (XR) / Pint wing front v8 (straight) + v7 (WTF)
- Cable guard bottom corners squared off with a small 3 mm round, like the stock Pint guard (replaces the large v97 rounding). Nothing else changed from v97.

### Front v99 (XR) / Pint wing front v9 (straight) + v8 (WTF)
- Cable guard bottom corner round increased from 3 mm to 4.5 mm. Nothing else changed.

### Front v100 (XR) / Pint wing front v10 (straight) + v9 (WTF)
- Whole cable guard moved 0.5 mm toward the tire (tire face 5.25 mm from the screw line in the middle).
- Guard narrowed 0.75 mm per side (ends at x 28.0 / 194.0). 4.5 mm corner round kept.

### XR WTF front v101
- WTF front only: wing moved 4.2 mm further toward the light bar notch for tire clearance (5.2 mm total from the original placement). Guard, plate, notch and everything else unchanged from v100; inside of the wing re-faired for the new position.

### Pint wing WTF front v10
- WTF only: wing moved 3 mm further toward the light bar notch for tire clearance. Everything else unchanged from v9.

### XR front v102 (straight + WTF)
- Both center ribs rebuilt as clean straight ribs: constant 3.5 mm width from the guard top to the rounded cap, mirror-identical left and right (the old ribs had a wider, offset lower section that printed crooked).
- Guard-to-wing transition on the inside re-faired as one smooth surface (removes the faceted strip and seam line where the guard meets the wing).
- Guard, plate, notch, wing position and outside of the wing unchanged from v100 / v101.

### XR front v103 (straight + WTF)
- Guard-to-wing transition faired further: one even curve from the guard face into the wing, the same all the way across between the ribs (no waviness side to side), starting 2 mm below the plate bottom. Curvature at the join is about 4-5x gentler than v100.
- Ribs, guard, plate, notch and wing position unchanged from v102.

### Wing rule (applies from front v104 / rear v87 on)
The XR wing is an exact copy of the original wing file. It may only be moved or re-angled; base and cable guard changes never reshape it.

### XR front v104 (straight + WTF)
- Wing (everything above the original plate top, incl. ribs and the inner seat pocket) is the original wing, moved straight toward the light bar notch only (1.0 mm straight / 5.2 mm WTF vs v85) - surface matches the original to 0.000 mm. Fixes the extra material at the bottom of the inside wing that kept the center fender from seating on v103.
- Wing kept at its original height; the plate top is still lowered 1 mm (wing root carried straight down to it).
- Guard-to-wing slope is now made only in the base below the wing: smooth curve from the guard face into the wing's original bottom edge.
- Guard, plate, notch, holes and wing-end trim unchanged.

### XR rear v86 (straight + WTF)
- Same rule: original wing untouched (v85's plate drop had slightly squeezed the wing root, up to ~0.2 mm). Plate top still 7.0 mm above the rail, countersinks recut.

### XR front v105 (straight, for approval - v104 kept)
- Wing-to-plate seam blended: the wing's own root curve now continues down to the lowered plate top as one smooth fillet (no 1 mm vertical step / lip), on the outside and on the inside of both end ears.
- Changes are confined to the root band (plate top up to 38.4 mm, within ~2.5 mm of the root); everything above is identical to v104, as are the plate top, holes, guard, notch and all outer dimensions.

### XR front v106 (straight, for approval - v105 and v104 kept)
- v105 plus the underside: the cable guard's back face now runs into the plate bottom as one clean, even blend along its full length (the ragged step/lip where the old slope met the plate bottom is gone; blend tapers into the guard ends). A tiny trapped internal void near the right guard end was filled.
- Changes confined to the guard-to-plate-bottom band (z 30.4-33.6, within ~6 mm of the guard); guard face below, plate bottom beyond, wing, plate top, holes and all outer dimensions unchanged.

### XR rear v87 (straight + WTF)
- Rear wing is now the exact same original wing as the front (incl. the inside seat pocket's lower wall the center fender locks into), same angle, only moved rigidly into the rear position; matches the original to <0.01 mm3. Rear end trim, 7.0 mm plate height, holes and everything below the plate unchanged.
- Under the restored pocket wall the plate's tire-side edge runs straight down to the plate bottom (as on the original XR base).

### XR rear v88 (straight + WTF; v87 kept)
- Local cleanup of the tire-side face at both wing ends: the notch/lobe and stray steps between the plain wing end and the seat-pocket lower wall are rebuilt as one smooth surface that follows the surrounding contour; the small steps where the wing meets the plate top on the inside of both end ears are blended.
- Nothing changed between x 36 and 186 (seat pocket, ribs, bar) or anywhere above 23.2 mm; footpad side, plate, holes and outer dimensions unchanged.

### XR rear v89 (straight + WTF; replaces v88, v87 kept)
- Both wing ends on the tire side shaved back to the plain wing face (no leftover lump/taper); the lower seat-pocket lip stays across the middle and now ends in a short smooth ramp about 28-40 mm in from each end.
- Shave only (no material added); nothing changed between x 40 and 182 or above 21.6 mm.

### XR rear v90 (straight; replaces v89, v87 kept)
- Polish pass: outside wing-to-plate seam blended into one smooth fillet (same method as front v105); tire-side face below the seat-pocket corner faired along its length (lip-end ramps, plate-edge steps and the underside outline under the lip smoothed), ribs untouched.
- Nothing above 19.1 mm changed (wing, pocket corner, ribs, bar); plate top, holes and outer dimensions unchanged.

### XR WTF front v107 / rear v91 (+3 mm wing height; v104 / v89 kept)
- Whole WTF wing raised exactly 3 mm by adding a straight vertical band at its base (above the plate top), so the center fender sits 3 mm further from the tire. Wing shape, angle (WTF 0.5 deg in from original) and position along the board are unchanged - the wing above the band matches the original raised 3 mm.
- Plate, plate-top height, holes, guard, light bar notch and footprint unchanged; inner guard-to-wing slope (front) and the plate edge under the pocket lip (rear) now run up to the raised wing. Rear keeps the v89 end shaving and inside-ear blends.

### WTF XR Wing Tire Hugger (`xrwing_atom.pint_base/wtf-rail-tire-hugger/`)
- The lower WTF variant, kept as its own version: wing at the standard height (sits closer to the tire). Front = former WTF front v104, rear = former WTF rear v89.
- The regular WTF set in `wtf-rail/` is now the +3 mm version (front v108 / rear v92).


### XR WTF front v108 / rear v92 (+3 mm, seam fix; v107 / v91 kept)
- Same 3 mm lift as v107 / v91, done a better way. The old vertical band was cut through the rounded wing root, which left thin vertical fins and a step at the top and bottom of the band (the ribbed stripe along the base). Now the wing's straight lower section is stretched smoothly by 3 mm instead (front z 38.6-45, rear 13.2-19.6, eased in and out).
- The root fillet into the plate is intact and continuous. Everything above the stretch (wing top, pocket, ribs, bar, angle) is the exact same shape, just 3 mm higher, and the top height matches v107 / v91.
- Plate, holes, guard, ends and footprint are unchanged from the Tire Hugger versions (front v104 / rear v89). Watertight.

### XR WTF rear v93 (+3 mm lift, wing tilted 1.5° toward the tire; v92 kept)
- Tester feedback on rear v92: corners tuck in fine, but the center of the center fender sits slightly proud on the rear side and doesn't grip hard. Rear wing tilted 1.5° inward (toward the tire) to pull the center in.
- Tilted rigidly about the top of the wing root (z 13.2), eased in smoothly through the lift section up to z 22.6. Above that the wing keeps the exact same shape. The plate, holes, guard and root fillet are unchanged.
- At the clip lip the wing moves about 1.2-1.4 mm toward the tire, and the top edge sits about 0.3 mm lower from the tilt. Front unchanged (v108).

### BTG (Big Tire Gang) Pint extended rails: front v1 / rear v1 (`xrwing_atom.pint_base/btg-rail/`)
- For Pints on extended BTG rails. The bolt pattern and footpad fit are the same as the WTF version; the tire is 1/2" bigger, so 1/4" (6.35 mm) more at the top.
- Wings are 7.85 mm taller than the WTF +3 mm versions (6.35 mm plus 1.5 mm margin), 10.85 mm above the Tire Hugger originals in total. Built from the Tire Hugger front v104 / rear v89 as one smooth stretch of the wing's straight lower section (front z 38.6-45, rear 13.2-19.6), eased in and out, with no bands and no seams.
- Everything above the stretch (wing top, center-fender pocket, ribs, bar) keeps its exact shape, just raised. The plate, holes, guard and root fillet are unchanged.
- Rear includes the same 1.5° inward tilt as WTF rear v93.
- Heights: front 100.5 mm, rear 70.3 mm. Watertight.

### XR WTF rear v94 (from v93; v93 kept)
- Wing moved 2 mm back on its base, away from the tire. It's eased through the root (z 10.45-15), so the plate, holes and guard don't move and the wing keeps its exact shape, 1.5° tilt and height.
- Tire clearance: on the tire side below the center-fender pocket, the sharp outward corners and ledges are rounded off (up to about 1.3 mm), and the lower wing and root are smoothed. The ribs, pocket and clip geometry are untouched. Watertight.


### XR WTF rear v95 (from v94; v94 kept)
- Same cleanup as Mattix BTG v4. It removes the folded, overlapping surfaces at the wing root that print as small spikes between the rail strip and the cable guard, at both ends on the tire side. The root band was rebuilt as one clean solid, and the crevice tip there was blended smooth.
- The footpad edge is still sharp and square. Plate, slots, guard, wing, the 1.5° inward tilt and the 2 mm back shift are all unchanged. Height is 62.4 mm. Watertight.
### Mattix BTG: front v1 / rear v1 (`xrwing_atom.pint_base/mattix-btg/`)
- A separate model with extra tire clearance, based on the WTF +3 mm set (front v108 / rear v94).
- Both wings have 5 mm of total lift (2 mm more than WTF +3). Each is a single smooth stretch of the wing's straight lower section; everything above it (top, pocket, ribs, bar) keeps its exact shape.
- Wings moved apart 3.5 mm in total: front 1.5 mm back from the tire (eased through the root), rear 2 mm back (from v94). The center fender still has to span them, so this is the full 3.5 mm budget.
- Tire side, front and rear: the sharp outward corners and ledges below the center-fender pocket are rounded off for clearance (up to about 1.3 mm), and the lower wing and root are smoothed.
- Rear keeps v94's 1.5° inward tilt. The plate, holes and guard are unchanged on both. Heights: front 94.7 mm, rear 64.4 mm. Watertight.

### Mattix BTG front v2 / rear v2 (v1 kept)
- Smoothing pass focused on where the wing base meets the base plate. The small notch and ledge on the footpad side of the root (the visible seam) is now one continuous fillet from the plate into the wing along the full length. The lower wing and root are also smoothed on both sides.
- The plate's footpad-side edge stays square, and the screw slots, plate ends, flat plate top, ribs and everything above the pocket are untouched. The tire side is essentially unchanged, so clearance isn't affected. Watertight.

### Mattix BTG front v3 / rear v3 (v1 and v2 kept)
- Fixes the small spikes that printed on the tire side between the strip and the cable guard, near both ends (about x 21-24 mm and 198-202 mm). They came from folded, overlapping surfaces in the mesh (self-intersections) at the wing root. The folds date back to the Tire Hugger base, and the v2 polish made them worse, so slicers printed them as thin blades.
- The root band (front z 31.5-41.8, rear z 6.4-15.5) has been rebuilt as one clean solid along the full length: no self-intersections and no thin blades. It's also smoother than v2.
- The footpad-side edge was restored exactly, so it's still a sharp, straight edge where it meets the footpad. Screw slots, ribs, plate, guard and everything above the pocket are unchanged. Clearance, lift and the rear's 1.5° tilt are the same as v2. Watertight.

### Mattix BTG front v4 / rear v4 (v3 kept)
- Front: removes the small nub at the top of the crevice between the cable guard and the rail strip, at both ends (about x 20-24 mm and 198-202 mm, tire side). The crevice tip and the bump beside it are blended into one smooth curve. That nub was a separate leftover from v3's spike fix, which only rebuilt the folds.
- Rear: the same spot only had a shallow dip, with no nub. It got the same light blend.
- Nothing else changed: footpad edge, slots, plate, guard, wing, clearance and tilt are the same as v3. Watertight.
