// SPDX-License-Identifier: GPL-3.0-or-later
// Refloat Glow (1.2.3-rf264 / 1.3.1-rf37): light module diagnostics, see lcm_diag.h.
#include "lcm_diag.h"

#include <string.h>

static void reset_dt(LcmDiag *g) {
    g->dt_min = 1e9f;
    g->dt_max = 0.0f;
    g->dt_sum = 0.0f;
    g->dt_n = 0;
}

void lcm_diag_init(LcmDiag *g) {
    memset(g, 0, sizeof(*g));
    g->last = -1.0f;
    reset_dt(g);
}

void lcm_diag_poll(LcmDiag *g, float now, const uint8_t *buffer, unsigned int len) {
    if (g->last >= 0.0f && g->dt_n < 0xFFFF) {
        float dt = now - g->last;
        if (dt >= 0.0f) {
            if (dt < g->dt_min) {
                g->dt_min = dt;
            }
            if (dt > g->dt_max) {
                g->dt_max = dt;
            }
            g->dt_sum += dt;
            g->dt_n++;
        }
    }
    g->last = now;
    g->polls++;
    // bytes after the name's NUL, if any
    unsigned int i = 0;
    while (i < len && buffer[i] != '\0') {
        i++;
    }
    g->extra_len = 0;
    if (i < len) {
        unsigned int n = len - i - 1;
        if (n > LCM_DIAG_EXTRA) {
            n = LCM_DIAG_EXTRA;
        }
        memcpy(g->extra, &buffer[i + 1], n);
        g->extra_len = (uint8_t) n;
    }
}

static int put32(uint8_t *o, uint32_t v) {
    o[0] = (uint8_t) (v >> 24);
    o[1] = (uint8_t) (v >> 16);
    o[2] = (uint8_t) (v >> 8);
    o[3] = (uint8_t) v;
    return 4;
}

static int put16(uint8_t *o, uint16_t v) {
    o[0] = (uint8_t) (v >> 8);
    o[1] = (uint8_t) v;
    return 2;
}

static uint16_t ms16(float s) {
    float ms = s * 1000.0f;
    if (ms < 0.0f) {
        return 0;
    }
    if (ms >= 65535.0f) {
        return 0xFFFF;
    }
    uint32_t half = (uint32_t) (ms * 2.0f);  // round to nearest without libm
    return (uint16_t) ((half + 1) / 2);
}

int lcm_diag_reply(LcmDiag *g, float now, const char *name, int reset, uint8_t *out, int max) {
    if (max < LCM_DIAG_REPLY_MAX) {
        return 0;
    }
    int i = 0;
    out[i++] = 1;
    uint32_t age = 0xFFFFFFFFu;
    if (g->last >= 0.0f) {
        float a = (now - g->last) * 1000.0f;
        age = a < 0.0f ? 0 : (a > 4.0e9f ? 0xFFFFFFFEu : (uint32_t) a);
    }
    i += put32(&out[i], age);
    i += put32(&out[i], g->polls);
    i += put16(&out[i], g->dt_n);
    i += put16(&out[i], g->dt_n ? ms16(g->dt_min) : 0);
    i += put16(&out[i], g->dt_n ? ms16(g->dt_sum / g->dt_n) : 0);
    i += put16(&out[i], g->dt_n ? ms16(g->dt_max) : 0);
    out[i++] = g->extra_len;
    memcpy(&out[i], g->extra, g->extra_len);
    i += g->extra_len;
    int n = 0;
    while (name && n < 31 && name[n] != '\0') {
        n++;
    }
    out[i++] = (uint8_t) n;
    if (n > 0) {
        memcpy(&out[i], name, n);
        i += n;
    }
    if (reset) {
        reset_dt(g);
    }
    return i;
}
