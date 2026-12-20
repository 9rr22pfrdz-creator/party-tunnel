// Party Tunnel — autoplay bot (?autoplay=1). PURE logic (no DOM).
// Plans one synthetic swipe ("stroke") per note group and injects its samples
// through the real input pipeline (BladeTracker), so hit detection, trails and
// cut effects are all exercised exactly like with a real thumb.
//
//   const bot = createAutoplay({ session, inject, getProjector });
//   each frame, BEFORE draining input: bot.update(songTime);
//   inject = { start(id, side, x, y, t), move(id, x, y, t), end(id, t) }   (song seconds)
//
// Groups: a whole chain (one swipe through all links), same-hand simultaneous
// notes (stacks / side-by-side, one swipe), and each hand separately (doubles
// use two blades). Strokes pass through the slot centers along the arrow,
// centered on the note time, ~0.08 s long at a realistic thumb speed. Lead-in
// and follow-through are shortened when they would touch another note.

import { DIRS, noteZ } from '../config.js';

const SAMPLE_DT = 1 / 240;      // injected sample spacing (s) — like a 240 Hz touch digitizer
const LOOKAHEAD = 0.6;          // plan strokes this far ahead (s)
const SPEED = 1400;             // px/s of a normal swipe
const STACK_SPEED = 1800;       // px/s through a stack of simultaneous notes
const EXT = 1.0;                // lead-in / follow-through length, in hit radii
const MIN_EXT = 0.2;            // shortest lead-in / follow-through (still crosses the center)
const GROUP_EPS = 0.015;        // notes this close in time form one group (same hand)
const MARGIN = 3;               // px of extra clearance around other notes

const DOT_PREF = ['D', 'U', 'L', 'R', 'DL', 'DR', 'UL', 'UR'];

function lowerBound(notes, t) {
  let lo = 0, hi = notes.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (notes[m].t < t) lo = m + 1; else hi = m; }
  return lo;
}

