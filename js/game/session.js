// Party Tunnel — game session: hit detection, scoring, combo, multiplier,
// energy, fail and results. PURE logic: no DOM, no Three.js (Node-testable).
//
// Usage:
//   const s = new Session(map, { difficulty: 'easy', noFail: false });
//   each frame: const events = s.update(songTime, segments, projector);
//               const notes = s.visibleNotes(songTime);
//   events: [{ type: 'cut'|'bad', note, info }, { type: 'miss', note, info: null },
//            { type: 'fail' }, { type: 'finish' }]
//   practice: new Session(map, { difficulty, noFail: true, rate: 0.7, from: 12.5, to: 27.5, hand: 'L' })
//   marathon: new Session(map, { difficulty, rules: MARATHON.RULES, after: the session of the song before })   (js/game/marathon.js)
//   info: { dirX, dirY, x, y, score, quality, cx, cy, dt, angleErr, bladeId, side, points }
//
// Rules: see SPEC.md "Gameplay rules" — all numbers come from js/config.js.
// Refinements on top of the SPEC (anti-frustration, documented in the report):
//   - a bad cut needs swipe speed >= HIT.MIN_SWIPE_SPEED (a resting/crawling thumb never costs);
//   - a segment that cut a note in this pass cannot also bad-cut another note;
//   - follow-through grace: a blade that cut a note in the last BAD_GRACE_S seconds cannot
//     bad-cut (the tail / recovery of a good swing never punishes the next note);
//   - ENERGY.BAD_CUT is scaled by difficulty.energyPenaltyScale like ENERGY.MISS;
//   - one swing = one mistake: a chain (2-3 notes) or a stack is a single gesture, so only its
//     first miss / bad cut pays in full (energy + one multiplier level). The other notes of the
//     same swing cost REPEAT_ERROR_COST of the energy and no further level; otherwise skipping one
//     chain would cost as much as three separate mistakes.

import { COLOR_SHIFT, DIFFICULTY, DIFFICULTY_ORDER, DIRS, DIR_KEYS, HIT, SCORING, ENERGY, PLAY, LANES, ROWS, noteZ } from '../config.js';

const RAD2DEG = 180 / Math.PI;
export const BAD_GRACE_S = 0.22;     // follow-through grace after a good cut (per blade)
export const REPEAT_ERROR_COST = 0.2;  // energy cost of the 2nd, 3rd… lost note of the same swing
const SWING_EPS_S = 0.015;           // same-thumb notes this close in time are one swing (stack)
const EDGE_S = 0.02;                 // a note this close before a bar line belongs to the bar
const SPAWN_PAD_S = 0.15;            // notes enter visibleNotes() this much before leadTime
const KEEP_JUDGED_S = 0.6;           // judged notes stay in visibleNotes() this long (fx)
const TIME_EXTRAP_S = 0.05;          // max extrapolation of the center-pass time outside a segment
const MAX_PROJ_SCALE = 4;            // projected-center test ignored when the note is (nearly) at the camera
const EMPTY = Object.freeze([]);

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Resolve a difficulty id or object to the config entry. */
export function resolveDifficulty(d) {
  if (d && typeof d === 'object') return d;
  return DIFFICULTY[d] || DIFFICULTY[DIFFICULTY_ORDER[0]];
}

/** Quality id for a cut score (0..100). */
export function qualityFor(score) {
  for (const q of SCORING.QUALITY) if (score >= q.min) return q.id;
  return SCORING.QUALITY[SCORING.QUALITY.length - 1].id;
}

/** Rank id for an accuracy percentage (0..100). */
export function rankFor(accuracyPct) {
  for (const r of SCORING.RANKS) if (accuracyPct >= r.min) return r.id;
  return SCORING.RANKS[SCORING.RANKS.length - 1].id;
}

/**
 * Cut score (0..100) = timing (60) + angle (25) + centering (15).
 * @param {number} dt         cut time - note time (s), negative = early
 * @param {number} angleErr   degrees between swipe and arrow (ignored when isAny)
 * @param {boolean} isAny     dot note: angle always full
 * @param {number} centerFrac distance of the swipe line from the note center / radius
 * @param {{windowEarly:number, windowLate:number}} diff
 */
