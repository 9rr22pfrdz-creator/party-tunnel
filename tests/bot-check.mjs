// Plays chart files with the autoplay bot through the real session + blade pipeline and prints
// per-chart stats. Exit code 1 if any chart is not fully cut or accuracy < 95 %.
//   node tests/bot-check.mjs [maps/synthwave.hard.json ...]     (default: dev/test-map.json + the catalog)
import { DIFFICULTY } from '../js/config.js';
import { simulateBot, loadJSON, listCharts, chartDifficulty, makeProjector } from './helpers.mjs';

let files = process.argv.slice(2);
if (!files.length) {
  const { charts } = listCharts();
  for (const c of charts) if (!c.exists) console.log(`SKIP ${c.file} does not exist yet`);
  files = ['dev/test-map.json', ...charts.filter((c) => c.exists).map((c) => c.file)];
}
let bad = 0;
for (const f of files) {
  const map = loadJSON(f);
  const diff = chartDifficulty(map);
  for (const [w, h, fps] of [[844, 390, 60], [390, 844, 60], [667, 375, 30]]) {
    const { counts, results, session } = simulateBot(map, diff, { projector: makeProjector(w, h), fps, jitter: fps === 30 ? 0.01 : 0 });
    const okRun = counts.miss === 0 && counts.bad === 0 && results.accuracy >= 95 && session.finished;
    if (!okRun) bad++;
    console.log(`${okRun ? 'ok  ' : 'FAIL'} ${f} [${DIFFICULTY[diff].label}] ${w}x${h}@${fps}: ${session.total} notes, cut ${counts.cut}, miss ${counts.miss}, bad ${counts.bad}, acc ${results.accuracy}%, rank ${results.rank}, score ${results.score}`);
    if (!okRun) {
      const missed = session.notes.filter((n) => n.state !== 'cut').slice(0, 8).map((n) => `#${n.id} t=${n.t} ${n.hand}${n.lane}/${n.row} ${n.dir}${n.chain ? ' chain' : ''} → ${n.state}`);
      console.log('     ' + missed.join('\n     '));
    }
  }
}
process.exit(bad ? 1 : 0);
