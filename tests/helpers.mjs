// Shared helpers for the Node tests: fake projector, swipe injection, full-song simulation.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { DIFFICULTY, DIFFICULTY_ORDER, HIT, LANES, ROWS, PLAY } from '../js/config.js';
import { Session } from '../js/game/session.js';
import { BladeTracker } from '../js/game/blades.js';
import { createAutoplay } from '../js/game/autoplay.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Perspective projector shaped like the SPEC layout (landscape: grid ≈ 55 % × 60 % of
 * the viewport, a little below the middle; portrait: ≈ 90 % width in the lower half).
 */
export function makeProjector(W = 844, H = 390) {
  const landscape = W >= H;
  const gridW = landscape ? W * 0.55 : W * 0.9;
  const gridH = landscape ? H * 0.6 : H * 0.32;
  const cx = W / 2, cy = landscape ? H * 0.56 : H * 0.7;
  const laneSpacingPx = gridW / LANES, rowSpacingPx = gridH / ROWS;
  const vp = { x: cx, y: H * 0.42 };
  const CAM = 5;                      // camera distance from the hit plane (m)
  const slot = (lane, row) => ({ x: cx + (lane - (LANES - 1) / 2) * laneSpacingPx, y: cy - (row - (ROWS - 1) / 2) * rowSpacingPx });
  return {
    W, H, laneSpacingPx, rowSpacingPx,
    radius: Math.max(HIT.MIN_RADIUS_PX, HIT.RADIUS_FACTOR * Math.min(laneSpacingPx, rowSpacingPx)),
    slot,
    project(lane, row, z) {
      const s = slot(lane, row);
      const d = Math.max(0.05, CAM - z);
      const scale = CAM / d;
      return { x: vp.x + (s.x - vp.x) * scale, y: vp.y + (s.y - vp.y) * scale, scale };
    },
  };
}

/** A tracker + session pair driven manually. */
export function rig(map, opts = {}) {
  const session = new Session(map, opts);
  const tracker = new BladeTracker();
  const projector = opts.projector || makeProjector();
  const events = [];
  return {
    session, tracker, projector, events,
    /** Advance to song time t: apply pending segments, collect events. */
    step(t) {
      const segs = tracker.drain();
      const ev = session.update(t, segs, projector);
      for (const e of ev) events.push(e);
      tracker.prune(t);
      return ev;
    },
    /**
     * Swipe from a to b (CSS px) between song times t0 and t1 with n samples, then update the
     * session at t1. Returns the events of that update.
     */
    swipe(id, side, a, b, t0, t1, n = 12) {
      tracker.start(id, side, a.x, a.y, t0);
      for (let i = 1; i <= n; i++) {
        const f = i / n;
        tracker.move(id, a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, t0 + (t1 - t0) * f);
      }
      tracker.end(id, t1);
      return this.step(t1);
    },
    count(type) { return events.filter((e) => e.type === type).length; },
  };
}

/** Swipe passing through point c along unit dir u, centered at time tc. */
export function through(c, u, half = 70, speed = 1400) {
  const dur = (2 * half) / speed;
  return { a: { x: c.x - u.x * half, y: c.y - u.y * half }, b: { x: c.x + u.x * half, y: c.y + u.y * half }, dur };
}

/** Play a whole map with the autoplay bot at a given frame rate. */
export function simulateBot(map, difficulty, { fps = 60, projector = makeProjector(), jitter = 0, layoutChanges = [], skip = null } = {}) {
  const session = new Session(map, { difficulty });
  const tracker = new BladeTracker();
  const inject = {
    start: (id, side, x, y, t) => tracker.start(id, side, x, y, t),
    move: (id, x, y, t) => tracker.move(id, x, y, t),
    end: (id, t) => tracker.end(id, t),
  };
  let proj = projector;
  const changes = layoutChanges.slice().sort((a, b) => a[0] - b[0]);   // [[songTime, projector], ...]
  // skip(swingIndex) → true: the player lets that whole swing (chain / stack / note) go by
  const played = !skip ? session : {
    notes: session.notes.filter((n) => !skip(n.swing)),
    windowEarly: session.windowEarly, windowLate: session.windowLate, leadTime: session.leadTime,
  };
  const bot = createAutoplay({ session: played, inject, getProjector: () => proj });
  const counts = { cut: 0, miss: 0, bad: 0 };
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  let t = -PLAY.LEAD_IN;
  const limit = session.endTime + 2;
  let frames = 0;
  while (!session.finished && !session.failed && t < limit) {
    while (changes.length && changes[0][0] <= t) proj = changes.shift()[1];
    bot.update(t);
    const ev = session.update(t, tracker.drain(), proj);
    for (const e of ev) if (e.type in counts) counts[e.type]++;
    tracker.prune(t);
    t += 1 / fps + (jitter ? (rnd() - 0.5) * jitter : 0);
    frames++;
  }
  return { session, counts, results: session.results(), frames };
}

export function loadJSON(rel) { return JSON.parse(readFileSync(join(ROOT, rel), 'utf8')); }

/**
 * Every chart the catalog promises: [{ song, diff, file, exists }], plus the files in maps/ that no
 * song uses (left over from an older release). songs.json is the reference, so a chart that has not
 * been produced yet shows up as missing instead of silently not being tested.
 */
export function listCharts() {
  const charts = [];
  for (const s of loadJSON('songs.json').songs) {
    for (const d of s.difficulties || []) charts.push({ song: s.id, diff: d.id, file: d.map, exists: existsSync(join(ROOT, d.map)) });
  }
  const dir = join(ROOT, 'maps');
  const used = new Set(charts.map((c) => c.file));
  const orphans = (existsSync(dir) ? readdirSync(dir) : []).filter((f) => /\.json$/.test(f)).map((f) => `maps/${f}`).filter((f) => !used.has(f));
  return { charts, orphans };
}

/** Difficulty a chart declares (the easiest when it is unknown). */
export function chartDifficulty(map) { return map.difficulty in DIFFICULTY ? map.difficulty : DIFFICULTY_ORDER[0]; }

/** Single-note map helper. */
export function oneNote(note, extra = {}) {
  return {
    version: 1, song: 'unit', difficulty: extra.difficulty || 'easy', leadTime: 2, duration: 10, musicEnd: 6,
    notes: (Array.isArray(note) ? note : [note]).map((n, i) => ({ id: i, chain: null, hand: n.lane < 2 ? 'L' : 'R', ...n })),
    ...extra,
  };
}
