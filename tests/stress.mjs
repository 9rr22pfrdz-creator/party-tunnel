// node tests/stress.mjs [seeds] — the autoplay bot + session on random charts of every difficulty,
// at tempos that push the thumbs to the shortest rest allowed (SPEC v1.1 addendum). Exit code 1 if
// a single note is lost.
import { DIFFICULTY_ORDER } from '../js/config.js';
import { simulateBot, makeProjector } from './helpers.mjs';
import { TIGHT_TEMPOS, makeChart, minThumbGap } from './synth.mjs';

const seeds = +process.argv[2] || 4;
let lost = 0;
for (const diff of DIFFICULTY_ORDER) {
  let worst = 100, notes = 0, frames = 0, miss = 0, bad = 0, gap = Infinity;
  for (let seed = 1; seed <= seeds; seed++) for (const bpm of TIGHT_TEMPOS) for (const [w, h, fps] of [[844, 390, 60], [390, 844, 60], [667, 375, 30]]) {
    const map = makeChart(diff, { seed, seconds: 60, bpm });
    gap = Math.min(gap, minThumbGap(map.notes).gap);
    const r = simulateBot(map, diff, { projector: makeProjector(w, h), fps, jitter: fps === 30 ? 0.01 : 0 });
    worst = Math.min(worst, r.results.accuracy); notes += r.session.total; frames += r.frames;
    miss += r.counts.miss; bad += r.counts.bad;
  }
  lost += miss + bad;
  console.log(`${diff.padEnd(7)} ${notes} notes, ${frames} frames, shortest thumb rest ${gap.toFixed(3)} s: miss ${miss}, bad ${bad}, worst accuracy ${worst}`);
}
process.exit(lost ? 1 : 0);
