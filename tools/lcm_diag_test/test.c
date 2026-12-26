// SPDX-License-Identifier: GPL-3.0-or-later
// Host test for the light module diagnostics (src/lcm_diag.c, rf264).
#include "../../src/lcm_diag.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

static unsigned u32(const uint8_t *p) {
    return ((unsigned) p[0] << 24) | ((unsigned) p[1] << 16) | ((unsigned) p[2] << 8) | p[3];
}
static unsigned u16(const uint8_t *p) {
    return ((unsigned) p[0] << 8) | p[1];
}

int main(void) {
    LcmDiag g;
    uint8_t o[LCM_DIAG_REPLY_MAX];
    lcm_diag_init(&g);
    // no poll yet: age "never"
    int n = lcm_diag_reply(&g, 5.0f, "", 0, o, sizeof(o));
    assert(n == 1 + 4 + 4 + 8 + 1 + 1 && o[0] == 1 && u32(&o[1]) == 0xFFFFFFFFu && u32(&o[5]) == 0);

    // a light module polling every 100 ms (one 450 ms hiccup), name only
    const uint8_t name[] = "VPBL-r41-1a2b";
    float t = 10.0f;
    for (int k = 0; k < 20; k++) {
        lcm_diag_poll(&g, t, name, sizeof(name));  // includes the NUL
        t += (k == 9) ? 0.45f : 0.1f;
    }
    float last = t - 0.1f;
    n = lcm_diag_reply(&g, last + 2.5f, "VPBL-r41-1a2b", 1, o, sizeof(o));
    assert(u32(&o[1]) >= 2499 && u32(&o[1]) <= 2501);  // stopped 2.5 s ago
    assert(u32(&o[5]) == 20 && u16(&o[9]) == 19);
    assert(u16(&o[11]) == 100 && u16(&o[15]) == 450);  // shortest, longest
    assert(u16(&o[13]) >= 117 && u16(&o[13]) <= 119);  // average (1.9 + .35) / 19
    assert(o[17] == 0 && o[18] == 13 && memcmp(&o[19], "VPBL-r41-1a2b", 13) == 0);
    // reset: new interval stats, polls and last poll kept
    n = lcm_diag_reply(&g, last + 3.0f, "x", 0, o, sizeof(o));
    assert(u16(&o[9]) == 0 && u32(&o[5]) == 20);

    // a future light module sending its state after the name: kept as-is (max 8)
    const uint8_t ext[] = {'V', 'P', '\0', 3, 1, 0, 9, 8, 7, 6, 5, 4, 3};
    lcm_diag_poll(&g, last + 3.1f, ext, sizeof(ext));
    n = lcm_diag_reply(&g, last + 3.1f, "VP", 0, o, sizeof(o));
    assert(o[17] == 8 && o[18] == 3 && o[19] == 1 && o[25] == 5);
    // no NUL at all (stock-style): no extra
    lcm_diag_poll(&g, last + 3.2f, (const uint8_t *) "ALCM", 4);
    n = lcm_diag_reply(&g, last + 3.2f, "ALCM", 0, o, sizeof(o));
    assert(o[17] == 0);
    // too small an output buffer: nothing written
    assert(lcm_diag_reply(&g, 0, "", 0, o, 10) == 0);
    printf("lcm diag: all tests passed\n");
    return 0;
}
