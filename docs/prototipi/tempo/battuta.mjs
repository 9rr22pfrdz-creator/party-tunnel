// Does the beat fall on the perfect point? For every note: the block is on the perfect point exactly at its time in the map, the points of the timing are full there and
// the same amount before and after, and where a cut starts and ends on the screen is where it was. node docs/prototipi/tempo/battuta.mjs (from the root of the project)
import { readFileSync, readdirSync } from 'node:fs';
import { TimedSession, PERFECT, START } from './tempo.js';
import { DIFFICULTY } from '../../../js/config.js';
import { Session } from '../../../js/game/session.js';
let n = 0, bad = 0; const no = (...a) => { bad++; if (bad < 20) console.log(...a); }, seg = { bladeId: 1, side: 'L' };
for (const f of readdirSync('maps').filter((x) => /\.(easy|normal|hard|expert|expertplus)\.json$/.test(x))) {
  const map = JSON.parse(readFileSync(`maps/${f}`)), d = f.split('.')[1], base = new Session(map, { difficulty: d, noFail: true }); if (!DIFFICULTY[d]) continue;
  for (const p of Object.keys(PERFECT)) for (const st of Object.keys(START)) {
    const s = new TimedSession(map, { difficulty: d, noFail: true, perfect: p === 'ora' ? 'molto' : 'ora', start: 'ora' }); s.tune(p, st);          // changed while playing
    s.notes.forEach((x, i) => {
      n++; const beat = base.notes[i].t; if (Math.abs(x.t - s.perfect - beat) > 1e-9) no(f, p, st, 'not on the beat', x.t - s.perfect - beat);
      if (x.early < DIFFICULTY[d].windowEarly - 1e-9 || (st === 'ora' && Math.abs(x.early - DIFFICULTY[d].windowEarly) > 1e-9)) no(f, p, st, 'start moved', x.early);
      if (i % 97) return; const pts = (t) => { let r; s._judgeCut(x, seg, { tScore: t, tWin: t, perp: 0, fx: 0, fy: 0, cx: 0, cy: 0 }, 0, 0, 1, 50, (e) => { r = e.info; }); return r; };
      for (const [o, full] of [[0, true], [0.059, true], [-0.059, true]]) if ((pts(beat + o).timing === 60) !== full) no(f, p, st, 'points', o, pts(beat + o).timing);
      if (pts(beat).label || pts(x.t - x.early + 0.001).label !== 'EARLY' || pts(x.t + s.windowLate - 0.001).label !== 'LATE') no(f, p, st, 'words');
    });
  }
}
console.log(n, 'notes checked,', bad, 'wrong'); process.exit(bad ? 1 : 0);
