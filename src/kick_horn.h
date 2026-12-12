// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Refloat Glow, 2026. See FORK_NOTES.md.
// Refloat Glow: hands-free horn (rf224). Three quick tail kicks (the trailing
// end dipped down and back, each under KICK_HORN_MAX_S) within
// KICK_HORN_WINDOW_S sound the horn as beep-beep x3. Runs in the low-priority
// aux thread (30 Hz) and only READS the pitch: nothing here changes balance,
// motor commands or config. Pitch, not roll, so speed wobbles (roll) can't
// set it off; one bump, pothole or a brake (a long dip) can't either.
#pragma once

#include <stdbool.h>
#include <stdint.h>

#define KICK_HORN_KICKS 3
#define KICK_HORN_WINDOW_S 1.5f  // first to last kick
#define KICK_HORN_MAX_S 0.6f  // a longer dip is braking, not a kick
#define KICK_HORN_COOLDOWN_S 2.5f
#define KICK_HORN_GAP_S 0.2f  // a longer gap between samples starts over
#define KICK_HORN_TAU_S 0.8f  // level baseline (riding angle) smoothing
#define KICK_HORN_MIN_ERPM 500.0f  // riding only: fires above this (counts below too)

// sensitivity 0 LOW / 1 MED / 2 HIGH: how far (deg) the tail must dip
float kick_horn_threshold(uint8_t sensitivity);

typedef struct {
    bool init;
    bool down;  // in a kick (dip above the threshold)
    uint8_t count;  // kicks in the current window
    float base;  // smoothed riding pitch (deg, travel direction)
    float dev;  // last dip from it (deg, + = tail down)
    float t_down;  // start of the current dip
    float t_first;  // first kick of the window
    float t_last;  // last sample
    float t_fire;  // last time it fired
} KickHorn;

void kick_horn_init(KickHorn *k);

// one sample: now (s); counting = balancing in normal mode; fire_ok = riding
// (moving), only then does it fire; pitch_fwd = pitch (deg) in the direction
// of travel, + = trailing end down; thr = kick_horn_threshold(). Returns true
// when the horn should sound.
bool kick_horn_update(
    KickHorn *k, float now, bool counting, bool fire_ok, float pitch_fwd, float thr
);
