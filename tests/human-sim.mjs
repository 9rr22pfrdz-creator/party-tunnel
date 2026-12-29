// Party Tunnel — simulated human player (two thumbs), to prove that no chart is impossible.
//
//   import { simulateHuman, checkPossible, screenProjector, SKILLS } from './human-sim.mjs';
//   simulateHuman(map, 'expert', { projector, skill: 'average', seed: 1 })
//     -> { hitRate, badRate, missRate, accuracy, failed, worstSpots: [{ t, hand, reason, ... }], ... }
//   checkPossible(map, 'expert') -> { possible, spots, tight }   // noise-free best-case player, both orientations
//
//   node tests/human-sim.mjs maps/x.expert.json [more.json] [--runs 5] [--spots 8]   (exit 1 = impossible)
//   node tests/human-sim.mjs --selftest
//
// The swipes go through the real BladeTracker + Session, so hit circles, windows, bad cuts and the
// follow-through grace are the game's own. What is modelled is the player:
//   1. MOTOR   each thumb is a point with a top speed and a top acceleration (minimum-jerk moves).
//              A swing is a stroke through the note; between strokes the thumb travels from where the
//              last one ended to where the next one starts: lifted if there is time, else dragging on
//              the glass (which can cut or bad-cut things on the way). Too little time = late cut.
//   2. NOISE   timing jitter, aim error (grows with travel speed), angle error, rare lapses.
//   3. READING one shared "eyes" queue: every swing costs time to read, less when it continues the
//              flow (opposite direction, same place, repeated pattern, mirrored double), more when it
//              breaks it. Out of time -> the player guesses "opposite of my last swing", or skips.
//   4. BODY    reach (thumb anchored at its corner), two thumbs cannot overlap, fatigue.
// 1 CSS px is about 0.16 mm on an iPhone. The skill numbers are plausible values, not
// measurements of real players of this game: trust comparisons and the 'ceiling' check more than
// absolute percentages. Deterministic for a given seed. Pure Node, repo files only.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DIRS, DIFFICULTY, LANES, PLAY } from '../js/config.js';
import { Session } from '../js/game/session.js';
import { BladeTracker } from '../js/game/blades.js';
import { computeLayout, makeProjector as layoutProjector } from '../js/render/layout.js';

/** Player presets. Units: px, s, degrees. */
export const SKILLS = {
  // hasty (none here): seconds by which the player always cuts before the beat. The client does it by about 0.04.
  novice: {
    vmax: 1900, amax: 20000,          // top speed / acceleration of a thumb
    timing: 0.045, bias: 0.015,       // sigma of the cut time; sigma of the player's constant offset
    aim: 20, angle: 14,               // sigma of the aim point and of the swipe angle
    stroke: 130, minStroke: 100,      // swipe length: relaxed / under pressure
    air: 0.10,                        // shortest lift-move-land
    read: 0.50, prep: 0.20, ahead: 2, // s to read an unpredictable swing; s before the swipe it must be read; swings held in mind
    lapse: 0.015, stamina: 2.0,       // chance of simply forgetting a swing; swings/s per thumb held without tiring
  },
  average: {
    vmax: 2400, amax: 28000, timing: 0.036, bias: 0.010, aim: 16, angle: 11, stroke: 115, minStroke: 88,
    air: 0.08, read: 0.32, prep: 0.17, ahead: 3, lapse: 0.003, stamina: 2.8,
  },
  good: {
    vmax: 2900, amax: 35000, timing: 0.030, bias: 0.007, aim: 13, angle: 9, stroke: 108, minStroke: 80,
    air: 0.065, read: 0.20, prep: 0.15, ahead: 5, lapse: 0.0012, stamina: 3.6,
  },
  expert: {
    vmax: 3400, amax: 43000, timing: 0.025, bias: 0.005, aim: 10, angle: 7, stroke: 100, minStroke: 72,
    air: 0.05, read: 0.13, prep: 0.13, ahead: 8, lapse: 0.0004, stamina: 4.4,
  },
  // Best case, no noise, everything read in time: a note this one cannot cut is impossible.
  ceiling: {
    vmax: 3400, amax: 43000, timing: 0, bias: 0, aim: 0, angle: 0, stroke: 100, minStroke: 72,
    air: 0.05, read: 0, prep: 0, ahead: 99, lapse: 0, stamina: 99,
  },
};

