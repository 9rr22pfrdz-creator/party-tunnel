// Generates dev/test-map.json: a hand-made ~47 s chart at 120 BPM that covers all
// 9 directions for both hands, dots, doubles, stacks, chains in all 8
// orientations (incl. mirrored double chains), a fast alternating stream and
// 5-link chains. It is playable on every difficulty (?map=dev/test-map.json&diff=…).
//   node tests/make-test-map.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const BPM = 120, BEAT = 60 / BPM, DURATION = 48, MUSIC_END = 47.5;
const notes = [];
let chainId = 0;
const r3 = (t) => Math.round(t * 1000) / 1000;
const add = (t, lane, row, hand, dir, chain = null) => notes.push({ t: r3(t), lane, row, hand, dir, chain });

// Step along a direction in slot space (row 0 = bottom, so screen-down = row - 1).
const STEP = { U: [0, 1], D: [0, -1], L: [-1, 0], R: [1, 0], UL: [-1, 1], UR: [1, 1], DL: [-1, -1], DR: [1, -1] };
function chain(t, lane, row, hand, dir, count, gap = 0.05) {
  const id = chainId++;
  const [dl, dr] = STEP[dir];
  for (let i = 0; i < count; i++) add(t + i * gap, lane + dl * i, row + dr * i, hand, dir, { id, index: i, count });
}

// A: 2–10.5 s — singles alternating hands, every direction for each hand.
const DIRS9 = ['D', 'U', 'L', 'R', 'DL', 'DR', 'UL', 'UR', 'ANY'];
const SLOT_FOR = { // [laneL, laneR, row] that suits the swipe
  D: [1, 2, 1], U: [1, 2, 0], L: [0, 2, 1], R: [1, 3, 1], DL: [1, 2, 2], DR: [0, 3, 2],
  UL: [1, 2, 0], UR: [0, 3, 0], ANY: [1, 2, 1],
};
let t = 2.0;
for (const d of DIRS9) {
  const [la, lb, row] = SLOT_FOR[d];
  add(t, la, row, 'L', d);
  add(t + BEAT, lb, row, 'R', d);
  t += 2 * BEAT * 0.95; // slightly faster than one beat per note: 0.95 s per pair
}
// B: 11–16 s — doubles (both hands at once), mirrored.
t = 11.0;
for (const [dl, dr, rl] of [['D', 'D', 1], ['U', 'U', 0], ['L', 'R', 1], ['DL', 'DR', 2], ['UL', 'UR', 0], ['ANY', 'ANY', 1], ['R', 'L', 2], ['DR', 'DL', 1]]) {
  const laneL = dl === 'L' || dl === 'UL' || dl === 'DL' ? 0 : 1;
  const laneR = dr === 'R' || dr === 'UR' || dr === 'DR' ? 3 : 2;
  add(t, laneL, rl, 'L', dl);
  add(t, laneR, rl, 'R', dr);
  t += 2 * BEAT * 0.6;
}
// C: 16–23 s — stacks (same hand, same time, one swipe through all).
t = 16.0;
add(t, 0, 0, 'L', 'D'); add(t, 0, 1, 'L', 'D'); t += BEAT * 1.5;           // vertical pair, down
add(t, 3, 0, 'R', 'U'); add(t, 3, 1, 'R', 'U'); t += BEAT * 1.5;           // vertical pair, up
add(t, 0, 2, 'L', 'R'); add(t, 1, 2, 'L', 'R'); t += BEAT * 1.5;           // horizontal pair, right
add(t, 2, 0, 'R', 'L'); add(t, 3, 0, 'R', 'L'); t += BEAT * 1.5;           // horizontal pair, left
add(t, 0, 0, 'L', 'UR'); add(t, 1, 1, 'L', 'UR'); t += BEAT * 1.5;         // diagonal pair
add(t, 3, 2, 'R', 'DL'); add(t, 2, 1, 'R', 'DL'); t += BEAT * 1.5;         // diagonal pair
add(t, 1, 0, 'L', 'D'); add(t, 1, 1, 'L', 'D'); add(t, 1, 2, 'L', 'D'); t += BEAT * 1.5; // triple stack
add(t, 2, 1, 'R', 'ANY'); add(t, 2, 2, 'R', 'ANY'); t += BEAT * 1.5;       // dot stack
add(t, 0, 1, 'L', 'ANY'); add(t, 3, 1, 'R', 'ANY'); t += BEAT * 1.5;       // dot double, far apart
// D: 24–33 s — chains in all 8 orientations, then mirrored double chains.
t = 24.0;
chain(t, 0, 2, 'L', 'D', 3); t += BEAT * 2;
chain(t, 3, 0, 'R', 'U', 3); t += BEAT * 2;
chain(t, 1, 1, 'L', 'L', 2); t += BEAT * 2;
chain(t, 2, 1, 'R', 'R', 2); t += BEAT * 2;
chain(t, 0, 2, 'L', 'DR', 2); t += BEAT * 2;
chain(t, 3, 2, 'R', 'DL', 2); t += BEAT * 2;
chain(t, 0, 0, 'L', 'UR', 2); t += BEAT * 2;
chain(t, 3, 0, 'R', 'UL', 2); t += BEAT * 2;
chain(t, 1, 2, 'R', 'DR', 3, 0.04); t += BEAT * 2;                          // 3-diagonal across the middle
chain(t, 3, 1, 'R', 'L', 4, 0.035); t += BEAT * 2;                          // 4 across the whole row
chain(t, 0, 2, 'L', 'D', 3); chain(t, 3, 2, 'R', 'D', 3); t += BEAT * 2;   // mirrored double chain
// E: 34–39.5 s — fast alternating stream (8th notes), up/down parity per hand.
t = 34.0;
for (let i = 0; i < 22; i++) {
  const hand = i % 2 ? 'R' : 'L';
  const k = Math.floor(i / 2);
  const dir = k % 2 ? 'U' : 'D';
  const lane = hand === 'L' ? (k % 3 === 2 ? 0 : 1) : (k % 3 === 2 ? 3 : 2);
  add(t + i * BEAT / 2, lane, dir === 'U' ? 0 : 1, hand, dir);
}
// F: 41–46 s — 5-link chains. The grid is 4 × 3, so five links never fit in a straight line: the
// rest piles up in the last slot, or the path drifts to the next lane within one slanted swipe.
const path = (t0, hand, dir, slots, gap = 0.045) => {
  const id = chainId++;
  slots.forEach(([l, r], i) => add(t0 + i * gap, l, r, hand, dir, { id, index: i, count: slots.length }));
};
path(41, 'L', 'D', [[0, 2], [0, 1], [0, 0], [0, 0], [0, 0]]);
path(42, 'R', 'U', [[3, 0], [3, 1], [3, 2], [3, 2], [3, 2]]);
path(43, 'R', 'L', [[3, 1], [2, 1], [1, 1], [0, 1], [0, 1]]);
path(44, 'L', 'DR', [[0, 2], [0, 1], [1, 1], [1, 0], [1, 0]]);
path(45, 'L', 'D', [[0, 2], [0, 1], [0, 0], [0, 0], [0, 0]]);
path(45, 'R', 'D', [[3, 2], [3, 1], [3, 0], [3, 0], [3, 0]]);

