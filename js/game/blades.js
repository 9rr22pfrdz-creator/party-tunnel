// Party Tunnel — blade tracker (pure logic, no DOM).
// Turns timestamped pointer samples into Blades (for trails) and swipe
// Segments (for hit detection). Used by js/input.js for real touches, by the
// autoplay bot for synthetic swipes and by the Node tests.
//
// Blade:   { id, side: 'L'|'R', active, points: [{ x, y, t }] }   (t = song seconds)
// Segment: { bladeId, side, x0, y0, t0, x1, y1, t1, dirX, dirY, speed }

import { HIT } from '../config.js';

const SMOOTH_S = HIT.DIR_SMOOTH_MS / 1000;
// When the previous sample is older than the smoothing span (the thumb was
// resting), the first displacement happened during the last frame or so, not
// over the whole rest: cap the time base so a flick from rest is not judged slow, nor too early.
const STALE_DT_CAP = 0.025;
const MIN_DT = 0.0005;          // samples are forced to be strictly increasing in time
const MAX_POINTS = 96;          // hard cap per blade (≈ 250 ms at 240+ Hz plus slack)

export class BladeTracker {
  /** @param {{ keepSeconds?: number }} [opts] keepSeconds = trail history kept per blade */
  constructor(opts = {}) {
    this.keep = opts.keepSeconds ?? 0.25;
    /** Song seconds per real second. Samples are stamped in song time, but thumbs and trails live in real time. */
    this.rate = 1;
    this._blades = new Map();     // id -> blade
    this._list = [];              // reused array for list()
    this._segs = [];
  }

  /** Begin a blade at (x, y) at song time t. */
  start(id, side, x, y, t) {
    const old = this._blades.get(id);
    if (old) this._blades.delete(id);
    const blade = { id, side: side === 'R' ? 'R' : 'L', active: true, points: [{ x, y, t }], endT: null };
    this._blades.set(id, blade);
    return blade;
  }

  /** Add a sample; emits one segment from the previous sample. Returns the segment or null. */
  move(id, x, y, t) {
    const b = this._blades.get(id);
    if (!b || !b.active) return null;
    const pts = b.points;
    const last = pts[pts.length - 1];
    if (x === last.x && y === last.y) return null; // no displacement: nothing to cut with
    if (!(t > last.t)) t = last.t + MIN_DT;
    pts.push({ x, y, t });
    if (pts.length > MAX_POINTS) pts.splice(0, pts.length - MAX_POINTS);

    // Direction + speed from the displacement over the last DIR_SMOOTH_MS.
    const n = pts.length;
    let k = n - 1;
    while (k > 0 && pts[k - 1].t >= t - SMOOTH_S * this.rate) k--;
    let dts;
    if (k === n - 1) {            // no other sample inside the span: use the previous one
      k = n - 2;
      dts = Math.min(t - pts[k].t, STALE_DT_CAP * this.rate);
    } else {
      dts = t - pts[k].t;
    }
    const ref = pts[k];
    let ddx = x - ref.x, ddy = y - ref.y;
    let dist = Math.hypot(ddx, ddy);
    if (dist < 0.5) {             // smoothed displacement ~0 (back-and-forth): fall back to this segment
      ddx = x - last.x; ddy = y - last.y; dist = Math.hypot(ddx, ddy);
    }
    const dirX = dist > 0 ? ddx / dist : 0;
    const dirY = dist > 0 ? ddy / dist : 0;
    const speed = dts > 0 ? dist / dts : 0;

    const seg = {
      bladeId: id, side: b.side,
      x0: last.x, y0: last.y, t0: Math.max(last.t, t - STALE_DT_CAP * this.rate),   // a thumb that rested left just now
      x1: x, y1: y, t1: t,
      dirX, dirY, speed,
    };
    this._segs.push(seg);
    return seg;
  }

  /** Put a blade somewhere else without a swipe: no segment, no trail (finger moving before the song goes on). */
  moveTo(id, x, y, t) {
    const b = this._blades.get(id);
    if (b && b.active) b.points = [{ x, y, t }];
  }
  /** The screen moved under a finger, not the finger over the screen: the blade goes along, and nothing is cut by it. */
  shift(id, dx, dy, side) {
    const b = this._blades.get(id);
    if (!b) return;
    b.side = side;
    for (const p of b.points) { p.x += dx; p.y += dy; }
  }
  /** The song clock (re)starts at t: resting blades begin there, whatever the clock said when they landed. */
  restamp(t) {
    for (const [id, b] of this._blades) {
      if (!b.active) this._blades.delete(id);
      else { const p = b.points[b.points.length - 1]; b.points = [{ x: p.x, y: p.y, t }]; }
    }
  }

  /** End a blade (finger lifted). It stays in list() until its trail fades. */
  end(id, t) {
    const b = this._blades.get(id);
    if (!b) return;
    b.active = false;
    b.endT = t ?? (b.points.length ? b.points[b.points.length - 1].t : 0);
  }

  has(id) { return this._blades.has(id); }
  isActive(id) { const b = this._blades.get(id); return !!(b && b.active); }

  /** End every blade (e.g. on pause). */
  endAll(t) { for (const b of this._blades.values()) if (b.active) this.end(b.id, t); }

  /** Forget the blades but these, and the segments nobody took yet. */
  keepOnly(ids) {
    for (const id of this._blades.keys()) if (!ids.has(id)) this._blades.delete(id);
    this._segs.length = 0;
  }

  /** Forget everything (new song). */
  clear() { this._blades.clear(); this._segs.length = 0; this._list.length = 0; }

  /** Segments produced since the previous drain (ownership passes to the caller). */
  drain() {
    if (this._segs.length === 0) return EMPTY;
    const out = this._segs;
    this._segs = [];
    return out;
  }

  /** Drop points older than `songTime - keepSeconds (real)`; remove dead blades. */
  prune(songTime) {
    const minT = songTime - this.keep * this.rate;
    for (const [id, b] of this._blades) {
      const pts = b.points;
      let cut = 0;
      // keep at least 2 samples on active blades so direction smoothing still works
      const keepMin = b.active ? 2 : 0;
      while (cut < pts.length - keepMin && pts[cut].t < minT) cut++;
      if (cut > 0) pts.splice(0, cut);
      if (!b.active && (pts.length === 0 || (b.endT != null && b.endT < minT))) this._blades.delete(id);
    }
  }

  /** Current blades (active + fading). The returned array is reused between calls. */
  list() {
    const l = this._list;
    l.length = 0;
    for (const b of this._blades.values()) l.push(b);
    return l;
  }
}

const EMPTY = Object.freeze([]);