const HUD_TOP = 58;                    // px the HUD band takes at the top (js/ui/hud.js)
const FRAME = 1 / 60;
const TOUCH_DELAY = 0.033;             // s between a touch and the moment the game hears of it (plausible, not measured)
const GROUP_EPS = 0.015;               // same-hand notes this close and compatible = one swing
const SPEED_NOISE = 0.008;             // s: extra aim sigma per px/s of travel (Schmidt's law)
const READ_FROM = 0.15;                // s after spawning before an arrow is legible
const THUMB_WIDTH = 95;                // px: two thumbs cannot get closer than this
const REACH = 400, REACH_SPAN = 140;   // px from the thumb's corner: comfortable, then increasingly hard
const FATIGUE_TAU = 12;                // s
const TIGHT_S = 0.04;                  // s late for the best-case player: still a hit, but never a clean one

/** Projector of the real game layout for a viewport (default: phone in landscape). */
export function screenProjector(w = 844, h = 390) {
  const p = layoutProjector(computeLayout(w, h, { top: HUD_TOP, bottom: 0 }));
  p.W = w; p.H = h;
  return p;
}

// ---- small helpers ----------------------------------------------------------
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Random stream for one (seed, a, b): every swing keeps its own noise whatever happens elsewhere. */
function stream(seed, a, b) {
  let s = (Math.imul(seed + 1, 0x9e3779b1) ^ Math.imul(a + 11, 0x85ebca6b) ^ Math.imul(b + 7, 0xc2b2ae35)) >>> 0;
  const u = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  u(); u();
  return { u, g: () => Math.sqrt(-2 * Math.log(1 - u() * 0.99999)) * Math.cos(2 * Math.PI * u()) };
}
/** Shortest time to move d px from rest to rest (minimum-jerk profile). */
const moveTime = (d, amax, vmax) => (d < 1 ? 0 : Math.max(Math.sqrt((5.77 * d) / amax), (1.875 * d) / vmax));
const minJerk = (f) => f * f * f * (10 + f * (6 * f - 15));
const angleBetween = (a, b) => (Math.acos(clamp(a.x * b.x + a.y * b.y, -1, 1)) * 180) / Math.PI;

/** Group the notes into swings: a chain, a stack (same hand, same time, same direction) or one note. */
export function buildSwings(notes) {
  const swings = [], chains = new Map();
  const last = { L: null, R: null };
  for (const n of notes) {
    const key = n.chain ? `${n.hand}${n.chain.id}` : null;
    if (key && chains.has(key)) { chains.get(key).notes.push(n); continue; }
    const p = last[n.hand];
    if (!key && p && !p.chain && n.t - p.t <= GROUP_EPS && (p.dir === n.dir || p.dir === 'ANY' || n.dir === 'ANY')) {
      p.notes.push(n);
      if (p.dir === 'ANY') p.dir = n.dir;
      continue;
    }
    const s = { t: n.t, hand: n.hand, dir: n.dir, chain: !!key, notes: [n] };
    if (key) chains.set(key, s);
    last[n.hand] = s;
    swings.push(s);
  }
  for (const s of swings) s.tEnd = s.notes[s.notes.length - 1].t;
  swings.forEach((s, i) => { s.i = i; });
  return swings;
}

// ---- 3. reading -------------------------------------------------------------
/** Relative effort of reading swing s, given what the same hand did before (0.25 … 1.6). */
function readEffort(s, p1, p2, other) {
  let w;
  const n = s.notes[0];
  if (s.dir === 'ANY') w = 0.5;
  else if (!p1 || p1.dir === 'ANY' || s.t - p1.t > 1.2) w = 0.8;
  else {
    const a = angleBetween(DIRS[s.dir], DIRS[p1.dir]);     // 180 = perfect flow, 0 = same way again
    w = a > 170 ? 0.5 : a > 130 ? 0.65 : a > 80 ? 1 : 1.3;
  }
  if (p1) {
    const m = p1.notes[p1.notes.length - 1];
    const jump = Math.max(Math.abs(n.lane - m.lane), Math.abs(n.row - m.row));
    w += jump === 0 ? 0 : jump === 1 ? 0.1 : 0.25;
  }
  if (p2 && p2.dir === s.dir && p2.notes[0].lane === n.lane && p2.notes[0].row === n.row) w *= 0.6; // repeated figure
  if (s.chain) w += 0.1;
  if ((s.hand === 'L') !== (n.lane < LANES / 2)) w += 0.35;                                         // crossed over
  if (other) {                                                                                       // second half of a double
    const o = other.notes[0], a = DIRS[s.dir], b = DIRS[other.dir];
    const alike = !a || !b || (Math.abs(a.y - b.y) < 0.01 && Math.abs(Math.abs(a.x) - Math.abs(b.x)) < 0.01);
    w *= alike ? (o.row === n.row ? 0.3 : 0.5) : 1;
  }
  return w;
}

