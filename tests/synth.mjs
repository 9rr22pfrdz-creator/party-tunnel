// Synthetic charts for tests: random but legal, at the density each difficulty is meant to have
// (SPEC v1.1 addendum), so the engine can be tested on Medio / Esperto before real maps exist.
//   makeChart('expert', { seed: 3, seconds: 60 }) -> map JSON (SPEC format)
//   node tests/synth.mjs expert 3 60 > /tmp/x.json
import { pathToFileURL } from 'node:url';
import { DIFFICULTY, DIFFICULTY_ORDER } from '../js/config.js';

/** Density targets of the SPEC addendum: average swings/s and shortest rest of one thumb (s). */
export const DENSITY = {
  easy: { swings: 1.4, rest: 0.55, chain: [2, 2] },
  normal: { swings: 2.0, rest: 0.38, chain: [2, 3] },
  hard: { swings: 2.7, rest: 0.27, chain: [3, 4] },
  expert: { swings: 3.7, rest: 0.18, chain: [3, 5] },
  expertplus: { swings: 5.6, rest: 0.165, chain: [2, 2] },
  insane: { swings: 7.0, rest: 0.165, chain: [2, 2] },
};

/** Tempos whose 16th-note grid lands right on the shortest rests above (0.5505, 0.381, 0.273, 0.182 s). */
export const TIGHT_TEMPOS = [109, 118, 138, 165];

export const STEP = { U: [0, 1], D: [0, -1], L: [-1, 0], R: [1, 0], UL: [-1, 1], UR: [1, 1], DL: [-1, -1], DR: [1, -1] };
export const OPP = { U: 'D', D: 'U', L: 'R', R: 'L', UL: 'DR', DR: 'UL', UR: 'DL', DL: 'UR' };

/**
 * Slots of a chain: along the arrow while the grid lasts; the grid is only 4 × 3, so what is left
 * of a long chain piles up in the last slot (a "tail" flying in right behind).
 */
export function chainSlots(lane, row, dir, count) {
  const [dl, dr] = STEP[dir];
  const out = [];
  let l = lane, r = row;
  for (let i = 0; i < count; i++) {
    out.push([l, r]);
    if (l + dl >= 0 && l + dl <= 3 && r + dr >= 0 && r + dr <= 2) { l += dl; r += dr; }
  }
  return out;
}

const r3 = (t) => Math.round(t * 1000) / 1000;

