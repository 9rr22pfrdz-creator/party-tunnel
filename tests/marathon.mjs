// The marathon: its order, where one song leaves and the next comes in, what a mistake costs, the points nobody will reach, the saves.
import { DIFFICULTY, DIFFICULTY_ORDER, HIT, MARATHON, SCORING } from '../js/config.js';
import { Session } from '../js/game/session.js';
import { createRun, marathonSongs, mixPoints, nextBar, notesOf, perfectScore, shorten } from '../js/game/marathon.js';
import { cleanCatalog } from '../js/game/catalog.js';
import { loadJSON, makeProjector, simulateBot } from './helpers.mjs';

const R = MARATHON.RULES;
const has = (song, d) => song.difficulties.some((x) => x.id === d);
const chart = (n, gap = 0.5) => ({ song: 'x', difficulty: 'hard', bpm: 120, leadTime: DIFFICULTY.hard.leadTime, duration: 3 + n * gap + 2, musicEnd: 3 + n * gap + 1, beats: [], downbeats: Array.from({ length: Math.ceil(n * gap / 2) + 3 }, (_, i) => i * 2), sections: [], events: [],
  notes: Array.from({ length: n }, (_, i) => ({ id: i, t: 3 + i * gap, lane: i % 2 ? 2 : 1, row: 0, hand: i % 2 ? 'R' : 'L', dir: i % 4 < 2 ? 'D' : 'U' })) });
/** A note cut perfectly, a note lost. */
const hit = (s, n) => s._judgeCut(n, { bladeId: 1, x0: 0, y0: 0, x1: 0, y1: 0 }, { tScore: n.t, tWin: n.t, perp: 0, x: 0, y: 0, cx: 0, cy: 0 }, 0, 0, 1, 50, () => {});
const miss = (s, n) => s._judgeMiss(n, n.t, () => {});

