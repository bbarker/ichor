# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

"""Picks the letters for engine/letters.blood out of Unscii's unscii-16.hex: tools/font.py FILE"""
import sys

def wanted(c):
    return (0x20 <= c <= 0x7E or 0xA1 <= c <= 0x17F or 0x2010 <= c <= 0x2027 or 0x2030 <= c <= 0x205E
            or 0x2190 <= c <= 0x21FF or c in (0x2200, 0x2205, 0x221E, 0x2248, 0x2260, 0x2264, 0x2265)
            or 0x2500 <= c <= 0x26FF or c in (0x2713, 0x2714, 0x2717, 0x2718, 0x2726, 0x2727, 0x276E, 0x276F))

rows = []
for line in open(sys.argv[1]):
    code, bits = line.strip().split(":")
    if wanted(int(code, 16)) and len(bits) == 32:
        rows.append('    "%04X%s",' % (int(code, 16), bits))
path = "engine/letters.blood"
text = open(path).read()
head = text[:text.index("const LETTERS")]
open(path, "w").write(head + "const LETTERS: [str; %d] = [\n" % len(rows) + "\n".join(rows) + "\n]\n")