export function createAutoplay({ session, inject, getProjector }) {
  const notes = session.notes;
  const early = session.windowEarly, late = session.windowLate, lead = session.leadTime;
  const planned = new Map();     // note -> planned pass time (s)
  let planIdx = 0;
  let strokes = [];
  let nextId = 1;
  let sig = '';
  const lastDir = { L: null, R: null };

  function projSig(p) {
    const a = p.slot(0, 0), b = p.slot(3, 2);
    return `${p.radius.toFixed(2)}|${a.x.toFixed(1)},${a.y.toFixed(1)}|${b.x.toFixed(1)},${b.y.toFixed(1)}`;
  }

  function collectGroup(idx) {
    const n = notes[idx];
    if (n.chain) {
      const out = [];
      for (let j = Math.max(0, idx - 12); j < Math.min(notes.length, idx + 16); j++) {
        const m = notes[j];
        if (m.chain && m.chain.id === n.chain.id && m.hand === n.hand && !planned.has(m) && m.state === 'incoming') out.push(m);
      }
      out.sort((a, b) => a.t - b.t || a.chain.index - b.chain.index);
      return out;
    }
    const out = [n];
    let dir = n.dir;
    for (let j = idx + 1; j < notes.length && notes[j].t - n.t <= GROUP_EPS; j++) {
      const m = notes[j];
      if (m.chain || m.hand !== n.hand || planned.has(m) || m.state !== 'incoming') continue;
      if (dir === 'ANY' || m.dir === 'ANY' || m.dir === dir) {
        out.push(m);
        if (dir === 'ANY' && m.dir !== 'ANY') dir = m.dir;
      }
    }
    return out;
  }

  // ---- obstacle test -------------------------------------------------------
  function conflicts(samples, group, proj, t0, t1) {
    const r = proj.radius + MARGIN;
    const r2 = r * r;
    const from = lowerBound(notes, t0 - late - 0.05);
    const others = [];
    for (let j = from; j < notes.length && notes[j].t <= t1 + early + 0.05; j++) {
      const o = notes[j];
      if (group.includes(o) || o.state !== 'incoming') continue;
      const s = proj.slot(o.lane, o.row);
      const hi = planned.has(o) ? Math.min(o.t + late, planned.get(o) - 0.004) : o.t + late;
      others.push({ o, sx: s.x, sy: s.y, lo: o.t - early - 0.01, hi });
    }
    let pre = 0, post = 0, core = 0;
    if (!others.length) return { pre, post, core, total: 0 };
    for (const p of samples) {
      for (const ob of others) {
        if (p.t < ob.lo || p.t > ob.hi) continue;
        let dx = p.x - ob.sx, dy = p.y - ob.sy;
        let hit = dx * dx + dy * dy < r2;
        if (!hit && typeof proj.project === 'function') {
          const q = proj.project(ob.o.lane, ob.o.row, noteZ(ob.o.t - p.t, lead));
          if (q && Number.isFinite(q.x) && q.scale > 0 && q.scale <= 4) {
            dx = p.x - q.x; dy = p.y - q.y;
            hit = dx * dx + dy * dy < r2;
          }
        }
        if (hit) {
          if (p.phase < 0) pre++; else if (p.phase > 0) post++; else core++;
        }
      }
    }
    return { pre, post, core, total: pre + post + core };
  }

  // ---- stroke geometry -----------------------------------------------------
  function waypointsFor(group, u, proj) {
    const pts = group.map((n) => { const s = proj.slot(n.lane, n.row); return { x: s.x, y: s.y, t: n.t }; });
    const t0 = group[0].t;
    const sameTime = group.every((n) => Math.abs(n.t - t0) <= GROUP_EPS);
    if (!sameTime) return pts.sort((a, b) => a.t - b.t);             // chain: through each center in time
    if (pts.length === 1) return pts;
    // stack / side-by-side: straight line through the centroid along u
    let cx = 0, cy = 0;
    for (const p of pts) { cx += p.x; cy += p.y; }
    cx /= pts.length; cy /= pts.length;
    const ss = pts.map((p) => (p.x - cx) * u.x + (p.y - cy) * u.y).sort((a, b) => a - b);
    const tMid = group.reduce((a, n) => a + n.t, 0) / group.length;
    const sMid = (ss[0] + ss[ss.length - 1]) / 2;
    const out = [];
    for (const s of ss) {
      if (out.length && s - out[out.length - 1].s < 1) continue;
      out.push({ s, x: cx + u.x * s, y: cy + u.y * s, t: tMid + (s - sMid) / STACK_SPEED });
    }
    return out;
  }

  function sampleStroke(wps, u, ePre, ePost) {
    const first = wps[0], last = wps[wps.length - 1];
    const keys = [{ x: first.x - u.x * ePre, y: first.y - u.y * ePre, t: first.t - ePre / SPEED, phase: -1 }];
    for (const w of wps) keys.push({ x: w.x, y: w.y, t: w.t, phase: 0 });
    keys.push({ x: last.x + u.x * ePost, y: last.y + u.y * ePost, t: last.t + ePost / SPEED, phase: 1 });
    // enforce strictly increasing key times
    for (let i = 1; i < keys.length; i++) if (keys[i].t <= keys[i - 1].t) keys[i].t = keys[i - 1].t + 0.001;
    const out = [];
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      const n = Math.max(1, Math.ceil((b.t - a.t) / SAMPLE_DT));
      for (let k = 0; k < n; k++) {
        const f = k / n;
        const phase = i === 0 ? -1 : i === keys.length - 2 ? 1 : 0;
        out.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, t: a.t + (b.t - a.t) * f, phase: k === 0 ? a.phase : phase });
      }
    }
    const e = keys[keys.length - 1];
    out.push({ x: e.x, y: e.y, t: e.t, phase: 1 });
    return out;
  }

  function planGroup(group, proj) {
    const r = proj.radius;
    const hand = group[0].hand;
    const arrow = group.find((n) => n.dir !== 'ANY');
    let candidates;
    if (arrow) candidates = [DIRS[arrow.dir]];
    else if (group.length > 1) {
      const a = proj.slot(group[0].lane, group[0].row), b = proj.slot(group[group.length - 1].lane, group[group.length - 1].row);
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      candidates = l > 1 ? [{ x: (b.x - a.x) / l, y: (b.y - a.y) / l }] : DOT_PREF.map((k) => DIRS[k]);
    } else {
      // single dot: alternate up/down like a human, then anything that is free
      const prev = lastDir[hand];
      const first = prev && prev.y > 0.3 ? 'U' : 'D';
      candidates = [first, ...DOT_PREF.filter((k) => k !== first)].map((k) => DIRS[k]);
    }

    let best = null;
    for (const u of candidates) {
      const wps = waypointsFor(group, u, proj);
      let ePre = EXT * r, ePost = EXT * r;
      let samples = null, c = null;
      for (let it = 0; it < 8; it++) {
        samples = sampleStroke(wps, u, ePre, ePost);
        c = conflicts(samples, group, proj, samples[0].t, samples[samples.length - 1].t);
        if (!c.pre && !c.post) break;
        if (c.pre) ePre = Math.max(MIN_EXT * r, ePre * 0.6);
        if (c.post) ePost = Math.max(MIN_EXT * r, ePost * 0.6);
      }
      const cand = { u, wps, samples, cost: c.total };
      if (!best || cand.cost < best.cost) best = cand;
      if (cand.cost === 0) break;
    }
    lastDir[hand] = best.u;
    for (const n of group) {
      // planned pass time = time of the waypoint closest to the note's slot
      const s = proj.slot(n.lane, n.row);
      let bt = n.t, bd = Infinity;
      for (const w of best.wps) { const d = Math.hypot(w.x - s.x, w.y - s.y); if (d < bd) { bd = d; bt = w.t; } }
      planned.set(n, bt);
    }
    strokes.push({ id: `auto${nextId++}`, side: hand, samples: best.samples, i: 0, started: false, group });
  }

  /** Layout changed (resize / rotation): drop every stroke that still has notes ahead of it. */
  function replanAfterLayoutChange(songTime) {
    const keep = [];
    for (const s of strokes) {
      if (s.done) continue;
      const pending = s.group.filter((n) => n.state === 'incoming');
      if (s.started && !pending.length) { keep.push(s); continue; }
      if (s.started) {
        const lastT = s.samples[Math.max(0, s.i - 1)].t;
        inject.end(s.id, Math.min(lastT, songTime));
      }
      for (const n of s.group) planned.delete(n);
    }
    strokes = keep;
    planIdx = 0;
  }

  return {
    /** Plan upcoming strokes and inject every sample with t <= songTime. */
    update(songTime) {
      const proj = getProjector && getProjector();
      if (!proj || !(proj.radius > 0)) return;
      const s = projSig(proj);
      if (s !== sig) { if (sig) replanAfterLayoutChange(songTime); sig = s; }

      while (planIdx < notes.length && notes[planIdx].t <= songTime + LOOKAHEAD) {
        const n = notes[planIdx];
        if (!planned.has(n) && n.state === 'incoming') {
          const g = collectGroup(planIdx);
          if (g.length) planGroup(g, proj);
        }
        planIdx++;
      }

      for (const st of strokes) {
        const sm = st.samples;
        while (st.i < sm.length && sm[st.i].t <= songTime) {
          const p = sm[st.i++];
          if (!st.started) { inject.start(st.id, st.side, p.x, p.y, p.t); st.started = true; }
          else inject.move(st.id, p.x, p.y, p.t);
        }
        if (st.i >= sm.length && !st.done) { inject.end(st.id, sm[sm.length - 1].t); st.done = true; }
      }
      if (strokes.length > 8 || strokes.some((x) => x.done)) strokes = strokes.filter((x) => !x.done);
    },
    /** Forget all plans (e.g. after a restart). */
    reset() { planned.clear(); strokes = []; planIdx = 0; sig = ''; },
  };
}
