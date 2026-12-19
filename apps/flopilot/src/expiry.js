// SPDX-License-Identifier: GPL-3.0-or-later
// FloPilot test builds that end: the Android test APK published on GitHub is
// built with an end date (window.FP_EXPIRES, "YYYY-MM-DD", set by the build
// from FP_EXPIRES). Only checked when the app starts: an open app is never
// cut off mid-ride. After the date the app shows a "get the newest build"
// screen and does not start (no Bluetooth, nothing sent to a board).
// Store builds (Google Play, TestFlight) have no end date.

const LINK = 'https://github.com/thedukesedge-collab/scott-wheelz/releases/download/flopilot-android/FloPilot.apk';
const DAY = 86400000;

// Days left (whole days, can be negative), or null for a build without an end date.
export function daysLeft(expires, now = Date.now()) {
  if (!expires || !/^\d{4}-\d{2}-\d{2}$/.test(expires)) return null;
  const end = Date.parse(expires + 'T23:59:59Z');
  return Number.isFinite(end) ? Math.ceil((end - now) / DAY) : null;
}

function card(html) {
  const d = document.createElement('div');
  d.id = 'fpExpired';
  d.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;' +
    'background:rgba(6,2,14,.96);font-family:inherit;color:#ead6ff;text-align:center;padding:24px';
  d.innerHTML = '<div style="max-width:320px;border:2px solid #b14cff;border-radius:14px;padding:22px;' +
    'box-shadow:0 0 24px #b14cff88;background:#120624">' + html + '</div>';
  document.body.appendChild(d);
  return d;
}

// true: the build has ended (screen shown, don't start the app)
export function checkExpiry(toast) {
  const left = daysLeft(window.FP_EXPIRES);
  if (left === null) return false;
  if (left <= 0) {
    card('<div style="font-size:22px;font-weight:800;margin-bottom:8px">' +
      '<span style="color:#b14cff">Flo</span><span style="color:#39ff7a">Pilot</span></div>' +
      '<div style="font-size:16px;font-weight:700;color:#39ff7a;margin-bottom:10px">THIS TEST BUILD HAS ENDED</div>' +
      '<p style="font-size:14px;line-height:1.45;margin:0 0 16px">Test builds stop after ' + window.FP_EXPIRES +
      '. Get the newest build to keep testing.</p>' +
      '<a href="' + LINK + '" style="display:inline-block;padding:10px 18px;border-radius:10px;background:#39ff7a;' +
      'color:#06020e;font-weight:800;text-decoration:none">GET THE NEWEST BUILD</a>');
    return true;
  }
  if (left <= 7 && toast) setTimeout(() => toast('Test build ends in ' + left + (left === 1 ? ' day' : ' days') + ': get the newest one'), 2500);
  return false;
}
