// Party Tunnel UI — first-play hint: an animated thumb swipes through an arrow cube,
// which splits in two. Never blocks input: it listens on window (capture, passive) and
// lets the touch continue to the stage. Auto-dismisses after AUTO_MS.
import { h } from './dom.js';
import { THUMB_SVG } from './icons.js';

const AUTO_MS = 4200;
const MIN_SHOW_MS = 450;     // ignore touches right after it appears (finger still lifting)

const CHEVRON = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M9 14l11 12 11-12" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function cubeFace() {
  return h('div', { class: 'tut-face', html: CHEVRON });
}

export function createTutorial({ onDone }) {
  const el = h('div', { class: 'tutorial', 'aria-live': 'polite' }, [
    h('div', { class: 'tut-stage', 'aria-hidden': 'true' }, [
      h('div', { class: 'tut-trail' }),
      h('div', { class: 'tut-cube' }, [
        h('div', { class: 'tut-half tut-half--l' }, [cubeFace()]),
        h('div', { class: 'tut-half tut-half--r' }, [cubeFace()]),
      ]),
      h('div', { class: 'tut-thumb', html: THUMB_SVG }),
    ]),
    h('div', { class: 'tut-text' }, 'Taglia nel verso della freccia'),
  ]);

  let active = false, shownAt = 0, timer = 0;

  const onPointer = () => {
    if (!active || performance.now() - shownAt < MIN_SHOW_MS) return;
    dismiss(true);
  };

  function show() {
    if (active) return;
    active = true;
    shownAt = performance.now();
    el.classList.add('is-on');
    window.addEventListener('pointerdown', onPointer, { capture: true, passive: true });
    clearTimeout(timer);
    timer = setTimeout(() => dismiss(true), AUTO_MS);
  }

  /** notify=true → calls onDone (natural dismissal); false → silent cancel (screen change). */
  function dismiss(notify) {
    if (!active) return;
    active = false;
    clearTimeout(timer);
    window.removeEventListener('pointerdown', onPointer, { capture: true });
    el.classList.remove('is-on');
    if (notify && onDone) onDone();
  }

  return { el, show, dismiss, isActive: () => active };
}
