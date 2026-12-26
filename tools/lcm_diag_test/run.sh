#!/bin/sh
# Host test for the light module diagnostics (src/lcm_diag.c, rf264).
set -e
cd "$(dirname "$0")"
${CC:-cc} -std=c99 -Wall -Wextra -Werror -O2 -o /tmp/lcm_diag_test test.c ../../src/lcm_diag.c
/tmp/lcm_diag_test
