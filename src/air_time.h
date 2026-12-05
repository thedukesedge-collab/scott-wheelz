// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Refloat Glow, 2026. See FORK_NOTES.md.
// Refloat Glow: MAX AIR jump detector on the controller (rf205). Reads the
// accelerometer from the low-priority aux thread (30 Hz): in the air the
// board is in free fall and the accelerometer reads close to 0 g; a landing
// reads well above 1 g. Display only: reads the IMU, never writes anything
// that changes riding (no motor, balance or config writes).
#pragma once

#include <stdbool.h>
#include <stdint.h>

#define AIR_TIME_RING 8  // last jumps kept for the app (polled every ~0.5 s)
#define AIR_TIME_LOW_G 0.6f  // below this: airborne (spin tricks add some g)
#define AIR_TIME_LAND_G 1.3f  // at / above this: landed
#define AIR_TIME_WOBBLE 3  // samples between LOW_G and LAND_G allowed mid-air
#define AIR_TIME_MIN_S 0.25f
#define AIR_TIME_MAX_S 3.0f
#define AIR_TIME_GAP_S 0.2f  // a longer gap between samples cancels the jump

typedef struct {
    bool airborne;
    bool hold;  // low g for too long (dropped, carried): wait for it to end
    uint8_t wobble;
    float t0;  // first low-g sample
    float t_low;  // last low-g sample
    float t_last;  // last sample
    float period;  // smoothed sample period
    uint16_t seq;  // jumps counted since power-on (wraps)
    uint16_t ring_ms[AIR_TIME_RING];  // ring_ms[seq % RING] = latest jump
    uint16_t best_ms;  // since power-on
    uint32_t total_ms;  // since power-on
} AirTime;

void air_time_init(AirTime *a);

// one sample: now in seconds, running = Refloat balancing (normal mode),
// g = accelerometer magnitude in g. Returns the jump in ms when one lands.
uint16_t air_time_update(AirTime *a, float now, bool running, float g);

// app reply payload (after the 101, command bytes): version, seq u16,
// best u16 ms, total u32 ms, then the ring from newest to oldest (u16 ms).
// Returns its length.
int air_time_pack(const AirTime *a, uint8_t *buf);
#define AIR_TIME_PACK_LENGTH (1 + 2 + 2 + 4 + 2 * AIR_TIME_RING)