export function cutScore(dt, angleErr, isAny, centerFrac, diff) {
  const S = SCORING;
  const a = Math.abs(dt);
  const edge = dt < 0 ? diff.windowEarly : diff.windowLate;
  let timing;
  if (a <= S.TIMING_FULL_WITHIN) timing = S.TIMING_MAX;
  else {
    const f = clamp((a - S.TIMING_FULL_WITHIN) / Math.max(1e-6, edge - S.TIMING_FULL_WITHIN), 0, 1);
    timing = S.TIMING_MAX - (S.TIMING_MAX - S.TIMING_MIN) * f;
  }
  let angle;
  if (isAny || angleErr <= S.ANGLE_FULL_WITHIN_DEG) angle = S.ANGLE_MAX;
  else {
    const f = clamp((angleErr - S.ANGLE_FULL_WITHIN_DEG) / (HIT.DIR_TOLERANCE_DEG - S.ANGLE_FULL_WITHIN_DEG), 0, 1);
    angle = S.ANGLE_MAX - (S.ANGLE_MAX - S.ANGLE_MIN) * f;
  }
  let center;
  if (centerFrac <= S.CENTER_FULL_WITHIN) center = S.CENTER_MAX;
  else {
    const f = clamp((centerFrac - S.CENTER_FULL_WITHIN) / (1 - S.CENTER_FULL_WITHIN), 0, 1);
    center = S.CENTER_MAX - (S.CENTER_MAX - S.CENTER_MIN) * f;
  }
  const score = clamp(Math.round(timing + angle + center), 0, S.MAX_CUT);
  return { score, timing, angle, center };
}

/** 'EARLY' / 'LATE' for a cut close to the edge of the window, else null. */
export function wordFor(dt, diff) {
  return dt < -diff.windowEarly * SCORING.WORD_FROM ? 'EARLY' : dt > diff.windowLate * SCORING.WORD_FROM ? 'LATE' : null;
}

/** Build runtime notes from map notes (validated, sorted by time). */
export function buildNotes(mapNotes) {
  const src = Array.isArray(mapNotes) ? mapNotes : [];
  const out = [];
  for (let i = 0; i < src.length; i++) {
    const m = src[i];
    if (!m || !Number.isFinite(+m.t)) continue;
    const lane = clamp(Math.round(+m.lane || 0), 0, LANES - 1);
    const row = clamp(Math.round(+m.row || 0), 0, ROWS - 1);
    const dir = DIR_KEYS.includes(m.dir) ? m.dir : 'ANY';
    const hand = m.hand === 'L' || m.hand === 'R' ? m.hand : (lane < LANES / 2 ? 'L' : 'R');
    let chain = null;
    if (m.chain && typeof m.chain === 'object') {
      chain = { id: m.chain.id, index: m.chain.index | 0, count: Math.max(1, m.chain.count | 0) };
    }
    out.push({
      id: Number.isFinite(m.id) ? m.id : i, t: +m.t, lane, row, hand, dir, chain,
      swing: 0, state: 'incoming', judgedAt: null, score: null, quality: null,
    });
  }
  out.sort((a, b) => a.t - b.t || a.id - b.id);
  assignSwings(out);
  return out;
}

/** note.swing = index of the gesture the note belongs to (a whole chain, or a same-thumb stack). */
function assignSwings(notes) {
  let next = 0;
  const chains = new Map();
  const lastSingle = { L: null, R: null };
  for (const n of notes) {
    if (n.chain) {
      const key = `${n.hand}:${n.chain.id}`;
      if (!chains.has(key)) chains.set(key, next++);
      n.swing = chains.get(key);
      continue;
    }
    const p = lastSingle[n.hand];
    n.swing = p && n.t - p.t <= SWING_EPS_S ? p.swing : next++;
    if (!p || p.swing !== n.swing) lastSingle[n.hand] = n;
  }
}

