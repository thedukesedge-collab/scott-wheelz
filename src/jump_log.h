// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Refloat Glow, 2026. See FORK_NOTES.md.
// Refloat Glow (1.2.3-rf263, 1.3.1-rf36): JUMP LOG - a small flight recorder for landings.
// Keeps the last 4 s at 50 Hz (pitch, the angle the board aims for, wheel
// speed, motor current, g, footpads / wheelslip / airborne). When MAX AIR
// (air_time.h) counts a landing it records 0.8 s more, then holds that jump
// so the app can download it (command 133).
// Read only: it copies values that already exist; nothing here changes
// riding (no motor, balance or config writes). The buffer is allocated
// separately; if there is no memory for it the log is simply off.
#pragma once

#include <stdbool.h>
#include <stdint.h>

#define JUMP_LOG_N 200  // samples kept (4 s at 50 Hz)
#define JUMP_LOG_HZ 50
#define JUMP_LOG_AFTER 40  // samples recorded after the landing (0.8 s)
#define JUMP_LOG_HOLD_S 20.0f  // a held jump nobody downloads is let go after this
#define JUMP_LOG_READ_S 5.0f  // ...or this long after the app's last read
#define JUMP_LOG_CHUNK 32  // samples per reply (32 * 10 + 16 bytes)
#define JUMP_LOG_SAMPLE_BYTES 10
#define JUMP_LOG_HEADER 14  // reply bytes before the samples (after 101, 133)
// one allocation: the ring, then the reply buffer (101, 133, header, a chunk)
#define JUMP_LOG_ALLOC                                                                             \
    (JUMP_LOG_N * sizeof(JumpSample) + 2 + JUMP_LOG_HEADER + JUMP_LOG_CHUNK * JUMP_LOG_SAMPLE_BYTES)

// flags byte of a sample
#define JUMP_LOG_F_PADS 0x03  // footpad state (FS_NONE / LEFT / RIGHT / BOTH)
#define JUMP_LOG_F_SLIP 0x04  // Refloat's wheelslip flag
#define JUMP_LOG_F_AIR 0x08  // MAX AIR: in the air
#define JUMP_LOG_F_RUN 0x10  // balancing (normal mode)

typedef struct {
    int16_t pitch;  // balance pitch, 0.1 deg
    int16_t setpoint;  // the angle the board aims for, 0.1 deg
    int16_t erpm;  // wheel speed, ERPM / 4
    int16_t current;  // motor current with the largest size since the last sample, 0.1 A
    uint8_t g;  // accelerometer magnitude, 0.02 g (latest from the aux thread)
    uint8_t flags;
} JumpSample;

typedef struct {
    JumpSample *ring;  // JUMP_LOG_N samples, NULL = log off
    uint16_t head;  // next sample goes here
    uint16_t count;  // samples in the ring (up to JUMP_LOG_N)
    float t_next;  // time of the next sample
    float peak_current;  // largest-size current since the last sample
    // from the aux thread (MAX AIR, 30 Hz)
    volatile uint8_t g;
    volatile bool airborne;
    volatile bool landed;
    volatile uint16_t land_ms;
    // the held jump
    uint16_t after;  // samples still to record after a landing (0 = none pending)
    bool held;
    uint16_t seq;  // jumps held since power-on (wraps); the app asks by seq
    uint16_t air_ms;  // MAX AIR's air time of the held jump
    float held_at;
    float read_at;  // last download request (0 = none)
} JumpLog;

void jump_log_init(JumpLog *j, JumpSample *ring);

// main loop, every cycle. flags: JUMP_LOG_F_PADS / _SLIP / _RUN (AIR is added here)
void jump_log_sample(
    JumpLog *j, float now, float pitch, float setpoint, float erpm, float current, uint8_t flags
);

// aux thread, every MAX AIR sample: g, airborne, and the air time when a jump lands (else 0)
void jump_log_air(JumpLog *j, float g, bool airborne, uint16_t landed_ms);

// Command 133. Request after 101, 133: nothing = header only; seq (2), offset (2) = header
// and up to JUMP_LOG_CHUNK samples from offset (0 = oldest); offset 0xFFFF = done (let go).
// Writes the reply after 101, 133 into out (max bytes) and returns its length.
// Header: version, held, seq (2), air ms (2), hz, count (2), offset (2), n, land index (2),
// then n samples of JUMP_LOG_SAMPLE_BYTES, all big endian (u16 / s16).
int jump_log_reply(JumpLog *j, const uint8_t *req, int req_len, uint8_t *out, int max, float now);
