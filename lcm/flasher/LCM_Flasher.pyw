# SPDX-License-Identifier: GPL-3.0-or-later
# Part of Refloat Glow, 2026. See FORK_NOTES.md.
"""
LCM Flasher - flash a light control module (HK32F030MF4P6, Floatwheel ADV200
LCMs: XRV, GTV, PintV) with an ST-Link.

Same steps as ALCM's flash.bat (pyocd erase -c, then pyocd load), plus a
read-back verify, with:
  - the flashing done in a separate process, so a stuck ST-Link can never
    freeze the window: it can be cancelled, and it is stopped by a timeout;
  - a connection check (CHECK CONNECTION, also at start): ST-Link on USB,
    then the LCM through it (attaches without halting, only reads) and what
    firmware it has;
  - a check of the chosen .hex (refuses update images and files that don't
    fit the LCM, says whether it contains the bootloader);
  - plain-language errors, with the pyocd log under "Details";
  - a "keygen" look with an original chiptune (chiptune.py), music on/off
    in the top right corner.

Built as LCM_Flasher.exe (PyInstaller, see .github/workflows/lcm_flasher.yml)
with Python, pyocd 0.34 and the HK32 chip pack inside. As a script it needs
Python with pyocd 0.34 and the .pack next to it (or next to the .hex).

  LCM_Flasher.exe [file.hex]         open, with the file chosen
  LCM_Flasher.exe --selftest out.txt build check (CI)
"""
import json
import logging
import math
import multiprocessing
import os
import re
import sys
import time
import traceback

APP_NAME = "LCM Flasher"
APP_VERSION = "2.6"
TARGET = "hk32f030mf4p6"

FROZEN = getattr(sys, "frozen", False)
if FROZEN:
    APP_DIR = os.path.dirname(os.path.abspath(sys.executable))
    BUNDLE_DIR = getattr(sys, "_MEIPASS", APP_DIR)
else:
    APP_DIR = os.path.dirname(os.path.abspath(__file__))
    BUNDLE_DIR = APP_DIR

MAC = sys.platform == "darwin"
if MAC:
    SETTINGS_DIR = os.path.expanduser("~/Library/Application Support/LCM_Flasher")
else:
    SETTINGS_DIR = os.path.join(os.environ.get("APPDATA") or os.path.expanduser("~"),
                                "LCM_Flasher")
# Windows needs ST's driver for the ST-Link; macOS doesn't
DRIVER_HINT = "" if MAC else " (driver: STSW-LINK009)"
SETTINGS = os.path.join(SETTINGS_DIR, "settings.json")

# LCM flash (HK32F030MF4P6: 16 KB at 0x08000000, 128-byte pages)
FLASH_BASE = 0x08000000
FLASH_END = 0x08004000
BL_APP_BASE = 0x08000600  # SLCM: bootloader 0x08000000-0x080005FF, app after
UPDATE_ENTRY_SLOT = 0x0800001C  # bootloader update entry (vector slot 7)
# HK32F030M FLASH->INT_VEC_OFFSET. Besides moving the vector table it also
# moves READS of the first flash bytes (see vp_enter_bootloader() in the SLCM,
# r40): while an SLCM app runs (offset 0x600), 0x08000000.. reads back the
# app's own vectors, not the bootloader's.
FLASH_INT_VEC_OFFSET = 0x40022074

PROBE_CHECK_TIMEOUT_S = 25
FLASH_TIMEOUT_S = 180  # whole job
QUIET_TIMEOUT_S = 45  # no word from the flash process for this long = stuck

ANSI = re.compile(r"\x1b\[[0-9;]*m")


# ---------------------------------------------------------------- hex file


class HexError(Exception):
    pass


def read_hex(path):
    """Parses an Intel HEX file into {address: byte}."""
    data = {}
    upper = 0
    with open(path, "r") as f:
        for n, line in enumerate(f, 1):
            line = line.strip()
            if not line:
                continue
            if not line.startswith(":"):
                raise HexError("line %d is not Intel HEX" % n)
            try:
                raw = bytes.fromhex(line[1:])
            except ValueError:
                raise HexError("line %d has invalid characters" % n)
            if len(raw) < 5 or len(raw) != raw[0] + 5:
                raise HexError("line %d has the wrong length" % n)
            if sum(raw) & 0xFF:
                raise HexError("line %d has a bad checksum (file damaged?)" % n)
            count, addr, rtype, payload = raw[0], (raw[1] << 8) | raw[2], raw[3], raw[4:-1]
            if rtype == 0:
                base = upper + addr
                for i, b in enumerate(payload):
                    data[base + i] = b
            elif rtype == 1:
                break
            elif rtype == 2:
                upper = ((payload[0] << 8) | payload[1]) << 4
            elif rtype == 4:
                upper = ((payload[0] << 8) | payload[1]) << 16
            # 3, 5: start address records, not needed
    return data


def segments(data):
    """Contiguous (start, bytes) runs of a {address: byte} map."""
    out = []
    start = prev = None
    buf = bytearray()
    for a in sorted(data):
        if prev is not None and a == prev + 1:
            buf.append(data[a])
        else:
            if buf:
                out.append((start, bytes(buf)))
            start, buf = a, bytearray([data[a]])
        prev = a
    if buf:
        out.append((start, bytes(buf)))
    return out


def word(data, addr):
    if not all((addr + i) in data for i in range(4)):
        return None
    return data[addr] | (data[addr + 1] << 8) | (data[addr + 2] << 16) | (data[addr + 3] << 24)


def classify(data):
    """Returns (ok, kind, title, detail) for a parsed hex."""
    if not data:
        return False, "empty", "Empty file", "The file contains no data."
    lo, hi = min(data), max(data)
    if lo < FLASH_BASE or hi >= FLASH_END:
        return (False, "range", "Not LCM firmware",
                "This file has data at 0x%08X-0x%08X, outside the LCM's 16 KB flash "
                "(0x08000000-0x08003FFF). Wrong file?" % (lo, hi))
    if lo > FLASH_BASE:
        return (False, "update", "This is an update image, not for the ST-Link",
                "It starts at 0x%08X, after the bootloader. Images like this are sent "
                "from the app. With the ST-Link, flash the full file (SLCM.hex)." % lo)
    sp = word(data, FLASH_BASE)
    if sp is None or not (0x20000000 < sp <= 0x20000800):
        return (False, "novector", "Not LCM firmware",
                "The file doesn't start with a valid program for this chip.")
    entry = word(data, UPDATE_ENTRY_SLOT)
    has_bl = entry is not None and FLASH_BASE < (entry & ~1) < BL_APP_BASE and (entry & 1)
    size = len(data)
    span = "%.1f KB" % (size / 1024.0)
    if has_bl:
        if BL_APP_BASE not in data:
            return (True, "bl_only", "Bootloader only",
                    span + ". No light firmware in this file: after flashing, the LCM "
                    "waits for an update from the app.")
        return (True, "slcm", "SLCM with bootloader",
                span + ". After this, the LCM can be updated from the app.")
    return (True, "plain", "LCM firmware without bootloader",
            span + ". Fine to flash; updates from the app won't be possible "
            "until SLCM.hex (with bootloader) is flashed.")