/** What a mistake costs and what a streak is worth, in a normal song. broken: levels of the multiplier lost with a mistake. */
const RULES = { energy: ENERGY, levels: SCORING.MULT_LEVELS, steps: SCORING.MULT_STEP, broken: 1 };
const TALLY = ['score', 'combo', 'maxCombo', 'multLevel', 'multProgressRaw', 'energy', 'hits', 'misses', 'badCuts', 'judged', 'sumCutScores', 'perfects'];

export class Session {
  /**
   * @param {object} map  map JSON (SPEC format)
   * @param {{ difficulty?: string|object, noFail?: boolean, rate?: number, from?: number|null, to?: number|null, hand?: 'L'|'R'|null, rules?: object, after?: Session }} [opts]
   *   rate: song seconds per real second. from / to (song seconds) and hand: only those notes are played, and the end is `to`.
   *   rules: other costs and other multipliers (see RULES). after: points, streak and energy go on from there.
   */
  constructor(map, opts = {}) {
    const diff = resolveDifficulty(opts.difficulty ?? map?.difficulty);
    this.diff = diff;
    this.difficulty = diff.id;
    this.leadTime = Number.isFinite(map?.leadTime) && map.leadTime > 0.3 ? map.leadTime : diff.leadTime;
    this.windowEarly = diff.windowEarly;
    this.windowLate = diff.windowLate;
    /** Seconds before the hit at which notes start changing color (FrameState.colorShift). */
    this.colorShift = diff.colorShift > 0 ? diff.colorShift : COLOR_SHIFT;
    this.noFail = !!opts.noFail;
    this.rules = { ...RULES, scale: diff.energyPenaltyScale, ...opts.rules };
    // Song time runs `rate` times real time. The windows stay in song time (slower = easier, on purpose); what is about
    // thumbs and glass (speed of a swipe, delay of a touch, follow-through) is real and is converted.
    this.rate = opts.rate > 0 ? +opts.rate : 1;
    this.from = Number.isFinite(opts.from) ? opts.from : null;
    this.to = Number.isFinite(opts.to) ? opts.to : null;
    this.hand = opts.hand === 'L' || opts.hand === 'R' ? opts.hand : null;

    this.notes = buildNotes(map?.notes);
    if (this.from !== null || this.to !== null || this.hand) {
      const a = (this.from ?? -Infinity) - EDGE_S, b = (this.to ?? Infinity) - EDGE_S;
      this.notes = this.notes.filter((n) => n.t >= a && n.t < b && (!this.hand || n.hand === this.hand));
    }
    this.total = this.notes.length;
    const last = this.notes.length ? this.notes[this.notes.length - 1].t : 0;
    const musicEnd = Number.isFinite(map?.musicEnd) ? map.musicEnd
      : Number.isFinite(map?.duration) ? map.duration : last;
    this.musicEnd = musicEnd;
    this.songLength = Math.max(this.notes.length ? last + this.windowLate : 0, musicEnd);
    this.endTime = this.songLength + PLAY.END_PAD;
    if (this.to !== null) this.songLength = this.endTime = this.to;     // a stretch: the next round is waiting

    // live state
    this.songTime = -Infinity;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.multLevel = 0;
    this.multProgressRaw = 0;
    this.energy = this.rules.energy.START;
    this.hits = 0;
    this.misses = 0;
    this.badCuts = 0;
    this.judged = 0;
    this.sumCutScores = 0;
    this.perfects = 0;
    this.failed = false;
    this.failTime = null;
    this.finished = false;
    if (opts.after) for (const k of TALLY) this[k] = opts.after[k];

    this._spawnIdx = 0;
    this._active = [];            // spawned notes (incoming + recently judged), time-ordered
    this._lostSwings = new Set(); // swings that already paid for a mistake
    this._bladeLastCut = new Map(); // bladeId -> song time of its last good cut
    this._slotCache = new Array(LANES * ROWS);
    this._slotCacheProj = null;
    this._slotCacheStamp = -1;
    this._updates = 0;
    this._hud = { score: 0, combo: 0, multiplier: 1, multProgress: 0, accuracy: 100, energy: this.energy, progress: 0 };
  }

