// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Refloat Glow, 2026. Host test for src/jump_log.c (JUMP LOG, rf263).
#include "../../src/jump_log.h"
#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static JumpSample ring[JUMP_LOG_N];
static int get16(const uint8_t *b) {
    return (int16_t) (b[0] << 8 | b[1]);
}

int main(void) {
    JumpLog j;
    uint8_t out[400];
    jump_log_init(&j, ring);
    float t = 10.0f;
    const float dt = 1.0f / 800.0f;  // main loop rate
    int air_on = 0, landed_at = -1, samples = 0;
    // 2 s of riding, 0.6 s in the air (pitch tips nose down), landing with a current spike
    for (int k = 0; k < 800 * 5; k++, t += dt) {
        float s = (t - 10.0f);
        bool air = s > 3.0f && s < 3.6f;
        if (k % 26 == 0) {  // aux thread ~30 Hz
            uint16_t ms = 0;
            if (air) {
                air_on = 1;
            }
            if (!air && air_on) {
                ms = 600;
                air_on = 0;
                landed_at = k;
            }
            jump_log_air(&j, air ? 0.1f : 1.0f, air, ms);
        }
        float cur = (s > 3.6f && s < 3.61f) ? -80.0f : 10.0f;  // landing spike, 10 ms
        uint16_t before = j.count;
        jump_log_sample(&j, t, air ? -(s - 3.0f) * 10.0f : 1.0f, 0.5f, 8000.0f, cur, 0x13);
        if (j.count != before) {
            samples++;
        }
    }
    assert(landed_at > 0);
    assert(j.held);
    assert(j.seq == 1 && j.air_ms == 600);
    // 50 Hz: about 4 s fit; the ring is full
    assert(j.count == JUMP_LOG_N);
    // header only
    int n = jump_log_reply(&j, NULL, 0, out, sizeof out, t);
    assert(n == JUMP_LOG_HEADER && out[0] == 1 && out[1] == 1 && get16(&out[2]) == 1);
    assert(get16(&out[7]) == JUMP_LOG_N && out[11] == 0);
    int land_idx = get16(&out[12]);
    assert(land_idx == JUMP_LOG_N - JUMP_LOG_AFTER - 1);
    // download it all in chunks
    int got = 0, peak = 0, air_flags = 0, land_flag_end = -1;
    while (got < JUMP_LOG_N) {
        uint8_t req[4] = {0, 1, (uint8_t) (got >> 8), (uint8_t) (got & 0xFF)};
        n = jump_log_reply(&j, req, 4, out, sizeof out, t);
        int c = out[11];
        assert(c > 0 && c <= JUMP_LOG_CHUNK && n == JUMP_LOG_HEADER + c * JUMP_LOG_SAMPLE_BYTES);
        assert(n + 2 <= 400);
        for (int i = 0; i < c; i++) {
            const uint8_t *p = &out[JUMP_LOG_HEADER + i * JUMP_LOG_SAMPLE_BYTES];
            if (get16(&p[6]) < peak) {
                peak = get16(&p[6]);
            }
            if (p[9] & JUMP_LOG_F_AIR) {
                air_flags++;
                land_flag_end = got + i;
            }
            assert((p[9] & 0x17) == 0x13);
            assert(get16(&p[4]) == 2000);  // 8000 ERPM / 4
        }
        if (got == 0 && getenv("JUMP_LOG_DUMP")) {  // first chunk, for the app's parser test
            FILE *f = fopen(getenv("JUMP_LOG_DUMP"), "wb");
            if (f) {
                fwrite(out, 1, (size_t) n, f);
                fclose(f);
            }
        }
        got += c;
    }
    assert(peak == -800);  // the 10 ms -80 A spike is kept (largest size between samples)
    assert(air_flags >= 25 && air_flags <= 34);  // ~0.6 s at 50 Hz
    // the landing index sits just after the last airborne sample (aux thread lag <= ~2 samples)
    assert(land_idx >= land_flag_end && land_idx <= land_flag_end + 3);
    // wrong seq: no samples
    uint8_t bad[4] = {0, 7, 0, 0};
    n = jump_log_reply(&j, bad, 4, out, sizeof out, t);
    assert(out[11] == 0);
    // held: new landings ignored, the sample stays frozen
    jump_log_air(&j, 1.0f, false, 500);
    jump_log_sample(&j, t + 1, 0, 0, 0, 0, 0);
    assert(j.held && j.air_ms == 600);
    // done -> let go, records again
    uint8_t done[4] = {0, 1, 0xFF, 0xFF};
    jump_log_reply(&j, done, 4, out, sizeof out, t + 1);
    assert(!j.held && j.count == 0);
    jump_log_sample(&j, t + 2, 0, 0, 0, 0, 0);
    assert(j.count == 1 && !j.landed);
    // not read: let go after the hold time
    jump_log_init(&j, ring);
    j.held = true;
    j.held_at = 100;
    j.count = 5;
    jump_log_sample(&j, 100 + JUMP_LOG_HOLD_S - 1, 0, 0, 0, 0, 0);
    assert(j.held);
    jump_log_sample(&j, 100 + JUMP_LOG_HOLD_S + 1, 0, 0, 0, 0, 0);
    assert(!j.held);
    // being read: kept past the hold time while reads continue
    j.held = true;
    j.held_at = 100;
    j.count = 5;
    j.read_at = 100 + JUMP_LOG_HOLD_S;
    jump_log_sample(&j, 100 + JUMP_LOG_HOLD_S + 2, 0, 0, 0, 0, 0);
    assert(j.held);
    // no memory: log off, reply says so
    jump_log_init(&j, NULL);
    jump_log_sample(&j, 1, 0, 0, 0, 0, 0);
    n = jump_log_reply(&j, NULL, 0, out, sizeof out, 1);
    assert(n == JUMP_LOG_HEADER && out[1] == 0xFF);
    printf(
        "jump_log: all tests passed (%d samples recorded, sizeof JumpSample %zu, ring %zu bytes)\n",
        samples,
        sizeof(JumpSample),
        sizeof ring
    );
    return 0;
}
