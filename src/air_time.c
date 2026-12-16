// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Refloat Glow, 2026. See FORK_NOTES.md.
// Refloat Glow: MAX AIR jump detector on the controller, see air_time.h.

#include "air_time.h"

#include <string.h>

void air_time_init(AirTime *a) {
    memset(a, 0, sizeof(*a));
    a->period = 1.0f / 30.0f;
}

static void cancel(AirTime *a) {
    a->airborne = false;
    a->wobble = 0;
}

uint16_t air_time_update(AirTime *a, float now, bool running, float g) {
    float dt = a->t_last > 0.0f ? now - a->t_last : 0.0f;
    a->t_last = now;
    if (dt > 0.0f && dt < AIR_TIME_GAP_S) {
        a->period += (dt - a->period) * 0.1f;
    }

    if (!running || dt > AIR_TIME_GAP_S) {
        cancel(a);
        return 0;
    }

    if (a->hold) {
        a->hold = g < AIR_TIME_LOW_G;
        return 0;
    }
    if (!a->airborne) {
        if (g < AIR_TIME_LOW_G) {
            a->airborne = true;
            a->wobble = 0;
            a->t0 = now;
            a->t_low = now;
        }
        return 0;
    }

    if (g < AIR_TIME_LOW_G) {
        a->t_low = now;
        a->wobble = 0;
        if (now - a->t0 > AIR_TIME_MAX_S) {
            cancel(a);  // not a jump (or the board fell): ignore
            a->hold = true;
        }
        return 0;
    }
    if (g < AIR_TIME_LAND_G && ++a->wobble <= AIR_TIME_WOBBLE) {
        return 0;  // spin / grab: still in the air for now
    }

    // landed (or a wobble that lasted too long: back on the ground)
    bool landed = g >= AIR_TIME_LAND_G;
    float s = a->t_low - a->t0 + a->period;
    cancel(a);
    if (!landed || s < AIR_TIME_MIN_S || s > AIR_TIME_MAX_S) {
        return 0;
    }
    uint16_t ms = (uint16_t) (s * 1000.0f + 0.5f);
    a->seq++;
    a->ring_ms[a->seq % AIR_TIME_RING] = ms;
    if (ms > a->best_ms) {
        a->best_ms = ms;
    }
    a->total_ms += ms;
    return ms;
}

int air_time_pack(const AirTime *a, uint8_t *buf) {
    int i = 0;
    buf[i++] = 1;  // version
    buf[i++] = a->seq >> 8;
    buf[i++] = a->seq & 0xFF;
    buf[i++] = a->best_ms >> 8;
    buf[i++] = a->best_ms & 0xFF;
    buf[i++] = a->total_ms >> 24;
    buf[i++] = (a->total_ms >> 16) & 0xFF;
    buf[i++] = (a->total_ms >> 8) & 0xFF;
    buf[i++] = a->total_ms & 0xFF;
    for (int k = 0; k < AIR_TIME_RING; k++) {
        uint16_t ms = a->ring_ms[(uint16_t) (a->seq - k) % AIR_TIME_RING];
        buf[i++] = ms >> 8;
        buf[i++] = ms & 0xFF;
    }
    return i;
}