/** Decide for every swing what the player understood in time: s.does = direction key, s.skip, s.hurry. */
function readChart(swings, sk, lead, seed) {
  const hist = { L: [null, null], R: [null, null] };
  let free = -Infinity;
  for (const s of swings) {
    const rnd = stream(seed, s.i, 1);
    const luck = rnd.u(), luck2 = rnd.u(), lapse = rnd.u();
    const [p1, p2] = hist[s.hand];
    const prev = swings[s.i - 1];
    const twin = prev && prev.hand !== s.hand && s.t - prev.t < 0.02 ? prev : null;
    s.does = s.dir; s.skip = false; s.hurry = 0; s.guessed = false; s.late = 0; s.err = 0;
    const cost = sk.read * readEffort(s, p1, p2, twin);
    if (cost > 0) {
      const held = swings[s.i - sk.ahead];
      const start = Math.max(free, s.t - lead + READ_FROM, held ? held.t : -Infinity);
      const due = s.t - 0.06 - sk.prep;
      const done = start + cost;
      if (done <= due) free = done;
      else {
        const f = (due - start) / cost;                     // fraction read when the hand has to go
        s.hurry = clamp((done - due) * 0.3, 0, 0.05);
        if (luck > clamp((f - 0.3) / 0.6, 0, 1)) {
          if (f <= 0 && luck2 < 0.6) s.skip = true;
          else { s.guessed = true; if (p1 && s.dir !== 'ANY') s.does = 'FLOW'; }
        }
        free = Math.max(free, due + 0.06);                  // give up on it, look at the next one
      }
    }
    if (lapse < sk.lapse) { s.skip = true; s.lapsed = true; }
    hist[s.hand] = [s, p1];
  }
}