  // ---- derived values ------------------------------------------------------
  get multiplier() { return this.rules.levels[this.multLevel]; }
  /** 0..1 progress toward the next multiplier level (1 at max level). */
  get multProgress() {
    const L = this.multLevel;
    if (L >= this.rules.steps.length) return 1;
    return clamp(this.multProgressRaw / this.rules.steps[L], 0, 1);
  }
  /** Running accuracy in percent (100 before the first judged note). */
  get accuracy() { return this.judged ? (this.sumCutScores / (SCORING.MAX_CUT * this.judged)) * 100 : 100; }
  /** Progress 0..1 through the song, or through the stretch. */
  progressAt(songTime) {
    const a = this.from ?? 0, len = this.songLength - a;
    return len > 0 ? clamp((songTime - a) / len, 0, 1) : 0;
  }

  setNoFail(v) { this.noFail = !!v; }

  // ---- per-frame update -----------------------------------------------------
  /**
   * Advance to songTime, apply swipe segments, judge misses.
   * @returns {Array} events (shared frozen empty array when nothing happened)
   */
  update(songTime, segments, projector) {
    if (this.finished || this.failed) return EMPTY;
    if (songTime > this.songTime) this.songTime = songTime;
    this._updates++;
    let events = null;
    const push = (ev) => { (events || (events = [])).push(ev); };

    this._spawn(this.songTime);

    if (segments && segments.length && projector && projector.radius > 0) {
      for (let i = 0; i < segments.length && !this.failed; i++) this._applySegment(segments[i], projector, push);
    }

    // Misses: still incoming after the late edge of the window, and no touch made inside it can still be on its way.
    if (!this.failed) {
      const act = this._active;
      for (let i = 0; i < act.length; i++) {
        const n = act[i];
        if (n.state !== 'incoming') continue;
        if (n.t - this.windowEarly > this.songTime) break; // time-ordered: nothing later can be missed
        if (this.songTime > n.t + this.windowLate + HIT.TOUCH_DELAY_S * this.rate) {
          this._judgeMiss(n, n.t + this.windowLate);
          push({ type: 'miss', note: n, info: null });
          if (this.failed) break;
        }
      }
    }
    if (this.failed) {
      push({ type: 'fail' });
      return events;
    }

    this._prune(this.songTime);

    if (!this.finished && this.songTime >= this.endTime && this._allJudged()) {
      this.finished = true;
      push({ type: 'finish' });
    }
    return events || EMPTY;
  }

  /** Incoming notes within leadTime (+pad) and recently judged notes. Reused array: read-only. */
  visibleNotes(songTime) {
    if (Number.isFinite(songTime)) this._spawn(Math.max(songTime, this.songTime));
    return this._active;
  }

  /** HUD values (reused object). */
  hud(songTime = this.songTime) {
    const h = this._hud;
    h.score = this.score;
    h.combo = this.combo;
    h.multiplier = this.multiplier;
    h.multProgress = this.multProgress;
    h.accuracy = Math.round(this.accuracy * 10) / 10;
    h.energy = this.energy;
    h.progress = this.progressAt(songTime);
    return h;
  }

  /** Final results (also valid mid-song: unjudged notes count as 0 in accuracy). */
  results() {
    const denom = Math.max(1, this.total);
    const acc = this.total ? (this.sumCutScores / (SCORING.MAX_CUT * denom)) * 100 : 100;
    return {
      score: this.score,
      accuracy: Math.round(acc * 100) / 100,
      rank: rankFor(acc),
      maxCombo: this.maxCombo,
      hits: this.hits,
      misses: this.misses,
      badCuts: this.badCuts,
      total: this.total,
      judged: this.judged,
      perfects: this.perfects,
      fullCombo: !this.failed && this.total > 0 && this.hits === this.total,
      failed: this.failed,
    };
  }

