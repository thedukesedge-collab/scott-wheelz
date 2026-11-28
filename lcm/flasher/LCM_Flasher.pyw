# SPDX-License-Identifier: GPL-3.0-or-later
# Part of Refloat Glow, 2026. See FORK_NOTES.md.
"""
LCM Flasher - flash a light control module (HK32F030MF4P6, Floatwheel ADV200
LCMs: XRV, GTV, PintV) with an ST-Link.

Same steps as ALCM's flash.bat (pyocd erase -c, then pyocd load), plus a
read-back verify, with:
  - the flashing done in a separate process, so a stuck ST-Link can never
    freeze the window: it can be cancelled, and it is stopped by a timeout;
  - an ST-Link check before flashing;
  - a check of the chosen .hex (refuses update images and files that don't
    fit the LCM, says whether it contains the bootloader);
  - plain-language errors, with the pyocd log under "Details".

Built as LCM_Flasher.exe (PyInstaller, see .github/workflows/lcm_flasher.yml)
with Python, pyocd 0.34 and the HK32 chip pack inside. As a script it needs
Python with pyocd 0.34 and the .pack next to it (or next to the .hex).

  LCM_Flasher.exe [file.hex]         open, with the file chosen
  LCM_Flasher.exe --selftest out.txt build check (CI)
"""
import json
import logging
import multiprocessing
import os
import re
import sys
import time
import traceback

APP_NAME = "LCM Flasher"
APP_VERSION = "2.0"
TARGET = "hk32f030mf4p6"

FROZEN = getattr(sys, "frozen", False)
if FROZEN:
    APP_DIR = os.path.dirname(os.path.abspath(sys.executable))
    BUNDLE_DIR = getattr(sys, "_MEIPASS", APP_DIR)
else:
    APP_DIR = os.path.dirname(os.path.abspath(__file__))
    BUNDLE_DIR = APP_DIR

SETTINGS_DIR = os.path.join(os.environ.get("APPDATA") or os.path.expanduser("~"), "LCM_Flasher")
SETTINGS = os.path.join(SETTINGS_DIR, "settings.json")

# LCM flash (HK32F030MF4P6: 16 KB at 0x08000000, 128-byte pages)
FLASH_BASE = 0x08000000
FLASH_END = 0x08004000
BL_APP_BASE = 0x08000600  # SLCM: bootloader 0x08000000-0x080005FF, app after
UPDATE_ENTRY_SLOT = 0x0800001C  # bootloader update entry (vector slot 7)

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
#   ("probes", [names]) ("done", ok, kind, message)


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


def probe_job(conn):
    _child_setup(conn)
    try:
        from pyocd.core.helpers import ConnectHelper
        probes = ConnectHelper.get_all_connected_probes(blocking=False, print_wait_message=False)
        conn.send(("probes", ["%s (%s)" % (p.description, p.unique_id) for p in probes]))
    except Exception as e:
        traceback.print_exc()
        conn.send(("probes_error", str(e)))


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

PHASES = {
    "connect": "Connecting to the LCM...",
    "erase": "Erasing...",
    "write": "Writing...",
    "verify": "Verifying...",
}


# ----------------------------------------------------------------- window


