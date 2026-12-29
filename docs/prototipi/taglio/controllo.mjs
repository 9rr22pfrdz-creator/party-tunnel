// Do the wider hit zones of the trial cut what they should not? Simulated players (tests/human-sim.mjs) on the same charts, with the rules of the game and with the
// ones of the trial: thumbs that stay down where they are today, then (after the second ok) thumbs that go up and cut over the block itself. node docs/prototipi/taglio/controllo.mjs [song...] (from the root of the project)
import { readFileSync } from 'node:fs';
import { simulateHuman, checkPossible, screenProjector } from '../../../tests/human-sim.mjs';
import { TrialSession, FAR } from './regole.js';
import { Session } from '../../../js/game/session.js';
const songs = process.argv.slice(2).length ? process.argv.slice(2) : ['phonk1', 'electrohouse', 'chiptune', 'moombahton'], own = { hit: Session.prototype._hitTest }, TRIAL = TrialSession.prototype._hitTest;
const pct = (x) => (x * 100).toFixed(1).padStart(5);
for (const s of songs) for (const d of ['normal', 'hard', 'expert', 'expertplus']) {
  const map = JSON.parse(readFileSync(`maps/${s}.${d}.json`)), out = [];
  for (const far of Object.keys(FAR)) {
    for (const k of ['_hitTest', '_way']) Session.prototype[k] = far === 'vicino' ? (k === '_hitTest' ? own.hit : undefined) : k === '_hitTest' ? function (n, g, p, r) { this.far = FAR[far]; return TRIAL.call(this, n, g, p.real || p, r); } : TrialSession.prototype._way;
    TrialSession.prototype.setFar.call({}, far); const row = [];
    for (const over of far === 'vicino' ? [0] : [0, 1]) { const real = screenProjector(390, 844), z = -FAR[far].ahead, P = over ? { ...real, real, slot: (l, r) => { const q = real.project(l, r, z); return { x: q.x, y: q.y }; } } : real, c = checkPossible(map, d, { projectors: [P] }); row.push(c.possible ? 'ok' : 'NO'); for (const skill of ['novice', 'average', 'good']) { const r = simulateHuman(map, d, { projector: P, skill, runs: 4, seed: 1 }); row.push(`${pct(r.hitRate)}/${pct(r.badRate)}`); } }
    out.push(`${far}: ${row.join(' ')}`);
  }
  console.log(`${s}.${d}`.padEnd(24), out.join(' | '));
}
