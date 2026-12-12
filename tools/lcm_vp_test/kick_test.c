// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Refloat Glow, 2026. See FORK_NOTES.md.
// Host test of the hands-free horn detector (src/kick_horn.c), 30 Hz samples.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>

#include "kick_horn.h"

static int bad;
#define CHECK(c)                                                                                   \
    do {                                                                                           \
        if (!(c)) {                                                                                \
            printf("kick test FAILED line %d: %s\n", __LINE__, #c);                                \
            bad++;                                                                                 \
        }                                                                                          \
    } while (0)

// pitch(t): riding angle 2 deg plus the given shape; returns how often it fired
typedef float (*Shape)(float t);
static int run(Shape f, float secs, bool fire_ok, float thr) {
    KickHorn k;
    kick_horn_init(&k);
    int fired = 0;
    for (float t = 0; t < secs; t += 1.0f / 30.0f) {
        fired += kick_horn_update(&k, 10.0f + t, true, fire_ok, 2.0f + f(t), thr);
    }
    return fired;
}

// a kick: a 0.25 s dip of `a` deg
static float kick(float t, float at, float a) {
    float x = t - at;
    return x > 0 && x < 0.25f ? a * sinf(x / 0.25f * 3.14159f) : 0.0f;
}
static float three_kicks(float t) {
    return kick(t, 2.0f, 7) + kick(t, 2.45f, 7) + kick(t, 2.9f, 7);
}
static float two_kicks(float t) {
    return kick(t, 2.0f, 7) + kick(t, 2.45f, 7);
}
static float slow_kicks(float t) {
    return kick(t, 2.0f, 7) + kick(t, 3.0f, 7) + kick(t, 4.0f, 7);
}
static float small_kicks(float t) {
    return kick(t, 2.0f, 3) + kick(t, 2.45f, 3) + kick(t, 2.9f, 3);
}
static float nose_dips(float t) {
    return -three_kicks(t);
}
static float brake(float t) {
    return t > 2.0f && t < 4.0f ? 8.0f : 0.0f;
}
static float hills(float t) {
    return 5.0f * sinf(t * 0.6f);
}  // slow slope changes
static float six_kicks(float t) {
    return three_kicks(t) + three_kicks(t - 1.0f);
}
static float twelve_kicks(float t) {
    return six_kicks(t) + six_kicks(t - 3.0f);
}

int main(void) {
    float med = kick_horn_threshold(1);
    CHECK(run(three_kicks, 5, true, med) == 1);
    CHECK(run(three_kicks, 5, false, med) == 0);  // not moving: counts, never fires
    CHECK(run(two_kicks, 5, true, med) == 0);
    CHECK(run(slow_kicks, 6, true, med) == 0);  // spread over 2 s: no
    CHECK(run(small_kicks, 5, true, med) == 0);  // 3 deg, under MED
    CHECK(run(small_kicks, 5, true, kick_horn_threshold(2)) == 0);  // exactly HIGH: no
    CHECK(run(nose_dips, 5, true, med) == 0);  // wrong way
    CHECK(run(brake, 6, true, med) == 0);
    CHECK(run(hills, 20, true, med) == 0);
    CHECK(run(six_kicks, 6, true, med) == 1);  // cooldown: one horn
    CHECK(run(twelve_kicks, 9, true, med) == 2);  // again after the cooldown
    if (bad) {
        return 1;
    }
    printf("kick test OK\n");
    return 0;
}
