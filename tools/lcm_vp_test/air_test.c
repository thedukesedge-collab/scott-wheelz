// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Refloat Glow, 2026. See FORK_NOTES.md.
// Host test of the MAX AIR detector (src/air_time.c), 30 Hz samples.
#include "air_time.h"

#include <assert.h>
#include <stdio.h>

static AirTime a;
static float t;
static uint16_t run(float secs, bool running, float g) {
    uint16_t got = 0;
    for (float e = 0; e < secs - 1e-4f; e += 1.0f / 30.0f) {
        t += 1.0f / 30.0f;
        uint16_t ms = air_time_update(&a, t, running, g);
        if (ms) got = ms;
    }
    return got;
}

int main(void) {
    air_time_init(&a);
    t = 10.0f;
    assert(run(2.0f, true, 1.0f) == 0);  // riding
    assert(run(0.5f, true, 0.1f) == 0);  // in the air
    uint16_t ms = run(0.1f, true, 2.5f);  // landing
    assert(ms >= 470 && ms <= 540);
    assert(a.seq == 1 && a.best_ms == ms && a.total_ms == ms);

    // short hop under 0.25 s: not counted
    run(1.0f, true, 1.0f);
    assert(run(0.15f, true, 0.2f) == 0 && run(0.1f, true, 2.0f) == 0 && a.seq == 1);

    // a 180 mid-air (2 samples at 0.9 g) still one jump
    run(1.0f, true, 1.0f);
    run(0.3f, true, 0.2f); run(0.066f, true, 0.9f); run(0.3f, true, 0.2f);
    ms = run(0.1f, true, 2.0f);
    assert(ms >= 640 && ms <= 740 && a.seq == 2);

    // carving / pumping (0.7-1.2 g): nothing
    for (int i = 0; i < 20; i++) { run(0.2f, true, 0.7f); run(0.2f, true, 1.2f); }
    assert(a.seq == 2);

    // not running (carried, flywheel, fault mid-air): nothing
    assert(run(0.5f, false, 0.0f) == 0 && run(0.1f, false, 2.0f) == 0);
    run(0.4f, true, 0.1f);
    assert(run(0.1f, false, 2.0f) == 0 && a.seq == 2);

    // dropped from a stand (low g > 3 s): ignored
    run(1.0f, true, 1.0f);
    assert(run(3.5f, true, 0.0f) == 0 && run(0.1f, true, 3.0f) == 0 && a.seq == 2);

    // pack: newest first
    uint8_t b[AIR_TIME_PACK_LENGTH];
    assert(air_time_pack(&a, b) == AIR_TIME_PACK_LENGTH);
    assert(b[0] == 1 && b[1] == 0 && b[2] == 2);
    assert(((b[9] << 8) | b[10]) == a.ring_ms[2 % AIR_TIME_RING]);
    assert(((b[11] << 8) | b[12]) == a.ring_ms[1]);
    printf("air time tests passed\n");
    return 0;
}
