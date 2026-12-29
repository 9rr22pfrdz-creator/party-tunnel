// Trial — when a cut is perfect, and from when it counts. Asked by the client on 29 December 2026: the perfect point feels too close to the player.
// Measured on a recording of them playing (Paper Comet, Expert, 118 cuts): they cut about 0.04 s before the moment of the map, three times out of four early.
//
// perfect: how much farther than today the perfect point is, in seconds of the way of a block. The beat of the music falls on it (asked by the client the same day): the blocks
// come that much later, so each one is on the perfect point exactly on its beat. start: from when a cut counts. On the screen, where a cut starts to count and where it ends stay put.
// The rules, the points and the touch are the ones of the game (js/game/session.js).
import { Session } from '../../../js/game/session.js';
import { DIFFICULTY } from '../../../js/config.js';

export const PERFECT = { ora: 0, avanti: 0.04, molto: 0.075 };
export const START = { ora: null, prima: { easy: 0.30, normal: 0.28, hard: 0.25, expert: 0.21, expertplus: 0.17 } };
const EDGE = 0.75;               // of the way from the perfect point to the edge: beyond it the cut says EARLY or LATE in place of the points
const ROOM = 0.015;              // a block opens sooner only when the one the same thumb has to cut first is over: the tail of a late swipe must not reach it

export class TimedSession extends Session {
  constructor(map, opts) { super(map, opts); this.tune(opts.perfect || 'ora', opts.start || 'ora'); }
  tune(perfect, start) {
    const d = DIFFICULTY[this.diff.id], early = (START[start] || {})[d.id] || d.windowEarly, last = {}, p = Math.min(PERFECT[perfect], d.windowEarly * 0.45), by = p - (this.perfect || 0);
    this.windowEarly = early; this.perfect = p; for (const n of this.notes) n.t += by;       // n.t: when the block is where the perfect cut is in the game today
    for (const n of this.notes) {
      const before = last[n.hand]; if (!(n.chain && n.chain.index > 0)) last[n.hand] = n.t;
      n.early = Math.max(d.windowEarly, before === undefined ? early : Math.min(early, n.t - before - this.windowLate - ROOM));
    }
  }
  _hitTest(note, seg, projector, r) { const h = super._hitTest(note, seg, projector, r); return h && h.tWin >= note.t - note.early ? h : null; }
  /** In the time added before the one of the game only a cut the right way counts: a wrong one does nothing, the block goes on. */
  _judgeBad(n, seg, h, ...rest) { if (h.tWin >= n.t - DIFFICULTY[this.diff.id].windowEarly) super._judgeBad(n, seg, h, ...rest); }
  /** The points are counted from the perfect point, which is the beat: same start and end on the screen, only the top moves. */
  _judgeCut(n, seg, h, angleErr, dirX, dirY, r, push) {
    const E = this.windowEarly, L = this.windowLate, p = this.perfect; this.windowEarly = n.early - p; this.windowLate = L + p; const t = n.t; n.t = t - p;
    try { super._judgeCut(n, seg, h, angleErr, dirX, dirY, r, (e) => {
      if (e.type === 'cut') { const a = e.info.dt; e.info.real = a; e.info.label = a < -(n.early - p) * EDGE ? 'EARLY' : a > (L + p) * EDGE ? 'LATE' : null; }
      push(e);
    }); } finally { n.t = t; this.windowEarly = E; this.windowLate = L; }
  }
}
