#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
# Refloat Glow (rf242): the exact bytes VESC Tool writes to the controller's
# QML area for a package screen (CodeLoader::qmlCompress + qmlUpload):
#   uint32 BE (len(vb) - 2) | uint16 BE crc16(vb) | vb
#   vb = uint16 BE flags (1 = normal, not full screen) | qCompress(script, 9)
#   qCompress = uint32 BE uncompressed length | zlib stream
#   script = 'import Vedder.vesc.vescinterface 1.0;import "qrc:/mobile";' + ui.qml
# UPDATES writes this with the controller's own QML erase / write commands,
# leaving the board code (C + Lisp) alone.
import struct, sys, zlib


def crc16(data):  # VESC Packet::crc16 (CRC-16/XMODEM)
    crc = 0
    for b in data:
        crc ^= b << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021) & 0xFFFF if crc & 0x8000 else (crc << 1) & 0xFFFF
    return crc


src, out = sys.argv[1], sys.argv[2]
script = ('import Vedder.vesc.vescinterface 1.0;import "qrc:/mobile";' + open(src, encoding='utf-8').read()).encode('utf-8')
comp = struct.pack('>I', len(script)) + zlib.compress(script, 9)
if len(comp) + 8 > 120 * 1024:
    sys.exit('QML too big for the controller: %d bytes' % len(comp))
vb = struct.pack('>H', 1) + comp
img = struct.pack('>IH', len(vb) - 2, crc16(vb)) + vb
open(out, 'wb').write(img)
print('%s: %d bytes' % (out, len(img)))
