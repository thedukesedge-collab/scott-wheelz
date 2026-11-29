# Refloat Glow

[![CI](https://github.com/thedukesedge-collab/scott-wheelz/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thedukesedge-collab/scott-wheelz/actions/workflows/ci.yml)
[![License: GPL v3](https://img.shields.io/badge/license-GPL--3.0--or--later-blue.svg)](LICENSE)

An unofficial modification of [Refloat](https://github.com/lukash/refloat), the VESC package for self-balancing boards, focused on lights, sound and a friendlier app. The balance algorithms are Refloat's, unchanged.

> [!WARNING]
> This firmware runs vehicles that can cause serious injury. Modified firmware may behave unexpectedly, including loss of balance or motor control. Back up your config, test with the wheel off the ground first, and ride at your own risk. No warranty.

## Features

- **App UI:** a Neon Future themed interface with an onboarding tour, ride stats (top speed, max duty, max air) and tune slots.
- **Sound:** a horn and boot / ride melodies played through the motor, plus a melody editor.
- **Lights:** simple controls for controller-driven LEDs and light modules (LCM), built on Refloat's own LED settings.
- **SLCM light firmware:** a light module firmware based on ALCM, updatable over Bluetooth from the package.
- **Safety helpers:** footpad watchdog (sensor fault protection), optional max speed limiter, remote tilt capped at 4°.
- **Updates:** check for new releases from the package, or switch back to stock Refloat.

## Repository layout

| Path / branch | What |
| --- | --- |
| `main` | Refloat Glow based on Refloat **1.2.3** |
| `rfg-1.3` | Refloat Glow based on Refloat **1.3.1** (e.g. Floatwheel Atom) |
| `lcm/` | SLCM light module firmware, bootloader and the Windows flasher |
| `flopilot` | FloPilot, the iOS / Android companion app |
| `tools/` | Simulator, tests and build checks |

Changes from upstream are listed in [FORK_NOTES.md](FORK_NOTES.md); modified files are marked *"Modified by Refloat Glow"*.

## Downloads

| Build | For | Where |
| --- | --- | --- |
| Rider releases | Riding, after bench review | [Releases](https://github.com/thedukesedge-collab/scott-wheelz/releases), tags `v1.2.3-rfN` / `v1.3.x-rfN` |
| `dev-build` / `dev-build-1.3` | Bench testing only | Pre-releases of the same names |
| `lcm-latest` | SLCM firmware | Pre-release `lcm-latest` |
| `refloat-stock` | Unmodified Refloat | Pre-release `refloat-stock` |

Pick the line that matches the Refloat version on your board (1.2.x or 1.3.x) so your tune carries over.

## Building

Requires `gcc-arm-embedded` 13+, `make` and `vesc_tool`.

```sh
make                                   # vesc_tool in $PATH
make VESC_TOOL=/path/to/vesc_tool      # or point to it
```

Release process and bench checklist: [RELEASING.md](RELEASING.md). Upstream build and development docs: [doc/](doc/index.md).

## Credits

- **Refloat** by Lukáš Hrázký ([lukash](https://github.com/lukash)) and contributors.
- **Float** by Mitch Lustig, Dado Mista and Nico Aleman, based on work by Benjamin Vedder.
- **ALCM** light module firmware by [Mitchell White](https://github.com/MrTheConductor/alcm).
- Other third-party code: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Refloat Glow is not an official Refloat release and is not affiliated with or endorsed by the Refloat developers. Please report issues here, not to Refloat. Developed with AI assistance.

## License

GNU GPL v3.0 or later, the same as Refloat ([LICENSE](LICENSE)). Every build names the commit it was built from.