  /**
   * How many notes of each bar were missed or badly cut.
   * @param {{ edges: number[], n: number }} bars  from barsOf() in js/game/practice.js
   * @returns {(number|null)[]} null = a bar that was not played (outside the stretch, or after a fail)
   */
  errorsByBar({ edges, n }) {
    const out = new Array(n).fill(null);
    for (let i = 0; i < n; i++) {
      if (edges[i + 1] > (this.from ?? 0) + EDGE_S && edges[i] < (this.to ?? Infinity) - EDGE_S && edges[i] < this.songTime) out[i] = 0;
    }
    let i = 0;
    for (const x of this.notes) {
      while (i < n - 1 && x.t >= edges[i + 1] - EDGE_S) i++;
      if (x.state === 'missed' || x.state === 'bad') out[i] = (out[i] || 0) + 1;
    }
    return out;
  }

  // ---- internals -----------------------------------------------------------
  _allJudged() {
    return this._spawnIdx >= this.notes.length && !this._active.some((n) => n.state === 'incoming');
  }

  _spawn(songTime) {
    const horizon = songTime + this.leadTime + SPAWN_PAD_S;
    const notes = this.notes;
    while (this._spawnIdx < notes.length && notes[this._spawnIdx].t <= horizon) {
      this._active.push(notes[this._spawnIdx++]);
    }
  }

  _prune(songTime) {
    const act = this._active;
    let w = 0;
    for (let i = 0; i < act.length; i++) {
      const n = act[i];
      if (n.state !== 'incoming' && songTime - n.judgedAt > KEEP_JUDGED_S) continue;
      act[w++] = n;
    }
    act.length = w;
  }

  _slot(projector, lane, row) {
    if (this._slotCacheProj !== projector || this._slotCacheStamp !== this._updates) {
      this._slotCache.fill(null);
      this._slotCacheProj = projector;
      this._slotCacheStamp = this._updates;
    }
    const k = row * LANES + lane;
    let s = this._slotCache[k];
    if (!s) {
      const p = projector.slot(lane, row);
      s = this._slotCache[k] = p ? { x: p.x, y: p.y } : { x: NaN, y: NaN };
    }
    return s;
  }

  /**
   * Segment vs circle. Returns null when the segment stays outside the circle;
   * otherwise { tWin, tScore, dist, perp, fx, fy }:
   *   tWin   time at the closest point, interpolated between t0 and t1 (window check, SPEC)
   *   tScore time the swipe line passes the center (scoring; slightly extrapolated)
   *   dist   closest distance segment→center; perp distance swipe line→center
   *   fx,fy  foot of the perpendicular from the center on the swipe line (cut point)
   */
  _segCircle(seg, cx, cy, r) {
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
    const dx = seg.x1 - seg.x0, dy = seg.y1 - seg.y0;
    const len2 = dx * dx + dy * dy;
    const ex = cx - seg.x0, ey = cy - seg.y0;
    const u = len2 > 0 ? (ex * dx + ey * dy) / len2 : 0;
    const uc = clamp(u, 0, 1);
    const px = seg.x0 + uc * dx, py = seg.y0 + uc * dy;
    const dist = Math.hypot(cx - px, cy - py);
    if (dist > r) return null;
    const segDt = seg.t1 - seg.t0;
    const tWin = seg.t0 + uc * segDt;
    let tScore = seg.t0 + u * segDt;
    tScore = clamp(tScore, Math.max(seg.t0 - TIME_EXTRAP_S, tWin - r / Math.max(1, seg.speed)),
      Math.min(seg.t1 + TIME_EXTRAP_S, tWin + r / Math.max(1, seg.speed)));
    // swipe line = through the closest point along the smoothed blade direction
    let lx = seg.dirX, ly = seg.dirY;
    if (!(lx * lx + ly * ly > 0.25)) {
      const l = Math.sqrt(len2) || 1;
      lx = dx / l; ly = dy / l;
    }
    const qx = cx - px, qy = cy - py;
    const along = qx * lx + qy * ly;
    const perp = Math.min(dist, Math.abs(qx * -ly + qy * lx));
    const fx = px + along * lx, fy = py + along * ly;
    return { tWin, tScore, dist, perp, fx, fy };
  }