// ---- 1 + 2 + 4. moving --------------------------------------------------------
/** Plan the thumb path of one hand as a list of straight moves. */
function planHand(hand, swings, proj, sk, r, seed, offset, windowLate) {
  const mine = swings.filter((s) => s.hand === hand);
  const W = proj.W || proj.slot(LANES - 1, 0).x + proj.slot(0, 0).x;   // symmetric grid
  const H = proj.H || proj.slot(0, 0).y * 1.3;
  const base = { x: hand === 'L' ? -20 : W + 20, y: W >= H ? H * 0.8 : H * 0.92 };
  const moves = [];
  let end = null, tFree = -Infinity, lastU = null, tired = 0, tiredAt = 0, blade = 0;

  for (let k = 0; k < mine.length; k++) {
    const s = mine[k];
    if (s.skip) continue;
    const rnd = stream(seed, s.i, 2);
    const gT = rnd.g(), gX = rnd.g(), gY = rnd.g(), gA = rnd.g();

    // fatigue: leaky count of recent swings
    tired *= Math.exp(-(s.t - tiredAt) / FATIGUE_TAU); tiredAt = s.t;
    const fat = clamp((tired / FATIGUE_TAU - sk.stamina) / sk.stamina, 0, 0.5);
    tired += 1;

    // aim point(s) and direction
    const pts = s.notes.map((n) => proj.slot(n.lane, n.row));
    let u = DIRS[s.does] || null;
    if (!u) {                                                       // dot, or guessing: keep the flow
      const p = lastU && s.t - tFree < 1.2 ? lastU : { x: 0, y: -1 };
      u = { x: -p.x, y: -p.y };
    }
    let first = pts[0], last = pts[pts.length - 1];
    if (s.chain && pts.length > 1) {
      const dx = last.x - first.x, dy = last.y - first.y, l = Math.hypot(dx, dy);
      if (l > 1 && s.does !== 'FLOW') u = { x: dx / l, y: dy / l };   // follow the ribbon
    } else if (pts.length > 1) {                                     // stack: one line through the middle
      let cx = 0, cy = 0;
      for (const p of pts) { cx += p.x / pts.length; cy += p.y / pts.length; }
      if (s.dir === 'ANY') { const l = Math.hypot(last.x - first.x, last.y - first.y); if (l > 1) u = { x: (last.x - first.x) / l, y: (last.y - first.y) / l }; }
      const along = pts.map((p) => (p.x - cx) * u.x + (p.y - cy) * u.y);
      const lo = Math.min(...along), hi = Math.max(...along);
      first = { x: cx + u.x * lo, y: cy + u.y * lo }; last = { x: cx + u.x * hi, y: cy + u.y * hi };
    }
    let mx = (first.x + last.x) / 2, my = (first.y + last.y) / 2;
    const span = Math.hypot(last.x - first.x, last.y - first.y);
    const tMid = (s.t + s.tEnd) / 2;

    // body limits: reach from the corner, and the other thumb being in the way
    const dBase = Math.hypot(mx - base.x, my - base.y);
    const strain = clamp((dBase - REACH) / REACH_SPAN, 0, 1.5);
    s.strain = strain;
    if (strain >= 1.5) {
      const over = dBase - (REACH + 1.5 * REACH_SPAN);
      mx += ((base.x - mx) / dBase) * over; my += ((base.y - my) / dBase) * over;
    }
    s.clash = 0;
    for (const j of [s.i - 2, s.i - 1, s.i + 1, s.i + 2]) {
      const o = swings[j];
      if (!o || o.hand === hand || Math.abs(o.t - s.t) > 0.1) continue;
      const q = proj.slot(o.notes[0].lane, o.notes[0].row), w = DIRS[o.dir] || { x: 0, y: 0 };
      const side = hand === 'L' ? -1 : 1;
      for (const f of [-0.5, 0, 0.5]) {                              // start, middle, end of the two strokes
        const dx = (mx - q.x + (u.x - w.x) * f * sk.stroke) * side;   // < 0: thumbs crossed
        const dy = my - q.y + (u.y - w.y) * f * sk.stroke;
        const need = Math.sqrt(Math.max(0, THUMB_WIDTH ** 2 - Math.min(dy * dy, THUMB_WIDTH ** 2)));
        if (dx < need) s.clash = Math.max(s.clash, Math.min(need - dx, 160) / 2);
      }
    }
    if (s.clash) mx += (hand === 'L' ? -1 : 1) * s.clash;

    const amax = sk.amax * (1 - 0.35 * strain / 1.5) * (1 - 0.5 * fat);
    const next = mine[k + 1], prevS = mine[k - 1];
    const room = Math.min(prevS ? s.t - prevS.tEnd : 9, next ? next.t - s.tEnd : 9);
    const relaxed = moveTime(sk.stroke, amax, sk.vmax);
    const L0 = clamp((sk.stroke * room) / (2.2 * relaxed), sk.minStroke, sk.stroke);

    const want = tMid + offset + gT * sk.timing * (1 + fat) + s.hurry;
    const ang = (gA * sk.angle * Math.PI) / 180;
    const v = { x: u.x * Math.cos(ang) - u.y * Math.sin(ang), y: u.x * Math.sin(ang) + u.y * Math.cos(ang) };

    // Try the relaxed swipe first, then shorter and "cheaper" ones (cutting the note off-center,
    // on the side the thumb comes from) until one arrives in time.
    let best = null;
    for (const [shrink, shift] of [[1, 0], [1, 0.25], [0.8, 0.35], [0.8, 0.55]]) {
      const L = Math.max(L0 * shrink, sk.minStroke) + span;
      let sx = 0, sy = 0;
      if (end && shift) {
        const ex = end.x - (mx - v.x * L / 2), ey = end.y - (my - v.y * L / 2), l = Math.hypot(ex, ey);
        if (l > 1) { const m = Math.min(l, shift * r); sx = (ex / l) * m; sy = (ey / l) * m; }
      }
      const S = { x: mx + sx - v.x * L / 2, y: my + sy - v.y * L / 2 };
      let dur = moveTime(L, amax, sk.vmax);
      if (s.chain) dur = Math.max(dur, (s.tEnd - s.t) * 0.8 * (L / Math.max(span, 1)));
      const d = end ? Math.hypot(S.x - end.x, S.y - end.y) : 0;
      const travel = d < 6 ? 0 : moveTime(d, amax, sk.vmax);
      const t = Math.max(want, tFree + travel + dur / 2);
      const c = { L, S, dur, d, travel, t, late: t - want };
      if (!best || c.late < best.late - 1e-6) best = c;
      if (best.late <= 1e-6) break;
    }
    const b = best;
    s.late = b.late;
    if (b.late > 0 && b.t - (s.t + s.tEnd) / 2 > windowLate) {        // hopeless: let it go, be on time for the next one
      s.skip = true; s.tooFar = true;
      continue;
    }
    // spare time: slow the stroke down a little (up to 1.3 x)
    if (!s.chain && end) b.dur = clamp((b.t - tFree - b.travel) * 1.6, b.dur, b.dur * 1.3);
    const tS = b.t - b.dur / 2, tE = b.t + b.dur / 2;

    // aim error: base + speed of the travel that led here
    const spare = Math.max(0.03, end ? tS - tFree : 1);
    const sigma = sk.aim > 0 ? Math.hypot(sk.aim, SPEED_NOISE * Math.min(b.d / spare, sk.vmax)) * (1 + 0.6 * strain) * (s.guessed ? 1.3 : 1) : 0;
    const S = { x: b.S.x + clamp(gX, -2.5, 2.5) * sigma, y: b.S.y + clamp(gY, -2.5, 2.5) * sigma };
    const E = { x: S.x + v.x * b.L, y: S.y + v.y * b.L };

    // travel: lift if there is time and it is worth it, otherwise slide on the glass
    if (end) {
      const d = Math.hypot(S.x - end.x, S.y - end.y);
      const avail = tS - tFree;
      const lift = avail > 0.25 || (d > 0.45 * r && avail >= Math.max(sk.air, b.travel) - 1e-6);
      if (lift) blade++;
      else {
        // unhurried: the small correction is spread over the whole pause, like a real scrubbing thumb
        moves.push({ t0: tFree, t1: tS, x0: end.x, y0: end.y, x1: S.x, y1: S.y, blade, swing: s, travel: true });
      }
    }
    moves.push({ t0: tS, t1: tE, x0: S.x, y0: S.y, x1: E.x, y1: E.y, blade, swing: s, travel: false });
    s.err = b.t - tMid; s.sigma = sigma;
    s.aimErr = Math.hypot(S.x - b.S.x, S.y - b.S.y); s.drag = false;
    end = E; tFree = tE; lastU = v;
  }
  return moves;
}

