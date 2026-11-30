# SPDX-License-Identifier: GPL-3.0-or-later
# Part of Refloat Glow, 2026. See FORK_NOTES.md.
"""
Original 8-bit style music and sound effects for the LCM Flasher, made in
code (square waves + noise, like old sound chips). Nothing is sampled or
copied: the tune ("Glow Loader", 16 bars, about 27 s, loops seamlessly)
was written for this tool.

    song_wav() -> bytes   the looping tune, as a WAV file
    sfx_wav(name)         "ok" (success jingle), "fail" (error buzz),
                          "click" (button blip)
"""
import array
import io
import math
import struct
import wave

SR = 22050
BPM = 140
STEP = int(SR * 60.0 / BPM / 4)  # one 16th note

# A minor, 16 bars:
#   A: Am F C G  | Am F G E
#   B: F G Em Am | F G E E   (then back to A: the loop repeats seamlessly)
CHORDS = [
    (45, (57, 60, 64)),  # Am
    (41, (57, 60, 65)),  # F
    (48, (55, 60, 64)),  # C
    (43, (55, 59, 62)),  # G
    (45, (57, 60, 64)),  # Am
    (41, (57, 60, 65)),  # F
    (43, (55, 59, 62)),  # G
    (40, (56, 59, 64)),  # E
    (41, (57, 60, 65)),  # F
    (43, (55, 59, 62)),  # G
    (40, (55, 59, 64)),  # Em
    (45, (57, 60, 64)),  # Am
    (41, (57, 60, 65)),  # F
    (43, (55, 59, 62)),  # G
    (40, (56, 59, 64)),  # E
    (40, (56, 59, 64)),  # E
]

# Lead: (length in 16ths, MIDI note or None for a rest), 16 per bar
LEAD = [
    # Am
    (2, 81), (2, 84), (2, 88), (2, 86), (2, 84), (2, 81), (2, 79), (2, 81),
    # F
    (4, 77), (2, 81), (2, 84), (4, 81), (2, 79), (2, 77),
    # C
    (2, 76), (2, 79), (4, 84), (2, 86), (2, 88), (2, 91), (2, 88),
    # G
    (6, 86), (2, 83), (4, 79), (2, 81), (2, 83),
    # Am
    (2, 81), (2, 88), (4, 93), (2, 91), (2, 88), (2, 86), (2, 84),
    # F
    (4, 81), (2, 84), (2, 89), (4, 88), (2, 84), (2, 81),
    # G
    (2, 83), (2, 86), (4, 91), (2, 86), (2, 83), (2, 79), (2, 83),
    # E
    (4, 80), (4, 83), (4, 88), (2, 80), (2, 83),
    # --- B section
    # F
    (4, 84), (2, 81), (2, 77), (4, 84), (4, 89),
    # G
    (6, 86), (2, 83), (4, 79), (4, 83),
    # Em
    (2, 79), (2, 83), (2, 88), (2, 91), (4, 88), (2, 83), (2, 79),
    # Am
    (8, 81), (2, 84), (2, 88), (4, 93),
    # F
    (2, 89), (2, 88), (2, 84), (2, 81), (4, 84), (4, 89),
    # G
    (2, 91), (2, 89), (2, 86), (2, 83), (4, 86), (4, 91),
    # E
    (4, 92), (4, 88), (4, 83), (4, 80),
    # E: run up, breath, back to the top
    (2, 76), (2, 80), (2, 83), (2, 88), (2, 92), (2, 95), (4, None),
]

BASS = [0, None, 12, None, 0, 0, 12, None, 0, None, 12, None, 0, 12, 0, 12]
BASS_B = [0, None, 0, 12, 0, None, 0, 12, 0, None, 0, 12, 0, 12, 0, 12]  # drives harder
KICK = {0, 6, 8}
KICK_B = {0, 6, 8, 10}
SNARE = {4, 12}
SNARE_FILL = {4, 10, 12, 13, 14, 15}  # last bar: roll back into the top


def _freq(note):
    return 440.0 * 2.0 ** ((note - 69) / 12.0)