  /**
   * A cut counts on the circle of the note's place on the glass, or on the one around the note as it is drawn now: on its
   * beat the note is still a little farther than the glass (WORLD.HIT_Z). The points take the kinder of the two centers,
   * so that aiming at the block one sees is never worth less.
   */
  _hitTest(note, seg, projector, r) {
    const s = this._slot(projector, note.lane, note.row);
    const lo = note.t - this.windowEarly, hi = note.t + this.windowLate;
    let p = null;
    if (typeof projector.project === 'function') {
      try { p = projector.project(note.lane, note.row, noteZ(note.t - (seg.t0 + seg.t1) * 0.5, this.leadTime)); } catch (e) { p = null; }
      if (!(p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.scale > 0 && p.scale <= MAX_PROJ_SCALE &&
          (Math.abs(p.x - s.x) > 0.5 || Math.abs(p.y - s.y) > 0.5))) p = null;
    }
    let c = s, other = p, h = this._segCircle(seg, s.x, s.y, r);
    if (!(h && h.tWin >= lo && h.tWin <= hi)) {
      if (!p) return null;
      c = p; other = s; h = this._segCircle(seg, p.x, p.y, r);
      if (!(h && h.tWin >= lo && h.tWin <= hi)) return null;
    }
    h.cx = c.x; h.cy = c.y;
    const o = other ? this._segCircle(seg, other.x, other.y, 2 * r) : null;
    if (o) {
      h.perp = Math.min(h.perp, o.perp);
      if (Math.abs(o.tScore - note.t) < Math.abs(h.tScore - note.t)) h.tScore = o.tScore;
    }
    return h;
  }

  _applySegment(seg, projector, push) {
    if (!seg) return;
    const r = projector.radius;
    let dirX = seg.dirX, dirY = seg.dirY;
    let dl = Math.hypot(dirX, dirY);
    if (!(dl > 0)) {
      dirX = seg.x1 - seg.x0; dirY = seg.y1 - seg.y0; dl = Math.hypot(dirX, dirY);
      if (!(dl > 0)) return;
    }
    dirX /= dl; dirY /= dl;
    const fast = seg.speed * this.rate >= HIT.MIN_SWIPE_SPEED;      // stamped in song time
    const tA = Math.min(seg.t0, seg.t1) - TIME_EXTRAP_S, tB = Math.max(seg.t0, seg.t1) + TIME_EXTRAP_S;

    let cuts = null, bads = null;
    const act = this._active;
    for (let i = 0; i < act.length; i++) {
      const n = act[i];
      if (n.state !== 'incoming') continue;
      if (n.t - this.windowEarly > tB) break;         // time-ordered
      if (n.t + this.windowLate < tA) continue;
      const h = this._hitTest(n, seg, projector, r);
      if (!h) continue;
      const v = DIRS[n.dir];
      const angleErr = v ? Math.acos(clamp(dirX * v.x + dirY * v.y, -1, 1)) * RAD2DEG : 0;
      if (fast && angleErr <= HIT.DIR_TOLERANCE_DEG) {
        (cuts || (cuts = [])).push([n, h, angleErr]);
      } else if (fast && v && angleErr >= HIT.BAD_CUT_MIN_DEG && h.dist <= HIT.BAD_CUT_CORE * r && h.tWin >= n.t - this.windowEarly * HIT.BAD_CUT_EARLY) {
        (bads || (bads = [])).push([n, h, angleErr]);
      }
      // otherwise: ignored (too slow, or angle in the neutral zone)
    }

    if (cuts) {
      for (const [n, h, angleErr] of cuts) this._judgeCut(n, seg, h, angleErr, dirX, dirY, r, push);
      this._bladeLastCut.set(seg.bladeId, seg.t1);
      return; // a segment that cut something never bad-cuts in the same pass
    }
    if (bads) {
      const lastCut = this._bladeLastCut.get(seg.bladeId);
      if (lastCut != null && seg.t0 - lastCut < BAD_GRACE_S * this.rate) return; // follow-through grace
      for (const [n, h, angleErr] of bads) {
        if (this.failed) break;
        this._judgeBad(n, seg, h, angleErr, dirX, dirY, push);
      }
    }
  }

