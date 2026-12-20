// node tests/stress.mjs — stress the autoplay bot + session with random dense charts that follow the SPEC map rules.
import { simulateBot, makeProjector } from './helpers.mjs';
const STEP = { U: [0, 1], D: [0, -1], L: [-1, 0], R: [1, 0], UL: [-1, 1], UR: [1, 1], DL: [-1, -1], DR: [1, -1] };
const OPP = { U: 'D', D: 'U', L: 'R', R: 'L', UL: 'DR', DR: 'UL', UR: 'DL', DL: 'UR' };
function gen(seed, diff) {
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const beat = 60 / 128, sub = diff === 'hard' ? beat / 2 : beat;
  const notes = []; let chainId = 0;
  const last = { L: { dir: 'U', t: -9 }, R: { dir: 'U', t: -9 } };
  for (let t = 2; t < 120; t += sub) {
    const r = rnd();
    const hands = r < 0.12 ? ['L', 'R'] : [Math.floor((t - 2) / sub) % 2 ? 'R' : 'L'];
    for (const hand of hands) {
      if (t - last[hand].t < sub * 1.9 && hands.length === 1 && diff !== 'hard') continue;
      if (t - last[hand].t < 0.22) continue;
      // parity: mostly the opposite of the previous swing
      let dir = rnd() < 0.8 ? OPP[last[hand].dir] : pick(Object.keys(STEP));
      if (rnd() < 0.12) dir = 'ANY';
      const lanes = hand === 'L' ? [0, 1] : [2, 3];
      const kind = rnd();
      if (kind < 0.12 && dir !== 'ANY') {           // chain
        const [dl, dr] = STEP[dir];
        let count = 2 + Math.floor(rnd() * 3);
        let lane0 = pick(lanes), row0 = Math.floor(rnd() * 3);
        // shrink until it fits inside the hand's lanes (horizontal) / grid
        const ok = (c) => { for (let i = 0; i < c; i++) { const l = lane0 + dl * i, rr = row0 + dr * i; if (rr < 0 || rr > 2 || !lanes.includes(l)) return false; } return true; };
        while (count > 1 && !ok(count)) count--;
        if (count < 2) { notes.push({ t, lane: lane0, row: row0, hand, dir }); }
        else { const id = chainId++; for (let i = 0; i < count; i++) notes.push({ t: t + i * 0.04, lane: lane0 + dl * i, row: row0 + dr * i, hand, dir, chain: { id, index: i, count } }); }
      } else if (kind < 0.2 && (dir === 'U' || dir === 'D')) {   // vertical stack
        const lane = pick(lanes);
        notes.push({ t, lane, row: 0, hand, dir }, { t, lane, row: 1, hand, dir });
      } else {
        notes.push({ t, lane: pick(lanes), row: Math.floor(rnd() * 3), hand, dir });
      }
      last[hand] = { dir: dir === 'ANY' ? OPP[last[hand].dir] : dir, t };
    }
  }
  notes.sort((a, b) => a.t - b.t);
  notes.forEach((n, i) => { n.id = i; n.chain = n.chain || null; n.t = Math.round(n.t * 1000) / 1000; });
  return { version: 1, song: 'x', difficulty: diff, leadTime: diff === 'hard' ? 1.55 : 2, duration: 125, musicEnd: 121, notes };
}
let worst = 100, totalNotes = 0, totalFrames = 0;
for (const diff of ['easy', 'hard']) for (let seed = 1; seed <= 6; seed++) for (const [w, h, fps] of [[844, 390, 60], [390, 844, 60], [667, 375, 30]]) {
  const map = gen(seed * 7919, diff);
  const { counts, results, frames } = simulateBot(map, diff, { projector: makeProjector(w, h), fps, jitter: fps === 30 ? 0.01 : 0 });
  worst = Math.min(worst, results.accuracy); totalNotes += map.notes.length; totalFrames += frames;
  if (counts.miss || counts.bad || results.accuracy < 97) console.log(`${diff} seed ${seed} ${w}x${h}@${fps}: notes ${map.notes.length} miss ${counts.miss} bad ${counts.bad} acc ${results.accuracy}`);
}
console.log(`done: ${totalNotes} notes, ${totalFrames} frames; worst accuracy ${worst}`);
