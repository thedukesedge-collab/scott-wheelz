#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
# Part of Refloat Glow, 2026. See FORK_NOTES.md.
# Host test of the light module (ALCM VP) settings in src/lcm.c: clamping,
# EEPROM pack/unpack, and the exact LCM poll reply bytes ALCM reads.
# lcm.c/lcm.h are copied next to small stub headers, since quoted includes
# are looked up in the including file's own folder first.
set -e
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
cp -r "$here/stub/." "$work/"
cp "$here/../../src/lcm.c" "$here/../../src/lcm.h" "$here/../../src/battery_curve.c" "$here/../../src/battery_curve.h" "$here/test.c" "$work/"
gcc -Wall -Wno-unused-parameter -I"$work" "$work/test.c" "$work/lcm.c" "$work/battery_curve.c" -lm -o "$work/t"
"$work/t"
cp "$here/../../src/air_time.c" "$here/../../src/air_time.h" "$here/air_test.c" "$work/"
gcc -Wall -I"$work" "$work/air_test.c" "$work/air_time.c" -o "$work/air"
"$work/air"
cp "$here/../../src/kick_horn.c" "$here/../../src/kick_horn.h" "$here/kick_test.c" "$work/"
gcc -Wall -I"$work" "$work/kick_test.c" "$work/kick_horn.c" -lm -o "$work/kick"
"$work/kick"
alcm="$here/../../lcm/alcm/Library/HK32F030Mxx_Library_V1.1.6/HK32F030M_Project"
gcc -Wall -include stdint.h -I"$alcm/inc" "$here/timer_test.c" "$alcm/src/timer.c" -o "$work/timer"
"$work/timer"
rm -rf "$work"