export function marathonTests({ ok, eq }) {
  const json = loadJSON('songs.json'), songs = cleanCatalog(json), map = (id, d) => loadJSON(`maps/${id}.${d}.json`);
  return [
    ['marathon: every song of the catalog once, on every difficulty; a list that is damaged or missing still gives one', () => {
      ok(json.marathon.edition >= 1);
      eq([...json.marathon.songs].sort().join(), songs.map((s) => s.id).sort().join(), 'a song was added or taken away: write it in "marathon" and raise its edition');
      for (const d of DIFFICULTY_ORDER) eq(marathonSongs(json, songs, d).map((s) => s.id).join(), songs.every((s) => has(s, d)) ? json.marathon.songs.join() : '', `${d}: all of them, or no marathon on a level that only some have`);
      for (const d of DIFFICULTY_ORDER.slice(0, 5)) ok(songs.every((s) => has(s, d)), `${d} is on every song`);
      eq(marathonSongs({}, songs, 'easy').length, songs.length);
      eq(marathonSongs({ marathon: { songs: ['nope', 'dubstep', 'dubstep'] } }, songs, 'easy').length, 1);
    }],
    ['marathon: every song comes in with time to breathe, leaves after its last note, and never plays on in silence', () => {
      for (const s of songs) for (const d of DIFFICULTY_ORDER) if (has(s, d)) {
        const m = map(s.id, d), p = mixPoints(m, d), first = m.notes[0].t, last = m.notes[m.notes.length - 1].t, k = `${s.id} ${d}`, bar = 240 / m.bpm;
        ok(first - p.into >= MARATHON.REST_S - 1e-6 && first - p.into >= 0.9 * m.leadTime - 1e-6, `${k}: ${(first - p.into).toFixed(2)} s before the first note`);
        ok(first - p.into < 4.2 && p.into > -bar, `${k}: comes in at ${p.into}`);
        ok(p.out >= last + DIFFICULTY[d].windowLate + HIT.TOUCH_DELAY_S && p.out - last < 2.5, `${k}: leaves ${(p.out - last).toFixed(2)} s after the last note`);
        ok(p.out <= m.musicEnd + 0.6, `${k}: ${(p.out - m.musicEnd).toFixed(2)} s after the music`);      // drumandbass is struck to its very end: the next song comes two beats after the last stroke
        const near = m.downbeats.reduce((a, b) => (Math.abs(b - p.out) < Math.abs(a - p.out) ? b : a)), q = Math.abs(p.out - near) / (bar / 4);
        ok(Math.abs(q - Math.round(q)) < 0.12, `${k}: leaves on a beat (${q.toFixed(2)})`);
        ok(nextBar(m, p.out + 5) >= p.out + 5 && nextBar(m, p.out + 5) < p.out + 5 + bar * 1.1, k);
      }
    }],
    ['marathon: who never misses and always cuts perfectly gets exactly the points to aspire to', () => {
      const m = chart(400), two = [1, 2].map((i) => ({ id: `s${i}`, difficulties: [{ id: 'hard', noteCount: 400 }] })), run = createRun({ songs: two, diffId: 'hard' });
      eq(run.perfect, perfectScore(800)); eq(notesOf(two, 'hard'), 800);
      for (let i = 0; i < 2; i++) { const s = run.begin(m); for (const n of s.notes) hit(s, n); if (!i) run.step(); }
      eq(run.session.score, run.perfect); eq(run.session.multiplier, 16); eq(run.session.maxCombo, 800, 'the streak goes on over the change');
      const by = (n) => { let sum = 0, lev = 0, pr = 0; for (let i = 0; i < n; i++) { sum += R.levels[lev]; if (lev < R.steps.length && ++pr >= R.steps[lev]) { lev++; pr = 0; } } return sum * SCORING.MAX_CUT; };
      for (const n of [0, 1, 2, 3, 6, 14, 15, 64, 164, 165, 5000]) eq(perfectScore(n), by(n), `${n} notes`);
    }],
    ['marathon: a mistake empties one notch and takes the multiplier back to x1; four in a row end it; about seventy cuts give a notch back', () => {
      const run = createRun({ songs: [{ id: 'a', difficulties: [{ id: 'hard', noteCount: 300 }] }], diffId: 'hard' }), s = run.begin(chart(300)), N = s.notes;
      eq(s.energy, 1); for (let i = 0; i < 80; i++) hit(s, N[i]);
      eq(s.multiplier, 12); eq(s.energy, 1);
      miss(s, N[80]); eq(s.multiplier, 1); eq(s.combo, 0); ok(Math.abs(s.energy - 0.75) < 1e-9); ok(!s.failed);
      let n = 0; while (s.energy < 1 - 1e-9) hit(s, N[81 + n++]);
      ok(n >= 55 && n <= 90, `${n} cuts for a notch`);
      for (let i = 0; i < 4; i++) { ok(!s.failed, `${i} mistakes`); miss(s, N[200 + i]); }
      ok(s.failed || s.energy <= 0, 'four');
      const plain = new Session(chart(20), { difficulty: 'hard' }); for (let i = 0; i < 15; i++) hit(plain, plain.notes[i]);
      eq(plain.multiplier, 8); miss(plain, plain.notes[15]); eq(plain.multiplier, 4, 'a normal song is as before: one level');
    }],
    ['marathon: the real game played by the bot over three songs: points, streak and energy go on; results say where it ended', () => {
      const all = marathonSongs(json, songs, 'expert'), run = createRun({ songs: all, diffId: 'expert', from: 16 });
      for (let i = 0; i < 3; i++) {
        const before = run.session && { score: run.session.score, combo: run.session.combo }, s = run.begin(shorten(map(run.song.id, 'expert'), 10));
        if (before) { eq(s.score, before.score); eq(s.combo, before.combo); }
        simulateBot({}, 'expert', { session: s, projector: makeProjector(390, 844) });
        eq(s.misses + s.badCuts, 0, run.song.id); ok(s.finished, 'finished');
        if (i < 2) { eq(run.results(1e9).done, false); eq(run.results(1e9).song, 17 + i); run.step(); }
      }
      const r = run.results(1e9);
      eq(r.done, true); eq(r.song, 19); eq(r.of, 19); eq(r.errors, 0); eq(r.maxCombo, r.hits); ok(r.share > 0 && r.share < 0.2 && r.score === run.session.score);
    }],
    ['marathon: the best runs are kept by difficulty and by edition, ten at most, and damaged ones are dropped', async () => {
      const m = new Map(), ls = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
      globalThis.window = globalThis.window || {};
      Object.defineProperty(window, 'localStorage', { value: ls, configurable: true, writable: true });
      const { createStorage } = await import('../js/storage.js');
      let s = createStorage('run.key'); const one = (score, more) => ({ score, song: 3, of: 19, at: 0.4, accuracy: 91, maxCombo: 50, errors: 4, ...more });
      eq(s.addRun(1, 'easy', one(500)).newRecord, true); eq(s.addRun(1, 'easy', one(400)).newRecord, false); eq(s.addRun(1, 'easy', one(500)).newRecord, false, 'the same points are no record'); eq(s.addRun(1, 'easy', one(900)).place, 1);
      for (let i = 0; i < 12; i++) s.addRun(1, 'easy', one(1000 + i));
      eq(s.addRun(1, 'easy', one(10)).place, null);
      s.addRun(2, 'easy', one(7)); s = createStorage('run.key');
      eq(s.getRuns(1).easy.length, 10); eq(s.getRuns(1).easy[0].score, 1011); eq(s.getRuns(2).easy[0].score, 7); eq(s.getRuns(3).easy, undefined);
      ls.setItem('run.key', JSON.stringify({ schema: 1, runs: { '1:hard': [null, { score: 'x' }, one(5, { song: -3, at: 9, accuracy: 400 })], 'bad key': [one(3)], '1:easy': 'no' } }));
      s = createStorage('run.key'); const g = s.getRuns(1);
      eq(Object.keys(g).join(), 'hard'); eq(g.hard.length, 1); eq(g.hard[0].song, 1); eq(g.hard[0].at, 1); eq(g.hard[0].accuracy, 100);
      ls.setItem('run.key', JSON.stringify({ schema: 1, best: {} })); eq(JSON.stringify(createStorage('run.key').getRuns(1)), '{}', 'a save of before the marathon');
    }],
  ];
}
