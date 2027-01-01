// Simulated people from the very first minute on, to try the campaign plan (prova.mjs) before building it.
// The yardstick is the client's (1 January 2027): Medium after 10-15 minutes, Hard after about two hours. Nothing here is
// measured on real people: trust what is harder than what, and check the numbers with newcomers.
import { readFileSync } from 'node:fs';
import { playChart, screenProjector } from '../../../tests/human-sim.mjs';
const ROOT = new URL('../../../maps/', import.meta.url);
const cache = new Map();
export const map = (s, d) => { const k = s + d; if (!cache.has(k)) cache.set(k, JSON.parse(readFileSync(new URL(`${s}.${d}.json`, ROOT)))); return cache.get(k); };
export const proj = screenProjector(390, 844);
// A plain skill number 0..4 → how a player moves, reads, forgets.
export const ANCHORS = [
  { vmax: 1500, amax: 14000, timing: .085, bias: .030, aim: 30, angle: 22, stroke: 140, minStroke: 105, air: .13, read: .72, prep: .27, ahead: 1, lapse: .060, stamina: 1.5 },
  { vmax: 1900, amax: 20000, timing: .062, bias: .020, aim: 24, angle: 17, stroke: 130, minStroke: 100, air: .105, read: .50, prep: .21, ahead: 2, lapse: .030, stamina: 2.0 },
  { vmax: 2400, amax: 28000, timing: .044, bias: .012, aim: 17, angle: 12, stroke: 115, minStroke: 88, air: .08, read: .32, prep: .17, ahead: 3, lapse: .010, stamina: 2.8 },
  { vmax: 2900, amax: 35000, timing: .034, bias: .008, aim: 13, angle: 9,  stroke: 108, minStroke: 80, air: .065, read: .20, prep: .15, ahead: 5, lapse: .003, stamina: 3.6 },
  { vmax: 3400, amax: 43000, timing: .027, bias: .005, aim: 10, angle: 7,  stroke: 100, minStroke: 72, air: .05, read: .13, prep: .13, ahead: 8, lapse: .0008, stamina: 4.4 },
];
export function skillAt(q, seed = 1) {
  q = Math.max(0, Math.min(3.999, q)); const i = Math.floor(q), f = q - i, a = ANCHORS[i], b = ANCHORS[i + 1], o = {};
  for (const k in a) o[k] = k === 'lapse' ? Math.exp(Math.log(a[k]) * (1 - f) + Math.log(b[k]) * f) : a[k] + (b[k] - a[k]) * f;
  const u = ((seed * 2654435761) % 4294967296) / 4294967296; o.ahead = Math.floor(o.ahead + u); return o;
}
/** the same person in song time, when the song runs at `r` */
export const slow = (p, r) => ({ ...p, vmax: p.vmax / r, amax: p.amax / r / r, timing: p.timing * r, bias: p.bias * r, air: p.air * r, read: p.read * r, prep: p.prep * r, stamina: p.stamina / r });
/** Hours played → skill. pace 2 = learns twice as fast, .5 = half as fast. */
const LEARN = [[0, 0], [.2, .4], [2, 1], [6, 1.5], [20, 2.4], [80, 4]];
export function skillAfter(hours, pace = 1) {
  const h = hours * pace, x = (v) => Math.log(v + .05);
  let i = 0; while (i < LEARN.length - 2 && h > LEARN[i + 1][0]) i++;
  const [a, p] = LEARN[i], [b, q] = LEARN[i + 1];
  return Math.min(4, p + (q - p) * (x(h) - x(a)) / (x(b) - x(a)));
}
export function play(m, d, q, { rate = 1, seed = 1, session = {}, noFail = false } = {}) {
  return playChart(m, d, { skill: slow(skillAt(q, seed), rate), seed, session: { ...session, rate, noFail } });
}