# --------------------------------------------------------- flash process
# Runs in a child process (multiprocessing), so it can be stopped if the
# ST-Link hangs. Talks to the window through a Pipe:
#   ("log", text) ("phase", name) ("progress", 0..1)
#   ("probes", [names]) ("lcm", ok, info or error kind, firmware / message)
#   ("done", ok, kind, message)


class PipeWriter(object):
    def __init__(self, conn):
        self.conn = conn

    def write(self, text):
        text = ANSI.sub("", text)
        if text:
            try:
                self.conn.send(("log", text))
            except Exception:
                pass

    def flush(self):
        pass

    def isatty(self):
        return False


def _child_setup(conn):
    w = PipeWriter(conn)
    sys.stdout = sys.stderr = w
    root = logging.getLogger()
    for h in list(root.handlers):
        root.removeHandler(h)
    h = logging.StreamHandler(w)
    h.setFormatter(logging.Formatter("%(levelname)s: %(message)s"))
    root.addHandler(h)
    root.setLevel(logging.INFO)
    return w


def error_kind(text):
    t = text.lower()
    if "not recognized" in t and "target" in t:
        return "pack"
    if any(s in t for s in ("access denied", "already open", "in use", "busy",
                            "resource busy", "libusb_error_access")):
        return "busy"
    if any(s in t for s in ("no ack", "transfererror", "transfer error", "faultresponse",
                            "unable to connect", "failed to connect", "swd", "dp ",
                            "dpidr", "timeout", "transferfault", "wait response")):
        return "wiring"
    return "other"


def describe_flash(read32, vec_offset=0):
    """What's on the LCM, from a few words of its flash. vec_offset is
    FLASH->INT_VEC_OFFSET as read from the running chip."""
    if vec_offset:
        # an app linked after a bootloader is running: the bootloader is there
        # (nothing else starts an app at this offset). Its vectors are read
        # past the remapped window, at their real address.
        app_sp = read32(FLASH_BASE + vec_offset)
        if 0x20000000 < app_sp <= 0x20000800:
            return "SLCM: bootloader + light firmware (running)"
        return "bootloader + app at 0x%08X (running)" % (FLASH_BASE + vec_offset)
    sp = read32(FLASH_BASE)
    if sp == 0xFFFFFFFF:
        return "empty (no firmware)"
    entry = read32(UPDATE_ENTRY_SLOT)
    if (entry & 1) and FLASH_BASE < (entry & ~1) < BL_APP_BASE:
        app_sp = read32(BL_APP_BASE)
        if 0x20000000 < app_sp <= 0x20000800:
            return "SLCM: bootloader + light firmware"
        return "SLCM bootloader, no light firmware (waiting for an app update)"
    if 0x20000000 < sp <= 0x20000800:
        return "LCM firmware without bootloader"
    return "unknown contents"


def check_job(conn, pack):
    """Connection check: is there an ST-Link on USB, and can it reach the LCM?
    Attaches without halting or resetting the chip and only reads."""
    _child_setup(conn)
    try:
        from pyocd.core.helpers import ConnectHelper
        probes = ConnectHelper.get_all_connected_probes(blocking=False, print_wait_message=False)
        conn.send(("probes", ["%s (%s)" % (p.description, p.unique_id) for p in probes]))
        if not probes:
            conn.send(("lcm", False, "noprobe", ""))
            return
        if not pack:
            conn.send(("lcm", False, "pack", ""))
            return
        session = ConnectHelper.session_with_chosen_probe(
            blocking=False, return_first=True, pack=pack, target_override=TARGET,
            connect_mode="attach")
        if session is None:
            conn.send(("lcm", False, "noprobe", ""))
            return
        with session:
            target = session.board.target
            cpuid = target.read32(0xE000ED00)
            core = "Cortex-M0" if (cpuid >> 4) & 0xFFF == 0xC20 else "CPUID %08X" % cpuid
            try:
                fw = describe_flash(target.read32, target.read32(FLASH_INT_VEC_OFFSET) & 0x3FFF)
            except Exception:
                fw = "flash can't be read (protected?)"
            info = "HK32F030M (%s)" % core
            try:  # ST-Link's own target voltage reading (clones may not have it)
                volts = getattr(getattr(session.probe, "_link", None), "target_voltage", None)
                if volts and 1.5 < volts < 4.0:
                    info += ", %.1f V" % volts
            except Exception:
                pass
            conn.send(("lcm", True, info, fw))
    except Exception as e:
        text = traceback.format_exc()
        sys.stderr.write(text)
        conn.send(("lcm", False, error_kind(text + str(e)), str(e)))


def flash_job(conn, hex_path, pack):
    _child_setup(conn)
    session = None
    try:
        conn.send(("phase", "connect"))
        from pyocd.core.helpers import ConnectHelper
        from pyocd.flash.eraser import FlashEraser
        from pyocd.flash.file_programmer import FileProgrammer

        if not ConnectHelper.get_all_connected_probes(blocking=False, print_wait_message=False):
            conn.send(("done", False, "noprobe", ""))
            return
        session = ConnectHelper.session_with_chosen_probe(
            blocking=False, return_first=True, pack=pack, target_override=TARGET)
        if session is None:
            conn.send(("done", False, "noprobe", ""))
            return
        with session:
            target = session.board.target

            conn.send(("phase", "erase"))  # = pyocd erase -c
            FlashEraser(session, FlashEraser.Mode.CHIP).erase()

            conn.send(("phase", "write"))  # = pyocd load file.hex

            last = [-1]

            def progress(fraction):
                pct = int(fraction * 100)
                if pct != last[0]:  # at most ~100 messages
                    last[0] = pct
                    conn.send(("progress", float(fraction)))

            FileProgrammer(session, progress=progress).program(hex_path, file_format="hex")

            conn.send(("phase", "verify"))
            if target.read32(FLASH_INT_VEC_OFFSET) & 0x3FFF:
                # vector offset active: the first flash bytes would read back
                # moved. A reset clears it; halted, nothing sets it again.
                target.reset_and_halt()
            data = read_hex(hex_path)
            segs = segments(data)
            total = sum(len(b) for _, b in segs)
            done = 0
            for start, blob in segs:
                for off in range(0, len(blob), 1024):
                    want = blob[off:off + 1024]
                    got = bytes(target.read_memory_block8(start + off, len(want)))
                    if got != want:
                        bad = next(i for i in range(len(want)) if got[i] != want[i])
                        conn.send(("done", False, "verify",
                                   "first difference at 0x%08X" % (start + off + bad)))
                        return
                    done += len(want)
                    conn.send(("progress", done / float(total)))
            # leaving the session resumes the chip, like pyocd load
        conn.send(("done", True, "ok", ""))
    except Exception as e:
        text = traceback.format_exc()
        sys.stderr.write(text)
        conn.send(("done", False, error_kind(text + str(e)), str(e)))


