// Party Tunnel — the "never impossible" gate (docs/MAPPING.md §7, points 2 and 3).
//
//   node tests/playable.mjs [maps/x.expert.json ...] [--runs 10] [--quick] [--spots] [--json]
//
// For every chart (default: all the charts songs.json promises):
//   - checkPossible: the best-case thumb cuts 100 % of the notes and is never late ("tight" empty),
//     phone in landscape and upright;
//   - simulateHuman, both orientations, four kinds of player: hit rates of the table in §7, the
//     average player survives, and no single spot stops a good player in 60 % of the runs.
// --quick: 3 runs instead of 10 (noisier, for the generator's loop). --spots: list the hard spots.
// Exit code 1 if a chart fails or is missing. Charts are played on up to 3 threads.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { availableParallelism } from 'node:os';
import { simulateHuman, checkPossible, screenProjector } from './human-sim.mjs';
import { listCharts, chartDifficulty, ROOT } from './helpers.mjs';

const VIEWS = { landscape: [844, 390], portrait: [390, 844] };
const SKILLS = ['novice', 'average', 'good', 'expert'];
// Lowest hit rate per player. warn: true = reported, does not fail the chart.
export const LIMITS = {
  easy: { novice: { min: 0.97 }, average: { min: 0.99 }, good: { min: 0.995 }, expert: { min: 0.998 } },
  normal: { novice: { min: 0.95 }, average: { min: 0.99 }, good: { min: 0.995 }, expert: { min: 0.998 } },
  hard: { novice: { min: 0.82, warn: true }, average: { min: 0.99 }, good: { min: 0.995 }, expert: { min: 0.998 } },
  expert: { novice: {}, average: { min: 0.92, soft: 0.985 }, good: { min: 0.995 }, expert: { min: 0.998 } },
  // Esperto+ is for the very best: the average player is meant to fail, the good one to sweat
  expertplus: { novice: {}, average: { soft: 0.90 }, good: { min: 0.95, soft: 0.995 }, expert: { min: 0.99 } },
  // Insane: also the good player is meant to fail at first; the very best one must be able to do it all
  insane: { novice: {}, average: { soft: 0.80 }, good: { min: 0.85, soft: 0.985 }, expert: { min: 0.97 } },
};
const SPOT_RATE = 0.6, SPOT_RATE_PLUS = 0.85;      // Esperto+ may have places that a good player learns only by repeating

function runJob({ file, kind, view, skill, runs }) {
  const map = JSON.parse(readFileSync(file, 'utf8'));
  const diff = chartDifficulty(map);
  if (kind === 'possible') return checkPossible(map, diff);
  const r = simulateHuman(map, diff, { projector: screenProjector(...VIEWS[view]), skill, runs, seed: 1, maxSpots: 400 });
  r.worstSpots = r.worstSpots.filter((s) => s.failRate >= 0.3);
  return r;
}

if (!isMainThread && workerData?.playable) {
  parentPort.on('message', (job) => {
    try { parentPort.postMessage({ id: job.id, r: runJob(job) }); } catch (e) { parentPort.postMessage({ id: job.id, error: String(e?.stack || e) }); }
  });
}

/** Run jobs on n threads; resolves to the results in order. */
function runAll(jobs, n) {
  return new Promise((done) => {
    const out = new Array(jobs.length);
    let next = 0, left = jobs.length;
    if (!left) { done(out); return; }
    for (let k = 0; k < Math.min(n, jobs.length); k++) {
      const w = new Worker(new URL(import.meta.url), { workerData: { playable: true } });
      const feed = () => { if (next < jobs.length) { w.postMessage({ ...jobs[next], id: next }); next++; } else w.terminate(); };
      w.on('message', (m) => { out[m.id] = m; if (--left === 0) done(out); feed(); });
      w.on('error', (e) => { console.error('worker:', e); process.exit(2); });
      feed();
    }
  });
}