notes.sort((a, b) => a.t - b.t || a.lane - b.lane || a.row - b.row);
notes.forEach((n, i) => { n.id = i; });
const out = notes.map(({ id, t, lane, row, hand, dir, chain }) => ({ id, t, lane, row, hand, dir, chain }));

const beats = [], downbeats = [];
for (let b = 0; b * BEAT <= DURATION; b++) { beats.push(r3(b * BEAT)); if (b % 4 === 0) downbeats.push(r3(b * BEAT)); }
const map = {
  version: 1, song: 'test', difficulty: 'easy', bpm: BPM, leadTime: 2.0,
  duration: DURATION, musicEnd: MUSIC_END,
  beats, downbeats,
  sections: [
    { t0: 0, t1: 8, energy: 0.3, kind: 'intro' },
    { t0: 8, t1: 16, energy: 0.55, kind: 'build' },
    { t0: 16, t1: 32, energy: 0.9, kind: 'drop' },
    { t0: 32, t1: 36, energy: 0.35, kind: 'break' },
    { t0: 36, t1: 41, energy: 0.45, kind: 'verse' },
    { t0: 41, t1: DURATION, energy: 0.6, kind: 'outro' },
  ],
  events: [{ t: 8, type: 'build' }, { t: 16, type: 'drop' }, { t: 32, type: 'break' }],
  notes: out,
};
const here = dirname(fileURLToPath(import.meta.url));
const dest = join(here, '..', 'dev', 'test-map.json');
// compact layout: one note per line, beat arrays on one line
writeFileSync(dest, JSON.stringify({ ...map, notes: '__NOTES__', beats: '__BEATS__', downbeats: '__DOWN__' }, null, 2)
  .replace('"__NOTES__"', '[\n' + out.map((n) => '    ' + JSON.stringify(n)).join(',\n') + '\n  ]')
  .replace('"__BEATS__"', JSON.stringify(beats))
  .replace('"__DOWN__"', JSON.stringify(downbeats)) + '\n');
console.log(`wrote ${dest}: ${out.length} notes, ${chainId} chains, last t=${out[out.length - 1].t}`);
