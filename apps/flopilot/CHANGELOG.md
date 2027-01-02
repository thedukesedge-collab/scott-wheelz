# FloPilot app change log

The iPhone app (TestFlight). One section per day; later rolled up into weekly
summaries and milestones. Builds are TestFlight build numbers ("1.0 (N)").
Corrections are noted in place ("Correction: ...").

Names: **FloPilot** = the app; **RF Glow** = the VESC package (Refloat Glow).
Nothing here is bench- or ride-tested unless it says so.

---

## Milestone 1: FloPilot on TestFlight (2026-11-23)

The app connects to real boards (stock Refloat 1.2.3 and RF Glow, including
VESC Express / CAN boards such as the Thor 400), shows live data, and drives
the board's own settings and features the way RF Glow's screen does.

## 2026-11-23 (Mon)

**Setup and look**
- Builds 1-5: TestFlight pipeline (GitHub Actions, App Store Connect API key,
  automatic signing at export). Build 5 was the first on TestFlight.
- Build 6-7: first app icon; screen kept inside the iPhone safe area
  (battery bar clear of the camera).
- Build 15: the user's FloPilot icon. Build 17: app text says FloPilot
  (Flo purple, Pilot green). Build 18: the package is called "RF Glow" in the app.
- Build 21-23: no board = Home Screen dimmed, no board name; only CONNECT
  BOARD and DEMO work; DEMO opens the simulator panel and is always off at start;
  settings tabs wrap instead of running off the window.
- Build 11: Neon Future SEARCH FOR BOARD window (VESC Tool-style scan,
  signal bars, LAST USED, RENAME).
- Build 27: HUD scales to fit so the HORN stays above the swipe-up window.

**Connection**
- Build 9: keeps the Bluetooth link while locked; keeps the last readings and
  reconnects to the same board when the link drops.
- Build 14: reads the VESC firmware version.
- Build 24: finds the motor controller behind a VESC Express and forwards
  over CAN (fixes "Refloat not found" on the Thor 400). Confirmed working on
  the user's Thor 400 + RF Glow.

**Lock screen**
- Build 10: Live Activity ride card (up to 4 readings, light button,
  settings in gear › LOCK SCREEN). Not yet confirmed whether it updates
  while the phone is locked.

**Board features**
- Build 12: LEDS tab reads / writes Refloat's own LED settings (stock 1.2.3 too).
- Build 13-16: horn, melodies, MIXER through VESC firmware motor tones
  (6.05+), with an on-board watchdog and time caps.
  Correction (build 16): the first version broke the firmware's REPL rules
  (one command per 0.5 s, 512-byte packets) and would mostly not have worked;
  now checks Lisp memory first (the Floaty "high memory usage" case).
- Build 17: gear › PACKAGE installs the latest RF Glow release over
  Bluetooth (needs a tagged release; none yet).
- Build 18: MIXER live tiles in real time on RF Glow; stock boards choose
  LIVE ON PHONE / ON BOARD. (Build 32 made the phone the default; build 37 went back to the board.)
- Build 19: detects the light module (SLCM) and picks the LEDS view; SLCM
  settings sent to RF Glow.
- Build 20: real SLCM check and Bluetooth update (LEDS › UPDATES). Found a
  page-slot bug that also affects RF Glow's own updater (not fixed in the
  package yet).
- Build 25: TEST BEEP / MIXER BEEP on the board (RF Glow).
- Build 26: ALL LIGHTS / HEAD-TAIL switch the board; tilt refreshed in time
  for Refloat; simulator-only bits hidden with a board.
- Build 27: MOVE slider drives Refloat's RC move while idle.
- Build 28: full pass: Pushback / Haptic windows, Disable package, Handtest,
  Flywheel, TUNES slots + Tune Archive, boot melody / horn settings and
  battery gauge to RF Glow, tilt remote type. Correction: the app misread
  non-LED Refloat settings (missing scale) - fixed before anything used them.
- Build 29: Max speed limit on the board (motor config, VESC 6.05 / 6.06,
  signatures checked against the firmware); backups on the phone (Refloat +
  motor settings); SLCM vs Refloat-strips view chosen like RF Glow (strip
  counts too).
