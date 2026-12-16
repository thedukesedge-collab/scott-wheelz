# LCM Flasher

Windows tool to flash an LCM (HK32F030MF4P6 light module, Floatwheel ADV200:
XRV, GTV, PintV) with an ST-Link: **Choose file... → FLASH LCM**.

Download **LCM_Flasher.exe** from the
[lcm-flasher release](https://github.com/thedukesedge-collab/scott-wheelz/releases/tag/lcm-flasher)
(built by `.github/workflows/lcm_flasher.yml` with Python, pyocd 0.34 and the
HK32 chip pack inside). Only the ST-Link USB driver (STSW-LINK009) is needed.

Does what ALCM's `flash.bat` does (`pyocd erase -c`, `pyocd load`), then
reads the flash back to verify it. The SLCM bootloader and update path are
not touched by this tool beyond writing the file you choose.

Script use: `LCM_Flasher.pyw` with Python + `pyocd~=0.34.0` and the HK32
`.pack` next to it (or next to the .hex).

## Changes

- **2.6** (2026-11-30): Mac version (`LCM_Flasher-mac-arm64.zip` for Apple
  Silicon, `LCM_Flasher-mac-intel.zip` for Intel Macs, built on GitHub's Mac
  runners). Mac specifics: music and jingles through `afplay` (built into
  macOS; jingles play over the music), label-drawn buttons (macOS ignores
  button colors), Menlo font, settings in ~/Library/Application Support/
  LCM_Flasher, no ST-Link driver needed. Windows unchanged.
- **2.5** (2026-11-28): fix: CHECK CONNECTION said "LCM firmware without
  bootloader" on a running SLCM. On the HK32F030M the vector table offset
  (FLASH->INT_VEC_OFFSET, 0x600 while the SLCM app runs) also moves reads of
  the first flash bytes (same as noted in the SLCM's vp_enter_bootloader(),
  r40), so the bootloader's slot read back as the app's. The check now reads
  the offset first (still read only). Verify resets the chip first if the
  offset is active, so the read-back can't be fooled the same way.
- **2.4** (2026-11-28): 8-bit loading bar: chunky beveled blocks in a pixel
  frame, blinking block at the front, percentage in the middle, caption
  (CONNECTING / ERASING CHIP / LOADING / VERIFYING / COMPLETE) and a KB
  counter that follows the bytes as they're written and verified. Button
  blips removed so the music loop isn't restarted by clicks (Windows plays
  one sound at a time); only the success / error jingles remain.
- **2.3** (2026-11-28): "Glow Loader" twice as long (16 bars, ~27 s): new
  B section (F G Em Am | F G E E) with its own melody, a driving bass line
  and a drum fill back into the top. The loop is seamless: note tails at
  the end are folded onto the start.
- **2.2** (2026-11-28): CONNECTION panel: ST-LINK row (found on USB) and
  LCM row (the ST-Link reached the chip), plus what's on the LCM now (SLCM
  with bootloader / without bootloader / bootloader only / empty). Runs at
  start and from CHECK CONNECTION. It attaches without halting or resetting
  the LCM and only reads. Shows the ST-Link's voltage reading when it has one.
- **2.1** (2026-11-28): "keygen" look: dark neon screen, starfield,
  color-cycling logo, sine scroller with credits, segmented progress bar, and
  an original 8-bit tune "Glow Loader" (`chiptune.py`, made in code, nothing
  sampled) with success / error jingles. MUSIC ON/OFF in the top right
  corner, remembered. Flashing unchanged from 2.0. CI opens the window and
  takes a screenshot (artifact `window-test`).
- **2.0** (2026-11-28): flashing runs in its own process, so a stuck ST-Link
  can't freeze the window (Cancel button, 180 s limit, 45 s without any
  response = stopped). ST-Link check on start. Read-back verify. Checks the
  chosen file: refuses update images (`.bin`, app-only `.hex`) and files that
  don't fit the LCM, says whether it has the bootloader (SLCM.hex). Plain
  errors (no ST-Link, ST-Link in use, can't reach the LCM, didn't verify),
  pyocd log under Details, Copy details. Remembers the last file.
- **1.x** (2026-11-17): first version; pyocd ran inside the window process,
  so a hung ST-Link froze the window.