def _square(buf, start, length, freq, vol, duty=0.5, decay=0.0, sustain=1.0,
            slide=0.0):
    """Adds a square tone to buf (floats)."""
    phase = 0.0
    end = min(len(buf), start + length)
    rel = min(400, length // 4)
    for i in range(start, end):
        t = i - start
        f = freq * (1.0 + slide * t / length) if slide else freq
        phase += f / SR
        if phase >= 1.0:
            phase -= int(phase)
        env = sustain + (1.0 - sustain) * math.exp(-decay * t) if decay else 1.0
        if end - i < rel:
            env *= (end - i) / float(rel)
        buf[i] += vol * env * (1.0 if phase < duty else -1.0)


def _noise(buf, start, length, vol, decay):
    """Adds a noise burst (15-bit LFSR, like old sound chips)."""
    lfsr = 0x4000 | (start & 0x3FFF) | 1
    end = min(len(buf), start + length)
    val = 1.0
    for i in range(start, end):
        if (i & 1) == 0:
            bit = (lfsr ^ (lfsr >> 1)) & 1
            lfsr = (lfsr >> 1) | (bit << 14)
            val = 1.0 if lfsr & 1 else -1.0
        buf[i] += vol * math.exp(-decay * (i - start)) * val


def _to_wav(buf, gain=0.8, repeats=1):
    peak = max(1e-9, max(abs(x) for x in buf))
    k = gain * 32767.0 / peak
    pcm = array.array("h", (int(x * k) for x in buf)) * repeats
    out = io.BytesIO()
    w = wave.open(out, "wb")
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
    w.close()
    return out.getvalue()


def song_wav(repeats=1):
    """The loop, `repeats` times back to back (still a seamless loop)."""
    bars = len(CHORDS)
    total = bars * 16 * STEP
    # rendered with room for the last notes' tails (echo, decay); the tail is
    # then folded onto the start so the loop has no seam or cut-off notes
    buf = [0.0] * (total + 8 * STEP)

    for bar, (root, chord) in enumerate(CHORDS):
        b0 = bar * 16 * STEP
        section_b = bar >= 8
        # bass: octave bounce (A), driving 8ths (B)
        for s, off in enumerate(BASS_B if section_b else BASS):
            if off is not None:
                _square(buf, b0 + s * STEP, STEP - 200, _freq(root + off), 0.20, 0.5,
                        decay=0.0004, sustain=0.6)
        # arpeggio: chord tones switched every 1/50 s, the classic chip "chord"
        arp_len = SR // 50
        n = 0
        for i in range(b0, b0 + 16 * STEP, arp_len):
            _square(buf, i, arp_len, _freq(chord[n % 3] + 12), 0.055, 0.25)
            n += 1
        # drums
        kick = KICK_B if section_b else KICK
        snare = SNARE_FILL if bar == bars - 1 else SNARE
        for s in range(16):
            at = b0 + s * STEP
            if s in kick:
                _square(buf, at, int(STEP * 0.9), 110.0, 0.30, 0.5, decay=0.0009,
                        sustain=0.0, slide=-0.7)
            if s in snare:
                _noise(buf, at, STEP, 0.16 if s in SNARE else 0.11, 0.0007)
            if s % 2 == 1:
                _noise(buf, at, STEP // 4, 0.06, 0.003)

    # lead, 12.5 % duty, small echo
    pos = 0
    for length, note in LEAD:
        if note is not None:
            at, ln, f = pos * STEP, length * STEP - 150, _freq(note)
            _square(buf, at, ln, f, 0.16, 0.125, decay=0.00025, sustain=0.55)
            _square(buf, at + 3 * STEP, ln, f, 0.05, 0.125, decay=0.0004, sustain=0.3)
        pos += length
    assert pos == bars * 16, "lead is %d steps, song is %d" % (pos, bars * 16)

    for i in range(total, len(buf)):  # wrap the tails around to the start
        buf[i - total] += buf[i]
    return _to_wav(buf[:total], 0.6, repeats)


def sfx_wav(name):
    if name == "ok":
        notes = [72, 76, 79, 84, 88, 91, 96]
        buf = [0.0] * (len(notes) * 1800 + 9000)
        for i, n in enumerate(notes):
            _square(buf, i * 1800, 2400 if i < len(notes) - 1 else 9000, _freq(n), 0.25,
                    0.25, decay=0.0003, sustain=0.5)
        return _to_wav(buf, 0.6)
    if name == "fail":
        buf = [0.0] * 14000
        _square(buf, 0, 6000, 220.0, 0.3, 0.5, slide=-0.3)
        _square(buf, 6500, 7500, 147.0, 0.3, 0.5, slide=-0.4, decay=0.0002, sustain=0.4)
        return _to_wav(buf, 0.6)
    buf = [0.0] * 1200  # click
    _square(buf, 0, 1200, 1568.0, 0.3, 0.5, decay=0.004, sustain=0.0)
    return _to_wav(buf, 0.4)


if __name__ == "__main__":
    import sys
    import time

    t = time.time()
    data = song_wav()
    print("song: %d bytes, %.1f s long, made in %.2f s"
          % (len(data), (len(data) - 44) / 2.0 / SR, time.time() - t))
    if len(sys.argv) > 1:
        with open(sys.argv[1], "wb") as f:
            f.write(data)
