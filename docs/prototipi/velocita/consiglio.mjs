// A speed for every song (docs/MAPPING.md §4.4): the slowest at which the densest eight bars show on average no more than NOW[level] blocks at once, never more
// than SLOWEST below the speed of the level. node docs/prototipi/velocita/consiglio.mjs (from anywhere); only prints, writes nothing.
import { readFileSync } from 'node:fs';
import { DIFFICULTY } from '../../../js/config.js';
const root = new URL('../../../', import.meta.url), json = (f) => JSON.parse(readFileSync(new URL(f, root)));
const NOW = { hard: 6.7, expert: 6.8, expertplus: 8 }, SLOWEST = { hard: 1.15, expert: 1.2, expertplus: 1.25 };
const peak = (t, w) => { let b = 0, j = 0; for (let i = 0; i < t.length; i++) { while (t[i] - t[j] > w) j++; b = Math.max(b, i - j + 1); } return b / w; };
for (const d of Object.keys(NOW)) {
  const l0 = DIFFICULTY[d].leadTime; console.log(`\n${d}: now ${l0} s in sight`);
  const rows = json('songs.json').songs.map((s) => { const m = json(`maps/${s.id}.${d}.json`), p = peak(m.notes.map((n) => n.t), 8 * 240 / m.bpm), l = Math.round(Math.min(l0 * SLOWEST[d], Math.max(l0, NOW[d] / p)) * 20) / 20; return [s.title, Math.round(s.bpm), p, l]; });
  for (const [title, bpm, p, l] of rows.sort((a, b) => b[3] - a[3])) console.log(title.padEnd(17), `${bpm} BPM`.padStart(7), ` ${p.toFixed(1)} blocks/s at the densest  ${l.toFixed(2)} s  ${`${Math.round((l0 / l - 1) * 100)}%`.padStart(4)}   ${(p * l0).toFixed(1)} -> ${(p * l).toFixed(1)} in sight`);
}