/** Touch samples of one hand, at the digitizer rate, as tracker calls. */
function sampleMoves(moves, hand, hz, phase, out) {
  const dt = 1 / hz;
  let i = 0;
  while (i < moves.length) {
    let j = i;
    while (j + 1 < moves.length && moves[j + 1].blade === moves[i].blade) j++;
    const id = `${hand}${moves[i].blade}`;
    const t0 = moves[i].t0, t1 = moves[j].t1;
    out.push({ t: t0, op: 0, id, hand, x: moves[i].x0, y: moves[i].y0 });
    let m = i;
    for (let t = (Math.floor(t0 / dt - phase) + 1 + phase) * dt; t < t1; t += dt) {
      while (m < j && t > moves[m].t1) m++;
      const a = moves[m], f = minJerk(clamp((t - a.t0) / Math.max(1e-6, a.t1 - a.t0), 0, 1));
      out.push({ t, op: 1, id, hand, x: a.x0 + (a.x1 - a.x0) * f, y: a.y0 + (a.y1 - a.y0) * f });
    }
    out.push({ t: t1, op: 2, id, hand, x: moves[j].x1, y: moves[j].y1 });
    i = j + 1;
  }
}

/** Why a swing went wrong, in one word (see simulateHuman). */
function reasonFor(s, note, windowLate) {
  if (s.lapsed) return 'lapse';
  if (s.tooFar) return s.strain >= 1 ? 'reach' : 'too-far';
  if (s.skip || (s.guessed && s.does === 'FLOW')) return 'unread';
  if (note.state === 'bad') return 'drag';                            // this swing went the right way: another one hit it
  if (s.strain >= 1) return 'reach';
  if (s.clash > 15) return 'thumbs-clash';
  if (s.late > 0.03 && s.err > windowLate * 0.5) return 'too-far';
  if (Math.abs(s.err) > windowLate * 0.75) return 'timing';
  return 'aim';
}

function playOnce(map, diffId, proj, sk, seed, opts) {
  const session = new Session(map, { difficulty: diffId, noFail: true, ...opts.session });
  const swings = buildSwings(session.notes);
  const swingOf = new Map();
  for (const s of swings) for (const n of s.notes) swingOf.set(n, s);
  const offset = stream(seed, 0, 9).g() * sk.bias - (sk.hasty || 0);
  readChart(swings, sk, session.leadTime, seed);
  const moves = {
    L: planHand('L', swings, proj, sk, proj.radius, seed, offset, session.windowLate),
    R: planHand('R', swings, proj, sk, proj.radius, seed, offset, session.windowLate),
  };
  const ev = [];
  const ph = stream(seed, 1, 9);
  sampleMoves(moves.L, 'L', opts.sampleHz, ph.u(), ev);
  sampleMoves(moves.R, 'R', opts.sampleHz, ph.u(), ev);
  ev.sort((a, b) => a.t - b.t || a.op - b.op);

  const tracker = new BladeTracker();
  let failTime = null, k = 0;
  let t = Math.min(0, session.notes.length ? session.notes[0].t - 1 : 0) - PLAY.LEAD_IN;
  const limit = session.endTime + 1;
  while (!session.finished && t < limit) {
    t += FRAME;
    for (; k < ev.length && ev[k].t + TOUCH_DELAY <= t; k++) {
      const e = ev[k];
      if (e.op === 0) tracker.start(e.id, e.hand, e.x, e.y, e.t);
      else { tracker.move(e.id, e.x, e.y, e.t); if (e.op === 2) tracker.end(e.id, e.t); }
    }
    session.update(t, tracker.drain(), proj);
    if (failTime === null && session.energy <= 0) failTime = t;        // would have failed here
    tracker.prune(t);
  }
  const spots = [];
  for (const s of swings) {
    const bad = s.notes.filter((n) => n.state !== 'cut');
    s.failed = bad.length > 0;
    if (s.failed) spots.push({ s, reason: reasonFor(s, bad[0], session.windowLate) });
  }
  const tight = swings.filter((s) => !s.failed && (s.late > TIGHT_S || s.strain > 1.2));
  return { session, swings, spots, tight, failTime };
}