def run_gui(initial_file=None):
    import tkinter as tk
    from tkinter import filedialog, ttk

    BG = "#f5f6f8"
    CARD = "#ffffff"
    TEXT = "#1d2330"
    MUTED = "#6b7280"
    GREEN = "#1f8a3b"
    GREEN_DARK = "#17702f"
    RED = "#c62828"
    AMBER = "#b26a00"
    BLUE = "#1e5fbf"
    FONT = "Segoe UI" if os.name == "nt" else "Helvetica"

    class App(object):
        def __init__(self, root):
            self.root = root
            self.settings = load_settings()
            self.hex_path = None
            self.hex_ok = False
            self.proc = None
            self.conn = None
            self.job = None
            self.job_started = 0.0
            self.last_msg = 0.0
            self.result = None
            self.probe_ok = None

            root.title("%s %s" % (APP_NAME, APP_VERSION))
            root.configure(bg=BG)
            root.geometry("600x560")
            root.minsize(520, 470)

            style = ttk.Style()
            try:
                style.theme_use("vista" if os.name == "nt" else "clam")
            except tk.TclError:
                pass
            style.configure("Flash.Horizontal.TProgressbar", thickness=10)

            outer = tk.Frame(root, bg=BG, padx=16, pady=12)
            outer.pack(fill="both", expand=True)

            tk.Label(outer, text="LCM Flasher", bg=BG, fg=TEXT,
                     font=(FONT, 16, "bold")).pack(anchor="w")
            tk.Label(outer, text="Floatwheel ADV200 light modules (XRV, GTV, PintV) over ST-Link",
                     bg=BG, fg=MUTED, font=(FONT, 9)).pack(anchor="w", pady=(0, 10))

            # 1 - ST-Link
            c1 = self.card(outer, "1   ST-Link")
            row = tk.Frame(c1, bg=CARD)
            row.pack(fill="x")
            self.dot = tk.Label(row, text="●", bg=CARD, fg=MUTED, font=(FONT, 12))
            self.dot.pack(side="left")
            self.probe_var = tk.StringVar(value="Checking...")
            tk.Label(row, textvariable=self.probe_var, bg=CARD, fg=TEXT, anchor="w",
                     font=(FONT, 10)).pack(side="left", fill="x", expand=True, padx=(4, 8))
            self.check_btn = ttk.Button(row, text="Check again", command=self.check_probe)
            self.check_btn.pack(side="right")
            tk.Label(c1, text="Battery disconnected; ST-Link wired to the LCM (3.3V, SWDIO, "
                     "SWCLK, GND).", bg=CARD, fg=MUTED, font=(FONT, 9), anchor="w",
                     justify="left").pack(fill="x", pady=(4, 0))

            # 2 - firmware
            c2 = self.card(outer, "2   Firmware")
            row = tk.Frame(c2, bg=CARD)
            row.pack(fill="x")
            self.choose_btn = ttk.Button(row, text="Choose file...", command=self.choose_file)
            self.choose_btn.pack(side="left")
            self.file_var = tk.StringVar(value="No file chosen")
            tk.Label(row, textvariable=self.file_var, bg=CARD, fg=TEXT, anchor="w",
                     font=(FONT, 10, "bold")).pack(side="left", fill="x", expand=True,
                                                    padx=(10, 0))
            self.kind_var = tk.StringVar(value="")
            self.kind_lbl = tk.Label(c2, textvariable=self.kind_var, bg=CARD, fg=MUTED,
                                     anchor="w", justify="left", font=(FONT, 9),
                                     wraplength=520)
            self.kind_lbl.pack(fill="x", pady=(6, 0))

            # 3 - flash
            c3 = self.card(outer, "3   Flash")
            self.flash_btn = tk.Button(c3, text="FLASH LCM", font=(FONT, 13, "bold"),
                                       bg=GREEN, fg="white", activebackground=GREEN_DARK,
                                       activeforeground="white", relief="flat", bd=0,
                                       cursor="hand2", height=2, command=self.flash_or_cancel)
            self.flash_btn.pack(fill="x")
            self.progress = ttk.Progressbar(c3, style="Flash.Horizontal.TProgressbar",
                                            mode="determinate", maximum=100)
            self.progress.pack(fill="x", pady=(10, 4))
            self.status_var = tk.StringVar(value="")
            self.status_lbl = tk.Label(c3, textvariable=self.status_var, bg=CARD, fg=TEXT,
                                       anchor="w", justify="left", font=(FONT, 10, "bold"),
                                       wraplength=520)
            self.status_lbl.pack(fill="x")
            self.hint_var = tk.StringVar(value="")
            tk.Label(c3, textvariable=self.hint_var, bg=CARD, fg=MUTED, anchor="w",
                     justify="left", font=(FONT, 9), wraplength=520).pack(fill="x")

            # details
            bar = tk.Frame(outer, bg=BG)
            bar.pack(fill="x", pady=(8, 0))
            self.details_btn = ttk.Button(bar, text="Show details", command=self.toggle_details)
            self.details_btn.pack(side="left")
            ttk.Button(bar, text="Copy details", command=self.copy_log).pack(side="left",
                                                                              padx=6)
            tk.Label(bar, text="v%s" % APP_VERSION, bg=BG, fg=MUTED,
                     font=(FONT, 8)).pack(side="right")
            self.log_frame = tk.Frame(outer, bg=BG)
            self.log = tk.Text(self.log_frame, height=10, font=("Consolas", 9), wrap="word",
                               state="disabled", relief="flat", bg="#11151c", fg="#d7dde8")
            sb = ttk.Scrollbar(self.log_frame, command=self.log.yview)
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
            root.after(200, self.check_probe)
            root.protocol("WM_DELETE_WINDOW", self.on_close)

        # ---- layout helpers
        def card(self, parent, title):
            frame = tk.Frame(parent, bg=CARD, padx=14, pady=10, highlightthickness=1,
                             highlightbackground="#e3e6eb")
            frame.pack(fill="x", pady=(0, 10))
            tk.Label(frame, text=title, bg=CARD, fg=BLUE, font=(FONT, 9, "bold"),
                     anchor="w").pack(fill="x", pady=(0, 6))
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
                self.details_btn.configure(text="Show details")
            else:
                self.log_frame.pack(fill="both", expand=True, pady=(6, 0))
                self.details_btn.configure(text="Hide details")

        def copy_log(self):
            self.root.clipboard_clear()
            self.root.clipboard_append(self.log.get("1.0", "end-1c"))
            self.set_status(self.status_var.get(), self.status_lbl.cget("fg"),
                            "Details copied to the clipboard.")

        def update_buttons(self):
            busy = self.job is not None
            self.choose_btn.configure(state="disabled" if busy else "normal")
            self.check_btn.configure(state="disabled" if busy else "normal")
            if self.job == "flash":
                self.flash_btn.configure(text="CANCEL", bg=RED, activebackground="#a01f1f",
                                         state="normal", cursor="hand2")
            else:
                ready = self.hex_ok and not busy
                self.flash_btn.configure(text="FLASH LCM",
                                         bg=GREEN if ready else "#9aa3ad",
                                         activebackground=GREEN_DARK,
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
            self.result = None
            self.progress["value"] = 0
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
            color = (GREEN if kind == "slcm" else TEXT) if ok else RED
            if ok and kind in ("plain", "bl_only"):
                color = AMBER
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

        def check_probe(self):
            if self.job is not None:
                return
            self.dot.configure(fg=MUTED)
            self.probe_var.set("Checking for an ST-Link...")
            self.start_job("probe", probe_job)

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
            if self.job is not None:
                self.stop_job()  # a probe check still running
            self.write("\n=== Flashing %s ===\n" % self.hex_path)
            self.progress.configure(mode="indeterminate")
            self.progress.start(12)
            self.set_status(PHASES["connect"], AMBER, "Don't unplug anything.")
            self.start_job("flash", flash_job, self.hex_path, self.pack_path)

        def on_message(self, msg):
            kind = msg[0]
            if kind == "log":
                self.write(msg[1])
            elif kind == "phase":
                self.set_status(PHASES.get(msg[1], msg[1]), AMBER, "Don't unplug anything.")
                if msg[1] in ("write", "verify"):
                    self.progress.stop()
                    self.progress.configure(mode="determinate")
                    self.progress["value"] = 0
                self.phase = msg[1]
            elif kind == "progress":
                pct = max(0.0, min(1.0, msg[1])) * 100.0
                self.progress["value"] = pct
                label = PHASES.get(getattr(self, "phase", ""), "")
                if label:
                    self.set_status("%s %d%%" % (label[:-3], pct), AMBER,
                                    "Don't unplug anything.")
            elif kind == "probes":
                self.stop_job()
                names = msg[1]
                if names:
                    self.probe_ok = True
                    self.dot.configure(fg=GREEN)
                    self.probe_var.set("Connected: " + names[0] +
                                       ("" if len(names) == 1 else "  (+%d more)" %
                                        (len(names) - 1)))
                else:
                    self.probe_ok = False
                    self.dot.configure(fg=RED)
                    self.probe_var.set("No ST-Link found - plug it in (driver: STSW-LINK009)")
            elif kind == "probes_error":
                self.stop_job()
                self.probe_ok = False
                self.dot.configure(fg=RED)
                self.probe_var.set("Couldn't check for an ST-Link (see details)")
            elif kind == "done":
                self.stop_job()
                self.finish(msg[1], msg[2], msg[3])

        def finish(self, ok, kind, detail):
            self.progress.stop()
            self.progress.configure(mode="determinate")
            secs = time.time() - self.job_started
            if ok:
                self.progress["value"] = 100
                self.set_status("✔  Done - LCM flashed and verified (%.0f s)" % secs, GREEN,
                                "Disconnect the ST-Link, reconnect the battery and power on.")
                self.write("=== OK ===\n")
                self.dot.configure(fg=GREEN)
            else:
                self.progress["value"] = 0
                title, hint = ERRORS.get(kind, ERRORS["other"])
                if detail and kind in ("verify", "other"):
                    hint = "%s (%s)" % (hint, detail)
                self.set_status("✖  " + title, RED if kind != "cancel" else AMBER, hint)
                self.write("=== FAILED: %s %s ===\n" % (kind, detail))
                if kind == "noprobe":
                    self.dot.configure(fg=RED)
                    self.probe_var.set("No ST-Link found")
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
                            self.dot.configure(fg=RED)
                            self.probe_var.set("Couldn't check for an ST-Link")
                    elif self.job == "probe" and now - self.job_started > PROBE_CHECK_TIMEOUT_S:
                        self.stop_job()
                        self.dot.configure(fg=RED)
                        self.probe_var.set("ST-Link not responding - unplug and replug it")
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
            self.root.destroy()

    root = tk.Tk()
    App(root)
    root.mainloop()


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

    for name, job, args in (("probe", probe_job, ()),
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
                if msg[0] in ("probes", "probes_error", "done"):
                    result = msg
        if p.is_alive():
            p.terminate()
        say("%s job: %r" % (name, result))
        if result is None or result[0] == "probes_error":
            rc = 1
        if name == "flash" and (result is None or result[2] != "noprobe"):
            rc = 1

    say("exit: %d" % rc)
    with open(out_path, "w") as f:
        f.write("\n".join(lines) + "\n")
    return rc


if __name__ == "__main__":
    multiprocessing.freeze_support()  # needed for the child processes in the exe
    if len(sys.argv) > 2 and sys.argv[1] == "--selftest":
        sys.exit(selftest(sys.argv[2]))
    arg = sys.argv[1] if len(sys.argv) > 1 else None
    run_gui(arg)
