// SPDX-License-Identifier: GPL-3.0-or-later
// Refloat Glow (1.2.3-rf264 / 1.3.1-rf37): light module (LCM) diagnostics for the app's
// "WON'T TURN OFF?" check. Read only: it only watches the light module's
// polls (COMMAND_LCM_POLL) that the package answers anyway - when the last
// one came, how regular they are, and any bytes a light module sends after
// its name (kept for future light module firmware that reports its own
// state; older packages ignore them). Nothing here sends anything to the
// light module or touches riding.
#pragma once

#include <stdint.h>

#define LCM_DIAG_EXTRA 8  // bytes after the name kept as-is
#define LCM_DIAG_REPLY_MAX (1 + 4 + 4 + 2 + 2 + 2 + 2 + 1 + LCM_DIAG_EXTRA + 1 + 32)

typedef struct {
    uint32_t polls;  // since the package started
    float last;  // system time of the last poll (s), < 0 = none yet
    // poll intervals since the last reset (s)
    float dt_min, dt_max, dt_sum;
    uint16_t dt_n;
    uint8_t extra[LCM_DIAG_EXTRA];
    uint8_t extra_len;
} LcmDiag;

void lcm_diag_init(LcmDiag *g);
// one light module poll: buffer = what follows COMMAND_LCM_POLL (name, NUL, extra)
void lcm_diag_poll(LcmDiag *g, float now, const uint8_t *buffer, unsigned int len);
// Reply (big-endian, after 101, 134): version 1, ms since the last poll
// (u32, 0xFFFFFFFF = never), polls (u32), intervals counted (u16), shortest /
// average / longest interval in ms (u16 each, 0xFFFF = over 65 s), extra
// length + extra bytes, name length + name. reset != 0 starts new interval
// stats after this reply.
int lcm_diag_reply(LcmDiag *g, float now, const char *name, int reset, uint8_t *out, int max);