export function makeChart(diffId, { seed = 1, seconds = 60, bpm = 130 } = {}) {
  const D = DENSITY[diffId], diff = DIFFICULTY[diffId];
  let s = (seed * 7919 + 17) & 0x7fffffff;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const pick = (a) => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))];
  const step = 60 / bpm / 4;                      // 16th notes
  const notes = [];
  const free = { L: 0, R: 0 };                    // end of the last swing of each thumb
  const flow = { L: 'U', R: 'U' };
  let chainId = 0, swings = 0, hand = 'L';
  const t0 = 2;
  const swing = (h, t, kind) => {
    const side = h === 'L' ? [0, 1] : [2, 3];
    const opts = Object.keys(STEP).filter((k) => STEP[k][1] * STEP[flow[h]][1] <= 0 && k !== flow[h]);
    let dir = rnd() < 0.75 ? OPP[flow[h]] : pick(opts);
    const up = STEP[dir][1] > 0, down = STEP[dir][1] < 0;
    const row = up ? pick([0, 0, 1]) : down ? pick([1, 2]) : pick([0, 1, 2]);
    let end = t;
    if (kind === 'chain') {
      const count = D.chain[0] + Math.floor(rnd() * (D.chain[1] - D.chain[0] + 1));
      const lane = STEP[dir][0] > 0 ? side[0] : STEP[dir][0] < 0 ? side[1] : pick(side);
      const path = chainSlots(lane, up ? 0 : down ? 2 : row, dir, count)
        .map(([l, r]) => [Math.max(side[0], Math.min(side[1], l)), r]);
      path.forEach(([l, r], i) => notes.push({ t: t + i * 0.045, lane: l, row: r, hand: h, dir, chain: { id: chainId, index: i, count } }));
      chainId++;
      end = t + (count - 1) * 0.045;
    } else if (kind === 'stack' && (up || down) && !STEP[dir][0]) {
      const lane = pick(side);
      notes.push({ t, lane, row: 0, hand: h, dir, chain: null }, { t, lane, row: 1, hand: h, dir, chain: null });
    } else {
      notes.push({ t, lane: pick(side), row, hand: h, dir: rnd() < 0.06 ? 'ANY' : dir, chain: null });
    }
    flow[h] = dir;
    free[h] = end;
    swings++;
  };
  for (let i = 0; t0 + i * step < seconds - 2; i++) {
    const t = t0 + i * step;
    // keep the running average on target; a little more on the beat, bursts in between
    if (swings >= D.swings * (t - t0) + (i % 4 === 0 ? 1.5 : 0.4 + rnd())) continue;
    const other = hand === 'L' ? 'R' : 'L';
    const ready = (h) => t - free[h] >= D.rest;
    const h = ready(hand) ? hand : ready(other) ? other : null;
    if (!h) continue;
    const k = rnd();
    if (i % 4 === 0 && k < 0.14 && ready('L') && ready('R')) { swing('L', t, 'single'); swing('R', t, 'single'); }
    else swing(h, t, i % 2 === 0 && k < 0.28 ? 'chain' : k > 0.92 ? 'stack' : 'single');
    hand = h === 'L' ? 'R' : 'L';
  }
  notes.sort((a, b) => a.t - b.t || a.lane - b.lane || a.row - b.row);
  const beats = [], downbeats = [];
  for (let b = 0; b * step * 4 <= seconds; b++) { beats.push(r3(b * step * 4)); if (b % 4 === 0) downbeats.push(r3(b * step * 4)); }
  const third = seconds / 3;
  return {
    version: 1, song: 'synth', difficulty: diffId, bpm, leadTime: diff.leadTime, duration: seconds, musicEnd: seconds - 1,
    beats, downbeats,
    sections: [{ t0: 0, t1: third, energy: 0.4, kind: 'verse' }, { t0: third, t1: 2 * third, energy: 0.95, kind: 'drop' },
      { t0: 2 * third, t1: seconds, energy: 0.6, kind: 'outro' }],
    events: [{ t: r3(third), type: 'drop' }],
    notes: notes.map((n, id) => ({ id, ...n, t: r3(n.t) })),
  };
}

/** Swings per thumb (a chain or a same-time stack = one) as [{ t, end, notes }], time-ordered. */
export function swingsOf(notes, hand) {
  const out = [];
  const chains = new Map();
  for (const n of notes) {
    if (n.hand !== hand) continue;
    const last = out[out.length - 1];
    if (n.chain) {
      let sw = chains.get(n.chain.id);
      if (!sw) { sw = { t: n.t, end: n.t, notes: [] }; chains.set(n.chain.id, sw); out.push(sw); }
      sw.end = Math.max(sw.end, n.t); sw.notes.push(n);
    } else if (last && !last.notes[0].chain && n.t - last.t <= 0.015) last.notes.push(n);
    else out.push({ t: n.t, end: n.t, notes: [n] });
  }
  return out;
}

/** Shortest pause (s) between the end of a swing and the next swing of the same thumb. */
export function minThumbGap(notes) {
  let best = Infinity, at = null;
  for (const h of ['L', 'R']) {
    const sw = swingsOf(notes, h);
    for (let i = 1; i < sw.length; i++) {
      const g = sw[i].t - sw[i - 1].end;
      if (g < best) { best = g; at = sw[i].t; }
    }
  }
  return { gap: best, at };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [id = 'expert', seed = '1', seconds = '60'] = process.argv.slice(2);
  if (!DIFFICULTY_ORDER.includes(id)) { console.error(`difficulty? ${DIFFICULTY_ORDER.join(' | ')}`); process.exit(2); }
  process.stdout.write(JSON.stringify(makeChart(id, { seed: +seed, seconds: +seconds })));
}
