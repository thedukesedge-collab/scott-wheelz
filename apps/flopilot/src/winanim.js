// SPDX-License-Identifier: GPL-3.0-or-later
// Window open / close animations (user, 2027-01-01: "little minimize / maximize animations
// for each window ... a more polished feel"). One place for every window, no change to the
// windows themselves:
//  - a full-screen window added to the page (Choir, install, tune archive, pickers...) pops
//    in: the dim fades in, the box grows from 92 % with a tiny overshoot;
//  - when it's removed, the same element is put straight back for 160 ms, shrinks and fades
//    out, then goes (taps pass through it meanwhile). Code that reuses a window by its id
//    looks it up with winById(), which never hands back one that is closing;
//  - the Settings window (#modal) and the Onboarding Tour (#tour) are shown / hidden with a
//    class: opening pops the same way; closing fades a copy of it out over the real one,
//    which is already hidden.
// Off when the phone asks for reduced motion. Purely visual: nothing here talks to a board.

const OPEN_MS = 220, CLOSE_MS = 160;
const TOGGLED = ['modal', 'tour'];  // shown with class "on"
const css = `
@keyframes fpDimIn { from { opacity: 0 } to { opacity: 1 } }
@keyframes fpDimOut { from { opacity: 1 } to { opacity: 0 } }
@keyframes fpBoxIn { 0% { transform: scale(.92); opacity: 0 } 70% { transform: scale(1.015); opacity: 1 } 100% { transform: scale(1) } }
@keyframes fpBoxOut { from { transform: scale(1); opacity: 1 } to { transform: scale(.9); opacity: 0 } }
.fpWinIn { animation: fpDimIn ${OPEN_MS}ms ease-out both }
.fpWinIn > :first-child { animation: fpBoxIn ${OPEN_MS}ms cubic-bezier(.2,.9,.3,1.2) both }
.fpWinOut { animation: fpDimOut ${CLOSE_MS}ms ease-in both !important; pointer-events: none !important }
.fpWinOut > :first-child { animation: fpBoxOut ${CLOSE_MS}ms ease-in both }
@media (prefers-reduced-motion: reduce) { .fpWinIn, .fpWinIn > :first-child, .fpWinOut, .fpWinOut > :first-child { animation: none !important } }`;

const reduced = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const wins = new WeakSet();     // elements seen as full-screen windows
const closing = new WeakMap();  // element -> timer

// a full-screen window: fixed, covering (nearly) the whole screen, not the toast / tiny things
export function isWindow(el, vw = window.innerWidth, vh = window.innerHeight) {
  if (!el || el.nodeType !== 1 || el.id === 'toast' || el.dataset.fpGhost) return false;
  let cs; try { cs = getComputedStyle(el); } catch (e) { return false; }
  if (cs.position !== 'fixed' || cs.display === 'none') return false;
  const r = el.getBoundingClientRect();
  return r.width >= vw * 0.85 && r.height >= vh * 0.85;
}

function popIn(el) {
  if (reduced()) return;
  el.classList.remove('fpWinIn'); void el.offsetWidth;  // restart
  el.classList.add('fpWinIn');
  setTimeout(() => el.classList.remove('fpWinIn'), OPEN_MS + 40);
}

function closeRemoved(el, parent, next) {
  if (reduced() || !parent || !parent.isConnected) return;
  el.dataset.fpClosing = '1';
  closing.set(el, 0);
  try { parent.insertBefore(el, next && next.parentNode === parent ? next : null); } catch (e) { closing.delete(el); return; }
  el.classList.remove('fpWinIn');
  el.classList.add('fpWinOut');
  closing.set(el, setTimeout(() => finish(el), CLOSE_MS));
}
function finish(el) {
  wins.delete(el);  // its removal below is the end, not a new close
  clearTimeout(closing.get(el)); closing.delete(el);
  delete el.dataset.fpClosing;
  el.classList.remove('fpWinOut');
  el.remove();
}
// the window with this id, unless it is only still there to shrink away (then it goes now)
export function winById(id) {
  const e = document.getElementById(id);
  if (e && e.dataset.fpClosing) { finish(e); return document.getElementById(id); }
  return e;
}

// #modal / #tour hidden by class: fade a copy out above the (already hidden) real one
function ghostOut(el) {
  if (reduced() || !el.isConnected) return;
  const g = el.cloneNode(true);
  g.dataset.fpGhost = '1';
  g.classList.add('on', 'fpWinOut');
  g.querySelectorAll('canvas').forEach(c => { c.style.visibility = 'hidden'; });  // copies are blank
  el.after(g);  // after the real one: getElementById still finds the real one first
  setTimeout(() => g.remove(), CLOSE_MS);
}

export function initWinAnim() {
  if (!document.getElementById('fpWinCss')) {
    const st = document.createElement('style'); st.id = 'fpWinCss'; st.textContent = css; document.head.appendChild(st);
  }
  new MutationObserver(muts => {
    for (const m of muts) {
      m.addedNodes.forEach(n => {
        if (n.nodeType !== 1 || n.dataset.fpGhost) return;
        if (closing.has(n)) return;  // our own put-back
        if (isWindow(n)) { wins.add(n); popIn(n); }
      });
      m.removedNodes.forEach(n => {
        if (n.nodeType !== 1 || !wins.has(n) || closing.has(n) || n.dataset.fpClosing) return;
        closeRemoved(n, m.target, m.nextSibling);
      });
    }
  }).observe(document.body, { childList: true });
  for (const id of TOGGLED) {
    const el = document.getElementById(id);
    if (!el) continue;
    let was = el.classList.contains('on');
    new MutationObserver(() => {
      const on = el.classList.contains('on');
      if (on === was) return;
      was = on;
      if (on) popIn(el); else ghostOut(el);
    }).observe(el, { attributes: true, attributeFilter: ['class'] });
  }
}
