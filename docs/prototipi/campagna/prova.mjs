// Simulated newcomers walk the whole campaign, step after step: how often each step is passed, how many tries, how many hours.
//   node docs/prototipi/campagna/prova.mjs [people per pace] [first seed]   → prints a table; --json file writes the numbers
import { writeFileSync } from 'node:fs';
import { DIFFICULTY, MARATHON } from '../../../js/config.js';
import { CAP, TITOLO, LIVELLO } from './tappe.mjs';
import { map, play, skillAfter } from './gente.mjs';

const memo = new Map();
/** The chart of a step: fewer cubes, no doubles, simpler arrows, mirrored. */
export function chart(t, song = t.song) {
  const key = JSON.stringify([song, t.d, t.few, t.dirs, t.mirror, t.colori]);
  if (memo.has(key)) return memo.get(key);
  const m = map(song, t.d); let notes = m.notes;
  if (t.few) { const out = []; let last = -9; for (const n of notes) if (n.t - last >= t.few - .02) { out.push(n); last = n.t; } notes = out; }
  if (t.dirs === 'any') notes = notes.map((n) => ({ ...n, dir: 'ANY', chain: null }));
  if (t.dirs === 'ud') { const flip = { L: 'U', R: 'U' }; notes = notes.map((n) => { const dir = /L|R/.test(n.dir) ? (n.dir[0] === 'U' || n.dir[0] === 'D' ? n.dir[0] : (flip[n.hand] = flip[n.hand] === 'U' ? 'D' : 'U')) : n.dir; return { ...n, dir, chain: null }; }); }
  const r = { ...m, notes }; memo.set(key, r); return r;
}
const BREAK_S = 14, NEXT_S = 25;              // s between two tries; s to read the next step and start it
/** One try: did it pass, and how many real seconds it took. */
export function attempt(t, q, seed, help = false) {
  const rate = t.rate || 1, [kind, n0] = t.goal;
  const n = !help ? n0 : kind === 'acc' ? n0 - 6 : kind === 'errors' ? n0 * 1.5 : n0 * .75; let time = 4, prev = null;
  // what the simulator cannot do by itself: short gestures cost aim, arrows that fade cost reading. Plausible, not measured.
  const q2 = Math.max(0, q - (t.fade ? .18 : 0) - (t.short ? .05 : 0) - (t.mirror ? .03 : 0));
  for (const song of [t.song, ...(t.then || [])]) {
    const session = { from: t.part?.[0], to: t.part?.[1], hand: t.hand, ...(t.rules === 'four' ? { rules: help ? { ...MARATHON.RULES, energy: { ...MARATHON.RULES.energy, MISS: .16, BAD_CUT: .16 } } : MARATHON.RULES } : help ? { rules: { scale: DIFFICULTY[t.d].energyPenaltyScale * .7 } } : {}), ...(prev ? { after: prev } : {}) };
    const m = chart(t, song), s = play(m, t.d, q2, { rate, seed: seed + song.length, session, noFail: !!t.noFail });
    const end = s.failed ? s.failTime : Math.min(s.endTime, t.part ? t.part[1] : 1e9);
    time += (end - (t.part?.[0] || 0)) / rate;
    if (s.failed) return { ok: false, time };
    prev = s;
  }
  const r = prev.results(), bad = r.misses + r.badCuts;
  const ok = kind === 'end' || (kind === 'cuts' && r.hits >= n) || (kind === 'streak' && r.maxCombo >= n) || (kind === 'acc' && r.accuracy >= n)
    || (kind === 'errors' && bad <= n) || (kind === 'perfects' && r.perfects >= n);
  if (!ok && kind === 'errors') time *= .75;  // the song says at once that it is no longer possible
  return { ok, time, r };
}
export const EASE_AFTER = 3, SKIP_AFTER = 5;  // failed tries after which the goal gets easier, and after which one may go on without the star
export function walk(pace, seed, from = 0) {
  let h = from; const log = [];
  for (const c of CAP) for (const [i, t] of c.tappe.entries()) {
    let tries = 0, ok = false, t0 = h; h += NEXT_S / 3600;
    while (!ok && tries < SKIP_AFTER) { const a = attempt(t, skillAfter(h, pace), seed * 977 + tries * 31 + c.n * 1009 + i * 53, tries >= EASE_AFTER); tries++; ok = a.ok; h += (a.time + (ok ? 6 : BREAK_S)) / 3600; }
    log.push({ c: c.n, i: i + 1, tries, ok, helped: tries > EASE_AFTER, time: (h - t0) * 3600, at: h });
  }
  return log;
}
if (process.argv[1]?.endsWith('prova.mjs')) {
  const N = +(process.argv[2] || 6), S0 = +(process.argv[3] || 1), out = {};
  for (const [name, pace] of [['lento', .5], ['medio', 1], ['svelto', 2]]) out[name] = Array.from({ length: N }, (_, k) => walk(pace, S0 + k));
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  let j = 0;
  for (const c of CAP) {
    console.log(`\nCAPITOLO ${c.n} ${c.nome}`);
    for (const [i, t] of c.tappe.entries()) {
      const cell = (k) => { const L = out[k].map((w) => w[j]); return `${avg(L.map((x) => x.tries)).toFixed(1)}${L.some((x) => !x.ok) ? `(${L.filter((x) => !x.ok).length}!)` : ''}`.padEnd(8); };
      console.log(`${String(i + 1).padStart(2)} ${TITOLO[t.song].padEnd(17)}${LIVELLO[t.d].padEnd(10)}${String(Math.round((t.rate || 1) * 100)).padStart(4)}% ${t.goal.join(' ').padEnd(13)}${[t.hand, t.rules, t.short && 'corti', t.fade && 'sparisce', t.mirror && 'specchio', t.then && `+${t.then.length}`].filter(Boolean).join(' ').padEnd(9)} lento ${cell('lento')} medio ${cell('medio')} svelto ${cell('svelto')} ore ${avg(out.medio.map((w) => w[j].at)).toFixed(2)}`);
      j++;
    }
    for (const k in out) console.log(`   ${k}: ${(avg(out[k].map((w) => w.filter((x) => x.c === c.n).reduce((a, x) => a + x.time, 0))) / 60).toFixed(0)} min`);
  }
  const f = process.argv.indexOf('--json'); if (f > 0) writeFileSync(process.argv[f + 1], JSON.stringify(out));
}
