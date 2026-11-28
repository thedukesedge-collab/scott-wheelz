// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Refloat Glow, 2026. See FORK_NOTES.md.

#pragma once
typedef struct { float value; } EMA;  // Refloat 1.3: lib/filters ema
typedef struct { EMA duty_cycle; float erpm; } MotorData;
