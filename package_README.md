# Refloat Glow 1.3

*A custom Refloat remix*

**Refloat Glow is a vibe-coded fork of [Refloat](https://github.com/lukash/refloat) 1.3.1.** Riding behavior is stock Refloat 1.3.1; a separate Refloat Glow line based on Refloat 1.2.3 is still maintained. All the changes below were made with an AI coding assistant on top of Refloat. All credit for the package itself goes to **Lukáš Hrázký (lukash)**, the author of Refloat, and to the original Float authors (Mitch Lustig, Dado Mista, Nico Aleman, based on work by Benjamin Vedder). Licensed under GPL-3.0. Not an official Refloat release, so please don't report Refloat Glow issues to the Refloat project.

*Refloat Glow is an unofficial side project, built for fun, to make a few things simpler, like the LED controls. It's not an official Refloat release.*

*None of this would be possible without all the hard work Lukáš Hrázký (lukash) and the Refloat community have put into Refloat. Thank you!*

## New in Refloat Glow
- **Haptic horn**: a big HORN bar on the main screen. Works out of the box: if your Haptic Feedback strengths are lower (Refloat's default Vibrate Strength is 0), the horn uses its own minimums (beep 2.5 V, vibrate 8 A); higher settings are kept. Hold or tap it: full haptics while riding (up to 3 s per press), tone only when idle (up to 2 s). A heat budget allows repeated taps as long as it stays safe. Real pushback and alerts always override it. If the app disconnects, the horn stops within 0.5 s.
- **TILT slider** on the main screen: +-4 deg remote tilt that springs back to 0 when released. The package hard-caps remote tilt at +-4 deg.
- **Neon Future main screen**: neon green/purple digital theme, segmented speedometer (reads any speed, gauge to 40 mph) with a duty ring, TOP SPEED / MAX DUTY ride peaks (free spin filtered out), TRIP / LIFE inside the dial, a battery bar that fades from green to red, and a full-screen layout. Tap the engine icon for °C / °F.
- **Side view**: detailed board drawing (tire, hub, fender, nose footpad that lights up when engaged, NOSE/TAIL).
- **Front (roll) view**: the nose block with its lightbar slides up the tire as the nose rises.
- **Footpad view**: the ADC1/ADC2 halves glow when engaged.
- **Pull-up panel**: collapses to a handle; Tunes / Control / Mixer / Data / Board Style live in a panel that snaps open or closed. The main screen shrinks to fit above it.
- **Board Style tab**: Straight, WTF or ATOM rails, treaded or slick tire, FLIP.
- **Horn settings** (Control tab, horn only): SIMPLE (strength / volume / pitch) or ADVANCED, with safe limits.
- **MIXER tab**: 10 real-note tiles (E4 to G5). LIVE: tap to play notes on the board (when idle). REC: your first tap starts a 5 s recording with a moving playhead, gaps are kept as rests (2 s max per note); SAVE your melodies.
- **Boot melody**: plays when the board is ready. Default 1-2-3, or pick one of your saved melodies in the MY MELODIES window. A sound budget keeps the motor from playing tones for long stretches.
- **LEDS tab** (only for ADV200 controllers — XRV, GTV, PintV — with the light module flashed to the ALCM VP firmware; does nothing on other controllers or stock LCM firmware): headlights and status bar (idle / riding brightness, kept in sync with Refloat's LED settings), full-screen windows per section, LCM test beep, LCM firmware updates from the app (hold "LCM firmware tools" at the bottom of the tab for 2 s; offered only when the LCM reports the ALCM VP bootloader build, installed once with an ST-Link; every package carries the matching LCM firmware), idle / riding / snooze / boot / shutdown animations, color and beeper, all set from the app.
- **Free-spin limiter** (optional, min 40 mph): gently caps tire speed only while it's spinning free; braking always works.
- **DATA tab**: live graph or plain text.

A full-featured self-balancing skateboard package.

## New in 1.3
This version reworks a lot of the core control mechanisms and adds Setpoint Smoothing to all Tilts. Due to this, boards will behave slightly differently and tunes might need adjusting.

Changelog highlights:
- Reworked internal timing for better vibration rejection and more consistent tune behavior across setups
- Setpoint Smoothing for all Tilts (ATR, Torque Tilt, Brake Tilt, Turn Tilt, Remote)
- Torque normalization via motor Flux Linkage (firmware 6.06+)
- New and more consistent Reverse Stop
- Fullscreen remote overlay in package UI
- ...and many more features and fixes

For more details, read the [1.3 release post](https://pev.dev/t/refloat-version-1-3/2995).

## Support the project
I invest a lot of time and energy into the development and testing of Refloat. If you would like to support the development, here's [a few options to do so](https://riddimrider.one/donate/).

## Installation
### Upgrading
Back up your package config just in case (either by **Backup Configs** on the Start page, or by saving the XML in **Refloat Cfg**).

Unless upgrading from 1.0, an automatic config restore will pop up, confirm it. If this fails, restore the manual backup.

### Fresh Installation
If doing a fresh board installation, you need to do the **motor** and **IMU** calibration and configuration. If you install the package before that, you need to disable the package before running the **motor** _calibration_ and re-enable it afterwards.

For a detailed guide, read the [Initial Board Setup guide on pev.dev](https://pev.dev/t/initial-board-setup-in-vesc-tool/2190).

On (legacy) firmware 6.02, the **Low and High Tiltback voltages** in the **Specs** tab of **Refloat Cfg** need to be set according to your battery specs.

## Disclaimer
**Use at your own risk!** Electric vehicles are inherently dangerous, authors of this package shall not be liable for any damage or harm caused by errors in the software. Not endorsed by the VESC project.

## Credits
Refloat author: Lukáš Hrázký (lukash). All credit for Refloat goes to him.

Refloat Glow changes: vibe-coded with an AI coding assistant.

Original Float package authors: Mitch Lustig, Dado Mista, Nico Aleman

## Downloads and Changelogs
Refloat: [https://github.com/lukash/refloat/releases](https://github.com/lukash/refloat/releases)

Refloat Glow: [https://github.com/thedukesedge-collab/scott-wheelz](https://github.com/thedukesedge-collab/scott-wheelz)
