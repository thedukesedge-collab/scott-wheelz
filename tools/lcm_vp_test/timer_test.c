// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Refloat Glow, 2026. See FORK_NOTES.md.
// Host test of the light module timer table (lcm/alcm .../src/timer.c):
// a timer id a module kept after its timer stopped must never match a
// different live timer later (SLCM r41 and older: 8-bit ids came round
// again after ~255 timers, and the button went dead - no power off).
#include <stdio.h>
#include <stdlib.h>
#include "event_queue.h"
#include "timer.h"

lcm_status_t subscribe_event(event_type_t e, void (*cb)(event_type_t, const event_data_t *))
{
    (void)e;
    (void)cb;
    return LCM_SUCCESS;
}

static void debounce(uint32_t t) { (void)t; }
static void oneshot(uint32_t t) { (void)t; }
static void anim(uint32_t t) { (void)t; }

#define CHECK(c)                                                                                   \
    do {                                                                                           \
        if (!(c)) {                                                                                \
            printf("timer test FAILED line %d: %s\n", __LINE__, #c);                              \
            exit(1);                                                                               \
        }                                                                                          \
    } while (0)

int main(void)
{
    timer_init();
    timer_id_t d = set_timer(1, debounce, true); // button pressed
    CHECK(d != INVALID_TIMER_ID && is_timer_active(d));
    CHECK(set_timer(1, debounce, true) == d); // same callback: same timer
    cancel_timer(d);                          // released: d is now stale
    CHECK(!is_timer_active(d));

    for (long n = 0; n < 200000; n++) {
        timer_id_t o = set_timer(5, oneshot, false);
        cancel_timer(o);
        timer_id_t a = set_timer(20, anim, true); // a long-running timer
        CHECK(a != INVALID_TIMER_ID);
        CHECK(a != d);
        CHECK(!is_timer_active(d)); // the stale id never looks "running"
        cancel_timer(d);            // ...and cancelling it hits nothing
        CHECK(is_timer_active(a));
        cancel_timer(a);
    }
    printf("timer test OK\n");
    return 0;
}