/**
 * Play a whole chart like a person.
 * @param {object} map       map JSON
 * @param {string} diffId    'easy' | 'normal' | 'hard' | 'expert'
 * @param {object} [opts]
 * @param {object} [opts.projector]  default screenProjector(844, 390); portrait: screenProjector(390, 844)
 * @param {string|object} [opts.skill='average']  key of SKILLS, or an object with the same fields
 * @param {number} [opts.seed=1]
 * @param {number} [opts.runs=1]     average over this many seeds (seed, seed+1, …)
 * @param {boolean} [opts.reading=true]  false: arrows are always understood in time (motor limits only)
 * @param {number} [opts.sampleHz=60]    touch samples per second
 * @param {number} [opts.maxSpots=12]
 * @returns rates 0..1 over all notes, accuracy in %, failed (energy reached 0 in at least half of the
 *   runs), worstSpots sorted by how often they fail: { t, hand, reason, failRate, lateMs, notes }.
 *   The rates cover the whole chart even when the player would have failed at failTime.
 *   Reasons: too-far (the thumb could not get there in time), unread (no time to read the arrow:
 *   skipped or guessed), drag (another swing crossed it the wrong way), aim, timing, reach (too far
 *   from that thumb's corner), thumbs-clash (the thumbs would touch), lapse.
 */
export function simulateHuman(map, diffId = map?.difficulty, opts = {}) {
  const diff = DIFFICULTY[diffId] ? diffId : 'easy';
  const proj = opts.projector || screenProjector();
  let sk = typeof opts.skill === 'object' ? { ...SKILLS.average, ...opts.skill } : SKILLS[opts.skill || 'average'];
  if (!sk) throw new Error(`human-sim: unknown skill "${opts.skill}"`);
  if (opts.reading === false) sk = { ...sk, read: 0 };
  const runs = Math.max(1, opts.runs | 0 || 1), seed = opts.seed ?? 1;
  const o = { sampleHz: opts.sampleHz || 60 };
  let cut = 0, bad = 0, miss = 0, acc = 0, fails = 0, swingsOk = 0, total = 0, nSwings = 0, failTime = null;
  const byswing = new Map(), reasons = {};
  for (let i = 0; i < runs; i++) {
    const { session, swings, spots, failTime: ft } = playOnce(map, diff, proj, sk, seed + i, o);
    total = session.total; nSwings = swings.length;
    cut += session.hits; bad += session.badCuts; miss += session.misses; acc += session.results().accuracy;
    swingsOk += swings.length - spots.length;
    if (ft !== null) { fails++; failTime = failTime === null ? ft : Math.min(failTime, ft); }
    for (const { s, reason } of spots) {
      reasons[reason] = (reasons[reason] || 0) + 1 / runs;
      const e = byswing.get(s.i) || { t: s.t, hand: s.hand, reasons: {}, n: 0, lateMs: 0, notes: s.notes.map((n) => n.id) };
      e.n++; e.reasons[reason] = (e.reasons[reason] || 0) + 1; e.lateMs = Math.max(e.lateMs, Math.round((s.late || 0) * 1000));
      byswing.set(s.i, e);
    }
  }
  const den = Math.max(1, total * runs);
  const worstSpots = [...byswing.values()].sort((a, b) => b.n - a.n || b.lateMs - a.lateMs || a.t - b.t).slice(0, opts.maxSpots ?? 12)
    .map((e) => ({ t: e.t, hand: e.hand, reason: Object.entries(e.reasons).sort((a, b) => b[1] - a[1])[0][0], failRate: e.n / runs, lateMs: e.lateMs, notes: e.notes }));
  return {
    hitRate: total ? cut / den : 1, badRate: bad / den, missRate: miss / den,
    swingRate: nSwings ? swingsOk / (nSwings * runs) : 1,
    accuracy: total ? acc / runs : 100, failed: fails * 2 >= runs && fails > 0, failRate: fails / runs, failTime,
    reasons, worstSpots,
  };
}

