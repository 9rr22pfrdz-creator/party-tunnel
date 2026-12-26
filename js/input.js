// Party Tunnel — touch / mouse input on the stage.
//
//   const input = createInput(stageEl, { toSongTime: (perfMs) => audio.perfToSongTime(perfMs) });
//   input.setEnabled(true)            // only while a song is being played
//   input.arm()                       // just before (countdown): fingers put down now count from setEnabled(true)
//   each frame:  const segs = input.drain();  … session.update(songTime, segs, projector)
//                const blades = input.blades(songTime);   // for trails (reused array)
//   input.inject.start/move/end(id, side, x, y, t)       // synthetic blades (autoplay), song seconds
//
// Every pointer is a blade; its side ('L'/'R') is the half of the stage where it
// started. Coalesced events are used when available so fast flicks keep all
// their samples. Coordinates are CSS px from the top-left corner of the player's screen;
// times are converted from event.timeStamp to song seconds.

import { BladeTracker } from './game/blades.js';

export function createInput(stage, { toSongTime, view = null, keepSeconds = 0.25 } = {}) {
  const tracker = new BladeTracker({ keepSeconds });
  let enabled = false;
  let armed = false;                 // fingers are followed but draw and cut nothing yet
  let rect = { left: 0, top: 0, width: 1, height: 1 };
  const active = new Map();          // pointerId -> { id: blade id, gx, gy: where it is on the glass, x, y, rev: the same for the player }
  let seq = 0;
  let lastTime = 0;
  let lastEventT = -Infinity;
  let eventsSeen = 0;

  const refreshRect = () => {
    const r = stage.getBoundingClientRect();
    rect = { left: r.left, top: r.top, width: r.width || window.innerWidth || 1, height: r.height || window.innerHeight || 1 };
  };
  refreshRect();

  const timeOf = (e) => {
    let ts = e.timeStamp;
    const now = performance.now();
    // Some old engines use epoch-based timestamps; anything implausible → now.
    if (!Number.isFinite(ts) || ts > now + 50 || ts < now - 1000) ts = now;
    return toSongTime ? toSongTime(ts) : ts / 1000;
  };

  // view (js/view.js): the player's screen can be turned on the glass; positions are always the player's, upright
  const posOf = (e) => (view ? view.toBox(e.clientX - rect.left, e.clientY - rect.top) : { x: e.clientX - rect.left, y: e.clientY - rect.top });

  const sideOf = (x) => (x < (view ? view.w : rect.width) / 2 ? 'L' : 'R');

  /** While the screen turns, a thumb that rests on the glass moves over the picture: only what the thumb does is a swipe. */
  function follow(a) {
    if (!view || a.rev === view.rev) return;
    const p = view.toBox(a.gx, a.gy);
    tracker.shift(a.id, p.x - a.x, p.y - a.y, sideOf(p.x));
    a.x = p.x; a.y = p.y; a.rev = view.rev;
  }
  function place(a, e) {
    a.gx = e.clientX - rect.left; a.gy = e.clientY - rect.top;
    const p = posOf(e);
    a.x = p.x; a.y = p.y;
    return p;
  }

  function onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.cancelable) e.preventDefault();
    if (!enabled && !armed) return;
    eventsSeen++;
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* not capturable (synthetic) */ }
    const { x, y } = posOf(e);
    const side = sideOf(x);
    const id = `p${e.pointerId}_${++seq}`;
    // a pointer id that never got its pointerup (rare iOS glitch): close the old blade
    const old = active.get(e.pointerId);
    const t = timeOf(e);
    if (old) tracker.end(old.id, t);
    const a = { id, gx: 0, gy: 0, x, y, rev: view ? view.rev : 0 };
    place(a, e);
    active.set(e.pointerId, a);
    tracker.start(id, side, x, y, t);
    lastTime = t;
    lastEventT = t;
  }

  function onMove(e) {
    const a = active.get(e.pointerId);
    if (!a) return;
    if (e.cancelable) e.preventDefault();
    eventsSeen++;
    follow(a);
    if (armed || a.anew) { a.anew = false; const { x, y } = place(a, e); tracker.moveTo(a.id, x, y, timeOf(e)); return; }
    let list = null;
    if (typeof e.getCoalescedEvents === 'function') {
      try { list = e.getCoalescedEvents(); } catch (err) { list = null; }
    }
    if (!list || !list.length) list = [e];
    for (let i = 0; i < list.length; i++) {
      const ce = list[i];
      const { x, y } = place(a, ce);
      tracker.move(a.id, x, y, timeOf(ce));
    }
    lastEventT = lastTime = timeOf(e);
  }

  function onUp(e) {
    const a = active.get(e.pointerId);
    if (!a) return;
    if (e.cancelable && e.type !== 'lostpointercapture') e.preventDefault();
    if (e.type === 'pointerup' && !armed && !a.anew) {
      follow(a);
      const { x, y } = place(a, e);
      tracker.move(a.id, x, y, timeOf(e));   // the lift position can complete a flick
    }
    tracker.end(a.id, timeOf(e));
    active.delete(e.pointerId);
  }

  const prevent = (e) => { if (e.cancelable) e.preventDefault(); };
  const opts = { passive: false };
  stage.addEventListener('pointerdown', onDown, opts);
  stage.addEventListener('pointermove', onMove, opts);
  stage.addEventListener('pointerup', onUp, opts);
  stage.addEventListener('pointercancel', onUp, opts);
  stage.addEventListener('lostpointercapture', onUp, opts);
  // iOS: block scrolling, rubber-banding, magnifier, double-tap and pinch zoom on the stage.
  stage.addEventListener('touchstart', prevent, opts);
  stage.addEventListener('touchmove', prevent, opts);
  stage.addEventListener('touchend', prevent, opts);
  stage.addEventListener('gesturestart', prevent, opts);
  stage.addEventListener('gesturechange', prevent, opts);
  stage.addEventListener('dblclick', prevent, opts);
  stage.addEventListener('contextmenu', prevent, opts);
  stage.addEventListener('selectstart', prevent, opts);
  stage.style.touchAction = 'none';
  stage.style.webkitUserSelect = 'none';
  stage.style.userSelect = 'none';
  stage.style.webkitTouchCallout = 'none';

  window.addEventListener('resize', refreshRect);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', refreshRect);

  return {
    /** Accept new touches (false: existing blades are ended, new touches ignored). */
    setEnabled(on, t) {
      enabled = !!on;
      if (!enabled) this.endAll(t);
      else if (armed) tracker.restamp(toSongTime ? toSongTime(performance.now()) : performance.now() / 1000);
      armed = false;
    },
    /** Countdown: forget the old blades and follow new fingers, so one resting on the glass when
     *  setEnabled(true) comes can cut with its first move. */
    arm() { this.clear(); enabled = false; armed = true; },
    get enabled() { return enabled; },

    /** New swipe segments since the last call (array owned by the caller). */
    drain() { return tracker.drain(); },

    /** Blades for trails (active + fading), after dropping points older than keepSeconds. */
    blades(songTime) {
      if (Number.isFinite(songTime)) tracker.prune(songTime);
      return tracker.list();
    },

    /** Lift every blade (pause, song end). */
    endAll(t) {
      const tt = Number.isFinite(t) ? t : lastTime;
      tracker.endAll(tt);
      active.clear();
    },

    /** Forget all blades and pending segments (new song / restart / resume). */
    clear() { tracker.clear(); active.clear(); },

    /** The screen has a new shape: swipes and trails end here, thumbs on the glass go on from where they are. */
    reshape() {
      const mine = new Set();
      for (const a of active.values()) { mine.add(a.id); follow(a); a.anew = true; }
      tracker.keepOnly(mine);
    },

    /** Speed of the song (practice): song seconds per real second. Set it before the round starts. */
    setRate(r) { tracker.rate = r > 0 ? r : 1; },

    /** Re-read the stage rectangle (call after layout changes). */
    refresh: refreshRect,

    /** Number of pointer events handled (debug). */
    get eventCount() { return eventsSeen; },
    get lastEventTime() { return lastEventT; },

    /** Synthetic blades (autoplay / tests): coordinates in stage CSS px, times in song seconds. */
    inject: {
      start: (id, side, x, y, t) => tracker.start(id, side, x, y, t),
      move: (id, x, y, t) => tracker.move(id, x, y, t),
      end: (id, t) => tracker.end(id, t),
    },

    tracker,
  };
}