  _judgeCut(n, seg, h, angleErr, dirX, dirY, r, push) {
    const dt = h.tScore - n.t;
    const cs = cutScore(clamp(dt, -this.windowEarly, this.windowLate), angleErr, !DIRS[n.dir], h.perp / r, this);
    const quality = qualityFor(cs.score);
    const mult = this.multiplier;
    const points = cs.score * mult;

    n.state = 'cut';
    n.judgedAt = clamp(h.tWin, n.t - this.windowEarly, n.t + this.windowLate);
    n.score = cs.score;
    n.quality = quality;

    this.score += points;
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.hits++;
    this.judged++;
    this.sumCutScores += cs.score;
    if (quality === 'perfect') this.perfects++;

    // multiplier: accuracy-weighted streak progress
    this.multProgressRaw += cs.score >= SCORING.GOOD_CUT_SCORE ? SCORING.PROGRESS_GOOD_CUT : SCORING.PROGRESS_WEAK_CUT;
    if (this.multLevel < this.rules.steps.length && this.multProgressRaw >= this.rules.steps[this.multLevel]) {
      this.multLevel++;
      this.multProgressRaw = 0;
    }
    const E = this.rules.energy;
    this.energy = Math.min(E.MAX, this.energy + (quality === 'perfect' ? E.HIT_PERFECT : E.HIT));

    push({
      type: 'cut', note: n,
      info: {
        dirX, dirY, x: h.fx, y: h.fy, score: cs.score, quality,
        cx: h.cx, cy: h.cy, dt, angleErr, bladeId: seg.bladeId, side: seg.side,
        points, multiplier: mult, word: wordFor(dt, this), timing: cs.timing, angle: cs.angle, center: cs.center,
      },
    });
  }

  /** Combo, multiplier and energy cost of losing note n (`amount` = full energy cost). */
  _penalize(n, amount, atTime) {
    const first = !this._lostSwings.has(n.swing);
    this._lostSwings.add(n.swing);
    this.combo = 0;
    this.multProgressRaw = 0;
    if (first) this.multLevel = Math.max(0, this.multLevel - this.rules.broken);
    this._drain(first ? amount : amount * REPEAT_ERROR_COST, atTime);
  }

  _drain(amount, atTime) {
    this.energy = this.energy - amount * this.rules.scale;
    if (this.energy < 1e-9) this.energy = 0;        // 0.5 - 5 × 0.1 must be exactly empty
    if (this.energy <= 0 && !this.noFail && !this.failed) {
      this.failed = true;
      this.failTime = atTime;
    }
  }

  _judgeMiss(n, atTime) {
    n.state = 'missed';
    n.judgedAt = atTime;
    n.score = 0;
    n.quality = 'miss';
    this.misses++;
    this.judged++;
    this._penalize(n, this.rules.energy.MISS, atTime);
  }

  _judgeBad(n, seg, h, angleErr, dirX, dirY, push) {
    n.state = 'bad';
    n.judgedAt = clamp(h.tWin, n.t - this.windowEarly, n.t + this.windowLate);
    n.score = 0;
    n.quality = 'bad';
    this.badCuts++;
    this.judged++;
    this._penalize(n, this.rules.energy.BAD_CUT, n.judgedAt);
    push({
      type: 'bad', note: n,
      info: { dirX, dirY, x: h.fx, y: h.fy, score: 0, quality: 'bad', cx: h.cx, cy: h.cy,
        dt: h.tScore - n.t, angleErr, bladeId: seg.bladeId, side: seg.side, points: 0 },
    });
  }
}

/** Convenience factory. */
export function createSession(map, opts) { return new Session(map, opts); }
