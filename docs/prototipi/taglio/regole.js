// Trial — how far a cut reaches. The rules, the times and the points are the game's; what changes is where a block is when its moment comes,
// and where the thumb may pass to take it. Idea of the client (29 December 2026): the thumb cuts near, the blade arrives farther on, and a little
// lower when one aims down, a little higher when one aims up.
//
// ahead: metres down the corridor where the blocks are at the right moment (0: on the player, as in the game).
// reach: how much the swipe goes on by itself past the fingertip, in rows.
import { HIT, WORLD, noteZ } from '../../../js/config.js';
import { Session } from '../../../js/game/session.js';

export const FAR = {
  vicino: { ahead: 0, reach: 0 },
  medio: { ahead: 3.2, reach: 0.4 },
  lontano: { ahead: 7, reach: 0.7 },
};
const STEPS = 4, near = Session.prototype._hitTest;

export class TrialSession extends Session {
  constructor(map, opts) { super(map, opts); this.setFar(opts.far || 'vicino'); }
  setFar(id) { this.far = FAR[id]; WORLD.HIT_Z = -this.far.ahead; }

  /** The thumb may pass where it does today, over the block itself, or anywhere on the line between the two: it is the way the blade goes. */
  _way(note, seg, projector, r, lo, hi, first) {
    const s = this._slot(projector, note.lane, note.row), p = projector.project(note.lane, note.row, Math.min(0, noteZ(note.t - (seg.t0 + seg.t1) / 2, this.leadTime)));
    if (!(p.scale > 0)) return null; let best = null;
    for (let i = first; i <= STEPS; i++) {
      const u = i / STEPS, x = s.x + (p.x - s.x) * u, y = s.y + (p.y - s.y) * u, q = r * (1 + (Math.min(1, p.scale) - 1) * u), h = this._segCircle(seg, x, y, q);
      if (!h || h.tWin < lo || h.tWin > hi) continue; h.perp *= r / q; h.core = i === STEPS ? h.dist * r / q : r;
      if (!best || h.perp < best.perp) { best = h; best.cx = x; best.cy = y; }
    }
    return best;
  }
  /** What the page can show: the circles a thumb may pass through to take this block now, from the glass to the block. */
  zone(note, t, projector) {
    const r = projector.radius, s = projector.slot(note.lane, note.row), p = projector.project(note.lane, note.row, Math.min(0, noteZ(note.t - t, this.leadTime))), out = [], n = this.far.ahead ? 12 : 1;
    for (let i = 0; i <= n; i++) { const u = i / n; out.push({ x: s.x + (p.x - s.x) * u, y: s.y + (p.y - s.y) * u, r: this.far.ahead ? r * (1 + (Math.min(1, p.scale) - 1) * u) : r }); }
    return out;
  }
  _hitTest(note, seg, projector, r) {
    if (!this.far || !this.far.ahead) return near.call(this, note, seg, projector, r);
    const lo = note.t - this.windowEarly, hi = note.t + this.windowLate, s = this._slot(projector, note.lane, note.row), a = this._segCircle(seg, s.x, s.y, r);
    if (a && a.tWin >= lo && a.tWin <= hi) { a.cx = s.x; a.cy = s.y; return a; }
    if (seg.side !== note.hand) return null;                                             // far away the lanes are close together: a thumb only takes its own blocks
    const b = this._way(note, seg, projector, r, lo, hi, 1); if (b) { b.dist = b.core; return b; }
    if (seg.speed * this.rate < HIT.MIN_SWIPE_SPEED * 2) return null;
    const k = this.far.reach * projector.rowSpacingPx, c = this._way(note, { ...seg, x1: seg.x1 + seg.dirX * k, y1: seg.y1 + seg.dirY * k }, projector, r, lo, hi, 0);
    if (c) c.dist = r;                                                                   // the part that goes on by itself can only help: it never spoils a block
    return c;
  }
}
