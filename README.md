# Refloat Glow

[![CI](https://github.com/thedukesedge-collab/scott-wheelz/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thedukesedge-collab/scott-wheelz/actions/workflows/ci.yml)
[![License: GPL v3](https://img.shields.io/badge/license-GPL--3.0--or--later-blue.svg)](LICENSE)

Refloat with full light control, motor sounds and a friendlier app. An unofficial modification of [Refloat](https://github.com/lukash/refloat) for self-balancing boards, for Refloat **1.2.3** (`main`) and **1.3.1** (`rfg-1.3`).

## What's new

- **Lights:** one simple screen for headlights, taillights and the status bar, built on Refloat's own LED settings. Works with controller-driven LEDs, Floatwheel LCMs and the SLCM firmware; the package detects which one the board has.
- **SLCM firmware:** light firmware for Floatwheel LCMs, based on [ALCM](https://github.com/MrTheConductor/alcm), updatable over Bluetooth from the package.
- **Sound:** a horn and boot / ride melodies played through the motor, with a melody editor.
- **App:** Neon Future theme, onboarding tour, ride stats (top speed, max duty, max air), tune slots, update check and a one-tap switch back to stock Refloat.
- **FloPilot:** an iOS / Android companion app (branch `flopilot`).

## What changes riding

The balance code (balance filter, PID, ATR, torque / turn / brake tilt, booster, footpad sensing) is Refloat's, unchanged. Riding-related differences:

| | 1.2.3 line | 1.3 line |
| --- | --- | --- |
| Remote tilt capped at 4° | ✓ | ✓ |
| IMU timeout fault and flywheel-off fix, backported from Refloat 1.3 | ✓ | in 1.3 already |
| Horn through the motor, only below 60 % duty | ✓ | ✓ |
| Footpad watchdog: warns about a sticking sensor; changes footpad settings only when you confirm, board stopped | ✓ | ✓ |
| Max speed limiter (sets VESC max ERPM): off unless you set it | ✓ | ✓ |

Settings are written only while the board is stopped. Every change is in [FORK_NOTES.md](FORK_NOTES.md), and changed files are marked *"Modified by Refloat Glow"*.

## Download

Pick the line that matches the Refloat on your board, so your tune carries over.

- **Releases:** tags `v1.2.3-rfN` / `v1.3.x-rfN` on [Releases](https://github.com/thedukesedge-collab/scott-wheelz/releases), published after a bench review.
- **Dev builds:** `dev-build`, `dev-build-1.3` and `lcm-dev`, for bench testing only.

> [!WARNING]
> This firmware runs vehicles that can cause serious injury, and modified firmware can behave unexpectedly. Back up your config, test with the wheel off the ground first and ride at your own risk. No warranty.

## Credits

Refloat Glow is built on other people's work:

- **Refloat** by Lukáš Hrázký ([lukash](https://github.com/lukash)) and the Refloat contributors.
- **Float** by Mitch Lustig, Dado Mista and Nico Aleman, based on work by Benjamin Vedder, creator of VESC.
- **ALCM** light firmware by Mitchell White ([MrTheConductor](https://github.com/MrTheConductor)).
- Other third-party code: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Not an official Refloat release, and not affiliated with or endorsed by its developers; please report issues here. Developed with AI assistance.

## Build and license

`make VESC_TOOL=/path/to/vesc_tool` with `gcc-arm-embedded` 13+. Releases: [RELEASING.md](RELEASING.md).

GNU GPL v3.0 or later, the same as Refloat ([LICENSE](LICENSE)). Every build names the commit it was built from.
