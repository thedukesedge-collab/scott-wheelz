# Fonts

`RFGBatteryDigits-Regular.ttf` (used by the package's battery bar, embedded in
`ui.qml.in` as base64) is a **Modified Version** of **Orbitron Medium**
(Copyright 2018 The Orbitron Project Authors,
https://github.com/theleagueof/orbitron), licensed under the **SIL Open Font
License 1.1** (`OFL-Orbitron.txt`). "Orbitron" is a Reserved Font Name, so
the modified font is renamed "RFG Battery Digits".

Changes: subset to the characters the battery bar shows (`0-9 . % V / -`
and space), hinting and layout features dropped, renamed; the copyright and
license fields are kept in the font's name table.

Made with fontTools from the `@fontsource/orbitron` 5.3.0 file
`orbitron-latin-500-normal.woff`:

```python
from fontTools.ttLib import TTFont
from fontTools import subset
f = TTFont("orbitron-latin-500-normal.woff")
o = subset.Options(); o.flavor = None; o.layout_features = []; o.hinting = False
o.name_IDs = [0, 1, 2, 3, 4, 6, 13, 14]; o.notdef_outline = True
s = subset.Subsetter(o); s.populate(text="0123456789.%V/ -"); s.subset(f)
# then name IDs 1/4 = "RFG Battery Digits", 3 / 6 renamed, 13 = OFL notice
f.flavor = None; f.save("RFGBatteryDigits-Regular.ttf")
```
