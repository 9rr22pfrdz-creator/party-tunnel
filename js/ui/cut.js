// Party Tunnel UI — the cut that starts things: the cube of the first screen, of a song, of the practice and of the end screens.
//
// A page says where its cube stands and which way it is cut with an element
//   <div class="slot" data-dir="R|D">  inside a  <… class="go">  (the thumb may start anywhere in there, also beside the cube)
// The cube itself is drawn by the renderer (js/render/menucube.js). Down only in the middle of the screen: near the bottom edge
// that is Apple's Reachability. Never from the left edge: that is "back".
// Everything here is in px of the player's screen (view.toBox), so it is the same when the screen lies turned on the glass.
import { h } from './dom.js';
import { say, sayAria } from '../i18n.js';

const TRAIL_MS = 260;
const smooth = (a, b, x) => { const v = Math.min(1, Math.max(0, (x - a) / (b - a))); return v * v * (3 - 2 * v); };

/** The place of a cube. dir: 'R' | 'D' */
export const createSlot = (dir) => sayAria(h('div', { class: 'slot', role: 'button', tabindex: '0', 'data-dir': dir }), dir === 'D' ? 'cutDown' : 'cutRight');

/**
 * @param {HTMLElement} root #ui
 * @param {{ view: () => object, slot: () => Element|null, onCut: (cut: { x, y, dx, dy }) => void }} o
 *   slot(): the cube that can be cut now, null when none can
 */
export function createCutter(root, { view, slot, onCut }) {
  const finger = h('div', { class: 'cut-finger', 'aria-hidden': 'true', 'data-glide': 'skip' }, [h('i')]);
  const tip = say(h('div', { class: 'cut-tip', 'aria-hidden': 'true', 'data-glide': 'skip' }), 'cut');
  root.append(finger, tip);

  const paths = new Map();                  // pointer → { pts: [{x, y, ms}], from, el, over, gone, quiet }
  const blades = [];
  let hint = -1, idle = 0, cutAt = -1e9;

  const at = (e) => view().toBox(e.clientX, e.clientY);
  /** Middle and half size of the cube's place, also while the page is moving. */
  function boxOf(el) {
    const r = el.getBoundingClientRect(), c = view().toBox(r.left + r.width / 2, r.top + r.height / 2);
    return { x: c.x, y: c.y, r: Math.min(el.offsetWidth, el.offsetHeight) / 2 };
  }
  const hintOff = () => { hint = -1; finger.style.opacity = tip.style.opacity = '0'; };

  function done(el, x, y, dx, dy) {
    cutAt = performance.now();
    hintOff(); idle = 0;
    onCut({ x, y, dx, dy, el });
  }

  root.addEventListener('pointerdown', (e) => {
    idle = 0;
    const el = slot(), go = el && e.target instanceof Element ? e.target.closest('.go') : null;
    if (!go || !go.contains(el) || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const p = at(e), quiet = !!e.target.closest('button');
    paths.set(e.pointerId, { pts: [{ ...p, ms: performance.now() }], from: p, el, quiet });
    if (!quiet) try { go.setPointerCapture(e.pointerId); } catch (_) { /* simulated */ }
  });
  window.addEventListener('pointermove', (e) => {
    const f = paths.get(e.pointerId);
    if (!f || f.gone) return;
    const p = at(e);
    f.pts.push({ ...p, ms: performance.now() });
    if (f.pts.length > 90) f.pts.shift();
    if (f.over || slot() !== f.el) return;
    const down = f.el.dataset.dir === 'D', c = boxOf(f.el);
    const along = (q) => (down ? q.y : q.x), across = (q) => (down ? q.x : q.y);
    if (along(p) < along(f.from)) f.from = p;                       // measured from the furthest point back that was reached
    const dx = p.x - f.from.x, dy = p.y - f.from.y, len = Math.hypot(dx, dy), run = down ? dy : dx;
    if (along(f.from) < along(c) + c.r * 0.2 && along(p) > along(c) + c.r * 0.1 && len > c.r * 0.85 && run / len > 0.62 && Math.abs(across(p) - across(c)) < c.r * 1.3) {
      f.over = true;
      done(f.el, p.x, p.y, dx / len, dy / len);
    }
  });
  const up = (e) => {
    const f = paths.get(e.pointerId);
    if (!f || f.gone) return;
    f.gone = true;
    if (!f.over && !f.quiet && e.type === 'pointerup' && slot() === f.el) { hint = 0; idle = 0; }   // only touched: show how it is done
  };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  // without a finger (VoiceOver, keyboard): the cube is a button
  root.addEventListener('click', (e) => { if (e.detail === 0 && e.target instanceof Element && e.target.closest('.slot') === slot() && slot()) press(); });
  root.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && e.target === slot()) { e.preventDefault(); e.stopPropagation(); press(); } });
  // the finger that has just cut may lift over a button of the page that comes next
  root.addEventListener('click', (e) => { if (e.detail > 0 && performance.now() - cutAt < 420) { e.stopPropagation(); e.preventDefault(); } }, true);

  function press() {
    const el = slot();
    if (!el) return;
    const c = boxOf(el), down = el.dataset.dir === 'D';
    done(el, c.x, c.y, down ? 0 : 1, down ? 1 : 0);
  }

  return {
    boxOf, press, hintOff,
    /** One frame. wait: seconds without a touch before the gesture is shown; label: with the word. */
    frame(dt, { wait, label }) {
      const el = slot();
      if (!el) { if (hint >= 0) hintOff(); idle = 0; return; }
      if (hint < 0 && (idle += dt) > wait) { hint = 0; idle = 0; }
      if (hint < 0) return;
      hint += dt / 1.2;
      if (hint > 2) { hintOff(); return; }
      const c = boxOf(el), down = el.dataset.dir === 'D', k = hint % 1, d = (smooth(0.12, 0.62, k) - 0.5) * c.r * 2.2;
      finger.style.transform = `translate(${c.x + (down ? 0 : d)}px, ${c.y + (down ? d : 0)}px) rotate(${down ? 90 : 0}deg)`;
      finger.style.opacity = (smooth(0, 0.12, k) * (1 - smooth(0.7, 0.9, k))).toFixed(3);
      if (label) {
        const half = tip.offsetWidth / 2, x = Math.max(half + 6, Math.min(view().w - half - 6, c.x));
        tip.style.transform = `translate(${x}px, ${c.y - c.r - 30}px) translateX(-50%)`;
        tip.style.opacity = Math.min(1, hint * 6, (2 - hint) * 6).toFixed(3);
      }
    },
    /** The trails of the fingers for the renderer, on its clock (seconds). */
    blades(clock) {
      const now = performance.now();
      blades.length = 0;
      for (const [id, f] of paths) {
        while (f.pts.length > 1 && now - f.pts[0].ms > TRAIL_MS) f.pts.shift();
        if (f.gone && now - f.pts[f.pts.length - 1].ms > TRAIL_MS) { paths.delete(id); continue; }
        for (const p of f.pts) p.t = clock - (now - p.ms) / 1000;
        blades.push({ id, side: 'L', active: !f.gone, points: f.pts });
      }
      return blades;
    },
  };
}