/** One play, and its session as it ended. session: options for the Session (the marathon goes on from the song before). */
export function playChart(map, diffId, { projector = screenProjector(390, 844), skill = 'average', seed = 1, sampleHz = 60, session } = {}) {
  return playOnce(map, diffId, projector, typeof skill === 'object' ? { ...SKILLS.average, ...skill } : SKILLS[skill], seed, { sampleHz, session }).session;
}

/**
 * Is every note physically cuttable? Best-case player (SKILLS.ceiling), landscape and portrait.
 * possible = 100 % of the notes cut in every orientation; spots lists what was not. tight lists the
 * swings this player still hits but arrives at more than 40 ms late, or can barely reach: no clean
 * cut there, by anyone. A finished chart should have neither.
 */
export function checkPossible(map, diffId = map?.difficulty, { projectors } = {}) {
  const diff = DIFFICULTY[diffId] ? diffId : 'easy';
  const list = projectors || { landscape: screenProjector(844, 390), portrait: screenProjector(390, 844) };
  const spots = [], tight = [];
  let hitRate = 1;
  for (const [view, projector] of Object.entries(list)) {
    const r = playOnce(map, diff, projector, SKILLS.ceiling, 1, { sampleHz: 60 });
    hitRate = Math.min(hitRate, r.session.total ? r.session.hits / r.session.total : 1);
    const row = (s, reason) => ({ view, t: s.t, hand: s.hand, reason, lateMs: Math.round(s.late * 1000), notes: s.notes.map((n) => n.id) });
    for (const { s, reason } of r.spots) spots.push(row(s, reason));
    for (const s of r.tight) tight.push(row(s, s.strain >= 1 ? 'reach' : 'too-far'));
  }
  spots.sort((a, b) => a.t - b.t); tight.sort((a, b) => a.t - b.t);
  return { possible: spots.length === 0, hitRate, spots, tight };
}

// ---- self test ----------------------------------------------------------------
const OPP = { U: 'D', D: 'U', L: 'R', R: 'L', UL: 'DR', DR: 'UL', UR: 'DL', DL: 'UR' };
const TARGET = { easy: [1.4, 0.55], normal: [2.0, 0.38], hard: [2.7, 0.27], expert: [3.7, 0.18] }; // SPEC v1.1: swings/s, rest

/** A plain random chart with the SPEC density of a difficulty (only for testing the simulator). */
export function sampleChart(diffId, seed = 1, seconds = 90) {
  const [sps, rest] = TARGET[diffId], rnd = stream(seed, 5, 5).u, notes = [];
  const st = { L: { t: -9, dir: 'U', lane: 1, row: 1 }, R: { t: -9, dir: 'U', lane: 2, row: 1 } };
  let owed = 0, turn = 0, chains = 0;
  for (let t = 3; t < 3 + seconds; t += 0.0625) {
    if ((owed += sps * 0.0625) < 1) continue;
    const free = ['L', 'R'].filter((h) => t - st[h].t >= rest - 1e-6);
    if (!free.length) continue;
    const hand = free[turn++ % free.length], s = st[hand];
    owed--;
    s.t = t; s.dir = rnd() < 0.9 ? OPP[s.dir] : Object.keys(OPP)[Math.floor(rnd() * 8)];
    if (rnd() < 0.2) s.row = clamp(s.row + (rnd() < 0.5 ? 1 : -1), 0, 2);
    else if (rnd() < 0.15) s.lane = hand === 'L' ? 1 - s.lane : 5 - s.lane;
    const rows = rnd() < 0.06 && (s.dir === 'U' || s.dir === 'D') ? (s.dir === 'D' ? [2, 1, 0] : [0, 1, 2]) : [s.row];
    rows.forEach((row, i) => notes.push({ t: t + i * 0.04, lane: s.lane, row, hand, dir: s.dir,
      chain: rows.length > 1 ? { id: chains, index: i, count: rows.length } : null }));
    if (rows.length > 1) chains++;
    s.row = rows[rows.length - 1];
  }
  notes.sort((a, b) => a.t - b.t).forEach((n, i) => { n.id = i; });
  return { version: 1, song: 'sample', difficulty: diffId, notes, musicEnd: 4 + seconds };
}

