#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
# Refloat Glow (rf242): fingerprint of the package's board code (C + Lisp).
# Two builds with the same fingerprint differ only in their screen (QML), so
# UPDATES can rewrite just the screen. Version and commit strings in the
# binary are not part of it on purpose.
cd "$(dirname "$0")/.." && git ls-files -s src lisp vesc_pkg_lib | sha256sum | cut -c1-12
