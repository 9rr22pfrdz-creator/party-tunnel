// Party Tunnel — core tests (no dependencies).   node tests/run.mjs [filter]
import { DIRS, DIFFICULTY, HIT, SCORING, ENERGY, PLAY } from '../js/config.js';
import { Session, cutScore, rankFor, qualityFor } from '../js/game/session.js';
import { BladeTracker } from '../js/game/blades.js';
import { rig, through, simulateBot, loadJSON, listMaps, oneNote, makeProjector } from './helpers.mjs';
import { audioClockTests } from './audio-clock.mjs';
import { storageTests } from './storage.mjs';

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
class AssertionError extends Error {}
function ok(cond, msg) { if (!cond) throw new AssertionError(msg || 'assertion failed'); }
function eq(a, b, msg) { if (a !== b) throw new AssertionError(`${msg || 'expected equal'}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); }
function near(a, b, eps, msg) { if (!(Math.abs(a - b) <= eps)) throw new AssertionError(`${msg || 'expected near'}: got ${a}, want ${b} ±${eps}`); }
const assert = { ok, eq, near };

const P = makeProjector();
const slot = (l, r) => P.slot(l, r);
const U = (d) => DIRS[d];

// ---------------------------------------------------------------------------
// Bot: 100 % cuts on every chart
for (const diff of ['easy', 'hard']) {
  test(`bot: test-map (${diff}) all cut, accuracy >= 97`, () => {
    const map = loadJSON('dev/test-map.json');
    const { counts, results, session } = simulateBot(map, diff);
    eq(counts.miss, 0, 'misses'); eq(counts.bad, 0, 'bad cuts');
    eq(results.hits, session.total, 'hits'); ok(results.fullCombo, 'full combo');
    ok(results.accuracy >= 97, `accuracy ${results.accuracy}`);
    ok(session.finished, 'finished');
  });
}
test('bot: test-map at 30 fps with frame jitter, portrait projector', () => {
  const map = loadJSON('dev/test-map.json');
  const { counts, results } = simulateBot(map, 'hard', { fps: 30, jitter: 0.012, projector: makeProjector(390, 844) });
  eq(counts.miss + counts.bad, 0, 'errors');
  ok(results.accuracy >= 97, `accuracy ${results.accuracy}`);
});
test('bot: layout changes mid-song (rotation) never cost a note', () => {
  const map = loadJSON('dev/test-map.json');
  const L = makeProjector(844, 390), Pt = makeProjector(390, 844);
  const changes = [];
  for (let t = 3.03; t < 40; t += 1.37) changes.push([t, changes.length % 2 ? L : Pt]);
  const { counts, results } = simulateBot(map, 'hard', { projector: L, layoutChanges: changes });
  eq(counts.miss + counts.bad, 0, `errors (miss ${counts.miss}, bad ${counts.bad})`);
  ok(results.accuracy >= 97, `accuracy ${results.accuracy}`);
});
for (const f of listMaps()) {
  test(`bot: ${f} all cut, accuracy >= 97`, () => {
    const map = loadJSON(f);
    const diff = map.difficulty in DIFFICULTY ? map.difficulty : 'easy';
    for (const proj of [makeProjector(844, 390), makeProjector(390, 844)]) {
      const { counts, results, session } = simulateBot(map, diff, { projector: proj });
      eq(counts.miss, 0, `misses (${proj.W}x${proj.H})`); eq(counts.bad, 0, `bad cuts (${proj.W}x${proj.H})`);
      eq(results.hits, session.total, 'hits');
      ok(results.accuracy >= 97, `accuracy ${results.accuracy} (${proj.W}x${proj.H})`);
    }
  });
}

// ---------------------------------------------------------------------------
// Direction rules
test('correct direction cuts with a high score', () => {
  const r = rig(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' }));
  r.step(2.5);
  const s = through(slot(1, 1), U('D'));
  r.swipe('a', 'L', s.a, s.b, 3 - s.dur / 2, 3 + s.dur / 2);
  eq(r.count('cut'), 1, 'cut');
  const n = r.session.notes[0];
  eq(n.state, 'cut'); ok(n.score >= 95, `score ${n.score}`); eq(n.quality, 'perfect');
  eq(r.session.combo, 1); eq(r.session.score, n.score);
});
test('within angle tolerance (60°) still cuts, with angle penalty', () => {
  const r = rig(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' }));
  const a = 60 * Math.PI / 180;
  const u = { x: Math.sin(a), y: Math.cos(a) };
  const s = through(slot(1, 1), u);
  r.swipe('a', 'L', s.a, s.b, 3 - s.dur / 2, 3 + s.dur / 2);
  eq(r.count('cut'), 1);
  const n = r.session.notes[0];
  ok(n.score < 95 && n.score > 70, `score ${n.score}`);
});
test('opposite direction through the core = bad cut', () => {
  const r = rig(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' }));
  const s = through(slot(1, 1), U('U'));
  r.swipe('a', 'L', s.a, s.b, 3 - s.dur / 2, 3 + s.dur / 2);
  eq(r.count('bad'), 1, 'bad'); eq(r.session.notes[0].state, 'bad');
  eq(r.session.badCuts, 1); eq(r.session.combo, 0);
});
test('opposite direction grazing the edge (outside the core) is ignored', () => {
  const r = rig(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' }));
  const c = slot(1, 1);
  const off = { x: c.x + P.radius * 0.8, y: c.y };
  const s = through(off, U('U'));
  r.swipe('a', 'L', s.a, s.b, 3 - s.dur / 2, 3 + s.dur / 2);
  eq(r.events.length, 0, 'no events'); eq(r.session.notes[0].state, 'incoming');
});
test('perpendicular swipe (90°) is ignored and the note can still be cut', () => {
  const r = rig(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' }));
  let s = through(slot(1, 1), U('R'));
  r.swipe('a', 'L', s.a, s.b, 2.92 - s.dur / 2, 2.92 + s.dur / 2);
  eq(r.events.length, 0, 'ignored');
  s = through(slot(1, 1), U('D'));
  r.swipe('b', 'L', s.a, s.b, 3.02 - s.dur / 2, 3.02 + s.dur / 2);
  eq(r.count('cut'), 1, 'then cut');
});
test('dot note accepts every direction', () => {
  for (const d of ['U', 'D', 'L', 'R', 'UL', 'UR', 'DL', 'DR']) {
    const r = rig(oneNote({ t: 3, lane: 2, row: 1, dir: 'ANY' }));
    const s = through(slot(2, 1), U(d));
    r.swipe('a', 'R', s.a, s.b, 3 - s.dur / 2, 3 + s.dur / 2);
    eq(r.count('cut'), 1, `dir ${d}`);
    eq(r.session.notes[0].score >= 95, true, `score ${d}`);
  }
});
test('every arrow direction can be cut', () => {
  for (const d of ['U', 'D', 'L', 'R', 'UL', 'UR', 'DL', 'DR']) {
    const r = rig(oneNote({ t: 3, lane: 2, row: 1, dir: d }));
    const s = through(slot(2, 1), U(d));
    r.swipe('a', 'R', s.a, s.b, 3 - s.dur / 2, 3 + s.dur / 2);
    eq(r.count('cut'), 1, `dir ${d}`);
  }
});

// ---------------------------------------------------------------------------
// Speed, position
test('too slow swipe does not cut (and is not a bad cut)', () => {
  const r = rig(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' }));
  const speed = HIT.MIN_SWIPE_SPEED * 0.6;
  const s = through(slot(1, 1), U('D'), 30, speed);
  r.swipe('a', 'L', s.a, s.b, 2.95 - s.dur / 2, 2.95 + s.dur / 2, 40);
  eq(r.count('cut'), 0, 'no cut'); eq(r.count('bad'), 0);
  const s2 = through(slot(1, 1), U('U'), 15, speed);
  r.swipe('b', 'L', s2.a, s2.b, 3.05 - s2.dur / 2, 3.05 + s2.dur / 2, 40);
  eq(r.count('cut') + r.count('bad'), 0, 'slow wrong direction is not a bad cut');
});
test('swipe outside the hit circle does not cut; generous edge does', () => {
  const r = rig(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' }));
  const c = slot(1, 1);
  // before the note time the projected center moves toward the vanishing point (away from
  // this swipe on the outer side), so only the slot circle matters here
  let s = through({ x: c.x - P.radius * 1.05, y: c.y }, U('D'));
  r.swipe('a', 'L', s.a, s.b, 3 - s.dur, 3);
  eq(r.events.length, 0, 'outside');
  s = through({ x: c.x - P.radius * 0.9, y: c.y }, U('D'));
  r.swipe('b', 'L', s.a, s.b, 3.04 - s.dur / 2, 3.04 + s.dur / 2);
  eq(r.count('cut'), 1, 'edge cut');
  ok(r.session.notes[0].score < 100, 'centering penalty');
});
test('hit radius follows the SPEC formula', () => {
  near(P.radius, Math.max(HIT.MIN_RADIUS_PX, HIT.RADIUS_FACTOR * Math.min(P.laneSpacingPx, P.rowSpacingPx)), 1e-9);
});

// ---------------------------------------------------------------------------
// Timing windows
function timingCase(diffId, dtCenter) {
  const r = rig(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' }, { difficulty: diffId }), { difficulty: diffId });
  const c = slot(1, 1);
  // a very fast, short swipe so the crossing time is precise
  const s = through(c, U('D'), 40, 4000);
  const tc = 3 + dtCenter;
  r.step(tc - 0.3);
  r.swipe('a', 'L', s.a, s.b, tc - s.dur / 2, tc + s.dur / 2, 8);
  r.step(3.6);
  return r;
}
for (const diffId of ['easy', 'hard']) {
  const D = DIFFICULTY[diffId];
  test(`timing (${diffId}): just inside the early edge cuts`, () => {
    const r = timingCase(diffId, -D.windowEarly + 0.008);
    eq(r.session.notes[0].state, 'cut');
    const sc = r.session.notes[0].score;
    ok(sc < 85, `early edge score ${sc}`);
  });
  test(`timing (${diffId}): just before the window is ignored, then missed`, () => {
    const r = timingCase(diffId, -D.windowEarly - 0.02);
    eq(r.count('cut'), 0); eq(r.count('bad'), 0); eq(r.session.notes[0].state, 'missed');
  });
  test(`timing (${diffId}): just inside the late edge cuts`, () => {
    const r = timingCase(diffId, D.windowLate - 0.008);
    eq(r.session.notes[0].state, 'cut');
  });
  test(`timing (${diffId}): after the late edge is a miss`, () => {
    const r = timingCase(diffId, D.windowLate + 0.02);
    eq(r.session.notes[0].state, 'missed'); eq(r.count('miss'), 1);
  });
}
test('miss is judged exactly after t + windowLate', () => {
  const r = rig(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' }));
  r.step(3 + DIFFICULTY.easy.windowLate - 0.001);
  eq(r.count('miss'), 0);
  r.step(3 + DIFFICULTY.easy.windowLate + 0.001);
  eq(r.count('miss'), 1);
});

// ---------------------------------------------------------------------------
// Multi-note segments
test('chain is cut by one swipe (all links, one blade)', () => {
  const notes = [0, 1, 2].map((i) => ({ t: 3 + i * 0.05, lane: 0, row: 2 - i, dir: 'D', hand: 'L', chain: { id: 7, index: i, count: 3 } }));
  const r = rig(oneNote(notes));
  const a = slot(0, 2), b = slot(0, 0);
  const pad = 50;
  const span = b.y - a.y;                       // 0.1 s between first and last link
  const v = span / 0.1;
  const t0 = 3 - pad / v, t1 = 3.1 + pad / v;
  r.swipe('a', 'L', { x: a.x, y: a.y - pad }, { x: b.x, y: b.y + pad }, t0, t1, 30);
  eq(r.count('cut'), 3, 'all three links cut');
  ok(r.session.notes.every((n) => n.state === 'cut'));
  ok(new Set(r.events.map((e) => e.info.bladeId)).size === 1, 'one blade');
});
test('vertical stack is cut by one swipe', () => {
  const r = rig(oneNote([{ t: 3, lane: 0, row: 0, dir: 'D' }, { t: 3, lane: 0, row: 1, dir: 'D' }]));
  const a = slot(0, 1), b = slot(0, 0);
  r.swipe('a', 'L', { x: a.x, y: a.y - 60 }, { x: b.x, y: b.y + 60 }, 2.95, 3.05, 20);
  eq(r.count('cut'), 2);
});
test('double: two blades cut the left and the right note', () => {
  const r = rig(oneNote([{ t: 3, lane: 0, row: 1, dir: 'DL' }, { t: 3, lane: 3, row: 1, dir: 'DR' }]));
  const s1 = through(slot(0, 1), U('DL')), s2 = through(slot(3, 1), U('DR'));
  // interleave the samples of both blades
  r.tracker.start('L1', 'L', s1.a.x, s1.a.y, 3 - s1.dur / 2);
  r.tracker.start('R1', 'R', s2.a.x, s2.a.y, 3 - s2.dur / 2);
  for (let i = 1; i <= 12; i++) {
    const f = i / 12;
    r.tracker.move('L1', s1.a.x + (s1.b.x - s1.a.x) * f, s1.a.y + (s1.b.y - s1.a.y) * f, 3 - s1.dur / 2 + s1.dur * f);
    r.tracker.move('R1', s2.a.x + (s2.b.x - s2.a.x) * f, s2.a.y + (s2.b.y - s2.a.y) * f, 3 - s2.dur / 2 + s2.dur * f);
  }
  r.step(3.1);
  eq(r.count('cut'), 2);
  const blades = new Set(r.events.map((e) => e.info.bladeId));
  eq(blades.size, 2, 'two blades');
});
test('one segment never cuts the same note twice; later segments cannot re-cut it', () => {
  const r = rig(oneNote({ t: 3, lane: 1, row: 1, dir: 'ANY' }));
  const c = slot(1, 1);
  // one long segment (2 samples) through the note
  r.tracker.start('a', 'L', c.x, c.y - 120, 2.95);
  r.tracker.move('a', c.x, c.y + 120, 3.05);
  const segs = r.tracker.drain();
  eq(segs.length, 1);
  let ev = r.session.update(3.05, [segs[0], segs[0]], P);
  eq(ev.filter((e) => e.type === 'cut').length, 1, 'cut once');
  r.tracker.move('a', c.x, c.y - 120, 3.1);
  ev = r.session.update(3.1, r.tracker.drain(), P);
  eq(ev.length, 0, 'no re-cut');
  eq(r.session.hits, 1); eq(r.session.judged, 1);
});
test('follow-through of a good cut does not bad-cut the next note', () => {
  // note A (D) at 3.0, note B (U) at 3.1 in the slot just below: the swipe that cuts A continues
  // downward through B's core with the wrong direction.
  const r = rig(oneNote([{ t: 3, lane: 1, row: 1, dir: 'D' }, { t: 3.1, lane: 1, row: 0, dir: 'U' }]));
  const a = slot(1, 1), b = slot(1, 0);
  r.swipe('a', 'L', { x: a.x, y: a.y - 70 }, { x: b.x, y: b.y + 40 }, 2.95, 3.08, 30);
  eq(r.count('cut'), 1); eq(r.count('bad'), 0);
  eq(r.session.notes[1].state, 'incoming');
});
test('swiping empty space costs nothing', () => {
  const r = rig(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' }));
  r.swipe('a', 'L', { x: 5, y: 5 }, { x: 300, y: 20 }, 2.9, 3.0, 20);
  eq(r.events.length, 0); eq(r.session.energy, ENERGY.START);
});

// ---------------------------------------------------------------------------
// Combo, multiplier, energy, fail
function cutAt(r, t, lane, row, dir, id) {
  const s = through(slot(lane, row), U(dir));
  return r.swipe(id, lane < 2 ? 'L' : 'R', s.a, s.b, t - s.dur / 2, t + s.dur / 2);
}
test('multiplier climbs x1→x2→x4→x8 with good cuts; miss drops one level and resets combo', () => {
  const notes = [];
  for (let i = 0; i < 20; i++) notes.push({ t: 3 + i * 0.5, lane: 1, row: 1, dir: 'D' });
  notes.push({ t: 14, lane: 1, row: 1, dir: 'D' });       // will be missed
  const r = rig(oneNote(notes, { musicEnd: 16 }));
  const seen = [];
  for (let i = 0; i < 20; i++) { cutAt(r, 3 + i * 0.5, 1, 1, 'D', `c${i}`); seen.push(r.session.multiplier); }
  eq(seen[1], 2, 'x2 after 2'); eq(seen[5], 4, 'x4 after 2+4'); eq(seen[13], 8, 'x8 after 2+4+8');
  eq(r.session.combo, 20);
  r.step(14.5);
  eq(r.count('miss'), 1); eq(r.session.combo, 0); eq(r.session.multiplier, 4, 'dropped one level');
  eq(r.session.maxCombo, 20); eq(r.session.multProgress, 0);
});
test('weak cuts grow the multiplier more slowly', () => {
  const r = rig(oneNote([0, 1, 2, 3].map((i) => ({ t: 3 + i * 0.5, lane: 1, row: 1, dir: 'D' }))));
  // late, off-center cuts → score < GOOD_CUT_SCORE → +0.5 progress each
  for (let i = 0; i < 2; i++) {
    const t = 3 + i * 0.5 + DIFFICULTY.easy.windowLate - 0.01;
    const c = slot(1, 1);
    const s = through({ x: c.x + P.radius * 0.85, y: c.y }, U('D'), 40, 4000);
    r.swipe(`w${i}`, 'L', s.a, s.b, t - s.dur / 2, t + s.dur / 2, 8);
    ok(r.session.notes[i].score < SCORING.GOOD_CUT_SCORE, `weak score ${r.session.notes[i].score}`);
  }
  eq(r.session.multiplier, 1, 'still x1 after two weak cuts');
  near(r.session.multProgress, 0.5, 1e-9);
});
test('points = cut score × multiplier', () => {
  const r = rig(oneNote([0, 1, 2].map((i) => ({ t: 3 + i * 0.5, lane: 1, row: 1, dir: 'D' }))));
  let expected = 0;
  for (let i = 0; i < 3; i++) {
    const m = r.session.multiplier;
    cutAt(r, 3 + i * 0.5, 1, 1, 'D', `p${i}`);
    expected += r.session.notes[i].score * m;
  }
  eq(r.session.score, expected);
});
test('energy: misses drain (scaled by difficulty) and fail at 0; noFail keeps playing', () => {
  const notes = [];
  for (let i = 0; i < 12; i++) notes.push({ t: 3 + i * 0.4, lane: 1, row: 1, dir: 'D' });
  for (const diffId of ['easy', 'hard']) {
    const r = rig(oneNote(notes, { difficulty: diffId, musicEnd: 9 }), { difficulty: diffId });
    let failed = false;
    for (let t = 2; t < 9 && !failed; t += 1 / 60) { r.step(t); failed = r.session.failed; }
    const expectMisses = Math.ceil(ENERGY.START / (ENERGY.MISS * DIFFICULTY[diffId].energyPenaltyScale) - 1e-9);
    ok(failed, `${diffId} failed`); eq(r.session.misses, expectMisses, `${diffId} misses before fail`);
    eq(r.count('fail'), 1, 'one fail event');
    eq(r.session.update(9, [], P).length, 0, 'no events after fail');
    const rn = rig(oneNote(notes, { difficulty: diffId, musicEnd: 9 }), { difficulty: diffId, noFail: true });
    for (let t = 2; t < 13; t += 1 / 60) rn.step(t);
    ok(!rn.session.failed, 'noFail never fails'); eq(rn.session.energy, 0);
    ok(rn.session.finished, 'noFail run finishes'); eq(rn.session.misses, 12);
  }
});
test('energy: hits refill, capped at MAX', () => {
  const notes = [];
  for (let i = 0; i < 40; i++) notes.push({ t: 3 + i * 0.3, lane: 1, row: 1, dir: 'D' });
  const r = rig(oneNote(notes, { musicEnd: 16 }));
  for (let i = 0; i < 40; i++) cutAt(r, 3 + i * 0.3, 1, 1, 'D', `e${i}`);
  eq(r.session.energy, ENERGY.MAX);
});
test('bad cut drains energy and breaks the streak', () => {
  const r = rig(oneNote([{ t: 3, lane: 1, row: 1, dir: 'D' }, { t: 3.5, lane: 1, row: 1, dir: 'D' }]));
  cutAt(r, 3, 1, 1, 'D', 'g');
  const e0 = r.session.energy;
  cutAt(r, 3.5, 1, 1, 'U', 'b');
  eq(r.count('bad'), 1); eq(r.session.combo, 0);
  near(r.session.energy, e0 - ENERGY.BAD_CUT * DIFFICULTY.easy.energyPenaltyScale, 1e-9);
});

// ---------------------------------------------------------------------------
// Scoring math, results, finish
test('cutScore components', () => {
  const d = DIFFICULTY.easy;
  eq(cutScore(0, 0, false, 0, d).score, 100);
  eq(cutScore(SCORING.TIMING_FULL_WITHIN, SCORING.ANGLE_FULL_WITHIN_DEG, false, SCORING.CENTER_FULL_WITHIN, d).score, 100);
  eq(cutScore(-d.windowEarly, 0, false, 0, d).timing, SCORING.TIMING_MIN);
  eq(cutScore(d.windowLate, 0, false, 0, d).timing, SCORING.TIMING_MIN);
  eq(cutScore(0, HIT.DIR_TOLERANCE_DEG, false, 0, d).angle, SCORING.ANGLE_MIN);
  eq(cutScore(0, 170, true, 0, d).angle, SCORING.ANGLE_MAX);
  eq(cutScore(0, 0, false, 1, d).center, SCORING.CENTER_MIN);
  eq(cutScore(-d.windowEarly, HIT.DIR_TOLERANCE_DEG, false, 1, d).score, SCORING.TIMING_MIN + SCORING.ANGLE_MIN + SCORING.CENTER_MIN);
});
test('rank and quality thresholds', () => {
  eq(rankFor(100), 'SS'); eq(rankFor(93), 'SS'); eq(rankFor(92.99), 'S'); eq(rankFor(86), 'S');
  eq(rankFor(76), 'A'); eq(rankFor(64), 'B'); eq(rankFor(50), 'C'); eq(rankFor(49.9), 'D'); eq(rankFor(0), 'D');
  eq(qualityFor(100), 'perfect'); eq(qualityFor(90), 'perfect'); eq(qualityFor(89), 'great');
  eq(qualityFor(75), 'great'); eq(qualityFor(55), 'good'); eq(qualityFor(54), 'ok');
});
test('results: accuracy over all notes, full combo, finish time', () => {
  const notes = [0, 1, 2, 3].map((i) => ({ t: 3 + i * 0.5, lane: 1, row: 1, dir: 'D' }));
  const r = rig(oneNote(notes, { musicEnd: 6 }));
  for (let i = 0; i < 3; i++) cutAt(r, 3 + i * 0.5, 1, 1, 'D', `r${i}`);
  r.step(4.9);                                                     // 4th note missed
  const end = Math.max(4.5 + DIFFICULTY.easy.windowLate, 6) + PLAY.END_PAD;
  near(r.session.endTime, end, 1e-9);
  r.step(end - 0.01); ok(!r.session.finished, 'not yet');
  r.step(end + 0.01); ok(r.session.finished, 'finished'); eq(r.count('finish'), 1);
  const res = r.session.results();
  const sum = r.session.notes.reduce((a, n) => a + (n.score || 0), 0);
  near(res.accuracy, Math.round(sum / 400 * 100 * 100) / 100, 1e-9);
  eq(res.hits, 3); eq(res.misses, 1); eq(res.total, 4); eq(res.fullCombo, false); eq(res.rank, rankFor(sum / 4));
  eq(r.session.hud().accuracy, Math.round(sum / 4 * 10) / 10, 'running accuracy over judged notes');
});
test('visibleNotes: incoming within leadTime and recently judged only', () => {
  const notes = [{ t: 3, lane: 1, row: 1, dir: 'D' }, { t: 8, lane: 1, row: 1, dir: 'D' }];
  const r = rig(oneNote(notes, { musicEnd: 10 }));
  let v = r.session.visibleNotes(1.0);
  eq(v.length, 1, 'only the first within leadTime');
  r.step(3.5);                                           // first missed
  v = r.session.visibleNotes(3.5);
  ok(v.includes(r.session.notes[0]), 'missed note still visible briefly');
  r.step(4.5);
  v = r.session.visibleNotes(4.5);
  ok(!v.includes(r.session.notes[0]), 'gone later');
});
test('BladeTracker: direction and speed over the smoothing span', () => {
  const tr = new BladeTracker();
  tr.start('x', 'L', 100, 100, 1);
  let seg;
  for (let i = 1; i <= 10; i++) seg = tr.move('x', 100 + i * 10, 100, 1 + i * 0.005);   // 2000 px/s to the right
  near(seg.dirX, 1, 1e-9); near(seg.dirY, 0, 1e-9); near(seg.speed, 2000, 1);
  eq(tr.drain().length, 10);
  tr.end('x', 1.06); tr.prune(1.5); eq(tr.list().length, 0, 'faded blade removed');
});

// ---------------------------------------------------------------------------
for (const [name, fn] of audioClockTests(assert)) test(name, fn);
for (const [name, fn] of storageTests(assert)) test(name, fn);

// ---------------------------------------------------------------------------
const filter = process.argv[2];
let pass = 0, fail = 0;
const t0 = Date.now();
for (const { name, fn } of tests) {
  if (filter && !name.includes(filter)) continue;
  try {
    await fn();
    pass++;
    console.log(`  ok  ${name}`);
  } catch (e) {
    fail++;
    console.log(`FAIL  ${name}\n      ${e instanceof AssertionError ? e.message : e.stack}`);
  }
}
console.log(`\n${pass} passed, ${fail} failed (${Date.now() - t0} ms)`);
process.exit(fail ? 1 : 0);
