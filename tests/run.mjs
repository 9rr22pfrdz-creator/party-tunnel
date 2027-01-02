// Party Tunnel — core tests (no dependencies).   node tests/run.mjs [filter]   or, to run four parts at the same time, [1/4] … [4/4]
import { DIRS, DIFFICULTY, DIFFICULTY_ORDER, HIT, SCORING, ENERGY, PLAY, WORLD, COLORS, cutCue, noteZ } from '../js/config.js';
import { Session, REPEAT_ERROR_COST, cutScore, rankFor, qualityFor } from '../js/game/session.js';
import { BladeTracker } from '../js/game/blades.js';
import { rig, through, simulateBot, loadJSON, listCharts, chartDifficulty, oneNote, makeProjector } from './helpers.mjs';
import { DENSITY, TIGHT_TEMPOS, makeChart, minThumbGap, swingsOf } from './synth.mjs';
import { audioClockTests } from './audio-clock.mjs';
import { storageTests } from './storage.mjs';
import { practiceTests } from './practice.mjs';
import { catalogTests } from './catalog.mjs';
import { inputTests } from './input.mjs';
import { nativeTests } from './native.mjs';
import { viewTests } from './view.mjs';
import { i18nTests } from './i18n.mjs';
import { worldTests } from './worlds.mjs';
import { marathonTests } from './marathon.mjs';

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
const skipped = [];                    // charts of songs.json that do not exist yet: reported at the end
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
for (const diff of DIFFICULTY_ORDER) {
  test(`bot: test-map (${diff}) all cut, accuracy >= 97`, () => {
    const map = { ...loadJSON('dev/test-map.json'), leadTime: DIFFICULTY[diff].leadTime };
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
/** What must hold on any chart: the bot cuts it all, and the timing windows of a thumb never overlap. */
function chartChecks(map, diff, minGapWanted) {
  for (const proj of [makeProjector(844, 390), makeProjector(390, 844)]) {
    const { counts, results, session } = simulateBot(map, diff, { projector: proj });
    eq(counts.miss, 0, `misses (${proj.W}x${proj.H})`); eq(counts.bad, 0, `bad cuts (${proj.W}x${proj.H})`);
    eq(results.hits, session.total, 'hits');
    ok(results.accuracy >= 95, `accuracy ${results.accuracy} (${proj.W}x${proj.H})`);
  }
  const { gap, at } = minThumbGap(map.notes);
  ok(gap > minGapWanted, `same-thumb pause of ${gap.toFixed(3)} s before t=${at}, needs more than ${minGapWanted}`);
  for (const n of map.notes) if (n.chain) ok(n.chain.count >= 2 && n.chain.count <= 5, `chain of ${n.chain.count} at t=${n.t}`);
}
const { charts, orphans } = listCharts();
for (const c of charts) {
  if (!c.exists) { skipped.push(c.file); continue; }
  test(`chart: ${c.file} all cut by the bot, no overlapping windows`, () => {
    const map = loadJSON(c.file);
    eq(map.song, c.song, 'song id'); eq(chartDifficulty(map), c.diff, 'difficulty id');
    const mid = map.ladder > 1 && c.diff === 'expertplus' ? 1.3 : DIFFICULTY[c.diff].leadTime;       // LEAD_BASE2 in tools/validate_maps.py
    ok(map.leadTime >= 0.85 * mid && map.leadTime <= 1.24 * mid, `leadTime ${map.leadTime} near the one of the level`);
    chartChecks(map, c.diff, DIFFICULTY[c.diff].windowEarly);
  });
}
for (const diff of DIFFICULTY_ORDER) {
  test(`chart: synthetic (${diff}) at full density all cut by the bot`, () => {
    let gap = Infinity;
    for (const bpm of TIGHT_TEMPOS) for (let seed = 1; seed <= 3; seed++) {
      const map = makeChart(diff, { seed, seconds: 45, bpm });
      chartChecks(map, diff, DENSITY[diff].rest - 0.002);
      gap = Math.min(gap, minThumbGap(map.notes).gap);
      const rate = (swingsOf(map.notes, 'L').length + swingsOf(map.notes, 'R').length) / 41;
      ok(Math.abs(rate / DENSITY[diff].swings - 1) < 0.15, `density ${rate.toFixed(2)} swings/s`);
    }
    ok(gap < DENSITY[diff].rest * 1.12, `the charts really reach the shortest rest (${gap.toFixed(3)} s)`);
  });
}

// ---------------------------------------------------------------------------
// Difficulty table
test('difficulty: six levels, each faster and stricter than the one before', () => {
  eq(DIFFICULTY_ORDER.join(), 'easy,normal,hard,expert,expertplus,insane');
  eq(Object.keys(DIFFICULTY).sort().join(), [...DIFFICULTY_ORDER].sort().join(), 'order lists every entry');
  for (let i = 0; i < DIFFICULTY_ORDER.length; i++) {
    const d = DIFFICULTY[DIFFICULTY_ORDER[i]], p = i ? DIFFICULTY[DIFFICULTY_ORDER[i - 1]] : null;
    eq(d.id, DIFFICULTY_ORDER[i]); ok(d.label, 'label');
    if (!p) continue;
    ok(d.leadTime < p.leadTime && d.windowEarly < p.windowEarly && d.windowLate < p.windowLate, `${d.id} is stricter`);
    ok(d.energyPenaltyScale >= p.energyPenaltyScale, `${d.id} errors cost at least as much`);
  }
});
test('difficulty: a window never opens before the previous note of the same thumb', () => {
  for (const id of DIFFICULTY_ORDER) {
    ok(DIFFICULTY[id].windowEarly < DENSITY[id].rest, `${id}: windowEarly ${DIFFICULTY[id].windowEarly} vs rest ${DENSITY[id].rest}`);
  }
});
test('color shift: starts after the note is visible and before it can be cut, never later on easier levels', () => {
  let prev = Infinity;
  for (const id of DIFFICULTY_ORDER) {
    const d = DIFFICULTY[id];
    ok(d.colorShift > d.windowEarly && d.colorShift < d.leadTime, `${id}: windowEarly < colorShift < leadTime`);
    ok(d.colorShift <= prev, `${id}: not longer than the easier level`);
    prev = d.colorShift;
    eq(new Session(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' }), { difficulty: id }).colorShift, d.colorShift, 'session.colorShift');
    const cue = (tu) => cutCue(tu, d.colorShift, d.windowEarly);
    eq(cue(d.colorShift), 0, 'dark before the start'); eq(cue(d.windowEarly), 1, 'full exactly when a cut starts to count'); ok(cue(d.windowEarly + 0.01) < 1, 'never full before'); eq(cue(-0.1), 1, 'full to the end');
    let m = -1;
    for (let tu = d.colorShift + 0.1; tu >= -0.1; tu -= 0.01) { const v = cue(tu); ok(v >= m && v >= 0 && v <= 1, 'monotonic'); m = v; }
  }
  ok(DIFFICULTY.expert.colorShift < DIFFICULTY.hard.colorShift, 'shorter cue on Esperto');
});
test('an unknown difficulty plays as the easiest one', () => {
  for (const d of ['nope', undefined, null]) eq(new Session(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' }, { difficulty: d }), { difficulty: d }).difficulty, 'easy');
});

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
for (const diffId of DIFFICULTY_ORDER) {
  const D = DIFFICULTY[diffId];
  test(`timing (${diffId}): just inside the early edge cuts`, () => {
    const r = timingCase(diffId, -D.windowEarly + 0.008);
    eq(r.session.notes[0].state, 'cut');
    const sc = r.session.notes[0].score;
    ok(sc < 90, `early edge score ${sc}`);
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
test('the beat falls on the perfect point: same place on the screen on every level, a little farther than the glass', () => {
  ok(WORLD.HIT_Z < 0, 'farther than the glass');
  for (const id of DIFFICULTY_ORDER) {
    const d = DIFFICULTY[id], from = noteZ(d.windowEarly, d.leadTime), to = noteZ(-d.windowLate, d.leadTime);
    eq(noteZ(0, d.leadTime), WORLD.HIT_Z, id);
    ok(from > -7.8 && from < -6 && to > 4 && to < 6, `${id}: a cut counts from ${from.toFixed(2)} to ${to.toFixed(2)} m`);
    ok(d.windowEarly * SCORING.WORD_FROM > SCORING.TIMING_FULL_WITHIN && d.windowLate * SCORING.WORD_FROM > SCORING.TIMING_FULL_WITHIN, `${id}: never a word on full points`);
  }
});
test('EARLY and LATE only close to the edges of the window, and the cut keeps its points', () => {
  for (const id of DIFFICULTY_ORDER) {
    const D = DIFFICULTY[id], info = (dt) => timingCase(id, dt).events.find((e) => e.type === 'cut').info;
    eq(info(0).word, null, id); eq(info(-SCORING.TIMING_FULL_WITHIN).word, null, id); eq(info(SCORING.TIMING_FULL_WITHIN).word, null, id);
    for (const [dt, word] of [[-D.windowEarly + 0.008, 'EARLY'], [D.windowLate - 0.008, 'LATE']]) { const i = info(dt); eq(i.word, word, id); ok(i.score > 0 && i.points > 0, 'points'); ok(COLORS.WORD[word], 'colour'); }
  }
});
test('a wrong swipe as soon as the block lights up does nothing (the tail of the cut before); later it breaks it', () => {
  for (const id of DIFFICULTY_ORDER) {
    const E = DIFFICULTY[id].windowEarly;
    for (const [dt, state] of [[-E * (1 + HIT.BAD_CUT_EARLY) / 2, 'missed'], [-E * HIT.BAD_CUT_EARLY + 0.012, 'bad']]) {
      const r = rig(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' }, { difficulty: id }), { difficulty: id }), s = through(slot(1, 1), U('U'), 40, 9000), tc = 3 + dt;
      r.step(tc - 0.3); r.swipe('a', 'L', s.a, s.b, tc - s.dur / 2, tc + s.dur / 2, 8); r.step(3.6);
      eq(r.session.notes[0].state, state, `${id}, ${dt.toFixed(3)} s`);
    }
  }
});
test('on its beat a block gives full points where it is drawn and where its circle is', () => {
  for (const id of DIFFICULTY_ORDER) for (const [lane, row] of [[0, 0], [3, 2], [1, 1]]) for (const dir of ['U', 'D', 'L', 'R']) {
    for (const c of [slot(lane, row), P.project(lane, row, WORLD.HIT_Z)]) {
      const r = rig(oneNote({ t: 3, lane, row, dir }, { difficulty: id }), { difficulty: id }), s = through(c, U(dir), 70, 2500);
      r.step(2.7); r.swipe('a', lane < 2 ? 'L' : 'R', s.a, s.b, 3 - s.dur / 2, 3 + s.dur / 2, 8); r.step(3.6);
      eq(r.session.notes[0].score, 100, `${id} ${lane}/${row} ${dir}`);
    }
  }
});
test('a level harder than all (none yet): faster blocks, closer cuts, shorter times: everything still holds', () => {
  // the hardest charts there are, a quarter faster
  const D = { ...DIFFICULTY.expertplus, id: 'extreme', leadTime: 0.8, windowEarly: 0.10, windowLate: 0.126, colorShift: 0.29 }, q = 1.25;
  for (const song of ['cybermetal', 'electrohouse', 'papercomet']) {
    const m = loadJSON(`maps/${song}.expertplus.json`), notes = m.notes.map((n) => ({ ...n, t: n.t / q })), map = { ...m, leadTime: D.leadTime, duration: m.duration / q, musicEnd: (m.musicEnd || m.duration) / q, notes };
    ok(D.windowEarly < minThumbGap(notes).gap, `${song}: windowEarly ${D.windowEarly} vs gap ${minThumbGap(notes).gap}`);
    for (const pr of [makeProjector(844, 390), makeProjector(390, 844)]) {
      const { counts, results, session } = simulateBot(map, D, { projector: pr });
      eq(counts.miss + counts.bad, 0, `${song}: errors`); eq(results.hits, session.total); ok(results.accuracy >= 95, `${song}: accuracy ${results.accuracy}`);
    }
  }
});
test('miss is judged after t + windowLate, once no touch can still be on its way', () => {
  const r = rig(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' })), end = 3 + DIFFICULTY.easy.windowLate;
  r.step(end + HIT.TOUCH_DELAY_S - 0.001);
  eq(r.count('miss'), 0);
  r.step(end + HIT.TOUCH_DELAY_S + 0.001);
  eq(r.count('miss'), 1); near(r.session.notes[0].judgedAt, end, 1e-9, 'the time of the miss is the end of the window');
});
for (const diffId of DIFFICULTY_ORDER) {
  test(`touch delay (${diffId}): a cut made in time counts even if the game hears of it after the window`, () => {
    const D = DIFFICULTY[diffId], s = through(slot(1, 1), U('D'), 40, 4000), tc = 3 + D.windowLate - 0.012;
    for (const [late, state] of [[0.05, 'cut'], [HIT.TOUCH_DELAY_S + 0.05, 'missed']]) {
      const r = rig(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' }), { difficulty: diffId });
      for (let t = 2.5; t < tc + late; t += 1 / 60) r.step(t);        // the game goes on without knowing
      r.tracker.start('a', 'L', s.a.x, s.a.y, tc - s.dur / 2);
      for (let i = 1; i <= 4; i++) r.tracker.move('a', s.a.x + (s.b.x - s.a.x) * i / 4, s.a.y + (s.b.y - s.a.y) * i / 4, tc - s.dur / 2 + s.dur * i / 4);
      r.step(tc + late); r.step(4);
      eq(r.session.notes[0].state, state, `heard ${late} s later`);
    }
  });
}
test('a thumb that rests on the glass and then flicks through in one frame cuts, at the time of the flick', () => {
  for (const rest of [0.05, 0.3, 1.5]) {
    const c = slot(1, 1), r = rig(oneNote({ t: 3, lane: 1, row: 1, dir: 'D' }), { difficulty: 'expertplus' });
    r.tracker.start('a', 'L', c.x, c.y - 45, 3.008 - rest);           // iOS sends nothing while the thumb is still
    r.tracker.move('a', c.x, c.y + 80, 3.008);
    r.step(3.01); r.step(4);
    eq(r.session.notes[0].state, 'cut', `rested ${rest} s`); ok(r.session.notes[0].score > 90, `rested ${rest} s: score ${r.session.notes[0].score}`);
  }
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
// Five links never fit in a straight line on 4 × 3 slots: the path piles up or drifts sideways.
const FIVE = [
  ['down, tail in the last slot', 'L', 'D', [[0, 2], [0, 1], [0, 0], [0, 0], [0, 0]]],
  ['up, tail in the last slot', 'R', 'U', [[3, 0], [3, 1], [3, 2], [3, 2], [3, 2]]],
  ['whole row', 'R', 'L', [[3, 1], [2, 1], [1, 1], [0, 1], [0, 1]]],
  ['drifting to the next lane', 'L', 'DR', [[0, 2], [0, 1], [1, 1], [1, 0], [1, 0]]],
];
for (const [name, hand, dir, path] of FIVE) {
  test(`5-link chain (${name}) is cut by one straight swipe on every difficulty`, () => {
    for (const diffId of DIFFICULTY_ORDER) for (const proj of [makeProjector(844, 390), makeProjector(390, 844)]) {
      const gap = 0.045;
      const notes = path.map(([lane, row], i) => ({ t: 3 + i * gap, lane, row, dir, hand, chain: { id: 1, index: i, count: 5 } }));
      const r = rig(oneNote(notes, { difficulty: diffId }), { difficulty: diffId, projector: proj });
      const a = proj.slot(...path[0]), b = proj.slot(...path[4]);
      const len = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
      const pad = 55, dur = 0.17, t0 = 3 - 0.03;                  // one natural flick, 0.17 s long
      r.step(2.9);
      r.swipe('a', hand, { x: a.x - ux * pad, y: a.y - uy * pad }, { x: b.x + ux * pad, y: b.y + uy * pad }, t0, t0 + dur, 20);
      r.step(3.6);
      const what = `${diffId} ${proj.W}x${proj.H}`;
      eq(r.count('cut'), 5, `${what}: links cut`); eq(r.count('miss') + r.count('bad'), 0, `${what}: errors`);
      eq(new Set(r.events.map((e) => e.info.bladeId)).size, 1, 'one blade');
      ok(r.session.accuracy > 75, `${what}: accuracy ${r.session.accuracy}`);
    }
  });
}
test('dense Esperto stream: two thumbs that never leave the glass, 10.8 notes/s', () => {
  // 16ths at 162 BPM alternating thumbs: 0.185 s per thumb, each one zigzagging up and down through
  // its slot, with ±25 ms of human timing error; both blades are sampled in the same frames.
  const step = 60 / 162 / 4, N = 96;
  const notes = [];
  for (let i = 0; i < N; i++) notes.push({ t: 3 + i * step, lane: i % 2 ? 2 : 1, row: 1, dir: (i >> 1) % 2 ? 'U' : 'D' });
  for (const amp of [70, 95]) {
    const r = rig(oneNote(notes, { difficulty: 'expert', musicEnd: 14 }), { difficulty: 'expert' });
    let seed = 5;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const thumbs = ['L', 'R'].map((side, h) => ({
      id: `thumb${side}`, side, c: slot(h ? 2 : 1, 1), k: 0, on: false,
      cuts: notes.filter((_, i) => i % 2 === h).map((n) => n.t + (rnd() - 0.5) * 0.05),
    }));
    const half = step;                                            // half a thumb period
    for (let t = 2.8; t < 3 + N * step + 0.4; t += 1 / 120) {
      for (const th of thumbs) {
        const T = th.cuts;
        while (th.k < T.length - 1 && t > (T[th.k] + T[th.k + 1]) / 2) th.k++;
        const a = th.k ? (T[th.k - 1] + T[th.k]) / 2 : T[0] - half;
        const b = th.k < T.length - 1 ? (T[th.k] + T[th.k + 1]) / 2 : T[th.k] + half;
        if (t < a || t > b) continue;
        const y = th.c.y - amp * Math.cos(Math.PI * (t - a) / (b - a)) * (th.k % 2 ? -1 : 1);
        if (!th.on) { r.tracker.start(th.id, th.side, th.c.x, y, t); th.on = true; } else r.tracker.move(th.id, th.c.x, y, t);
      }
      r.step(t);
    }
    eq(r.count('cut'), N, `amplitude ${amp}: cut (miss ${r.count('miss')}, bad ${r.count('bad')})`);
    ok(r.session.accuracy >= 90, `accuracy ${r.session.accuracy}`);
    ok(r.events.every((e) => e.info.side === e.note.hand), 'each thumb cuts its own notes');
  }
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
  for (const diffId of DIFFICULTY_ORDER) {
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
test('one swing = one mistake: a lost 5-link chain never empties the energy bar', () => {
  for (const diffId of DIFFICULTY_ORDER) {
    const notes = [];
    for (let i = 0; i < 14; i++) notes.push({ t: 3 + i * 0.6, lane: 1, row: 1, dir: 'D' });
    for (let i = 0; i < 5; i++) notes.push({ t: 12 + i * 0.045, lane: 0, row: Math.max(0, 2 - i), dir: 'D', chain: { id: 0, index: i, count: 5 } });
    const scale = DIFFICULTY[diffId].energyPenaltyScale;
    const cost = (full) => full * scale * (1 + 4 * REPEAT_ERROR_COST);
    // missed right at the start: far from failing
    let r = rig(oneNote(notes.slice(14), { difficulty: diffId, musicEnd: 14 }), { difficulty: diffId });
    r.step(13);
    eq(r.count('miss'), 5); ok(!r.session.failed, `${diffId}: still playing`);
    near(r.session.energy, ENERGY.START - cost(ENERGY.MISS), 1e-9, `${diffId} energy after a missed chain`);
    // cut the wrong way at x8: one level lost, not four
    r = rig(oneNote(notes, { difficulty: diffId, musicEnd: 14 }), { difficulty: diffId });
    for (let i = 0; i < 14; i++) cutAt(r, 3 + i * 0.6, 1, 1, 'D', `m${i}`);
    eq(r.session.multiplier, 8); eq(r.session.combo, 14);
    const e0 = r.session.energy, a = slot(0, 0), b = slot(0, 2);
    r.swipe('wrong', 'L', { x: a.x, y: a.y + 50 }, { x: b.x, y: b.y - 50 }, 12, 12.16, 20);
    r.step(13);
    ok(r.count('bad') >= 1, 'bad cuts'); eq(r.count('bad') + r.count('miss'), 5, 'all five lost');
    eq(r.session.combo, 0); eq(r.session.multiplier, 4, `${diffId}: one multiplier level`);
    ok(r.session.energy >= e0 - cost(ENERGY.BAD_CUT) - 1e-9, `${diffId}: energy ${e0} → ${r.session.energy}`);
  }
});
test('two separate mistakes still cost two levels', () => {
  const notes = [];
  for (let i = 0; i < 14; i++) notes.push({ t: 3 + i * 0.6, lane: 1, row: 1, dir: 'D' });
  notes.push({ t: 12, lane: 1, row: 1, dir: 'D' }, { t: 12.6, lane: 1, row: 1, dir: 'U' });
  const r = rig(oneNote(notes, { musicEnd: 14 }));
  for (let i = 0; i < 14; i++) cutAt(r, 3 + i * 0.6, 1, 1, 'D', `n${i}`);
  r.step(13);
  eq(r.count('miss'), 2); eq(r.session.multiplier, 2);
});
for (const diffId of DIFFICULTY_ORDER) {
  test(`energy (${diffId}): a player who gets 90 % of the notes survives`, () => {
    // regular mistakes: every 10th swing (chains included) goes by completely
    for (let seed = 1; seed <= 6; seed++) {
      const { session, counts } = simulateBot(makeChart(diffId, { seed, seconds: 60 }), diffId, { skip: (sw) => sw % 10 === 5 });
      ok(counts.miss + counts.bad >= session.total * 0.07, `${counts.miss} misses in ${session.total} notes`);
      ok(!session.failed, `seed ${seed}: failed at ${session.failTime}`);
    }
    // mistakes at random, 1 swing in 10: bad luck may pile them up, but it must stay an exception
    const RUNS = 60;
    let dead = 0;
    for (let k = 0; k < RUNS; k++) {
      let h = 1000 + k * 7919;
      const rnd = () => ((h = (h * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
      const lost = Array.from({ length: 1000 }, () => rnd() < 0.1);
      if (simulateBot(makeChart(diffId, { seed: 1 + (k % 6), seconds: 60 }), diffId, { fps: 40, skip: (sw) => lost[sw] }).session.failed) dead++;
    }
    ok(dead <= RUNS * 0.05, `${dead} of ${RUNS} unlucky runs failed`);
  });
}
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
for (const [name, fn] of practiceTests(assert)) test(name, fn);
for (const [name, fn] of catalogTests(assert)) test(name, fn);
for (const [name, fn] of inputTests(assert)) test(name, fn);
for (const [name, fn] of nativeTests(assert)) test(name, fn);
for (const [name, fn] of viewTests(assert)) test(name, fn);
for (const [name, fn] of await i18nTests(assert)) test(name, fn);
for (const [name, fn] of worldTests(assert)) test(name, fn);
for (const [name, fn] of marathonTests(assert)) test(name, fn);

// ---------------------------------------------------------------------------
const part = /^(\d+)\/(\d+)$/.exec(process.argv[2] || ''), filter = part ? null : process.argv[2];
if (part) tests.splice(0, tests.length, ...tests.filter((_, i) => i % part[2] === part[1] - 1));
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
if (orphans.length) console.log(`\nNOTE  not in songs.json, not tested: ${orphans.join(', ')}`);
if (skipped.length) {
  console.log(`\n!!!! SKIPPED: ${skipped.length} of ${charts.length} charts of songs.json do not exist yet, so they were NOT tested:`);
  for (const f of skipped) console.log(`       ${f}`);
}
console.log(`\n${pass} passed, ${fail} failed, ${skipped.length} charts skipped (${Date.now() - t0} ms)`);
process.exit(fail ? 1 : 0);
