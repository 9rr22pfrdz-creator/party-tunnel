// Party Tunnel — practice: bars, parts of a song, weak spots, the rounds of a drill. PURE logic: no DOM, no audio.
//
//   const bars = barsOf(map);                          // { edges: [0, …bar starts…, end], n } in song seconds
//   quickParts(map)                                    // [{ kind, n, from, to }] in bars: 'whole' first, then drops, then the rest
//   weakPart(storage.getErrors(song, diff), bars.n)    // { from, to } in bars, or null
//   const drill = createDrill({ map, difficulty, from, to, hand, speed, loop, auto });   // from / to in song seconds
//   round:  const s = drill.nextSession(); audio.play(buffer, { offset: drill.from, leadIn: drill.leadIn, rate: drill.rate });
//           … 'finish' → const r = drill.done(s); if (r.again) next round, at drill.speed (r.faster: it has just grown)

import { Session } from './session.js';

export const PRACTICE = { MIN: 50, MAX: 150, STEP: 5, MIN_BARS: 4, SNAP: 2, UP: 5 };
const MAX_PARTS = 9;             // buttons on the page, 'whole' included
const LONG_BARS = 8;             // two parts of the same kind this long each are two parts
const JOINED_BARS = 16;          // and joined to save a button they make no more than this
const LEAD_REAL_S = 1.8;         // time to get the thumbs ready, whatever the speed

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Speed in percent, as the page can show it. */
export function speedOf(v) {
  const x = Number(v);
  return Number.isFinite(x) ? clamp(Math.round(x / PRACTICE.STEP) * PRACTICE.STEP, PRACTICE.MIN, PRACTICE.MAX) : 100;
}

/** The bars of a chart: where each starts, in song seconds. A bit of a bar at either end belongs to its neighbour. */
export function barsOf(map) {
  const end = [map?.duration, map?.musicEnd].find((x) => Number.isFinite(x) && x > 0)
    ?? Math.max(1, ...(map?.notes || []).map((n) => +n.t + 1));
  let beats = (Array.isArray(map?.downbeats) ? map.downbeats : []).filter(Number.isFinite).sort((a, b) => a - b);
  if (beats.length < 2 && map?.bpm > 0) {
    const bar = 240 / map.bpm;
    beats = Array.from({ length: Math.floor(end / bar) }, (_, i) => (beats[0] || 0) + i * bar);
  }
  const gaps = beats.slice(1).map((t, i) => t - beats[i]).sort((a, b) => a - b);
  const bar = gaps[gaps.length >> 1] || end;
  const edges = [0];
  for (const t of beats) if (t - edges[edges.length - 1] >= 0.45 * bar && end - t >= 0.45 * bar) edges.push(t);
  edges.push(end);
  return { edges, n: edges.length - 1 };
}

/** The parts of a song worth a button. */
export function quickParts(map) {
  const { edges, n } = barsOf(map);
  const whole = { kind: 'whole', n: 0, from: 0, to: n };
  const barAt = (t) => { let b = 0; for (let i = 1; i <= n; i++) if (Math.abs(edges[i] - t) < Math.abs(edges[b] - t)) b = i; return b; };
  const hasNotes = (p) => (map.notes || []).some((x) => x.t >= edges[p.from] - 0.02 && x.t < edges[p.to] - 0.02);
  const size = (p) => p.to - p.from;

  // sections → parts on whole bars; what builds up to a drop belongs to it
  let parts = [], waiting = null;
  const src = (Array.isArray(map?.sections) ? map.sections : []).filter((s) => s && s.t1 > s.t0).sort((a, b) => a.t0 - b.t0);
  for (const s of src) {
    const p = { kind: s.kind === 'build' ? 'verse' : s.kind, from: barAt(s.t0), to: barAt(s.t1) };
    if (!['intro', 'verse', 'drop', 'break', 'outro'].includes(p.kind)) p.kind = 'verse';
    if (s.kind === 'build') { if (waiting) waiting.to = p.to; else waiting = p; continue; }
    if (waiting) {
      if (p.kind === 'drop') p.from = waiting.from;
      else if (size(waiting) > 0) parts.push(waiting);
      waiting = null;
    }
    if (size(p) > 0) parts.push(p);
  }
  if (waiting && size(waiting) > 0) parts.push(waiting);
  parts = parts.filter((p) => (p.kind !== 'intro' && p.kind !== 'outro') || hasNotes(p));

  const joinSame = () => {
    for (let i = 1; i < parts.length; i++) {
      const a = parts[i - 1], b = parts[i];
      if (a.kind === b.kind && a.to === b.from && Math.min(size(a), size(b)) < LONG_BARS) { a.to = b.to; parts.splice(i--, 1); }
    }
  };
  joinSame();
  // Too short to practise alone. The calm goes with the calm; between two drops it is the run-in of the second.
  for (;;) {
    const i = parts.reduce((m, p, k) => (size(p) < PRACTICE.MIN_BARS && (m < 0 || size(p) < size(parts[m])) ? k : m), -1);
    if (i < 0) break;
    const p = parts[i], drop = p.kind === 'drop';
    const left = parts[i - 1]?.to === p.from ? parts[i - 1] : null, right = parts[i + 1]?.from === p.to ? parts[i + 1] : null;
    const like = [right, left].filter((x) => x && (x.kind === 'drop') === drop);
    const into = like.length === 2 ? (p.kind === 'intro' ? right : left) : like[0] || right || left;
    if (into) {
      if (size(p) > size(into)) into.kind = p.kind;
      if (into === left) into.to = p.to; else into.from = p.from;
    }
    parts.splice(i, 1);
    joinSame();
  }
  // too many: short neighbours of the same kind become one, then the shortest of what is not a drop goes, then the shortest drop
  while (parts.length > MAX_PARTS - 1) {
    let at = -1;
    for (let i = 1; i < parts.length; i++) {
      if (parts[i - 1].kind !== parts[i].kind || parts[i - 1].to !== parts[i].from
        || parts[i].to - parts[i - 1].from > JOINED_BARS) continue;
      if (at < 0 || parts[i].to - parts[i - 1].from < parts[at].to - parts[at - 1].from) at = i;
    }
    if (at > 0) { parts[at - 1].to = parts[at].to; parts.splice(at, 1); continue; }
    const rest = parts.filter((p) => p.kind !== 'drop');
    const out = (rest.length ? rest : parts).reduce((m, p) => (size(p) < size(m) ? p : m));
    parts.splice(parts.indexOf(out), 1);
  }
  parts = parts.filter((p) => size(p) < n);            // the whole song has its button already
  const count = {}, seen = {};
  for (const p of parts) count[p.kind] = (count[p.kind] || 0) + 1;
  parts = parts.map((p) => ({ kind: p.kind, n: count[p.kind] > 1 ? (seen[p.kind] = (seen[p.kind] || 0) + 1) : 0, from: p.from, to: p.to }));
  return [whole, ...parts.filter((p) => p.kind === 'drop'), ...parts.filter((p) => p.kind !== 'drop')];
}