/** Turn the raw results of one chart into { errors, warnings }. */
export function judge(diff, possible, sims, runs) {
  const errors = [], warnings = [];
  const pct = (x) => (x * 100).toFixed(1);
  const at = (s) => `${s.t.toFixed(2)} s ${s.hand} ${s.reason}`;
  if (!possible.possible) errors.push(`IMPOSSIBLE: ${possible.spots.slice(0, 5).map((s) => `${at(s)} (${s.view})`).join(', ')}`);
  if (possible.tight.length) errors.push(`${possible.tight.length} tight: ${possible.tight.slice(0, 5).map((s) => `${at(s)} +${s.lateMs} ms (${s.view})`).join(', ')}`);
  for (const [view, by] of Object.entries(sims)) {
    for (const skill of SKILLS) {
      const r = by[skill], lim = LIMITS[diff][skill];
      if (lim.min !== undefined && r.hitRate < lim.min) (lim.warn ? warnings : errors).push(`${view}: ${skill} player hits ${pct(r.hitRate)} % (min ${pct(lim.min)})`);
      if (lim.soft !== undefined && r.hitRate > lim.soft && view === 'landscape') warnings.push(`too soft for ${diff}: ${skill} player hits ${pct(r.hitRate)} %`);
      if (skill !== 'novice' && !(skill === 'average' && diff === 'expertplus') && !(skill !== 'expert' && diff === 'insane') && r.failed) errors.push(`${view}: ${skill} player runs out of energy at ${r.failTime?.toFixed(1)} s`);
      else if (skill === 'average' && r.failRate > 0 && !['expertplus', 'insane'].includes(diff)) warnings.push(`${view}: average player fails in ${Math.round(r.failRate * 100)} % of the runs`);
    }
    const stop = by.good.worstSpots.filter((s) => s.reason !== 'lapse' && s.failRate >= (runs < 5 ? 0.99 : ['expertplus', 'insane'].includes(diff) ? SPOT_RATE_PLUS : SPOT_RATE));
    if (stop.length) errors.push(`${view}: ${stop.length} spots stop a good player: ${stop.slice(0, 5).map((s) => `${at(s)} ${Math.round(s.failRate * 100)} %`).join(', ')}`);
  }
  return { errors, warnings };
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (name) => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; };
  const quick = flag('--quick'), json = flag('--json'), spots = flag('--spots');
  let runs = quick ? 3 : 10;
  const i = args.indexOf('--runs');
  if (i >= 0) runs = Math.max(1, Number(args.splice(i, 2)[1]) || runs);
  if (args.some((a) => a.startsWith('-'))) { console.error('usage: node tests/playable.mjs [files...] [--runs N] [--quick] [--spots] [--json]'); process.exit(2); }

  let files = args.map((f) => ({ file: resolve(f) })), missing = 0;
  if (!files.length) {
    const { charts } = listCharts();
    const gone = charts.filter((c) => !c.exists);
    missing = gone.length;
    if (missing && !json) console.log(`MISSING (named in songs.json): ${gone.map((c) => c.file.replace('maps/', '').replace('.json', '')).join(', ')}`);
    files = charts.filter((c) => c.exists).map((c) => ({ file: join(ROOT, c.file) }));
  }
  for (const f of files) if (!existsSync(f.file)) { console.error(`no such file: ${f.file}`); process.exit(2); }
  const t0 = performance.now();
  const jobs = [];
  for (const f of files) {
    f.map = JSON.parse(readFileSync(f.file, 'utf8'));
    f.diff = chartDifficulty(f.map);
    f.first = jobs.length;
    jobs.push({ file: f.file, kind: 'possible' });
    for (const view of Object.keys(VIEWS)) for (const skill of SKILLS) jobs.push({ file: f.file, kind: 'human', view, skill, runs });
  }
  const res = await runAll(jobs, Math.min(3, availableParallelism()));
  const crash = res.find((r) => r.error);
  if (crash) { console.error(crash.error); process.exit(2); }

  let bad = 0;
  const report = [];
  if (!json && files.length) {
    console.log(`hit rate % landscape/portrait, ${runs} runs each`);
    console.log('song        diff    possible tight   novice      average       good        expert     avg.acc  result');
  }
  for (const f of files) {
    const possible = res[f.first].r, sims = {};
    let k = f.first + 1;
    for (const view of Object.keys(VIEWS)) { sims[view] = {}; for (const skill of SKILLS) sims[view][skill] = res[k++].r; }
    const v = judge(f.diff, possible, sims, runs);
    if (v.errors.length) bad++;
    report.push({ file: f.file, song: f.map.song, difficulty: f.diff, ...v, possible: possible.possible, impossibleSpots: possible.spots, tight: possible.tight,
      players: Object.fromEntries(Object.entries(sims).map(([view, by]) => [view, Object.fromEntries(SKILLS.map((s) => [s, { hitRate: by[s].hitRate, accuracy: by[s].accuracy, failRate: by[s].failRate, reasons: by[s].reasons, worstSpots: by[s].worstSpots }]))])) });
    if (json) continue;
    const pair = (s) => `${(sims.landscape[s].hitRate * 100).toFixed(1)}/${(sims.portrait[s].hitRate * 100).toFixed(1)}`.padStart(11);
    console.log(`${String(f.map.song).padEnd(11)} ${f.diff.padEnd(8)}${possible.possible ? 'yes' : 'NO '}  ${String(possible.tight.length).padStart(8)} ${SKILLS.map(pair).join(' ')}   ${sims.landscape.average.accuracy.toFixed(1).padStart(5)}  ${v.errors.length ? 'FAIL' : 'ok'}`);
    for (const e of v.errors) console.log(`      ERROR ${e}`);
    for (const w of v.warnings) console.log(`      warn  ${w}`);
    if (spots) {
      for (const [view, skill] of [['landscape', f.diff.startsWith('expert') ? 'average' : 'novice'], ['landscape', 'good'], ['portrait', 'good']]) {
        const l = sims[view][skill].worstSpots.slice(0, 8).map((s) => `${s.t.toFixed(2)}${s.hand} ${s.reason} ${Math.round(s.failRate * 100)}%`);
        if (l.length) console.log(`      ${view}, ${skill}: ${l.join(', ')}`);
      }
    }
  }
  if (json) console.log(JSON.stringify(report));
  else console.log(`${files.length} chart(s), ${bad} not playable${missing ? `, ${missing} missing` : ''}, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(bad || missing || !files.length ? 1 : 0);
}

if (isMainThread && process.argv[1] && import.meta.url.endsWith('/playable.mjs') && resolve(process.argv[1]).endsWith('playable.mjs')) main();