- Build 30: CONTROL › DMF toggle (Refloat's Disable Moving Faults, with
  Refloat's warning before it turns on; saved with the board stopped); DATA
  moved from the swipe-up window to Settings (gear) › DATA; Onboarding Tour
  swipe-up page says so.
- Build 31: connected board: the name pill over the speedo is now a small
  green dot right after the board name (tap it to disconnect).
- Build 32: MIXER tiles play on the phone by default (every board), with
  LIVE ON BOARD as the option and a note about the half-second delay on
  stock Refloat (real time with RF Glow).
- Build 33: CONNECT BOARD and DEMO pills hide while the SIMULATOR panel is
  open (they were covering its buttons).
- Build 34: SNOOZE works like RF Glow: with RF Glow and controller LEDs
  (e.g. Thor) the SNOOZE settings now reach the board (before, only the SLCM
  view sent light settings). On stock Refloat the SNOOZE rows hide, with a
  note that SNOOZE needs RF Glow.
- Build 35: log only (SPEED TONE on hold).
- Build 36: LEDS: a small gap between ALL LIGHTS and the HEAD/TAIL / STATUS
  buttons.
- Build 37: MIXER tiles play on the board by default again (LIVE ON BOARD),
  with an info window when MIXER opens: why notes can lag on stock Refloat
  and how LIVE ON PHONE helps work out a melody before saving it to the
  board. "Don't show this message again" check box. (Changes build 32.)
- Build 38: CONTROL: DISABLE MOVING FAULTS (DMF) moved up, between MOVE and
  HORN SETTINGS.
- Build 39: WATCHDOG / Ghosting Protection (gear › WATCHDOG):
  - Watches ADC1 / ADC2 (Refloat's realtime footpad volts) while connected.
    Checks only count with the board stopped and parked on its tail
    (tilted 10°+). EARLY > 0.2 V, HIGH > 1.0 V, STUCK at/over the pad's
    switch voltage, held 10 s (all editable in ADVANCED).
  - Two pad gauges, status (MONITORING / WAITING / NOT MONITORING), switch
    voltages + Posi, last 50 warnings, daily resting voltage with a
    "rising" note vs last week.
  - Alerts: banner for EARLY / HIGH, window for STUCK; both pads stuck =
    "CRITICAL — POSSIBLE GHOSTING HAZARD" with diagnostics, DISABLE PACKAGE
    (confirm, stopped only) and ACKNOWLEDGE (changes nothing). iPhone
    notification when the app is in the background.
  - Ghosting Pad Emergency (user's tested method): bad pad 5.0 V (past
    Refloat's 3.3 V editor limit) + Posi ON. Confirm box, stopped only,
    refuses if the good pad reads high or is off, or the bad pad reads 4 V+.
    Read back; originals kept; PAD TEST; RESTORE ORIGINAL SETTINGS.
    While on, tunes / backups can't put the footpad settings back.
  - Home screen ADC volts now show the real readings when connected (they
    were a fixed 2.9 / 3.0 V stand-in).
  - Onboarding Tour: new GHOSTING PROTECTION page before CREDIT.
- Build 40: new app icon (the user's FP neon logo).
- Build 41: MAX AIR (Settings › PREFERENCES › MAX AIR, off by default):
  - Third home-screen badge between TOP SPEED and MAX DUTY (the MAX SPEED
    badge moves just under it while it's on). Tap: this trip's max / total
    air / jumps; hold: reset max air.
  - Strict detection from Refloat's live data: balancing + a footpad
    pressed the whole time, wheelslip with low motor current, then a landing
    current spike; 0.3-3 s; any data gap = not counted. Display only.
  - Per-board AIR RECORDS (last 50 trips + board best) in PREFERENCES; a
    new trip starts when the board's trip goes back to 0 (power cycle).
  - Simulator: "Jump (air time)" scenario for DEMO.
  - Onboarding Tour: HOME SCREEN page mentions MAX AIR.
- Build 42: MAX AIR also needs the motor carrying a rider: 8 A+ in the
  second before take-off and 6 A+ average after the landing (rules out a
  free spin with the pads held by hand).
- Build 43: DEMO on: CONNECT BOARD and the demo pill (now "■ STOP DEMO")
  go small, side by side in the gap under the speedo, clear of the TOP
  SPEED / MAX AIR / MAX DUTY badges.
- Build 44: MAX AIR badge moved above the speedo (under the board name
  row, centered); HAPTIC OFF note moved to the top left, under the board
  name.
- Build 45: HORN back above the swipe-up window: if the home screen's rows
  outgrow the fit scaling, the app shrinks them a little more.
- Build 46: the swipe-up window now slides up OVER the Home Screen (it keeps
  its size) instead of shrinking it. Settings › PREFERENCES › UI switches
  back to the old way.
- Build 47: MAX AIR badge stays above the speedo after using the swipe-up
  window (placed from layout positions, re-placed on every re-layout).
- Build 48: Settings switches: knobs centered in their tracks.
- Build 49: LEDS: the NON-RGB HEAD/TAIL LIGHTS view switch removed (as in
  RF Glow rf183); the tour's LIGHTS page no longer mentions it.
- Build 50: home screen stops shifting around:
  - The simulator page's functions the app relies on (window.modal /
    applySheet / layout) weren't reachable (the page's script is a closure),
    so the MIXER info window never opened and re-placing after a re-layout
    didn't happen. Now exposed, with RF_AFTER_LAYOUT / RF_AFTER_NOTES hooks.
  - MAX AIR on: the speedo moves down (and shrinks) by the box's height, so
    the box sits fully above it, like RF Glow rf184.
  - HORN fit check moved into the page's own layout pass (no second pass
    0.7 s later, so nothing jumps when the swipe-up window moves or tabs
    change).
  - DEMO: CONNECT BOARD and "■ STOP" sit in the board name row when they fit.
- Build 51: TOP SPEED / MAX DUTY / MAX AIR text shrinks to fit its box.
- Build 52: HORN stays above the closed swipe-up window when the home
  screen grows after it was laid out (fonts arriving, notes, badges): the
  page fits it again (once the fonts load, and a check every 0.4 s that only
  acts when the HORN is covered).

**On hold**
- Battery curve for boards without an SLCM (app % with cell curve + sag
  compensation + AUTO-LEARN; RF Glow controller status bar would need a
  firmware change; stock Refloat's LED bar can't take it): skipped for now.
- SPEED TONE (hapticspeedsplit test build): not in the app until the user
  has bench-tested that build.
- Basic Tuning redesign (waiting for the user's example tunes).

## 2026-11-25 (Wed)

**Lights**
- Build 53: LEDS view for light modules on Refloat (LED Mode External, no
  controller strips): Floatwheel LCMs with Dado's firmware (tester: Floatwheel
  Atom), an SLCM on stock Refloat. Refloat only sends these brightness, so
  the view shows just that: HEAD/TAIL LIGHTS on/off with RIDING / IDLE
  brightness, STATUS BAR on/off with one BRIGHTNESS (Refloat's Status
  Brightness, which Dado's firmware uses riding and idle). No colors,
  animations, snooze or LCM tools there. HEAD/TAIL OFF also writes Front
  Brightness 0 (Refloat sends that to the LCM while the headlights are off),
  STATUS BAR OFF writes Status Brightness 0 (written when the board is
  stopped). The banner shows the light module's name. Simulator: FLOATWHEEL
  LCM option. Not tested on hardware.

**Android**
- First Android test build (APK, sideloaded; GitHub release
  "flopilot-android"): the same app as the iPhone build. Not on Android yet:
  the lock-screen card and WATCHDOG phone notifications (in-app alerts
  work). Signed with a public test key (apps/flopilot/android-dev-signing)
  until a private one is set up. Not tested on a phone yet.

**Dashboard**
- Build 55 (tester report: speed and duty off, right in Floaty): speed and
  duty now come from the VESC's own values (what VESC Tool and Floaty show).
  Speed was read from Refloat's realtime data as m/s, but Refloat sends it in
  km/h, so it showed about 3.6x too high (TOP SPEED too); Refloat's duty is
  smoothed. Refloat's data stays as the fallback (km/h converted right).
  Old TOP SPEED records from before this build are too high: reset them.

**HORN**
- Build 56: the HORN no longer sits in the home screen's column. Before, it
  was the last item in that column, so anything that made the column taller
  (MAX AIR, notes, badges, fonts loading late, a shorter screen) pushed it
  down under the swipe-up window; builds 45 / 52 only re-fitted it
  afterwards. Now it's pinned just above the swipe-up window (or above the
  open one when it doesn't overlap), and the readings above it scale down
  to fit instead. The old 400 ms re-check is gone. Checked in a browser at
  360x640 to 430x932 with an extra 120 px row added: the HORN stays put.

**TILT slider**
- Build 57 (tester report: remote tilt didn't work the same between
  boards): the slider sent a fixed remote value (0.4 x slider), and Refloat
  turns that into an angle with each board's own Input Tilt settings
  (Tiltback Angle Limit, deadband, Invert). So it gave different angles per
  board, and none at all with a deadband of 0.4 or more. Now the app reads
  those settings and sends the value that gives the same tilt everywhere:
  4 deg at full slider (RF Glow's cap), same direction as before. If the
  board's Input Tilt angle limit or speed is 0, the app says so (it doesn't
  change the rider's settings). Tests added.

**Units**
- Build 58: Settings › PREFERENCES › UNITS: MPH · MI or KM/H · KM. Changes
  what's shown on the home screen (speedo, its dial labels, TOP SPEED, TRIP /
  LIFE, Wh/mi -> Wh/km), the lock-screen card and the live values list. Kept
  in mph / miles inside, so records and settings don't change. Speed dial max
  is set in the chosen unit. Still in mph for now: haptic / pushback "at
  speed" and the free-spin limiter settings.
- Build 59: the MAX SPEED limiter follows the unit too: its link, "Now",
  the LIMIT stepper (40-75 mph = 65-120 km/h, 1 km/h steps), the ERPM note
  and the board's confirmation. The limit read from the board isn't rounded
  to whole mph any more, so a km/h limit reads back exactly.

## 2026-11-28 (Sat)

**Refloat 1.2 and 1.3**
- Build 60: FloPilot works with boards on Refloat 1.2 (stock 1.2.3, RF Glow
  1.2.3) and Refloat 1.3 (stock 1.3.0 / 1.3.1, e.g. the Floatwheel Atom, and
  RF Glow 1.3). It reads the package version when it connects and uses the
  matching format; nothing to pick.
  - Live data: 1.3's realtime format (one 32-bit state word) and its new
    item names (speed, duty_cycle, adc_left, ...).
  - Refloat settings: a second settings layout for 1.3 (from upstream
    Refloat 1.3.1's settings.xml, vendored in vendor/refloat/1.3.1), picked
    by the board's signature. LED status-bar threshold uses 1.3's name.
  - MOVE: 1.3 has no RC move; it uses 1.3's remote command (speed-controlled
    move), only with the board not running.
  - TILT: on 1.3 through the same remote command (no Lisp, no UART remote
    switch), same 4 deg and direction. On both lines TILT now only sends
    while the board is engaged (1.3 would move an idle wheel with it).
  - WATCHDOG: 1.3 can swap left / right footpad ADCs; the app maps them
    back to ADC1 / ADC2, so the pad settings change on the right pad.
  - Tunes: 1.3 tunes are torque-based, 1.2 tunes current-based. Saved tunes
    remember their line and are only applied on the same line (the Float
    archive counts as 1.2); otherwise the app says to convert it in VESC
    Tool. Backups only restore on the same Refloat version.
  - PACKAGE: offers the RF Glow line that matches the board (1.3 boards:
    newest v1.3.x-rfN release, refloatglow13.vescpkg), so its Refloat
    settings and tune stay.
  - A newer Refloat than 1.3: "REFLOAT x.y NOT SUPPORTED YET", and the app
    sends it nothing.
  - Tests: 1.3 protocol, tilt, move, footpad swap, settings layout and
    release picking. Not bench-tested yet.

**HORN**
- Build 61: HORN under the swipe-up window again (user, Atom). Cause: on
  the iPhone the safe-area insets can reach the page after its first
  layout, without a window resize, so the Home Screen and HORN were laid
  out for a screen ~90 px taller and the HORN ended up under the swipe-up
  window (TILT right on top of it). The app now lays out again whenever the
  screen area changes size. Reproduced in a browser test (insets applied
  late) before the fix; fixed after; the earlier sizes / extra-row checks
  still pass.
- The Atom screenshot (build 59, before 1.3 support) also showed TOP SPEED
  50 mph / MAX DUTY 100 %, ADC 0 V and ROLL 0: Refloat 1.3's data read with
  the 1.2 format. Build 60 reads it right; hold TOP SPEED or MAX DUTY to
  clear the wrong peaks.

## 2026-11-30 (Mon)

**LEDS: no head / tail light colors on SLCM / Floatwheel LCM boards**
- The color / effect view for head and tail lights only shows for LEDs the
  controller drives itself (Refloat LED Mode Internal or Both), the same
  check as the package (rf190). Before, a board with LED Mode External (an
  SLCM or Floatwheel LCM runs the lights) still got it if Refloat's front /
  rear LED counts were above 0. Floatwheel head / tail lights are white /
  red only: those boards keep ON / OFF, riding and idle brightness and
  snooze breathing. Test added.

**LEDS: LIGHTS SNOOZING hint**
- The SLCM snoozes after 2 minutes idle and keeps playing its SNOOZE
  animation, so IDLE changes only show once it wakes (tester: "the app
  loses control after a few minutes"). The LEDS tab (SLCM view) now says
  "LIGHTS SNOOZING (idle 2+ min): press a footpad to see idle changes".

## 2026-12-05 (Sat)

**SLCM status bar caught up with the package (rf195-rf203)**
- The LEDS screens come from the package's simulator again: SLCM STATUS BAR
  ANIMATIONS with SIMPLE / ADVANCED (own COLOR 1 / COLOR 2 / SPEED per
  row), CUSTOM removed, IDLE = BATTERY LEVEL / SNOOZE = KNIGHT RIDER by
  default. FloPilot's own parts (units, MAX AIR, OVERLAP, light module
  view, HORN layout) kept.
- The app now sends the package's full light settings (46 bytes: per-row
  colors / speed for SLCM r41+, duty bar start); old "follow Refloat" /
  CUSTOM values are mapped as the package does.
- DUTY BAR FROM in LEDS > STATUS BAR (SLCM view): the SLCM's own setting,
  70 % until changed (needs package rf203 / 1.3.1-rf3). Tests added.

**Settings per board; P count follows VESC Tool (package rf204 / 1.3.1-rf4)**
- Tester: changing the pack on one board showed up on the next. Light
  module, horn / boot melody, battery gauge and peak values are now kept per
  board (by its Bluetooth id). A board new to the app doesn't get the last
  board's lights or horn tones pushed to it; peaks start at 0.
- Battery gauge: the pick (cell, P, size, style, auto sag) is read from and
  saved on the board (needs RF Glow rf204 / 1.3.1-rf4; older packages ignore
  the extra bytes and keep the phone's pick).
- The P count mirrors VESC Tool's Battery Capacity (motor settings,
  si_battery_ah ÷ cell Ah). Changing P, or a cell that changes the total,
  asks "Overwrite VESC Tool's value?"; OVERWRITE writes P × cell Ah (board
  stopped, read back to check), KEEP leaves it. Tests added (pick encoding,
  profiles).

**MAX AIR counted by the board (package rf205 / 1.3.1-rf5)**
- Tester (big-air trick rider): MAX AIR never counted. The phone's guess
  needed Refloat's wheelslip flag (only above 30 % duty, ~0.2 s) and a
  pressed footpad for the whole jump, so real airs never qualified.
- With RF Glow rf205 / 1.3.1-rf5 the controller counts jumps from its
  accelerometer (free fall, then a landing); the app asks every 0.5 s and
  records each new jump, including ones made while the phone was away
  (until the board is turned off). Stock Refloat / older RF Glow: asked 4
  times, then the old guess is used. Settings text updated; protocol test
  added. NOT ride-tested.

**POSI toggle on the home screen (package rf206 / 1.3.1-rf6)**
- POSI ON / OFF pill under the footpad view: Refloat's own "Treat Both
  Sensors as One (Posi)" (fault_is_dual_switch), works with stock Refloat
  too. Refloat's warning before it turns on; saved only with the board
  stopped. Stays on while the Ghosting Pad Emergency is active (and the
  settings sync now never writes the emergency's footpad settings back).

**MAX SPEED renamed SPEED CAP (package rf207 / 1.3.1-rf7)**
- The limit reads SPEED CAP everywhere (badge "⚠ CAP 45 MPH", in the
  rider's units); the ride's peak stays TOP SPEED. The cap badge had lost
  its text (empty pill when a cap was set): fixed.

**DMF pill on the home screen (package rf209 / 1.3.1-rf9)**
- DMF pill with a foot-lift icon next to POSI under the footpad (the
  sneaker lifts off the deck while DMF is on). Same setting, warning and
  board-stopped rule as CONTROL › DMF. POSI pill now reads just POSI (lit =
  on).

**Bigger speedo; swipe-up hint once (package rf210-rf211 / 1.3.1-rf10-rf11)**
- Speedo bigger, CURRENT / DUTY dials smaller, MAX AIR and the SPEED CAP
  note sit just above the dial with a small gap.
- "TAP OR SWIPE UP HERE" only shows on the first start ever.

**Battery gauge APPLY; DMF / POSI "Don't show me again" (package rf212 / 1.3.1-rf12)**
- BATTERY GAUGE edits stay on the screen until APPLY; a warning box lists
  VESC Tool values that don't match (capacity, the board's saved P); APPLY
  asks before overwriting VESC Tool's capacity; leaving asks "Discard
  changes?". The app sends the gauge to the board only on APPLY.
- DMF / POSI warnings get "Don't show me again" (reset in Settings ›
  PREFERENCES).

**MIXER sharps; LABELS (package rf213 / 1.3.1-rf13)**
- ♯ adds the six sharps as piano black keys between the MIXER tiles (sent
  as levels 12-17; older packages play them as G5). LABELS shows each
  tile's number and note.

**X7 rail shape (package rf214 / 1.3.1-rf14)**
- BOARD STYLE › Rails: X7 (raised middle over the hub, ramps to flat ends).

**X7 rail redrawn; two axle bolts on every rail (package rf216 / 1.3.1-rf16)**
- X7 now matches the real rail (steep bend at the nose side of the axle,
  gentle slope to the tail). Every rail shows two axle bolts.

## 2026-12-09 (Wed)

**CHOIR: one song across two boards (app only, no package change)**
- MIXER › ♫ CHOIR (new second row, with LIVE ON BOARD): board 1 is the
  connected board; ADD BOARD links a second board over Bluetooth (its own
  phone must be disconnected). Each board gets a part (THEME / DRIVE, SWAP
  PARTS); tap a board's row to make it chirp so you know which is which.
- First song: MARS, THE BRINGER OF WAR (Holst, The Planets, 1914, public
  domain), FloPilot's own two-part arrangement (38 s, 5/4 drive on G under
  the long theme, both boards hammer the rhythm at the end).
- The phone runs the song and sends each board RF Glow live tones (the same
  as the MIXER tiles), refreshed every 100 ms. Boards must be stopped (READY)
  and run RF Glow; a board that starts rolling stops the song. A lost link
  goes quiet by itself (the package stops a tone 0.3 s after the last one).
- PREVIEW ON PHONE plays both parts on the phone, no board needed.
- Bluetooth adds a little timing wobble between boards (tens of ms).
- Not tested with real boards yet.

## 2026-12-12 (Sat)

**Hands-free horn (needs Refloat Glow rf224)**
- CONTROL › HORN SETTINGS › HANDS-FREE HORN: ON / OFF, LOW / MED / HIGH,
  the practice strip (live tail dip from the board, three dots for the
  kicks it counted) and TEST (the board plays beep-beep x3). Three quick
  tail kicks while riding sound the horn; the board does the counting, so
  it works without the phone too.
- The setting rides along with the horn settings, only to boards that
  answer the new status command (older packages would reject the longer
  packet). Protocol test for the 132 reply.

**Board style per board; "Charge!" as the stock melody**
- BOARD STYLE (rails, tire, mirrored view) is now saved per board with the
  other per-board settings: each board shows its own rails when it
  connects. Profile test covers it.
- The app's preview of DEFAULT MELODY is now "Charge!", matching the
  package's stock boot melody since RF Glow rf223 (was Jingle Bells).

## 2026-12-16 (Wed)

**Caught up with RF Glow 1.2.3-rf262** (merged the package's screen, rf182 to rf262)
- Home Screen as in the package: full screen look, H/C heat gauges, the bulb
  by the gear (tap = head / tail, hold = LIGHT CONTROL with ALL / HEAD-TAIL /
  STATUS and a brightness slider), MAX AIR in the TOP SPEED row, shorter HORN,
  PITCH / roll views, EDIT LAYOUT (hold the pencil: drag, remove, ADD), HOME
  SCREEN EXTRAS, the neon bottom bar.
- MIXER: full screen button; the keys go into one row when the phone is
  turned sideways (replaces the HORIZONTAL button, as in the package rf230).
- Settings: UPDATES tab (with a board it opens the real light module
  update; RF Glow releases stay under PACKAGE). One WATCHDOG tab: the app's
  real one (the simulator's is hidden).
- MAX AIR: the box, its switch and AIR RECORDS are now the package's own
  (Settings › PREFERENCES); the app still counts the jumps (from the board's
  count on RF Glow rf205+, else from live data) and keeps them per board.
  With a board, the screen's own jump guess is off so nothing counts twice.
  RF Glow rf256+ answers MAX AIR (131) and hands-free horn (132); older
  packages ignored them.
- The swipe-up overlap switch is the package's (Settings › PREFERENCES › UI);
  the app's old setting carries over once.
- HORN is back inside the Home Screen column (the package's layout); the
  app still lays the screen out again when the iPhone's safe area arrives late.
- Kept: mph / km/h, the board hooks (tunes, lights, LEDs, sounds, CHOIR,
  speed cap, battery gauge, watchdog, POSI / DMF), the Floatwheel LCM view.
- Removed a doubled DMF block (in CONTROL twice).

**RIDE MODES (app first; the package gets them when there's room)**
- TUNES is now swipeable tiles that snap into place: CHILL, CRUISE, CARVE,
  SEND, TRAIL, then your own tune tiles, then MY TUNES (the old tune page with
  TUNE ARCHIVE and + NEW TILE). Each tile has a neon picture with your BOARD
  STYLE board; a dot bar shows where you are.
- Stopping on a tile rides it: it writes that mode's Refloat settings (Angle P,
  Rate P, ATR up / down, turn tilt, braking Angle / Rate P, torque tilt,
  constant tiltback, brake tilt, Quickstop / Reverse Stop / Simple Start /
  Push Start / Dirty Landings, Parking Brake). Board stopped only ("Stop the
  board first" otherwise); nothing else changes. A small stamp by the board
  name shows the tune you're on.
- Hold a tile for its settings: LED-bar sliders 0-30 with stock at 15
  (STANCE ANGLE -15 to +15, 0 = level), each step a fixed amount, the ends
  checked safe limits inside Refloat's ranges; a dashed cell marks the
  default; the stance view shows your board nose up / down; CHANGED FROM
  DEFAULT lists the real values; DEFAULT puts it back; a changed mode gets a
  purple MODDED stamp. SAVE on the tune you're on writes it to the board
  (stopped only). Your own tune tiles change only the settings you moved.
- Onboarding Tour: new RIDE MODES page (TUNES tab, spotlights the tiles);
  UPDATES page points to Settings › UPDATES for the light module and to
  PACKAGE for RF Glow releases. Other pages checked: unchanged.
- Tests: app test suite passes; screen checked in a desktop browser (demo
  board, and a stand-in board for the writes: right values, refused while
  riding). Not tested on a phone or a real board yet.

**JUMP LOG (needs Refloat Glow 1.2.3-rf263 / 1.3.1-rf36)**
- First step toward landing behavior: the board records every jump MAX AIR
  counts (4 s at 50 Hz: nose angle, the angle it aims for, wheel speed,
  motor current, g, footpads / wheelslip / airborne) and holds it; the app
  downloads it in the background (command 133) and keeps the last 30 jumps
  per board.
- Settings › JUMPS: each jump with air time, takeoff and landing angle,
  wheel speed change from takeoff to touchdown and the current spike at
  touchdown; tap for a chart (air shaded, touchdown line) and how far the
  nose moved after touchdown; SHARE CSV / SHARE ALL / DELETE / CLEAR.
- Read only: the app only sends the download requests. Older packages
  don't answer; the tab says which package is needed.
- Tests: reply parsing (also against bytes from the board's own code),
  landing numbers, CSV. Screen checked in a desktop browser. Not tested
  with a real board yet.

**Fix: DEMO values saved into a board (user report: TOP SPEED 50 mph, MAX DUTY 100 % on connect)**
- Settings per board (profile.js): after the board disconnected, the app
  still treated its profile as the current one. A DEMO ride (or simulator
  changes) in between was then saved into that board's profile when the
  same board reconnected in the same app session. Now the link going away
  closes the profile and reconnecting loads the board's own saved values.
  Wrong peaks already saved stay until reset: hold TOP SPEED or MAX DUTY.
- Test: a DEMO ride between two connections no longer reaches the board.

## 2026-12-17 (Thu)

**Roadmap phase 1: backups + health** (goal: everything VESC Tool does, made simple)
- Settings › SETUP › CONTROLLER (with a board): firmware version (and
  whether it's a test build), hardware, package, how the app reaches it
  (direct, or VESC Express → CAN id), controller ID. CHECK FAULTS asks the
  firmware for its fault log since power-on (the terminal's "faults", as
  VESC Tool's Terminal page) and lists each fault in plain words with the
  current, voltage, duty and temperature at that moment. Read only.
- BACKUP / RESTORE now also keeps the controller's app settings (IMU
  orientation / calibration, Bluetooth / CAN, UART), as raw bytes like VESC
  Tool's App Settings. Restore: same firmware layout only (signature check),
  board stopped, after the confirm; Refloat, then motor, then app settings.
- Tests: fault log parsing, firmware info (controller ID, test build).
  Not tested with a real board yet.

## 2026-12-19 (Sat)

**Tester access**
- The Android test APK on GitHub now ends 60 days after it was built: after
  that it shows "THIS TEST BUILD HAS ENDED" with a button to the newest build
  and doesn't start (checked only when the app opens, never mid-ride). A
  warning shows 7 days before. The release notes say the end date.
  iPhone (TestFlight) and Google Play builds have no end date.
- Google Play closed testing: the Android workflow builds a signed bundle
  once the private upload-key secrets exist and uploads it to closed testing
  once a Play service account is set. Setup steps: PLAY.md. The public dev
  key is never used for Play.
- Tests: end-date math. Checked in Chrome: an ended build shows the screen
  and the app doesn't start; 6 days before, the warning shows.

**GET EVERY FEATURE**
- After connecting, FloPilot compares the board's VESC firmware and package
  with what its features need, and if something is missing says so once
  (again only when the board, firmware or package changes): horn / melodies /
  MIXER sounds need firmware 6.05+; stock or unsupported Refloat lists what
  needs RF Glow; an older RF Glow lists the features it doesn't have yet (air
  time rf205, kick horn rf224, jump log rf263 / 1.3 rf36); a horn that's off
  for another reason (e.g. Lisp memory full) shows the horn's own message.
  UPDATE PACKAGE opens gear › PACKAGE; firmware updates still go through
  VESC Tool. Read only: nothing is sent to the board.
- Settings › SETUP › CONTROLLER: new Features row ("All available" or "N need
  an update ›", tap for the list).
- Tests: the compatibility rules (incl. an old-firmware board). Checked the
  prompt in Chrome.
- PACKAGE / GET EVERY FEATURE: boards not on RF Glow and not on Refloat 1.3
  (Float / Refloat 1.1, 1.2.x) are told RF Glow 1.2.3 is recommended (rides
  like Refloat 1.2; 1.3 changes the riding feel a lot). The 1.3 line is only
  offered to boards already on Refloat 1.3 (unchanged; now tested).
- PACKAGE: while there's no reviewed RF Glow release yet, LATEST RELEASE
  shows the newest test build of the board's line (dev-build: RF Glow
  1.2.3-rfN; dev-build-1.3 for boards on Refloat 1.3) marked TEST BUILD, with
  a note and an install warning to try it with the wheel off the ground
  first. Reviewed releases still come first once they exist.

## 2026-12-26 (Sat)

**WON'T TURN OFF?** (full check: RF Glow 1.2.3-rf264+; basic check on the 1.3 line)
- Settings › SETUP › WON'T TURN OFF? (under CONTROLLER): run it while the
  board refuses to power off with the button. For 8 s it watches the light
  module from the controller's side (package command 134: when it last
  asked for data, how regular its messages are, which firmware it names)
  plus the controller's own state, then says which part is the likely cause:
  light module stopped talking (frozen), board looks ridden (balancing,
  wheel turning, footpad pressed), or light module alive and controller idle
  = the button press isn't getting through (button, wire / plug, moisture,
  the light module's button input or firmware). With a saved "normal"
  (IT WORKS NOW: SAVE AS NORMAL) it also spots clock drift from the cold;
  long gaps show as hiccups. SHARE REPORT makes a text report.
- Read only: nothing is written to the board or the light module.
- Tests: parsing a reply made by the package's own C code, every verdict,
  drift / hiccup, report text.
- The 1.3 package has no code space left for the diag (build 276 B over),
  so it was taken back out of 1.3; there the check uses the light module
  update STATUS the package already sends ("a light module talked in the
  last 2 s") for a basic verdict: frozen / looks ridden / button isn't
  getting through, without the timing check.

## 2026-12-28 (Mon)

- Fix: naming a connected board "Growler" didn't stick (the dashboard kept
  the Bluetooth name). "Growler" is the simulator's default name, so the app
  took it for "no name set". BOARD NAME now saves the name for the connected
  board itself (by its id): any name sticks, including "Growler", each board
  keeps its own, and an empty name goes back to the Bluetooth name. The
  dialog opens with the name you see. Tests: test-names.

**Tunes: what the Tune Archive taught us** (2026-12-28)
- RIDE MODES: the middle of each slider (15, "STOCK") is now the board's own
  default tune: Refloat stock, Floatwheel XRV / GTV / PintV, Funwheel X7 or
  Floatwheel Atom (guessed from the controller's hardware name; tap "STOCK =
  ..." above the sliders to change it, kept per board). Wider ranges, taken
  from what the archive's tunes really use, each clamped to fixed limits
  inside Refloat's own: stiffness 10-35 (kp, 0.6 a step), aggressiveness
  0.2-1.4, uphill 0-2.2, downhill 0-2, carve -3-12, braking 0.3-1.6, torque
  tilt 0-0.3, stance -4.5-+4.5 deg, brake tilt 0-10 (its middle is 5: it has
  no negative side). Presets keep about the same real changes as before;
  saved modes are converted to the same real values.
- RIDE MODES: a stance other than level also sets nose angling speed to
  Refloat stock (5 deg/s) when the board has it at 0 (otherwise the stance
  never moves, as in the archive's Bowl Tune).
- TUNE ARCHIVE: START FROM STOCK (on by default: settings a tune leaves blank
  go back to Refloat stock first, so it rides as its author made it); the
  tune's motor calibration (ATR amps ratios) is kept from your board unless
  you choose it; safety settings (fault angles / delays, start-up, brake
  current) are listed old -> new and only applied if you choose; warnings
  for settings that can't work (stance or turn tilt with speed 0), very low
  stiffness and big boosters, with FIX IT for the dead speeds. CHECK MY
  CURRENT TUNE runs the same check on the board as it is.
- Refloat's default values come from its settings.xml (scripts/gen-defaults.mjs
  -> src/refloat-defaults.json, 1.2 and 1.3).
- Tests: test-tunecheck (archive tunes: motor / safety kept, clean apply,
  dead-speed and low-stiffness checks, stance fix; every Ride Modes range
  inside Refloat's limits and the archive's values reachable). Checked the
  Ride Modes sliders and the STOCK switch in Chrome. The archive dialog needs
  a board: not checked live.

**RIDE MODES: your own tunes, your own pictures** (2026-12-28, later)
- The built-in tiles (CHILL, CRUISE, CARVE, SEND, TRAIL) are gone for now.
  Every tune saved in MY TUNES gets its own tile automatically (no more
  + NEW TILE); MY TUNES stays the last tile, where tunes are saved and
  managed.
- No saved tunes (or a new board): one CUSTOM tile = the tune on the board
  right now. Hold it to adjust: SAVE changes only what you moved, straight
  on the board (stopped only). On a board without Refloat / Refloat Glow
  settings, CUSTOM says tuning needs Refloat.
- Hold a tile: new PICTURE card. Pick a drawn scene (equalizer, waves, road,
  carve, jump, hills) or UPLOAD PHOTO from the phone (made small, max 640 px
  JPEG, kept on the phone; NEW PHOTO to change it).
- Onboarding Tour: the RIDE MODES page now describes tune tiles, pictures
  and MY TUNES.
- Checked in Chrome: tiles from saved tunes, CUSTOM with none, picking a
  scene, a photo drawn on its tile. Not checked with a board.
- Tiles from the TUNE ARCHIVE: + TILE on a tune's APPLY screen adds it as a
  tile (named like FUNWHEEL X7 STOCK TUNE, GTV / PINTV / XRV STOCK TUNE,
  BOWL TUNE, FULL SEND; a matching scene picked as its picture). Riding it
  writes the tune like APPLY (start from stock, your motor calibration and
  safety settings kept) plus only the sliders you tweaked. Tweaks are kept
  per tile (TWEAKED badge, DEFAULT takes them off, REMOVE TILE). On every
  slider an orange line stays where the tune itself sits, with its name and
  value; a tune value past the slider's range is shown at the end and
  ridden as the tune's own value until you move that slider.
- Checked in Chrome: archive tiles added, the X7 tune's sliders and line,
  a tweak kept after SAVE. Riding an archive tile needs a board: not checked.
- No "BEFORE YOU START" disclaimer at start any more (the app is going
  stand-alone); the Onboarding Tour still opens on first start, and tapping
  the version line still shows the credits and notice. The RF Glow package
  and its web simulator keep the disclaimer.
- No "BEFORE YOU START" page at start any more (the app is going
  stand-alone). New Settings › ABOUT instead: a short thank-you to Lukáš
  Hrázký (Refloat), Mitch Lustig, Dado Mista and Nico Aleman (Float) and
  Benjamin Vedder (VESC), the optional DONATE TO REFLOAT link, and the
  license notice (GPL-3.0 or later, no warranty, not an official Refloat or
  VESC app, ride at your own risk) with a SOURCE CODE link. The RF Glow
  package and its web simulator keep their start page with the disclaimer
  and the Refloat credit.
- Home Screen: a small amber stamp under the board name when a START & STOP
  switch is changed from Refloat stock (reverse stop, simple start, push
  start or dirty landings on, or quickstop off): one name, or the first
  plus "+N"; tap it for the full list. Read from the board when connected,
  from the tile you're on in DEMO.
- EDIT TUNE: the eight color swatches are now a neon color wheel (any hue,
  plus a DEEP / BRIGHT slider) with a live preview of the tune button and
  its Home Screen stamp in the middle; the tune's buttons, tile and stamp
  follow it. RF Glow and its simulator keep the swatches.
- Checked in Chrome: the amber stamp (REVERSE STOP +1), dragging the wheel
  (color kept, preview and name follow).
- RIDE MODES sliders: the lit cells fade along the slider like an equalizer
  (cyan at the low end, green, yellow, orange, hot pink at the top; STANCE
  from level out to either end), and the marker glows in its cell's color.

## 2026-12-29 (Tue)

- TestFlight build 102 (color wheel, amber START & STOP stamp, slider fade)
  went through on the second try; build 101 was cancelled (GitHub had no Mac
  runner free; 102 has everything 101 had).
- Settings › SETUP › MOTOR SETUP (called MOTOR CHECK at first; Board Setup
  wizard, step 1, read only):
  reads the motor detection saved on the board (VESC motor settings) and
  compares resistance, inductance and flux linkage (and Ld-Lq for the
  Hypercore) with typical values for the rider's motor: Hypercore,
  Hypercore S-Series, Cannon Core V1 / V2 / V3, Superflux Mk1 / HS / HT,
  Superflux 5" HS / HT, Sidewinder, BabyCore. Green = normal, amber = a
  little off (usually fine), red = doesn't look right. Guesses the motor
  from the values (the rider can pick, saved per board), says when another
  motor fits better, and notes when values fit more than one motor. Also
  checks FOC mode, 30 poles, the hall sensor table and the motor current
  limit against what's usual. SHARE REPORT. Nothing is written to the
  board. Typical values: FloPilot's own table from community detection
  results (Float Hub, pev.dev), credited on the card.
- Checked in Chrome with a stand-in board: Hypercore values green, a 140 A
  current limit amber, wrong motor picked (Superflux HT) red with "fits a
  Hypercore better". Not tested on a real board.
- NEW BOARD setup: the first time FloPilot connects to a board it hasn't
  set up before, a short setup opens (after the Onboarding Tour if that's
  showing): NAME, RAILS (STRAIGHT / WTF / ATOM / X7), TIRE (TREADED /
  SLICK), then ALL SET. Rails and tire only change how the board looks on
  screen; the wheel size on the board isn't touched. The board's current
  tune is kept as the starting point. Motor and battery only come up when
  the board's motor settings are still VESC factory values (no motor
  detection; 3 cells / ~10 V cut-off), as a warning not to ride yet and
  where to set them up for now. SKIP is always there; nothing is written
  to the board. Boards FloPilot already knew (named or with saved settings)
  don't get it. Run it again from Settings › SETUP › NEW BOARD SETUP.
- Checked in Chrome with a stand-in brand-new board (factory values): all
  four pages, name / rails / tire saved for that board, the not-set-up
  warning, not shown again for the same board. Not tested on a real board.
- MOTOR CHECK renamed MOTOR SETUP (card title, report title and file name);
  the motor detection step will go in the same card.
- BOARD STYLE (rails, tire, FLIP view) moved out of the swipe-up window
  into Settings › BOARD STYLE (after DATA), the same way DATA moved. The
  swipe-up window now has TUNES, CONTROL, MIXER and LEDS. Same picks, still
  saved per board; the pills show what NEW BOARD set. Onboarding Tour: the
  SWIPE UP page lists the four tabs and says DATA and BOARD STYLE are in
  Settings; the BOARD STYLE page now says SETTINGS › BOARD STYLE and
  spotlights the gear (it opened the old tab before), and says "view"
  instead of "colors" (there are no colors on that page). The build stops
  if those tour changes don't apply. The RF Glow package keeps its BOARD
  STYLE tab.
- Checked in Chrome: swipe-up tabs, the Settings tab, picks saved, page put
  back after Settings closes, LEDS / MIXER pages still line up.
- Settings › PREFERENCES › SWIPE-UP TABS (under the UI card with HOME
  LAYOUT): DATA and BOARD STYLE can each go back into the swipe-up window
  (lit) or stay in Settings (off, the default). Applies at once, kept after
  a restart (app-wide). One shared module (suwtabs.js) now moves both tabs.
  Onboarding Tour: the SWIPE UP page adds that PREFERENCES › SWIPE-UP TABS
  puts them back.
- Checked in Chrome: DATA lit -> in the swipe-up window (graph draws) and
  gone from Settings; kept after a restart; DATA back to Settings and BOARD
  STYLE to the swipe-up window; other swipe-up pages still line up.

## 2026-12-30 (Wed, evening)

- MELODY PACK: 7 original presets from the supplied pack, in MY MELODIES
  under a new MELODY PACK heading below CLASSICS, in the pack's order:
  Kickflip Funk, Night Drive, Pixel Boost, Iron Fleet March, Sky Squadron,
  Cantina Shuffle, Droid Signal. Names, note IDs, rests and millisecond
  timing are exactly as supplied (src/melody-pack.mjs, the RFMELODY lines
  are the source). Tapping one works like the CLASSICS: it plays a preview
  and becomes the boot melody, saved once under MY MELODIES (no duplicates
  on relaunch). Existing presets, saved melodies and the selected boot
  melody are unchanged.
- "Low Rider Bounce" from the pack is not included: its opening follows the
  riff of War's "Low Rider" (1975), and presets must be public domain or
  original.
- Board playback notes (nothing changed in the package or firmware):
  RF Glow's boot melody upload already rounds entries under 40 ms up to
  40 ms (the package stops a melody at a shorter entry), so the 20 ms rests
  in Kickflip Funk (2), Night Drive (4) and Pixel Boost (5) play 20 ms longer
  each on the board; the app keeps the exact pack. Sharps (IDs 12-17, used
  by Night Drive, Iron Fleet March, Sky Squadron, Cantina Shuffle and Droid
  Signal) play on RF Glow (rf213+) and, since the change below, on stock
  Refloat too.
- Tests: test-melodypack (exact arrays, names, order, pair counts and
  totals against the supplied table; IDs 0-17 without 11; 20 ms steps;
  notes under 2 s; at most 64 entries; under 3 s; board upload encoding).
  The build stops if the pack isn't in the preset list. Chrome (no board):
  all 7 listed, each loads its exact notes, saved once after two taps and
  a restart, Ode to Joy unchanged, a rider's own melody and boot pick kept,
  previews play the exact pitches. Not tested on a board.
- Sharps on stock Refloat: the app's Lisp tone helper (sound.js, used on
  boards without RF Glow and for melody previews) now has all 17 levels:
  E4-G5, 11 = controller beep as a rest, 12-17 = F#4 G#4 A#4 C#5 D#5 F#5,
  the same table as RF Glow's haptic_feedback.c. Before, sharps played as
  rests there. The note table and melody player are sent again on every
  connect (the helper is installed once per controller boot, so a board
  with the older helper gets the sharps without a power cycle); that part
  only redefines those two and starts nothing, and the watchdog still
  starts only once. Unchanged: the 300-1000 Hz tone range (sharps are
  370-740 Hz), the 2.5 V melody volume cap, the 4 s length, the stop when
  the wheel turns, the keepalive watchdog. No package or firmware change.
- Tests (test-protocol): the 17-entry table and its range, sharps sent as
  12-17 with 11 and >17 as rests, and a board that already has the helper
  gets only the melody part (no reset, no second watchdog). Lisp checked
  for balanced brackets; not run on a controller (no hardware here).
- CHOIR, three boards and a song list: up to three boards (BOARD 2 and
  BOARD 3 each get their own Bluetooth link; ADD BOARD / REMOVE), one shared
  timeline on the phone (new src/choirplay.js), and ‹ › to pick the song
  (kept). Songs: MARS (as before) plus the ten original trios from the
  supplied pack (src/choir-pack.mjs, RFMELODY lines kept exactly, every
  pair incl. leading / trailing rests): The Galactic March, Rise of the
  Resistance, Twin Suns, Cantina Shuffle, Battle Above Endor, The Fallen
  Knight, Droid Conversation, Hyperspace, Victory of the Republic, Duel of
  Destiny. B1 = LEAD, B2 = HARMONY, B3 = LOW; ⇅ ROTATE PARTS moves them
  round the boards (a 2-part song leaves one board SITTING OUT). A part
  without a board stays silent and the window says which.
- Board checks before and during a song (any one stops it on every board):
  Refloat Glow, fresh data (last 1.5 s), stopped (not rolling), nobody on
  it (both footpad sensors off; new), link up. All boards with a part must
  pass before anything starts; every board gets a 0 first (wakes its link)
  and the song starts 0.4 s later on the shared timeline. STOP, a
  disconnect or a failed check sends 0 to every board (repeated). The
  package's own rules still apply on each board (live tones only while
  READY, 0.3 s quiet, 2 s cap), and its warnings come first as before.
- Nothing is cut or changed to fit. Twin Suns is phone preview only: its
  LOW part has two 2.88 s notes and boards stop a note at 2 s (firmware cap,
  not changed); the window says so and PLAY ON BOARDS stays off for it.
  Two notes of the same pitch in a row are sent as stop + note so the
  second starts again as its own note (one Bluetooth packet of silence,
  ~10-30 ms); without it the package would hold one long tone. Rise of the
  Resistance, The Fallen Knight, Hyperspace and Duel of Destiny have such
  pairs.
- Timing after a board play: start skew and, per board, the latest a note
  went out and the drift from the first to the last quarter of the song.
  These are phone-side figures (when each note was sent against the shared
  timeline); the radio delay to each board can't be measured (the package
  doesn't send back a time).
- PREVIEW ON PHONE plays all parts (3 voices), with a short dip at every
  note start so repeated notes are heard.
- Tests: test-choir (new): all 30 tracks equal the supplied lines and
  totals, pack order, part names; all ten trios played on simulated boards
  with a model of RF Glow's live tone (keepalive, 0.3 s quiet, 2 s cap,
  restart on a new pitch or after a stop): every sounding moment matches the
  score away from note edges, no keepalive hole near 0.3 s, ends silent,
  re-start before repeated notes, skew and drift within a tick; Twin Suns
  LOW shown to be cut on a board (why it's blocked); STOP mid-song;
  disconnect, rolling and stepped-on mid-song stop all boards with only
  stops after; a board unfit at the start gets no note. test-songs allows a
  note over 2 s only in a song the board check blocks. Chrome: the window,
  3 boards, 11 songs, Twin Suns preview-only, ROTATE, phone preview with 3
  voices, STOP, CLOSE, song kept. Not tested on boards.

## 2026-12-31 (Thu)

- RIDE MODES editor: CARVE is now TRUCKS (turn tilt as loosening /
  tightening the trucks): LOOSEN on the left (nose drops into a carve),
  TIGHTEN on the right (nose holds up). Same setting (Refloat Turn Tilt
  Strength), same 31 steps, same checked limits and stock at 15; the
  internal key stays 'carve', so every saved tune keeps its value. New
  truck icon (front view, wheels; apps/flopilot/assets/trucks-icon.svg)
  that follows the slider: amber with the hanger leaning when loosened,
  green at stock, cyan with a bigger bushing when tightened. Onboarding
  Tour checked: it doesn't name the CARVE slider; no change.
- RIDE MODES editor icons (designs picked today, apps/flopilot/assets):
  TRUCKS now shows a bold center truck with two faint copies swung
  equally both ways: wide when loosened (about 18 deg each way at 0),
  about 9 deg at stock, closing in as it tightens and nearly merged only
  at 30; amber / green / cyan as before (no bushing circle, no one-way
  lean). BRAKING (name kept) gets a performance disc rotor with the
  caliper over its top-right. TORQUE TILT gets a level board through the
  wheel with the rider's legs and toes, a cyan arrow over the nose (the
  lift) and a red one under it (the push back). Icons only: no setting,
  range or step changed. Onboarding Tour checked: it doesn't show these
  icons; no change.
- RIDE MODES editor PICTURE: one field now (small preview, the picture's
  name, CHANGE ›) instead of the whole grid. Tapping it opens a larger
  window with the pictures two to a row (EQUALIZER, WAVES, ROAD, CARVE,
  JUMP, HILLS, UPLOAD PHOTO / YOUR PHOTO + NEW PHOTO); picking one closes
  it and updates the field. CLOSE or a tap outside closes it without a
  change. Same saved picture per tile as before. Onboarding Tour checked:
  "hold a tile to pick its picture" still fits; no change.
- The swipe-up window overlaps the home screen by default now (Settings ›
  PREFERENCES › UI › "Swipe-up window overlaps the home screen" on): it
  opens to its normal height and slides over the home screen, which keeps
  its full size, instead of shrinking it. Turned on once for existing
  riders too; turning it off stays off. App only; the RF Glow package
  keeps its own default. (A build earlier today opened it over the whole
  screen; that was a misunderstanding and is undone.)
- Settings tidied: the gear opens a menu instead of a row of 11 pill
  tabs. Default: a grouped list (BOARD: SETUP, UPDATES, PACKAGE, LOCK
  SCREEN · RIDING: RIDE, WATCHDOG, JUMPS · APP: PREFERENCES, DATA, BOARD
  STYLE, ABOUT), each with an icon and a one-line description. LIST / GRID
  at the top switches to a two-column tile grid (kept). Tapping an item
  opens its page with a ‹ SETTINGS bar to go back. Pages work as before
  (the old tabs stay, hidden, and do the switching), and code that opens a
  page directly (watchdog warning, GET EVERY FEATURE › PACKAGE) lands on
  that page. DATA / BOARD STYLE moved to the swipe-up window (SWIPE-UP
  TABS) don't show in the menu. New src/settingsmenu.js. Onboarding Tour
  checked: its Settings pages name the gear and the page (RIDE, UPDATES,
  WATCHDOG...), which still fits; no change.
- Fixes from riding tests (user, 2026-12-31):
  - Horn "could not start ... Unknown command received: 133" on a board
    with an older RF Glow 1.3: the jump log checker asked every RF Glow
    board for command 133 (JUMP_LOG); an older package printed an error
    on the board's console, and the horn's start-up check read that line
    as its answer. Now the jump log is only asked for on packages that
    have it (1.2.3 rf263+, 1.3 rf36+), and the horn check ignores console
    lines that aren't REPL answers ("> ..." or "*** Error"). Test added.
  - PITCH side view too small with the board on its tail (41 % at 80 deg,
    from rf258's shrink to keep clear of the PITCH text): the drawing now
    moves up into the free space above and shrinks only as needed (78 %
    at 80 deg), still clear of the text. Also in the RF Glow simulator.
  - CHOIR: ADD BOARD needed several taps: the window rebuilt itself every
    second and a tap during a rebuild was lost; it now rebuilds only when
    something changed. The board list (SEARCH FOR BOARD) rebuilt and
    re-sorted on every signal update, with the same problem and rows
    moving under the finger: it now keeps its order (last used first,
    then as found) and only updates the signal in place. When adding a
    CHOIR board, the main board and the other CHOIR board aren't offered.

## 2027-01-01 (Fri)

### What's new
- New: windows open and close with a little animation.
- New: CHOIR songs FÜR ELISE and FLIGHT OF THE BUMBLEBEE.
- New: + ADD MIDI FILE in CHOIR: play your own songs across your boards.
- New: HEAT TEST in CHOIR records how warm tones make your board (SHARE RESULTS).
- New: CHOIR stops a song if a board gets warm (65 °C controller / 75 °C motor).
- New: MARS has short breaths, so it plays to the end.
- New: tune sliders read 0 at your board's default, +/− from there.
- New: APPLY WHEN STOPPED: a tune picked while riding goes on once you stop.
- New: Settings › PACKAGE lets you choose RF Glow 1.2.3 or 1.3, with what each one means.
- New (Android): Settings › ABOUT › APP UPDATE checks for a newer test build.
- New: WHAT'S NEW (this list) after each update, and in Settings › ABOUT.
- New: CHOIR LIGHTS: your SLCM status bar pulses with your board's part while a song plays.
- New: VOLUME knob in CHOIR (your boards' melody volume, changes mid-song too).
- Fixed: adding a CHOIR board no longer drops the first one (iPhone).
- Fixed: the MIDI picker works first time; parts that repeat each other are left out.
- Fixed: PACKAGE no longer offers to install the build you already have; the jump log records again.
- Fixed (Android): Back minimizes the app, and it reconnects after coming back.
- Fixed: SEARCH FOR BOARD lists boards already connected to your phone (the second CHOIR board was missing).
- Fixed (iPhone): coming back from another app no longer gets stuck on RECONNECTING.
- Fixed: a CHOIR board you switch to as the main board leaves the CHOIR, so your old main board can join.
- Fixed: CHOIR LIGHTS says for each board whether its status bar is ready, or what it still needs.
- Fixed: connecting a new board for the first time no longer gets stuck on STARTING.
- New: CHOIR tells you when a board's RF Glow is too old to sing, or too old for a song's sharp notes.
- Fixed: CHOIR LIGHTS also shows on a board that has dozed off.
- New: ● REC on the Home Screen records your ride on a map plus all the board's data, with a log of what happened; MY RIDES shows the map and lets you share it (CSV + GPX).
- Fixed (Android): SHARE RESULTS in HEAT TEST opens the share sheet.
- New: ☰ menu left of the board name: RIDE / BOARD / APP, each item goes straight to its page.
- New: MY RIDES page with totals, rides by month and a little drawing of each route; MY BOARDS lists your boards (tap to connect).

### Details

- Adding a CHOIR board dropped the main board on iPhone (user: the Growler
  was connected, then after adding the Atom, BOARD 1 said "Connect a board
  first" and only the Atom sang). Every board search called
  BleClient.initialize() again while the main board was connected; that
  call is only needed once per session. Bluetooth is now set up once
  (src/bleinit.js), shared by the connect button, reconnect and every
  search; a failed setup is tried again next time. Test: test-bleinit.
  Likely cause, not confirmed on an iPhone yet.
- Board search list: a board with the Bluetooth UART service now says
  VESC BOARD, not VESC EXPRESS. Plain BLE modules (e.g. Floatwheel
  controllers) use the same service, so "VESC Express" was misleading.
  The CONTROLLER card still says VESC Express only when the firmware
  reports one.
- CHOIR: two new 2-part songs, arranged here from the public-domain scores:
  FÜR ELISE (Beethoven, 1810: melody + folded left-hand arpeggios) and
  FLIGHT OF THE BUMBLEBEE (Rimsky-Korsakov, 1900: chromatic runs + string
  stabs). Both fit E4-G5 and stay inside RF Glow's 12 s tone budget.
- CHOIR: + ADD MIDI FILE. Riders can load their own .mid files (up to 20,
  kept on the phone, DELETE SONG removes one). The import keeps up to 3
  parts (drums skipped; a single piano track becomes top + bottom notes),
  makes chords single notes, moves parts by octaves into E4-G5, rounds to
  the 20 ms grid and re-strikes notes over 2 s; the window lists what it
  changed. Test: test-midi.
- CHOIR: songs that would run into RF Glow 1.2.3's tone rest (12 s of tones,
  0.5 s back per second of quiet) now say so. MARS does: both parts may go
  quiet about 20 s in on RF Glow boards.
- CHOIR: MARS now has short breaths (each note ends a little early; note
  starts and the 38 s length are unchanged), so both boards last the whole
  song inside RF Glow's tone budget. THEME now sounds ~44 % of the time
  (was 74 %), DRIVE ~50 %. MIDI imports get the same breaths automatically
  where a part would run out (songs.js fitBudget; the import notes say so).
- CHOIR heat watchdog: a board whose controller reads 65 °C or more, or
  motor 75 °C or more (first 60 / 70, raised the same day to be less strict), won't start a song, and a song stops on every board
  if one gets there while playing (well under VESC's own thermal limits).
  No temperature reading = the package's own limits only. Test: test-choir.
- CHOIR › HEAT TEST: plays tones on every ready Choir board for 5 min
  (new pitch every 1.5 s), then stays quiet 2 min while still recording.
  Every 250 ms per board: tone sent, controller and motor temperature,
  motor and battery current, battery voltage. SHARE RESULTS gives a CSV
  (summary + all data). The package's limits all stay on (its rests show
  as tone sent with no current); the test stops at once if a board rolls,
  gets stepped on, drops its link, reaches the Choir heat limits, or the
  window closes. Tones only, nothing is written to the board.
  Test: test-heattest.
- CHOIR + ADD MIDI FILE worked only on the 3rd try (user, iPhone). The
  file picker was a new input made on each tap and never put in the page
  (iOS can drop it before it reports the file), and its file-type list
  could grey out .mid files in iOS Files. Now one picker stays in the page,
  any file can be picked, and the file itself is checked ("not a MIDI
  file"). Also: the window's once-a-second status refresh no longer
  rebuilds the buttons while a finger is on the screen (a tap during a
  rebuild was lost); taps themselves still update the window at once.
  Fix based on how iOS behaves, not confirmed on an iPhone yet.
- CHOIR MIDI import: a file with a single melody line was split into "top"
  and "bottom" notes that were the same notes, so both boards sang the
  same tune (user wasn't sure the parts were split). Parts that play the
  same notes 80 % of the time or more (also a bass doubling the melody an
  octave away, which folds onto it) are now left out: the song gets fewer
  parts, the extra boards sit out, and the import notes say so. Songs
  added before this keep their parts: delete and add them again.
- TUNES sliders: numbers now read 0 at your board's default tune, +1 … +15
  above and −1 … −15 below (were 0–30 with the default at 15). The word
  STOCK under the middle is gone; the middle marker stays. The base line
  reads "0 = <board default>". Every tune already uses the same scale on a
  connected board (a softer tune sits below 0, a stiffer one above); the
  DEMO's sample tunes now do too (CHILL below, TRAIL above) instead of all
  sitting in the middle. Onboarding Tour (RIDE MODES page) updated to match.
- TUNES › APPLY WHEN STOPPED (off by default, in the tune editor): a tune
  you swipe to or save while riding waits ("will apply when you stop") and
  goes to the board once it's stopped, nobody is on the footpads and the
  wheel is still for 2 s. A short chirp through the motor says it's on (RF
  Glow). The newest request replaces an older one; CANCEL, switching it off
  or losing the board drops it. The write is the same stopped-only write
  as always, so nothing changes while riding.
- Settings › PACKAGE › CHOOSE PACKAGE: pick RF GLOW 1.2.3 (Refloat 1.2.3,
  RECOMMENDED) or RF GLOW 1.3 (Refloat 1.3.1) to install, on any board:
  e.g. RF Glow 1.2.3 on a board that came with Refloat 1.3. Each shows its
  pros and cons; WHICH ONE? explains both, how 1.3 rides (Refloat 1.3
  reworks the core control code and smooths all tilts, so it takes time
  to get used to), and what switching means. It defaults to the line the
  board is on. Installing onto the other line asks for a tick first: the
  ride changes, the board's Refloat settings start from the defaults
  (motor setup and battery stay), back up first; switching back and
  RESTORE brings the old settings back. Stock Refloat 1.3 boards are
  pointed to the choice too.
- Fix: PACKAGE offered INSTALL for the build the board already had (tester:
  board "RF Glow 1.2.3rf264", latest "1.2.3-rf264"). The package sends its
  version suffix without the dash ("rf264"), so the app read "1.2.3rf264"
  and it never matched the release. The app now puts the dash back when
  reading the board, and compares versions with or without it ("Already on
  your board" / REINSTALL). The same cause also stopped the app from
  finding the RF Glow build number on real boards: the JUMP LOG never
  polled and the "RF Glow is older than this app" check never ran; both
  work now. Tests now use the suffix exactly as the package sends it.
- Android (tester): after backing out of FloPilot or minimizing it, the
  reopened app sat on CONNECTING until it was force-closed. Likely cause:
  the closed app's Bluetooth connection stayed open on the phone, and the
  board takes one connection at a time. Now: (1) Back minimizes FloPilot
  instead of closing it (closes an open window first); (2) the first
  reconnect of each app start closes any connection left open before
  connecting, and a failed try closes its half-open connection; (3) back
  in the app with a link that sends nothing for 4 s, FloPilot drops it and
  reconnects. Adds the Capacitor App plugin (@capacitor/app). Not
  confirmed on a phone yet.
- Android test APK: Settings › ABOUT › APP UPDATE. Shows this build's
  number (1.0.N), CHECK FOR UPDATES asks GitHub for the newest test build,
  and when a newer one is out, DOWNLOAD opens FloPilot.apk in the browser
  (Android installs it over this one; settings stay). The app also checks
  by itself on start, at most every 12 h, and shows a toast when there's a
  newer build. Only in the GitHub test APK (the build passes FP_BUILD);
  Google Play and TestFlight builds update through their stores. Test:
  test-appupdate.
- Window animations (src/winanim.js): every full-screen window (Choir,
  install, tune archive, pickers, WHAT'S NEW...) pops in (dim fades in, box
  grows from 92 % with a tiny overshoot, 220 ms) and shrinks out (160 ms,
  taps pass through while it goes). Settings and the Onboarding Tour too.
  Off when the phone asks for reduced motion. Windows the app reuses by id
  are looked up so a closing one is never reused (winById).
- WHAT'S NEW: the build carries the newest day's "What's new" list from this
  file (scripts/changelog.mjs). Shown once on the first start after an update
  (not on a fresh install) and any time from Settings › ABOUT › SEE WHAT
  CHANGED. The Android APK's release notes include the list, and APP UPDATE
  shows it for a newer build. The build stops if the list is missing.
  Tests: test-appupdate.
- CHOIR › LIGHTS (on by default, button in the window): while a song plays
  on the boards, each singing board's SLCM status bar pulses in its part's
  color (LEAD green, HARMONY purple, LOW cyan), shifted by pitch, restarting
  on new notes (at most ~3 a second). App only: the board's own light
  settings packet (COMMAND_LCM_VP_SETTINGS) with just the idle status bar
  changed (PULSE OUT, the color, the idle row's own colors off). RF Glow
  saves light settings 2 s and the SLCM 3 s after the last change, only
  what differs: the show changes something at least every 1.2 s and puts
  the rider's settings back at the end, so nothing new is written (a link
  lost mid-song can save the last look once; the normal light sync puts the
  rider's back on the next connect). Only boards whose light settings the
  app knows: RF Glow + an SLCM, LEDS used (the main board, or a board that
  was the main one before). The LEDS sync waits for those boards meanwhile.
  Test: test-lightshow.
- SEARCH FOR BOARD: boards already connected to this phone don't advertise,
  so a scan couldn't see them (user: the second CHOIR board didn't show).
  They're now listed too ("ALREADY CONNECTED TO THIS PHONE"); adding one to
  CHOIR closes the old link and connects again if the first try fails.
- CHOIR › VOLUME knob (− / +, 1-10): each board's MELODY VOLUME (same
  setting as CONTROL › MY MELODIES, also the boot melody's). The main board:
  its setting (sent as usual); other CHOIR boards: from the settings the app
  kept when they were the main board (their horn settings sent with the new
  volume); boards the app never had as the main board keep their own volume
  (the window says so). Tones read the volume live. src/hornpkt.js now builds
  the horn settings packet for control.js and CHOIR.
- iPhone: back from another app, FloPilot sat on RECONNECTING. Likely cause:
  a reconnect that was running when iOS paused the app never finished, and
  every later try was refused as "busy". A connect now stops blocking after
  15 s, and coming back to the app drops a hanging one, closes the phone's
  side of the old link and connects fresh. Not confirmed on an iPhone yet.
- CHOIR: a CHOIR board that became the main board (user: Growler main +
  Atom in CHOIR, then disconnected and connected the Atom as the main board)
  stayed in the CHOIR too, so BOARD 2 was the Atom again and REMOVE would
  have closed the main board's link. Now it's taken out of the CHOIR without
  closing its link (toast: "... is the main board now").
- CHOIR LIGHTS (user: "didn't work"): the window now says per board why its
  status bar can't follow yet (needs RF Glow / no SLCM light module found /
  set your lights up in LEDS first / connect it as the main board once), or
  "ready". The lights only run during PLAY ON BOARDS.
- First connect to a new board (user video: VESC BLE UART, live, NEW BOARD
  opened, then STARTING for good). Likely cause: NEW BOARD reads the motor
  settings (a ~700-byte reply); when bytes of it were lost on the way, the
  packet decoder kept waiting for the rest and held every later packet (live
  data) behind it - for many seconds, again and again. The decoder now skips
  a packet that doesn't complete as soon as a whole valid packet follows it,
  or after 2.5 s. Also: when a board sends nothing at all after connecting,
  FloPilot switches to small confirmed writes at 3 s (remembered for that
  board if it helps), listens again at 7 s and reconnects at 12 s; the top
  pill says "NO ANSWER YET, RETRYING…" (after two tries: "NOT ANSWERING: IN
  USE BY ANOTHER APP?"). Test: test-decoder. Not confirmed on that board yet.
- CHOIR: a board whose RF Glow is too old now says so in its row instead
  of staying quiet: live tones came in 1.2.3-rf42 ("RF Glow too old to sing:
  update it in Settings › PACKAGE"), sharp notes (levels 12-17) in
  1.2.3-rf213 / 1.3.1-rf13 ("too old for this song's sharp notes", only for
  songs that use them). Stock Refloat / other packages already showed
  "Needs Refloat Glow to sing"; a plain (non-SLCM) light module only keeps
  that board out of LIGHTS, not out of the song.
- CHOIR LIGHTS: the dozing row gets the same pulse (a board left still for a
  while shows its dozing animation, not the idle one); restored at the end
  like the rest.
- RIDE RECORDER (src/riderec.js): ● REC button under the board name (board
  connected). Records 5 times a second: speed, duty, motor / battery current,
  voltage, pitch, roll, balance pitch, controller / motor temperature, ERPM,
  board state, footpads, plus the phone's GPS (lat, lon, altitude, GPS speed,
  accuracy; fixes worse than 50 m skipped). A test-ride log notes: engaged /
  disengaged (with speed), footpad changes while riding, duty >= 80 %, pitch
  past 12 deg while riding, controller >= 70 / motor >= 80 deg C, link lost /
  back. Rides are kept on the phone (IndexedDB, saved every 30 s while
  recording); MY RIDES: stats, MAP + LOG (route over OpenStreetMap tiles,
  colored slow cyan -> fast red, start / end dots, attribution), SHARE (CSV of
  every sample with a header and the log; optional GPX for map apps /
  Strava), DELETE. Keeps the screen on while recording where the phone
  allows. Read only: nothing is sent to the board. GPS while FloPilot is
  open (no background location yet). Adds @capacitor/geolocation, share and
  filesystem; iOS location text; Android location permission for all
  versions. Test: test-riderec.
- Sharing files (src/sharefile.js): cache file + the phone's share sheet in
  the apps (Android's web view has no share of its own, so HEAT TEST's SHARE
  RESULTS fell back to the clipboard there); share sheet or download in a
  browser.
- The test chain had lost test-appupdate; it's back.
- ☰ MENU (src/drawer.js, the user's pick of the first mockups): a ☰ button
  left of the board name slides a menu in from the left: RIDE (HOME, TUNES,
  MY RIDES, MIXER + CHOIR), BOARD (MY BOARDS, LIGHTS, SETUP + SAFETY, PACKAGE +
  UPDATES), APP (PREFERENCES, ABOUT + WHAT'S NEW). Items open the swipe-up
  window on that tab, or Settings on just that part (settingsmenu.js
  RF_SETTINGS_OPEN: only those items, or straight to the page when there's
  one), or the pages below. The gear still opens all of Settings.
- MY RIDES is now a page: RIDES / MILES / HOURS totals, START RECORDING,
  rides grouped by month with date, board, miles, top speed, events and a
  small route drawing; tap a ride for the map + log (SHARE, DELETE there).
- MY BOARDS: every board this phone knows (profiles, names, last board),
  connected one first, last recorded ride; tap to connect (RF_CONNECT_TO in
  app.js: disconnects the current board first, after a confirm).

## 2027-01-02 (Sat)

### What's new
- New: Settings moved into the ☰ menu (top left). ALL SETTINGS is at the bottom of the menu.
- New: MOTOR SETUP wizard (☰ › BOARD): controller, motor and battery presets, FOC motor detection, a direction test, then one reviewed write. Wheel off the ground!

### Details
- The gear button is hidden (kept in the page: the menu opens Settings through it).
  ☰ › APP › ALL SETTINGS opens the full Settings list (RF_SETTINGS_OPEN with no keys).
- Onboarding Tour checked: RIDE SETTINGS, BOARD STYLE, BEEPER, UPDATES and
  GHOSTING PROTECTION now say where they are in the ☰ menu; the tour spotlight
  that pointed at the gear now points at ☰. Build fails if a tour page still
  mentions the gear.
- Hints that said "gear › PACKAGE" now say "☰ › PACKAGE + UPDATES".
- MOTOR SETUP wizard (src/motorwiz.js; ☰ › BOARD › MOTOR SETUP and SETUP WIZARD on
  Settings › SETUP › MOTOR SETUP). Steps: START (wheel off the ground + nobody on it,
  backup first, UNDO of the last setup) › CONTROLLER (11 presets, guessed from the
  hardware name; each caps motor / absolute / battery amps and cells) › MOTOR (12
  motors from the motor check list, current, poles, tire) › BATTERY (Pint / XR stock
  or own pack: 10 cell types, S, P; battery amps, cut-offs 2.7 / 2.5 V per cell, Ah)
  › DETECT › DIRECTION › FINE-TUNE (optional, all off: half observer gain, field
  weakening off, hall / sensorless ERPM, temperature limits) › REVIEW (old › new,
  one write, read back). Demo mode without a board.
- Detection as VESC Tool does it: COMM_APP_DISABLE_OUTPUT (63) pauses the package's
  motor output for 180 s in RAM (comes back by itself, also on a disconnect), then
  COMM_DETECT_APPLY_ALL_FOC (58) with VESC Tool's hub motor values (150 W, 300 /
  2000 ERPM). Battery settings are written before it; the chosen motor currents
  right after it (the firmware's detection leaves them low). If the phone drops in
  between, the board is flagged and FloPilot says so on the next connect (FINISH IT
  NOW). Results graded with the motor check ranges; RUN AGAIN / UNDO.
- Direction test as VESC Tool's: duty ramped to 10 % over 1 s, held to 2 s every
  40 ms, then 0 A; invert is written right away. The firmware stops the motor by
  itself if the commands stop.
- Tests: test-motorwiz (174 checks: presets, clamps, packets, plan, error codes).
  Chrome: demo walk-through and a simulated board (packet order and writes checked).
  Hardware: NOT VERIFIED (needs a bench run, wheel off the ground).