# ------------------------------------------------------------ helpers


def find_pack(folders):
    """Path of the first HK32 .pack in folders, or None."""
    for d in folders:
        if not d or not os.path.isdir(d):
            continue
        for f in sorted(os.listdir(d)):
            if f.lower().endswith(".pack") and "hk32" in f.lower():
                return os.path.join(d, f)
    return None


def load_settings():
    try:
        with open(SETTINGS, "r") as f:
            return json.load(f)
    except Exception:
        return {}


def save_settings(s):
    try:
        os.makedirs(SETTINGS_DIR, exist_ok=True)
        with open(SETTINGS, "w") as f:
            json.dump(s, f)
    except Exception:
        pass


ERRORS = {
    "noprobe": ("No ST-Link found",
                "Plug in the ST-Link. If it is plugged in, try another USB port or cable "
                "(no driver is needed on a Mac)." if MAC else
                "Plug in the ST-Link. If it is plugged in, install the ST-Link driver "
                "(STSW-LINK009 from st.com) and check it shows in Device Manager."),
    "busy": ("The ST-Link is in use",
             "Close other programs using it (ST-Link Utility, STM32CubeProgrammer, "
             "another flasher), then unplug and replug the ST-Link."),
    "wiring": ("The ST-Link can't reach the LCM",
               "Check the 4 wires to the LCM pads (3.3V, SWDIO, SWCLK, GND), that they "
               "touch well, and that the battery is disconnected. Then try again."),
    "pack": ("Chip support missing",
             "The HK32 .pack file wasn't loaded. Use LCM_Flasher.exe, or keep the .pack "
             "next to this program."),
    "verify": ("Flash didn't verify",
               "The LCM didn't read back what was written. Check the wires and flash again."),
    "stuck": ("The ST-Link stopped responding",
              "Flashing was stopped. Unplug the ST-Link, plug it back in and try again."),
    "crash": ("The flasher stopped unexpectedly",
              "Try again. If it keeps happening, copy the details and send them along."),
    "cancel": ("Cancelled",
               "The LCM may be partly erased now - flash it again before using the board."),
    "other": ("Flashing failed", "See the details below. Check the wiring and try again."),
}

BAR_CAPTIONS = {
    "connect": "CONNECTING...",
    "erase": "ERASING CHIP...",
    "write": "LOADING...",
    "verify": "VERIFYING...",
}

PHASES = {
    "connect": "Connecting to the LCM...",
    "erase": "Erasing...",
    "write": "Writing...",
    "verify": "Verifying...",
}


# ----------------------------------------------------------------- window
# "Keygen" look: dark screen, neon colors, starfield, color-cycling logo, sine
# scroller and an original chiptune (chiptune.py). Music on/off is remembered.

SCROLL_TEXT = (
    "      *** LCM FLASHER v%s ***   FLASH YOUR LIGHT MODULE IN STYLE   ...   "
    "PLUG IN THE ST-LINK, PICK A .HEX, HIT FLASH   ...   BATTERY DISCONNECTED, FOUR "
    "WIRES: 3.3V  SWDIO  SWCLK  GND   ...   SLCM.HEX = BOOTLOADER + LIGHTS, AFTER THAT "
    "UPDATE FROM THE APP   ...   GREETZ TO THE FLOATWHEEL CREW, ALCM BY MITCHELL WHITE, "
    "REFLOAT BY LUKAS HRAZKY, THE PYOCD DEVS AND EVERY ONEWHEEL TINKERER OUT THERE   ...   "
    "REFLOAT GLOW IS AN UNOFFICIAL MOD, NOT ENDORSED BY THE REFLOAT DEVELOPERS   ...   "
    "MUSIC: \"GLOW LOADER\", AN ORIGINAL 8-BIT TUNE   ...   RIDE SAFE!   " % APP_VERSION)


