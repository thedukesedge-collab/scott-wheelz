// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Refloat Glow, 2026. See FORK_NOTES.md.
// Refloat Glow: hands-free horn (tail kicks), see kick_horn.h.

#include "kick_horn.h"

#include <string.h>

float kick_horn_threshold(uint8_t sensitivity) {
    return sensitivity >= 2 ? 3.0f : sensitivity == 1 ? 4.5f : 6.0f;
}

void kick_horn_init(KickHorn *k) {
    memset(k, 0, sizeof(*k));
    k->t_fire = -100.0f;
}

bool kick_horn_update(
    KickHorn *k, float now, bool counting, bool fire_ok, float pitch_fwd, float thr
) {
    float dt = k->init ? now - k->t_last : 0.0f;
    k->t_last = now;
    if (!counting || !k->init || dt < 0.0f || dt > KICK_HORN_GAP_S) {
        k->init = counting;
        k->down = false;
        k->count = 0;
        k->base = pitch_fwd;
        k->dev = 0.0f;
        return false;
    }

    k->dev = pitch_fwd - k->base;
    if (!k->down) {
        // follow the riding angle, but not into a dip
        if (k->dev < thr * 0.5f && k->dev > -thr) {
            k->base += (pitch_fwd - k->base) * (dt / (KICK_HORN_TAU_S + dt));
        }
        if (k->dev > thr) {
            k->down = true;
            k->t_down = now;
        }
        if (k->count && now - k->t_first > KICK_HORN_WINDOW_S) {
            k->count = 0;
        }
        return false;
    }

    // in a dip: too long = braking, starts over
    if (now - k->t_down > KICK_HORN_MAX_S) {
        k->count = 0;
        if (k->dev < thr * 0.4f) {
            k->down = false;
        }
        return false;
    }
    if (k->dev >= thr * 0.4f) {
        return false;
    }

    // back level: one kick
    k->down = false;
    if (k->count == 0 || now - k->t_first > KICK_HORN_WINDOW_S) {
        k->count = 1;
        k->t_first = now;
    } else {
        k->count++;
    }
    if (k->count < KICK_HORN_KICKS) {
        return false;
    }
    k->count = 0;
    if (!fire_ok || now - k->t_fire < KICK_HORN_COOLDOWN_S) {
        return false;
    }
    k->t_fire = now;
    return true;
}
