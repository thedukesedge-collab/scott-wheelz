// SPDX-License-Identifier: GPL-3.0-or-later
// RF Glow horn / melody settings packet (COMMAND 122, ui.qml.in hornSettings.send) from a
// board's app settings (profile). One place for control.js (the main board) and CHOIR's
// VOLUME knob (the other CHOIR boards whose settings the app knows).
export function hornPacket(p, kick) {
  const adv = !!p.hAdv;
  const beepV = adv ? p.hBeep : (p.hsVol || 5) * 0.4;
  const beepHz = adv ? p.hBeepHz : Math.round((300 + ((p.hsPitch || 3) - 1) * 700 / 9) / 25) * 25;
  const buzzA = adv ? p.hBuzz : (p.hsStr || 0) * 1.5, buzzHz = adv ? p.hBuzzHz : 70;
  const flags = (p.hMelody ? 1 : 0) | (p.hBootCustom ? 2 : 0);
  const vol = Math.round(Math.max(1, Math.min(10, p.bootVol || 6)) * 0.25 * 10);
  const hb = [122, Math.round(beepV * 10) & 255, (beepHz >> 8) & 255, beepHz & 255, Math.round(buzzA * 10) & 255, (buzzHz >> 8) & 255, buzzHz & 255, flags, vol];
  // RF Glow rf224: hands-free horn byte, only for boards that answer 132
  // (older packages reject the longer settings packet)
  if (kick) hb.push((p.kickHorn ?? 2) & 7);
  return hb;
}