class Sound(object):
    """Music loop and effects: winsound on Windows, afplay (built into
    macOS) on a Mac; silent elsewhere. On a Mac effects play over the music
    (separate afplay processes); on Windows they replace it for a moment and
    the music restarts after (winsound plays one sound at a time)."""

    def __init__(self, root, enabled):
        self.root = root
        self.enabled = enabled
        self.files = {}
        self.ready = False
        self.resume_id = None
        self.loop_id = None
        self.music_proc = None
        self.effect_procs = []
        self.mode = None
        try:
            import winsound  # noqa: F401
            self.mode = "winsound"
        except ImportError:
            import shutil
            if MAC and shutil.which("afplay"):
                self.mode = "afplay"
        self.ok = self.mode is not None
        if self.ok:
            import threading
            threading.Thread(target=self._build, daemon=True).start()

    def _build(self):
        try:
            import chiptune
            os.makedirs(SETTINGS_DIR, exist_ok=True)
            # afplay can't loop by itself: the file holds the loop 4 times, so
            # it only has to be restarted every ~2 minutes
            repeats = 4 if self.mode == "afplay" else 1
            for name, data in (("song", chiptune.song_wav(repeats)),
                               ("ok", chiptune.sfx_wav("ok")),
                               ("fail", chiptune.sfx_wav("fail")),
                               ("click", chiptune.sfx_wav("click"))):
                path = os.path.join(SETTINGS_DIR, "glow_%s.wav" % name)
                with open(path, "wb") as f:
                    f.write(data)
                self.files[name] = (path, (len(data) - 44) * 1000 // (2 * chiptune.SR))
            self.ready = True
            self.root.after(0, self.music)
        except Exception:
            self.ok = False

    # ---- afplay helpers
    def _afplay(self, path):
        import subprocess
        try:
            return subprocess.Popen(["afplay", path], stdin=subprocess.DEVNULL,
                                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except OSError:
            return None

    def _kill(self, proc):
        try:
            if proc is not None and proc.poll() is None:
                proc.terminate()
        except Exception:
            pass

    def _loop_check(self):
        self.loop_id = None
        if not (self.enabled and self.ready):
            return
        if self.music_proc is None or self.music_proc.poll() is not None:
            self.music_proc = self._afplay(self.files["song"][0])
        self.effect_procs = [p for p in self.effect_procs if p.poll() is None]
        self.loop_id = self.root.after(100, self._loop_check)

    # ---- public
    def music(self):
        if not (self.ok and self.ready):
            return
        if self.mode == "afplay":
            if self.loop_id is not None:
                self.root.after_cancel(self.loop_id)
                self.loop_id = None
            self._kill(self.music_proc)
            self.music_proc = None
            if self.enabled:
                self._loop_check()
            return
        import winsound
        try:
            if self.enabled:
                winsound.PlaySound(self.files["song"][0], winsound.SND_FILENAME |
                                   winsound.SND_ASYNC | winsound.SND_LOOP |
                                   winsound.SND_NODEFAULT)
            else:
                winsound.PlaySound(None, 0)
        except RuntimeError:
            pass  # no sound device

    def effect(self, name):
        if not (self.ok and self.ready and self.enabled):
            return
        path, ms = self.files[name]
        if self.mode == "afplay":
            proc = self._afplay(path)
            if proc is not None:
                self.effect_procs.append(proc)
            return
        import winsound
        try:
            winsound.PlaySound(path, winsound.SND_FILENAME | winsound.SND_ASYNC |
                               winsound.SND_NODEFAULT)
        except RuntimeError:
            return
        if self.resume_id is not None:
            self.root.after_cancel(self.resume_id)
        self.resume_id = self.root.after(ms + 150, self._resume)

    def _resume(self):
        self.resume_id = None
        self.music()

    def toggle(self):
        self.enabled = not self.enabled
        self.music()
        return self.enabled

    def stop(self):
        if self.mode == "afplay":
            if self.loop_id is not None:
                self.root.after_cancel(self.loop_id)
                self.loop_id = None
            for p in [self.music_proc] + self.effect_procs:
                self._kill(p)
            self.music_proc, self.effect_procs = None, []
        elif self.mode == "winsound":
            import winsound
            try:
                winsound.PlaySound(None, 0)
            except RuntimeError:
                pass


def run_gui(initial_file=None, test=None):
    """test = (seconds, report path, screenshot path or None): CI check that
    opens the window, runs it for a while and records any errors."""
    import tkinter as tk
    from tkinter import filedialog

    BG = "#07060f"
    PANEL = "#0f0c1f"
    EDGE = "#2b2150"
    TEXT = "#e6e3ff"
    MUTED = "#8a83b5"
    CYAN = "#00e5ff"
    MAGENTA = "#ff2bd6"
    YELLOW = "#ffe600"
    GREEN = "#39ff14"
    RED = "#ff3355"
    NEON = ["#ff2bd6", "#ff4f9a", "#ff8a3d", "#ffe600", "#39ff14", "#00ffa8", "#00e5ff",
            "#3d8bff", "#9b4dff"]
    MONO = "Consolas" if os.name == "nt" else ("Menlo" if MAC else "Courier")

    def F(size):
        """Font size: Tk on macOS draws a point as one pixel (72 dpi, and it
        ignores tk scaling for fonts); Windows uses 96 dpi. Scaled up on a Mac
        so the text has the size the layout was made for."""
        return int(round(size * 96.0 / 72.0)) if MAC else size
    W = 640

    def shade(color, k):
        """color scaled by k (<1 darker, >1 lighter)."""
        r, g, b = (int(color[i:i + 2], 16) for i in (1, 3, 5))
        f = (lambda v: min(255, int(v * k))) if k <= 1 else \
            (lambda v: min(255, int(v + (255 - v) * (k - 1))))
        return "#%02x%02x%02x" % (f(r), f(g), f(b))

    class RetroBar(object):
        """Old-school 8-bit loading bar: chunky beveled blocks in a pixel
        frame, a blinking block at the front, the percentage in the middle and
        a caption + byte counter above. Determinate (set) or bouncing (start)."""

        SEGS = 32
        TOP = 18

        def __init__(self, parent):
            self.c = tk.Canvas(parent, height=self.TOP + 32, bg=PANEL, highlightthickness=0,
                               bd=0)
            self.value = 0.0
            self.busy = False
            self.pos = 0
            self.blink = 0
            self.blocks = []
            self.c.bind("<Configure>", lambda e: self.layout())
            self.caption = self.c.create_text(0, 8, anchor="w", fill=YELLOW,
                                              font=(MONO, F(9), "bold"), text="READY")
            self.right = self.c.create_text(0, 8, anchor="e", fill=CYAN,
                                            font=(MONO, F(9), "bold"), text="")
            self.frame_out = self.c.create_rectangle(0, 0, 0, 0, outline=CYAN, width=2)
            self.frame_in = self.c.create_rectangle(0, 0, 0, 0, outline="#000000", width=2,
                                                    fill="#000000")
            for _ in range(self.SEGS):
                self.blocks.append((self.c.create_rectangle(0, 0, 0, 0, width=0),
                                    self.c.create_rectangle(0, 0, 0, 0, width=0),
                                    self.c.create_rectangle(0, 0, 0, 0, width=0)))
            self.pct_shadow = self.c.create_text(0, 0, fill="#000000", font=(MONO, F(12), "bold"),
                                                 text="")
            self.pct = self.c.create_text(0, 0, fill="#ffffff", font=(MONO, F(12), "bold"),
                                          text="")

        def pack(self, **kw):
            self.c.pack(**kw)

        def layout(self):
            w = max(40, self.c.winfo_width())
            t = self.TOP
            self.c.coords(self.caption, 2, 8)
            self.c.coords(self.right, w - 2, 8)
            self.c.coords(self.frame_out, 1, t + 1, w - 1, t + 31)
            self.c.coords(self.frame_in, 4, t + 4, w - 4, t + 28)
            seg = (w - 12) / float(self.SEGS)
            for i, (main, hi, lo) in enumerate(self.blocks):
                x0 = 6 + i * seg
                x1 = x0 + seg - 2
                self.c.coords(main, x0, t + 6, x1, t + 26)
                self.c.coords(hi, x0, t + 6, x1, t + 9)
                self.c.coords(lo, x0, t + 23, x1, t + 26)
            self.c.coords(self.pct_shadow, w / 2 + 2, t + 18)
            self.c.coords(self.pct, w / 2, t + 16)
            self.draw()

        def set(self, pct, caption=None, right=None):
            self.busy = False
            self.value = max(0.0, min(100.0, pct))
            self.text(caption, right)
            self.draw()

        def start(self, caption=None):
            self.busy = True
            self.text(caption, "")

        def stop(self):
            self.busy = False
            self.draw()

        def text(self, caption, right):
            if caption is not None:
                self.c.itemconfigure(self.caption, text=caption)
            if right is not None:
                self.c.itemconfigure(self.right, text=right)

        def tick(self):
            self.blink = (self.blink + 1) % 12
            if self.busy:
                self.pos = (self.pos + 1) % (2 * self.SEGS)
                self.draw()
            elif 0 < self.value < 100:
                self.draw()  # blinking front block

        def draw(self):
            lit = int(self.value / 100.0 * self.SEGS + 0.0001)
            p = self.pos if self.pos < self.SEGS else 2 * self.SEGS - 1 - self.pos
            for i, (main, hi, lo) in enumerate(self.blocks):
                if self.busy:
                    on = abs(i - p) <= 2
                else:
                    on = i < lit
                if on:
                    color = NEON[(i * len(NEON)) // self.SEGS]
                elif not self.busy and i == lit and 0 < self.value < 100 and self.blink < 6:
                    color = "#ffffff"  # blinking cursor block
                else:
                    color = "#151126"
                self.c.itemconfigure(main, fill=color)
                self.c.itemconfigure(hi, fill=shade(color, 1.45))
                self.c.itemconfigure(lo, fill=shade(color, 0.55))
            if self.busy:
                label = ""
            elif self.value >= 100:
                label = "100%"
            elif self.value > 0:
                label = "%03d%%" % int(self.value)
            else:
                label = ""
            self.c.itemconfigure(self.pct, text=label)
            self.c.itemconfigure(self.pct_shadow, text=label)

    class NeonButton(object):
        """Flat button with a 1-px neon border (Windows ignores Button's
        highlight border, so the border is a frame around it)."""

        def __init__(self, parent, text, command, fg, big):
            self.frame = tk.Frame(parent, bg=fg, padx=1, pady=1)
            opts = dict(text=text, bg=PANEL, fg=fg, activebackground=EDGE,
                        activeforeground=fg, relief="flat", bd=0,
                        font=(MONO, F(13 if big else 9), "bold"), cursor="hand2",
                        padx=10, pady=6 if big else 3, highlightthickness=0,
                        disabledforeground="#4b4570")
            if MAC:
                # macOS draws native (white) buttons whatever bg says: use a
                # label that acts like a button
                self.button = tk.Label(self.frame, **opts)

                def click(e):
                    if str(self.button["state"]) != "disabled":
                        command()
                self.button.bind("<ButtonRelease-1>", click)
            else:
                self.button = tk.Button(self.frame, command=command, **opts)
            self.button.pack(fill="both", expand=True)
            self.button.bind("<Enter>", lambda e: self.button.configure(
                bg=EDGE if str(self.button["state"]) == "normal" else PANEL))
            self.button.bind("<Leave>", lambda e: self.button.configure(bg=PANEL))

        def pack(self, **kw):
            self.frame.pack(**kw)

        def configure(self, **kw):
            if "highlightbackground" in kw:
                self.frame.configure(bg=kw.pop("highlightbackground"))
            self.button.configure(**kw)

    def neon_button(parent, text, command, fg=CYAN, big=False):
        return NeonButton(parent, text, command, fg, big)

    class App(object):
        def __init__(self, root):
            self.root = root
            self.settings = load_settings()
            self.hex_path = None
            self.hex_ok = False
            self.hex_kb = 0.0
            self.proc = None
            self.conn = None
            self.job = None
            self.job_started = 0.0
            self.last_msg = 0.0
            self.phase = ""
            self.frame = 0
            self.sound = Sound(root, self.settings.get("music", True))

            root.title("%s %s" % (APP_NAME, APP_VERSION))
            root.configure(bg=BG)
            # Mac text is drawn larger (see F): a little more height there
            root.geometry("%dx%d" % (W, 760 if MAC else 700))
            root.minsize(W, 720 if MAC else 660)
            root.resizable(False, True)

            self.build_header()

            body = tk.Frame(root, bg=BG, padx=16)
            body.pack(fill="both", expand=True)

            # 1 - connection: ST-Link on USB, and the LCM behind it
            c1 = self.panel(body, "01", "CONNECTION")
            top = tk.Frame(c1, bg=PANEL)
            top.pack(fill="x")
            rows = tk.Frame(top, bg=PANEL)
            rows.pack(side="left", fill="x", expand=True)
            self.dot, self.probe_var, self.probe_lbl = self.status_row(rows, "ST-LINK")
            self.lcm_dot, self.lcm_var, self.lcm_lbl = self.status_row(rows, "LCM")
            self.check_btn = neon_button(top, "CHECK\nCONNECTION", self.check_probe)
            self.check_btn.pack(side="right", padx=(8, 0))
            self.fw_var = tk.StringVar(value="")
            tk.Label(c1, textvariable=self.fw_var, bg=PANEL, fg=TEXT, font=(MONO, F(9)),
                     anchor="w").pack(fill="x", pady=(4, 0))
            tk.Label(c1, text="battery disconnected // 3.3V  SWDIO  SWCLK  GND to the LCM",
                     bg=PANEL, fg=MUTED, font=(MONO, F(9)), anchor="w").pack(fill="x", pady=(2, 0))

            # 2 - firmware
            c2 = self.panel(body, "02", "FIRMWARE")
            row = tk.Frame(c2, bg=PANEL)
            row.pack(fill="x")
            self.choose_btn = neon_button(row, "CHOOSE FILE...", self.choose_file, fg=YELLOW)
            self.choose_btn.pack(side="left")
            self.file_var = tk.StringVar(value="no file loaded")
            tk.Label(row, textvariable=self.file_var, bg=PANEL, fg=TEXT, anchor="w",
                     font=(MONO, F(10), "bold")).pack(side="left", fill="x", expand=True,
                                                    padx=(10, 0))
            self.kind_var = tk.StringVar(value="")
            self.kind_lbl = tk.Label(c2, textvariable=self.kind_var, bg=PANEL, fg=MUTED,
                                     anchor="w", justify="left", font=(MONO, F(9)),
                                     wraplength=W - 70)
            self.kind_lbl.pack(fill="x", pady=(6, 0))

            # 3 - flash
            c3 = self.panel(body, "03", "FLASH")
            self.flash_btn = neon_button(c3, ">>  FLASH LCM  <<", self.flash_or_cancel,
                                         fg=MAGENTA, big=True)
            self.flash_btn.pack(fill="x")
            self.progress = RetroBar(c3)
            self.progress.pack(fill="x", pady=(10, 6))
            self.status_var = tk.StringVar(value="")
            self.status_lbl = tk.Label(c3, textvariable=self.status_var, bg=PANEL, fg=TEXT,
                                       anchor="w", justify="left", font=(MONO, F(11), "bold"),
                                       wraplength=W - 70)
            self.status_lbl.pack(fill="x")
            self.hint_var = tk.StringVar(value="")
            tk.Label(c3, textvariable=self.hint_var, bg=PANEL, fg=MUTED, anchor="w",
                     justify="left", font=(MONO, F(9)), wraplength=W - 70).pack(fill="x")

            # details
            bar = tk.Frame(body, bg=BG)
            bar.pack(fill="x", pady=(2, 0))
            self.details_btn = neon_button(bar, "SHOW DETAILS", self.toggle_details, fg=MUTED)
            self.details_btn.pack(side="left")
            neon_button(bar, "COPY DETAILS", self.copy_log, fg=MUTED).pack(side="left", padx=6)
            self.log_frame = tk.Frame(body, bg=BG)
            self.log = tk.Text(self.log_frame, height=9, font=(MONO, F(9)), wrap="word",
                               state="disabled", relief="flat", bg="#000000", fg=GREEN,
                               insertbackground=GREEN, highlightthickness=1,
                               highlightbackground=EDGE)
            sb = tk.Scrollbar(self.log_frame, command=self.log.yview)
            self.log.configure(yscrollcommand=sb.set)
            self.log.pack(side="left", fill="both", expand=True)
            sb.pack(side="right", fill="y")

            self.pack_path = find_pack([BUNDLE_DIR, APP_DIR])
            self.write("%s %s | %s\n" % (APP_NAME, APP_VERSION,
                                          "exe" if FROZEN else sys.executable))
            self.write("Chip pack: %s\n" % (self.pack_path or "not found yet"))

            self.update_buttons()
            last = self.settings.get("last_file")
            if initial_file and os.path.isfile(initial_file):
                self.set_file(initial_file)
            elif last and os.path.isfile(last):
                self.set_file(last)
            root.after(50, self.poll)
            root.after(40, self.animate)
            root.after(200, self.check_probe)
            root.protocol("WM_DELETE_WINDOW", self.on_close)

        # ---- header: starfield, logo, scroller, music button
        def build_header(self):
            import random

            self.hc = c = tk.Canvas(self.root, width=W, height=150, bg=BG, highlightthickness=0)
            c.pack(fill="x")
            rnd = random.Random(7)
            self.stars = []
            for _ in range(70):
                x, y = rnd.uniform(0, W), rnd.uniform(2, 148)
                speed = rnd.choice((0.6, 1.2, 2.4))
                shade = {0.6: "#3a3566", 1.2: "#7a73b8", 2.4: "#ffffff"}[speed]
                self.stars.append([c.create_rectangle(x, y, x + 2, y + 2, fill=shade, width=0),
                                   x, y, speed])
            logo = "LCM FLASHER"
            self.logo = []
            x0 = W / 2 - len(logo) * 13
            for i, ch in enumerate(logo):
                x = x0 + i * 26 + 13
                shadow = c.create_text(x + 3, 47, text=ch, fill="#3b0f3a",
                                       font=(MONO, F(30), "bold"))
                item = c.create_text(x, 44, text=ch, fill=MAGENTA, font=(MONO, F(30), "bold"))
                self.logo.append((item, shadow, x))
            c.create_text(W / 2, 80, text="v%s  //  SLCM + LCM  ST-LINK LOADER" % APP_VERSION,
                          fill=CYAN, font=(MONO, F(9), "bold"))
            c.create_line(0, 100, W, 100, fill=EDGE)
            c.create_line(0, 148, W, 148, fill=EDGE)
            self.scroll = []
            self.scroll_cw = 12
            for _ in range(W // self.scroll_cw + 2):
                self.scroll.append(c.create_text(0, 124, text="", fill=YELLOW,
                                                 font=(MONO, F(13), "bold"), anchor="w"))
            self.scroll_px = 0
            self.music_item = c.create_text(W - 10, 12, anchor="ne", fill=CYAN,
                                            font=(MONO, F(9), "bold"), text="")
            c.tag_bind(self.music_item, "<Button-1>", lambda e: self.toggle_music())
            c.tag_bind(self.music_item, "<Enter>", lambda e: c.configure(cursor="hand2"))
            c.tag_bind(self.music_item, "<Leave>", lambda e: c.configure(cursor=""))
            self.update_music_label()

        def update_music_label(self):
            if not self.sound.ok:
                text = ""
            else:
                text = "♪ MUSIC ON" if self.sound.enabled else "♪ MUSIC OFF"
            self.hc.itemconfigure(self.music_item, text=text,
                                  fill=CYAN if self.sound.enabled else MUTED)

        def toggle_music(self):
            self.settings["music"] = self.sound.toggle()
            save_settings(self.settings)
            self.update_music_label()

        def animate(self):
            try:
                self.frame += 1
                f = self.frame
                c = self.hc
                for s in self.stars:
                    s[1] -= s[3]
                    if s[1] < -2:
                        s[1] = W + 2
                    c.coords(s[0], s[1], s[2], s[1] + 2, s[2] + 2)
                for i, (item, shadow, x) in enumerate(self.logo):
                    y = 44 + 4 * math.sin(f * 0.12 + i * 0.55)
                    c.coords(item, x, y)
                    c.coords(shadow, x + 3, y + 3)
                    c.itemconfigure(item, fill=NEON[(i + f // 3) % len(NEON)])
                self.scroll_px += 2
                cw = self.scroll_cw
                first, frac = divmod(self.scroll_px, cw)
                n = len(SCROLL_TEXT)
                for k, item in enumerate(self.scroll):
                    x = k * cw - frac
                    y = 124 + 7 * math.sin((x + f * 3) / 38.0)
                    c.itemconfigure(item, text=SCROLL_TEXT[(first + k) % n])
                    c.coords(item, x, y)
                self.progress.tick()
            except Exception:
                pass
            self.root.after(40, self.animate)

        # ---- layout helpers
        def status_row(self, parent, name):
            row = tk.Frame(parent, bg=PANEL)
            row.pack(fill="x", pady=1)
            dot = tk.Label(row, text="\u25a0", bg=PANEL, fg=MUTED, font=(MONO, F(12)))
            dot.pack(side="left")
            tk.Label(row, text="%-8s" % name, bg=PANEL, fg=CYAN, font=(MONO, F(10), "bold"),
                     anchor="w").pack(side="left", padx=(6, 0))
            var = tk.StringVar(value="...")
            lbl = tk.Label(row, textvariable=var, bg=PANEL, fg=TEXT, anchor="w",
                           font=(MONO, F(10)))
            lbl.pack(side="left", fill="x", expand=True)
            return dot, var, lbl

        def panel(self, parent, num, title):
            frame = tk.Frame(parent, bg=PANEL, padx=14, pady=10, highlightthickness=1,
                             highlightbackground=EDGE)
            frame.pack(fill="x", pady=(10, 0))
            head = tk.Frame(frame, bg=PANEL)
            head.pack(fill="x", pady=(0, 6))
            tk.Label(head, text="[%s]" % num, bg=PANEL, fg=MAGENTA,
                     font=(MONO, F(10), "bold")).pack(side="left")
            tk.Label(head, text=" " + title, bg=PANEL, fg=CYAN,
                     font=(MONO, F(10), "bold")).pack(side="left")
            return frame

        def write(self, text):
            self.log.configure(state="normal")
            self.log.insert("end", text)
            if int(self.log.index("end-1c").split(".")[0]) > 4000:
                self.log.delete("1.0", "1000.0")
            self.log.see("end")
            self.log.configure(state="disabled")

        def set_status(self, text, color=TEXT, hint=""):
            self.status_var.set(text)
            self.status_lbl.configure(fg=color)
            self.hint_var.set(hint)

        def toggle_details(self):
            if self.log_frame.winfo_ismapped():
                self.log_frame.pack_forget()
                self.details_btn.configure(text="SHOW DETAILS")
            else:
                self.log_frame.pack(fill="both", expand=True, pady=(6, 10))
                self.details_btn.configure(text="HIDE DETAILS")

        def copy_log(self):
            self.root.clipboard_clear()
            self.root.clipboard_append(self.log.get("1.0", "end-1c"))
            self.set_status(self.status_var.get(), self.status_lbl.cget("fg"),
                            "details copied to the clipboard")

        def update_buttons(self):
            busy = self.job is not None
            self.choose_btn.configure(state="disabled" if busy else "normal",
                                      highlightbackground=EDGE if busy else YELLOW)
            self.check_btn.configure(state="disabled" if busy else "normal",
                                     highlightbackground=EDGE if busy else CYAN)
            if self.job == "flash":
                self.flash_btn.configure(text="xx  CANCEL  xx", fg=RED, activeforeground=RED,
                                         highlightbackground=RED, state="normal",
                                         cursor="hand2")
            else:
                ready = self.hex_ok and not busy
                self.flash_btn.configure(text=">>  FLASH LCM  <<", fg=MAGENTA,
                                         activeforeground=MAGENTA,
                                         highlightbackground=MAGENTA if ready else EDGE,
                                         state="normal" if ready else "disabled",
                                         cursor="hand2" if ready else "arrow")

        # ---- file
        def choose_file(self):
            start = os.path.dirname(self.hex_path) if self.hex_path else \
                os.path.join(os.path.expanduser("~"), "Downloads")
            path = filedialog.askopenfilename(
                title="Choose LCM firmware (.hex)",
                initialdir=start if os.path.isdir(start) else APP_DIR,
                filetypes=[("LCM firmware (Intel HEX)", "*.hex *.HEX"), ("All files", "*.*")])
            if path:
                self.set_file(path)

        def set_file(self, path):
            self.hex_path = os.path.abspath(path)
            self.file_var.set(os.path.basename(self.hex_path))
            self.progress.set(0)
            self.set_status("")
            try:
                if path.lower().endswith(".bin"):
                    raise HexError("this is a .bin update image. With the ST-Link, flash the "
                                   ".hex (SLCM.hex).")
                ok, kind, title, detail = classify(read_hex(self.hex_path))
            except HexError as e:
                ok, kind, title, detail = False, "bad", "Can't use this file", str(e)
            except (OSError, UnicodeDecodeError) as e:
                ok, kind, title, detail = False, "bad", "Can't read this file", str(e)
            self.hex_ok = ok
            self.hex_kb = 0.0
            if ok:
                try:
                    self.hex_kb = len(read_hex(self.hex_path)) / 1024.0
                except Exception:
                    pass
            self.progress.set(0, "READY" if ok else "", "%.1f KB" % self.hex_kb if ok else "")
            color = (GREEN if kind == "slcm" else TEXT) if ok else RED
            if ok and kind in ("plain", "bl_only"):
                color = YELLOW
            self.kind_var.set("%s - %s" % (title, detail))
            self.kind_lbl.configure(fg=color)
            self.write("File: %s (%s)\n" % (self.hex_path, kind))
            if ok:
                self.settings["last_file"] = self.hex_path
                save_settings(self.settings)
                if not self.pack_path:
                    self.pack_path = find_pack([os.path.dirname(self.hex_path)])
            self.update_buttons()

        # ---- jobs (child processes)
        def start_job(self, name, target, *args):
            parent_conn, child_conn = multiprocessing.Pipe(duplex=False)
            proc = multiprocessing.Process(target=target, args=(child_conn,) + args,
                                           daemon=True)
            proc.start()
            child_conn.close()
            self.proc, self.conn, self.job = proc, parent_conn, name
            self.job_started = self.last_msg = time.time()
            self.update_buttons()

        def stop_job(self):
            if self.proc is not None and self.proc.is_alive():
                self.proc.terminate()
                self.proc.join(2)
                if self.proc.is_alive() and hasattr(self.proc, "kill"):
                    self.proc.kill()
            try:
                if self.conn is not None:
                    self.conn.close()
            except Exception:
                pass
            self.proc = self.conn = self.job = None
            self.update_buttons()

        def probe_state(self, color, text):
            self.dot.configure(fg=color)
            self.probe_var.set(text)

        def lcm_state(self, color, text, fw=""):
            self.lcm_dot.configure(fg=color)
            self.lcm_var.set(text)
            self.fw_var.set(("ON THE LCM: " + fw) if fw else "")

        def check_probe(self):
            if self.job is not None:
                return
            self.probe_state(MUTED, "scanning USB...")
            self.lcm_state(MUTED, "waiting...")
            if not self.pack_path and self.hex_path:
                self.pack_path = find_pack([os.path.dirname(self.hex_path)])
            self.start_job("probe", check_job, self.pack_path)

        def flash_or_cancel(self):
            if self.job == "flash":
                self.write("\n--- cancelled ---\n")
                self.stop_job()
                self.finish(False, "cancel", "")
                return
            if not self.hex_ok or self.job is not None:
                return
            if not self.pack_path:
                self.finish(False, "pack", "")
                return
            # re-check the file right before flashing (it may have changed)
            self.set_file(self.hex_path)
            if not self.hex_ok:
                return
            self.write("\n=== Flashing %s ===\n" % self.hex_path)
            self.progress.start(BAR_CAPTIONS["connect"])
            self.phase = "connect"
            self.set_status(PHASES["connect"], YELLOW, "don't unplug anything")
            self.start_job("flash", flash_job, self.hex_path, self.pack_path)

        def on_message(self, msg):
            kind = msg[0]
            if kind == "log":
                self.write(msg[1])
            elif kind == "phase":
                self.phase = msg[1]
                self.set_status(PHASES.get(msg[1], msg[1]), YELLOW, "don't unplug anything")
                if msg[1] in ("write", "verify"):
                    self.progress.set(0, BAR_CAPTIONS[msg[1]], "0.0 / %.1f KB" % self.hex_kb)
                else:
                    self.progress.start(BAR_CAPTIONS.get(msg[1], msg[1].upper()))
            elif kind == "progress":
                pct = max(0.0, min(1.0, msg[1])) * 100.0
                self.progress.set(pct, BAR_CAPTIONS.get(self.phase),
                                  "%.1f / %.1f KB" % (self.hex_kb * pct / 100.0, self.hex_kb))
                label = PHASES.get(self.phase, "")
                if label:
                    self.set_status("%s %d%%" % (label[:-3], pct), YELLOW,
                                    "don't unplug anything")
            elif kind == "probes":
                names = msg[1]
                if names:
                    self.probe_state(GREEN, "DETECTED  " + names[0].split(" (")[0] + (
                        "" if len(names) == 1 else "  (+%d more)" % (len(names) - 1)))
                    self.lcm_state(YELLOW, "connecting...")
                else:
                    self.probe_state(RED, "NOT FOUND - plug it in" + DRIVER_HINT)
            elif kind == "lcm":
                self.stop_job()
                ok, what, fw = msg[1], msg[2], msg[3]
                if ok:
                    self.lcm_state(GREEN, "CONNECTED  " + what, fw)
                    self.write("LCM: %s | %s\n" % (what, fw))
                elif what == "noprobe":
                    self.lcm_state(MUTED, "no ST-Link")
                elif what == "wiring":
                    self.lcm_state(RED, "NO RESPONSE - check the 4 wires and pads")
                elif what == "busy":
                    self.lcm_state(RED, "ST-Link in use by another program")
                elif what == "pack":
                    self.lcm_state(RED, "chip pack missing (see details)")
                else:
                    self.lcm_state(RED, "CAN'T CONNECT (see details)")
            elif kind == "done":
                self.stop_job()
                self.finish(msg[1], msg[2], msg[3])

        def finish(self, ok, kind, detail):
            self.progress.stop()
            secs = time.time() - self.job_started
            if ok:
                self.progress.set(100, "COMPLETE", "%.1f KB OK" % self.hex_kb)
                self.set_status("✔  DONE - LCM FLASHED AND VERIFIED (%.0f s)" % secs, GREEN,
                                "Disconnect the ST-Link, reconnect the battery and power on.")
                self.write("=== OK ===\n")
                self.dot.configure(fg=GREEN)
                self.lcm_state(GREEN, "CONNECTED  flashed + verified",
                               self.kind_var.get().split(" - ")[0])
                self.sound.effect("ok")
            else:
                self.progress.set(0, "CANCELLED" if kind == "cancel" else "FAILED", "")
                title, hint = ERRORS.get(kind, ERRORS["other"])
                if detail and kind in ("verify", "other"):
                    hint = "%s (%s)" % (hint, detail)
                self.set_status("✖  " + title.upper(), RED if kind != "cancel" else YELLOW,
                                hint)
                self.write("=== FAILED: %s %s ===\n" % (kind, detail))
                if kind == "noprobe":
                    self.probe_state(RED, "NOT FOUND - plug it in" + DRIVER_HINT)
                    self.lcm_state(MUTED, "no ST-Link")
                elif kind == "wiring":
                    self.lcm_state(RED, "NO RESPONSE - check the 4 wires and pads")
                if kind != "cancel":
                    self.sound.effect("fail")
            self.update_buttons()

        def poll(self):
            try:
                if self.conn is not None:
                    n = 0
                    while self.conn is not None and n < 200 and self.conn.poll():
                        try:
                            msg = self.conn.recv()
                        except (EOFError, OSError):
                            break
                        self.last_msg = time.time()
                        self.on_message(msg)
                        n += 1
                if self.job is not None:
                    now = time.time()
                    if not self.proc.is_alive() and not (self.conn and self.conn.poll()):
                        job = self.job
                        self.stop_job()
                        if job == "flash":
                            self.finish(False, "crash", "")
                        else:
                            self.lcm_state(RED, "check stopped unexpectedly (see details)")
                    elif self.job == "probe" and now - self.job_started > PROBE_CHECK_TIMEOUT_S:
                        self.stop_job()
                        self.lcm_state(RED, "ST-LINK NOT RESPONDING - unplug and replug it")
                    elif self.job == "flash" and (now - self.job_started > FLASH_TIMEOUT_S or
                                                  now - self.last_msg > QUIET_TIMEOUT_S):
                        self.write("\n--- no response, stopped ---\n")
                        self.stop_job()
                        self.finish(False, "stuck", "")
            except Exception:
                self.write(traceback.format_exc())
            self.root.after(50, self.poll)

        def on_close(self):
            if self.job == "flash":
                from tkinter import messagebox
                if not messagebox.askyesno(
                        APP_NAME, "Flashing is in progress. Stop it and close?\n\n"
                        "The LCM may be left partly erased; flash it again before riding."):
                    return
            self.stop_job()
            self.sound.stop()
            self.root.destroy()

    root = tk.Tk()
    errors = []
    if test:
        def report(exc, val, tb):
            errors.append("".join(traceback.format_exception(exc, val, tb)))
        root.report_callback_exception = report
    try:
        app = App(root)
    except Exception:
        errors.append(traceback.format_exc())
        app = None
    if test:
        seconds, report_path, shot = test

        def finish_test():
            if shot:
                try:
                    from PIL import ImageGrab
                    root.update()
                    x, y = root.winfo_rootx(), root.winfo_rooty()
                    ImageGrab.grab((x, y, x + root.winfo_width(),
                                    y + root.winfo_height())).save(shot)
                except Exception:
                    errors.append("screenshot: " + traceback.format_exc())
            with open(report_path, "w") as f:
                f.write("frames: %d\n" % (app.frame if app else -1))
                f.write("errors: %d\n" % len(errors))
                f.write("\n".join(errors))
            if app:
                app.stop_job()
                app.sound.stop()
            root.destroy()

        if app and initial_file:
            root.after(1500, app.toggle_details)

            def demo():  # bar mid-load, for the screenshot
                if app.hex_ok:
                    app.on_message(("phase", "write"))
                    app.on_message(("progress", 0.42))
            root.after(int(seconds * 1000) - 1500, demo)
        root.after(int(seconds * 1000), finish_test)
    root.mainloop()
    return 1 if errors else 0


# ---------------------------------------------------------------- selftest


def selftest(out_path):
    """CI check of the exe: chip pack loads, the flash process starts and
    reports back (no ST-Link on the build machine: expects 'noprobe')."""
    lines = []

    def say(s):
        lines.append(s)

    rc = 0
    pack = find_pack([BUNDLE_DIR, APP_DIR])
    say("pack: %s" % pack)
    try:
        from pyocd.target.pack import pack_target
        from pyocd.target import TARGET as BUILTIN

        pack_target.PackTargets.populate_targets_from_pack([pack])
        say("target %s known: %s" % (TARGET, TARGET in BUILTIN))
        if TARGET not in BUILTIN:
            rc = 1
    except Exception:
        say(traceback.format_exc())
        rc = 1

    for name, job, args in (("check", check_job, (pack,)),
                            ("flash", flash_job, (os.devnull, pack))):
        parent, child = multiprocessing.Pipe(duplex=False)
        p = multiprocessing.Process(target=job, args=(child,) + args, daemon=True)
        p.start()
        child.close()
        result = None
        end = time.time() + 60
        while time.time() < end and result is None:
            if parent.poll(0.5):
                msg = parent.recv()
                if msg[0] in ("lcm", "done"):
                    result = msg
        if p.is_alive():
            p.terminate()
        say("%s job: %r" % (name, result))
        if result is None or result[2] != "noprobe":
            rc = 1

    try:
        import chiptune
        n = len(chiptune.song_wav())
        say("music: %d bytes" % n)
        if n < 100000:
            rc = 1
    except Exception:
        say(traceback.format_exc())
        rc = 1

    say("exit: %d" % rc)
    with open(out_path, "w") as f:
        f.write("\n".join(lines) + "\n")
    return rc


if __name__ == "__main__":
    multiprocessing.freeze_support()  # needed for the child processes in the exe
    if len(sys.argv) > 2 and sys.argv[1] == "--selftest":
        sys.exit(selftest(sys.argv[2]))
    if len(sys.argv) > 2 and sys.argv[1] == "--guitest":
        # --guitest report.txt [screenshot.png] [file.hex]
        a = sys.argv[2:] + [None, None]
        sys.exit(run_gui(a[2], (6, a[0], a[1])))
    arg = sys.argv[1] if len(sys.argv) > 1 else None
    run_gui(arg)
