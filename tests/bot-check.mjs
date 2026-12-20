// Plays chart files with the autoplay bot through the real session + blade pipeline and prints
// per-chart stats. Exit code 1 if any chart is not fully cut or accuracy < 97 %.
//   node tests/bot-check.mjs [maps/track1.hard.json ...]     (default: dev/test-map.json + maps/*.json)
import { DIFFICULTY } from '../js/config.js';
import { simulateBot, loadJSON, listMaps, makeProjector } from './helpers.mjs';

const files = process.argv.slice(2).length ? process.argv.slice(2) : ['dev/test-map.json', ...listMaps()];
let bad = 0;
for (const f of files) {
  const map = loadJSON(f);
  const diff = map.difficulty in DIFFICULTY ? map.difficulty : 'easy';
  for (const [w, h, fps] of [[844, 390, 60], [390, 844, 60], [667, 375, 30]]) {
    const { counts, results, session } = simulateBot(map, diff, { projector: makeProjector(w, h), fps, jitter: fps === 30 ? 0.01 : 0 });
    const okRun = counts.miss === 0 && counts.bad === 0 && results.accuracy >= 97 && session.finished;
    if (!okRun) bad++;
    console.log(`${okRun ? 'ok  ' : 'FAIL'} ${f} [${diff}] ${w}x${h}@${fps}: ${session.total} notes, cut ${counts.cut}, miss ${counts.miss}, bad ${counts.bad}, acc ${results.accuracy}%, rank ${results.rank}, score ${results.score}`);
    if (!okRun) {
      const missed = session.notes.filter((n) => n.state !== 'cut').slice(0, 8).map((n) => `#${n.id} t=${n.t} ${n.hand}${n.lane}/${n.row} ${n.dir}${n.chain ? ' chain' : ''} → ${n.state}`);
      console.log('     ' + missed.join('\n     '));
    }
  }
}
process.exit(bad ? 1 : 0);