/**
 * The `len` bars with most errors, or null when there are none. Of two equal windows, the one with the errors in its middle.
 * @param {number[]|null} errors  per bar (may be shorter than the song)   @param {number|{n:number}} bars  how many bars
 */
export function weakPart(errors, bars, len = 8) {
  const n = typeof bars === 'number' ? bars : bars?.n;
  if (!Array.isArray(errors) || !(n > 0)) return null;
  const e = Array.from({ length: n }, (_, i) => Math.max(0, +errors[i] || 0));
  let best = null;
  for (let from = 0; from < n; from += PRACTICE.SNAP) {
    const to = Math.min(n, from + len);
    if (from > 0 && to - from <= len - PRACTICE.SNAP) break;       // the last window may miss one bar of an odd song, not more
    let sum = 0, at = 0;
    for (let i = from; i < to; i++) { sum += e[i]; at += e[i] * (i + 0.5); }
    if (!(sum > 0)) continue;
    const off = Math.abs(at / sum - (from + to) / 2);
    if (!best || sum > best.sum + 1e-9 || (sum > best.sum - 1e-9 && off < best.off - 1e-9)) best = { from, to, sum, off };
  }
  return best && { from: best.from, to: best.to };
}

/** Loudness of `n` equal slices of a decoded song, 0..1 (a look at a few samples of each: a whole song takes a few ms). */
export function waveOf(buffer, n) {
  const out = new Float32Array(n);
  const chans = Array.from({ length: Math.min(2, buffer.numberOfChannels || 1) }, (_, i) => buffer.getChannelData(i));
  const slice = chans[0].length / n;
  const step = Math.max(1, Math.floor(slice / 1500) | 1);
  let max = 0;
  for (let i = 0; i < n; i++) {
    let sum = 0, k = 0;
    const end = Math.floor((i + 1) * slice);
    for (const d of chans) for (let j = Math.floor(i * slice); j < end; j += step, k++) sum += d[j] * d[j];
    out[i] = k ? Math.sqrt(sum / k) : 0;
    if (out[i] > max) max = out[i];
  }
  for (let i = 0; i < n; i++) out[i] = Math.max(0.08, max > 0 ? out[i] / max : 0);
  return out;
}

/**
 * A stretch of a song, round after round. Nothing is ever failed here.
 * @param {{ map: object, difficulty: string, from?: number, to?: number, hand?: 'L'|'R'|null, speed?: number, loop?: boolean, auto?: boolean }} o
 */
export function createDrill({ map, difficulty, from = null, to = null, hand = null, speed = 100, loop = true, auto = false }) {
  if (hand !== 'L' && hand !== 'R') hand = null;
  let now = speedOf(speed), round = 0;
  const leadTime = new Session({ ...map, notes: [] }, { difficulty }).leadTime;
  return {
    from: from ?? 0, to, hand, loop: !!loop, auto: !!auto,
    /** Rounds begun so far: 1 during the first. */
    get round() { return round; },
    get speed() { return now; },
    get rate() { return now / 100; },
    /** Song seconds from the start of a round to the start of the stretch: a first note is never sudden. */
    get leadIn() { return Math.max(0.75 * leadTime, LEAD_REAL_S * now / 100); },
    nextSession() { round++; return new Session(map, { difficulty, noFail: true, rate: now / 100, from, to, hand }); },
    /** A round is over. clean = every note cut; faster = the next one will be quicker because of it. */
    done(session) {
      const clean = session.total > 0 && session.hits === session.total;
      const faster = clean && !!auto && now < 100;
      if (faster) now = Math.min(100, now + PRACTICE.UP);
      return { clean, again: !!loop, speed: now, faster };
    },
  };
}