function selfTest() {
  let ok = true;
  const check = (name, pass, info = '') => { if (!pass) ok = false; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name} ${info}`); };
  const pct = (x) => (x * 100).toFixed(1);
  const diffs = Object.keys(TARGET), views = { landscape: screenProjector(844, 390), portrait: screenProjector(390, 844) };
  for (const [view, projector] of Object.entries(views)) {
    const table = {};
    for (const skill of ['novice', 'average', 'good', 'expert']) {
      table[skill] = diffs.map((d) => {
        const r = [1, 2, 3, 4, 5].map((k) => simulateHuman(sampleChart(d, k), d, { projector, skill, runs: 12, seed: k * 100 }));
        return { hit: r.reduce((a, x) => a + x.hitRate, 0) / 5, acc: r.reduce((a, x) => a + x.accuracy, 0) / 5 };
      });
      const down = table[skill].every((x, i, a) => !i || (x.hit <= a[i - 1].hit + 0.003 && x.acc <= a[i - 1].acc + 0.1));
      check(`${view} ${skill}: falls from ${diffs.join(' > ')}`, down, table[skill].map((x) => `${pct(x.hit)}/${x.acc.toFixed(1)}`).join('  '));
    }
    check(`${view} average on easy is ~100 %`, table.average[0].hit > 0.99);
    check(`${view} better players do better`, diffs.every((d, i) => ['average', 'good', 'expert'].every((k, j) => table[k][i].acc >= table[['novice', 'average', 'good'][j]][i].acc)));
  }
  const line = (a, b, gap) => ({ version: 1, difficulty: 'expert', musicEnd: 12, notes: Array.from({ length: 30 }, (_, i) => ({ id: i, t: 3 + i * gap, hand: 'L', chain: null, ...(i % 2 ? b : a) })) });
  const up = { lane: 1, row: 1, dir: 'U' }, dn = { lane: 1, row: 1, dir: 'D' };
  check('alternating in place at 0.18 s is possible', checkPossible(line(dn, up, 0.18)).possible);
  check('jumping 3 lanes every 0.18 s is not', !checkPossible(line({ ...dn, lane: 0 }, { ...up, lane: 3 }, 0.18)).possible);
  check('same direction in two lanes every 0.12 s is not', !checkPossible(line({ ...dn, lane: 0 }, dn, 0.12)).possible);
  const map = sampleChart('expert', 1), t0 = performance.now(), a = simulateHuman(map, 'expert', { seed: 7 }), ms = performance.now() - t0;
  check('same seed, same result', JSON.stringify(a) === JSON.stringify(simulateHuman(map, 'expert', { seed: 7 })));
  check('fast enough', ms < 2000, `${ms.toFixed(0)} ms for a 90 s expert chart`);
  return ok;
}

// ---- command line -------------------------------------------------------------
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const num = (flag, def) => { const i = args.indexOf(flag); return i < 0 ? def : +args.splice(i, 2)[1]; };
  const runs = num('--runs', 5), nSpots = num('--spots', 6);
  if (args[0] === '--selftest') process.exit(selfTest() ? 0 : 1);
  if (!args.length) { console.log('usage: node tests/human-sim.mjs <map.json> … [--runs 5] [--spots 6]   |   --selftest'); process.exit(2); }
  let impossible = 0;
  for (const f of args) {
    const map = JSON.parse(readFileSync(f, 'utf8'));
    const c = checkPossible(map);
    if (!c.possible) impossible++;
    console.log(`\n${f} [${map.difficulty}]  ${c.possible ? 'possible' : `IMPOSSIBLE at ${c.spots.map((s) => `${s.t.toFixed(2)}s ${s.hand} ${s.reason} (${s.view})`).slice(0, 8).join(', ')}`}${c.tight.length ? `, ${c.tight.length} tight: ${c.tight.map((s) => `${s.t.toFixed(2)}s ${s.hand} +${s.lateMs}ms (${s.view})`).slice(0, 6).join(', ')}` : ''}`);
    for (const [view, w, h] of [['landscape', 844, 390], ['portrait', 390, 844]]) {
      for (const skill of ['novice', 'average', 'good', 'expert']) {
        const r = simulateHuman(map, map.difficulty, { projector: screenProjector(w, h), skill, runs, maxSpots: nSpots });
        const pct = (x) => (x * 100).toFixed(1).padStart(5);
        console.log(`  ${view.padEnd(9)} ${skill.padEnd(7)} hit ${pct(r.hitRate)}%  bad ${pct(r.badRate)}%  acc ${r.accuracy.toFixed(1).padStart(5)}  ${r.failRate ? `fails ${Math.round(r.failRate * 100)}% of runs` : 'survives'}`
          + (skill === 'good' && r.worstSpots.length ? `   worst: ${r.worstSpots.filter((s) => s.failRate > 1 / runs).map((s) => `${s.t.toFixed(2)}${s.hand} ${s.reason}`).join(', ') || '-'}` : ''));
      }
    }
  }
  process.exit(impossible ? 1 : 0);
}
