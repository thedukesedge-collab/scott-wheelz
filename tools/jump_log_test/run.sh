#!/bin/sh
# Host test for the JUMP LOG flight recorder (src/jump_log.c, rf263).
set -e
cd "$(dirname "$0")"
${CC:-cc} -std=c99 -Wall -Wextra -Werror -O2 -o /tmp/jump_log_test test.c ../../src/jump_log.c
/tmp/jump_log_test
