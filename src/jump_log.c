// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Refloat Glow, 2026. See FORK_NOTES.md.
// Refloat Glow (rf263): JUMP LOG flight recorder, see jump_log.h.

#include "jump_log.h"

#include <string.h>

void jump_log_init(JumpLog *j, JumpSample *ring) {
    memset(j, 0, sizeof(*j));
    j->ring = ring;
}

static int16_t clamp16(float v) {
    if (v > 32767.0f) {
        return 32767;
    }
    if (v < -32768.0f) {
        return -32768;
    }
    return (int16_t) (v < 0.0f ? v - 0.5f : v + 0.5f);
}

static float absf(float v) {
    return v < 0.0f ? -v : v;
}

static void let_go(JumpLog *j) {
    j->held = false;
    j->after = 0;
    j->count = 0;  // start a fresh recording
    j->head = 0;
    j->read_at = 0.0f;
    j->landed = false;
}

void jump_log_sample(
    JumpLog *j, float now, float pitch, float setpoint, float erpm, float current, uint8_t flags
) {
    if (!j->ring) {
        return;
    }
    if (j->held) {
        // keep the jump for the app; let it go if nobody downloads it
        bool reading = j->read_at > 0.0f && now - j->read_at < JUMP_LOG_READ_S;
        if (!reading && now - j->held_at > JUMP_LOG_HOLD_S) {
            let_go(j);
        } else {
            return;
        }
    }
    if (absf(current) > absf(j->peak_current)) {
        j->peak_current = current;
    }
    if (now < j->t_next) {
        return;
    }
    // next sample on the 50 Hz grid (no catch-up bursts after a pause)
    j->t_next = now - j->t_next < 1.0f ? j->t_next + 1.0f / JUMP_LOG_HZ : now + 1.0f / JUMP_LOG_HZ;
    if (j->t_next <= now) {
        j->t_next = now + 1.0f / JUMP_LOG_HZ;
    }

    JumpSample *s = &j->ring[j->head];
    s->pitch = clamp16(pitch * 10.0f);
    s->setpoint = clamp16(setpoint * 10.0f);
    s->erpm = clamp16(erpm / 4.0f);
    s->current = clamp16(j->peak_current * 10.0f);
    s->g = j->g;
    s->flags = (flags & (JUMP_LOG_F_PADS | JUMP_LOG_F_SLIP | JUMP_LOG_F_RUN)) |
        (j->airborne ? JUMP_LOG_F_AIR : 0);
    j->peak_current = 0.0f;
    j->head = (j->head + 1) % JUMP_LOG_N;
    if (j->count < JUMP_LOG_N) {
        j->count++;
    }

    if (j->landed) {
        j->landed = false;
        j->air_ms = j->land_ms;
        j->after = JUMP_LOG_AFTER;
    } else if (j->after > 0) {
        j->after--;
        if (j->after == 0) {
            j->held = true;
            j->held_at = now;
            j->read_at = 0.0f;
            j->seq++;
        }
    }
}

void jump_log_air(JumpLog *j, float g, bool airborne, uint16_t landed_ms) {
    float v = g * 50.0f;
    j->g = v > 255.0f ? 255 : v < 0.0f ? 0 : (uint8_t) v;
    j->airborne = airborne;
    if (landed_ms > 0 && !j->held) {  // a jump while one is held is only counted by MAX AIR
        j->land_ms = landed_ms;
        j->landed = true;
    }
}

static void put16(uint8_t *b, uint16_t v) {  // big endian, like the rest of the VESC protocol
    b[0] = v >> 8;
    b[1] = v & 0xFF;
}

int jump_log_reply(JumpLog *j, const uint8_t *req, int req_len, uint8_t *out, int max, float now) {
    if (max < JUMP_LOG_HEADER) {
        return 0;
    }
    uint16_t off = 0, n = 0;
    bool want = j->ring && j->held && req_len >= 4 && (uint16_t) (req[0] << 8 | req[1]) == j->seq;
    if (want) {
        off = (uint16_t) (req[2] << 8 | req[3]);
        if (off == 0xFFFF) {
            let_go(j);  // the app has it
            want = false;
            off = 0;
        } else {
            j->read_at = now > 0.0f ? now : 0.001f;
        }
    }
    if (want && off < j->count) {
        n = j->count - off;
        if (n > JUMP_LOG_CHUNK) {
            n = JUMP_LOG_CHUNK;
        }
        int room = (max - JUMP_LOG_HEADER) / JUMP_LOG_SAMPLE_BYTES;
        if (n > room) {
            n = room;
        }
    }
    out[0] = 1;  // version
    out[1] = j->ring ? (j->held ? 1 : 0) : 0xFF;  // 0xFF: log off (no memory)
    put16(&out[2], j->seq);
    put16(&out[4], j->air_ms);
    out[6] = JUMP_LOG_HZ;
    put16(&out[7], j->held ? j->count : 0);
    put16(&out[9], off);
    out[11] = (uint8_t) n;
    // index (oldest = 0) of the sample where MAX AIR saw the landing
    put16(&out[12], j->count > JUMP_LOG_AFTER ? j->count - JUMP_LOG_AFTER - 1 : 0);
    uint8_t *p = &out[JUMP_LOG_HEADER];
    uint16_t first = (uint16_t) ((j->head + JUMP_LOG_N - j->count) % JUMP_LOG_N);
    for (uint16_t i = 0; i < n; i++) {
        const JumpSample *s = &j->ring[(first + off + i) % JUMP_LOG_N];
        put16(&p[0], (uint16_t) s->pitch);
        put16(&p[2], (uint16_t) s->setpoint);
        put16(&p[4], (uint16_t) s->erpm);
        put16(&p[6], (uint16_t) s->current);
        p[8] = s->g;
        p[9] = s->flags;
        p += JUMP_LOG_SAMPLE_BYTES;
    }
    return JUMP_LOG_HEADER + n * JUMP_LOG_SAMPLE_BYTES;
}
