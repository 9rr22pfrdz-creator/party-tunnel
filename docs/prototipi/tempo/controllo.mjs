// Do the new times harm? The same simulated players (tests/human-sim.mjs) with the rules of the game and with the ones of the trial: cubes hit / cut the wrong way, in %.
// node docs/prototipi/tempo/controllo.mjs [song...] (from the root of the project)
import { readFileSync } from 'node:fs';
import { simulateHuman, checkPossible, screenProjector } from '../../../tests/human-sim.mjs';
import { TimedSession } from './tempo.js';
import { DIFFICULTY } from '../../../js/config.js';
import { Session } from '../../../js/game/session.js';
const songs = process.argv.slice(2).length ? process.argv.slice(2) : ['papercomet', 'electrohouse', 'cybermetal', 'lostcartridge'], pct = (x) => (x * 100).toFixed(1).padStart(5), P = screenProjector(390, 844);
const own = {}, NEW = ['update', '_hitTest', '_judgeCut', '_judgeBad'], T = TimedSession.prototype, first = Session.prototype.update; for (const k of NEW) own[k] = Session.prototype[k];
for (const s of songs) for (const d of ['easy', 'normal', 'hard', 'expert', 'expertplus']) {
  const map = JSON.parse(readFileSync(`maps/${s}.${d}.json`)), out = [];
  for (const mode of ['gioco', 'uguale', 'prova']) {
    // the simulation makes its own Session: here the plain one learns the rules of the trial (super.* of TimedSession still means the plain ones)
    if (mode !== 'gioco') Session.prototype.update = function (...a) { if (!this.tuned) { this.tuned = true; T.tune.call(this, mode === 'prova' ? 'avanti' : 'ora', mode === 'prova' ? 'prima' : 'ora'); this._hitTest = function (n, g, p, r) { const h = own._hitTest.call(this, n, g, p, r); return h && h.tWin >= n.t - n.early ? h : null; }; this._judgeCut = (...b) => judge.call(this, ...b); this._judgeBad = (n, g, h, ...c) => { if (h.tWin >= n.t - DIFFICULTY[d].windowEarly) own._judgeBad.call(this, n, g, h, ...c); }; } return first.apply(this, a); };
    const row = [checkPossible(map, d, { projectors: [P] }).possible ? 'ok' : 'NO']; for (const skill of ['novice', 'average', 'good']) { const r = simulateHuman(map, d, { projector: P, skill, runs: 4, seed: 1 }); row.push(`${pct(r.hitRate)}/${pct(r.badRate)}`); }
    Session.prototype.update = own.update; out.push(`${mode}: ${row.join(' ')}`);
  }
  console.log(`${s}.${d}`.padEnd(24), out.join(' | '), out[0].slice(7) === out[1].slice(8) ? '' : '  <<< not the same rules');
}
function judge(n, ...rest) { return own._judgeCut.call(this, n, ...rest); }     // the points do not change what is hit
