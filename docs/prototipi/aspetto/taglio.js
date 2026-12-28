// The cut of the player. There is only one ribbon: the path of the thumb. When a block is cut that same path swells, starts a little before the
// point where the thumb began and shoots a little past the fingertip, then goes out quickly. A good streak makes it longer, hardly wider.
const KEEP = 0.15, GROW = 0.055, FADE = 0.17, N = 26, out = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

export function createCuts() {
  let strokes = [];
  const from = (b) => { let t = -1e9; for (const s of strokes) if (s.id === b.id) t = Math.max(t, s.last); return t; };
  /** Which way the path goes at one end, over the last `reach` pixels: one trembling sample must not bend the tip. */
  function way(P, end, reach) { const a = end ? P.length - 1 : 0, d = end ? -1 : 1; let i = a; while (i + d >= 0 && i + d < P.length && Math.hypot(P[i].x - P[a].x, P[i].y - P[a].y) < reach) i += d; const x = (P[a].x - P[i].x), y = (P[a].y - P[i].y), l = Math.hypot(x, y) || 1; return [x / l, y / l]; }
  /** The path cut into N equal pieces, longer at both ends. Every point: x, y, when, 0..1 along. */
  function trace(P, back, fore, reach) {
    const [ax, ay] = way(P, false, reach), [bx, by] = way(P, true, reach), a = P[0], z = P[P.length - 1];
    const Q = [{ x: a.x + ax * back, y: a.y + ay * back, t: a.t }, ...P, { x: z.x + bx * fore, y: z.y + by * fore, t: z.t }], D = [0]; for (let i = 1; i < Q.length; i++) D.push(D[i - 1] + Math.hypot(Q[i].x - Q[i - 1].x, Q[i].y - Q[i - 1].y));
    const len = D[D.length - 1]; if (len < 6) return null; const R = []; let k = 1;
    for (let i = 0; i <= N; i++) { const d = len * i / N; while (k < Q.length - 1 && D[k] < d) k++; const u = (d - D[k - 1]) / (D[k] - D[k - 1] || 1), p = Q[k - 1], q = Q[k]; R.push({ x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u, t: p.t + (q.t - p.t) * u, s: i / N }); }
    for (let n = 0; n < 2; n++) for (let i = 1, px = R[0].x, py = R[0].y; i < N; i++) { const x = R[i].x, y = R[i].y; R[i].x = (px + 2 * x + R[i + 1].x) / 4; R[i].y = (py + 2 * y + R[i + 1].y) / 4; px = x; py = y; }      // touches come in straight pieces: round them
    return R;
  }
  function ribbon(c, R, width, layers) {
    const A = [], B = []; for (let i = 0; i <= N; i++) { const p = R[Math.max(0, i - 1)], q = R[Math.min(N, i + 1)], l = Math.hypot(q.x - p.x, q.y - p.y) || 1; A.push(-(q.y - p.y) / l); B.push((q.x - p.x) / l); }
    for (const [k, color, al, plus] of layers) { c.globalAlpha = al; c.fillStyle = color; c.beginPath(); for (let i = 0; i <= N; i++) { const w = width(R[i], i) * k + plus * Math.min(1, width(R[i], i) / 2); c.lineTo(R[i].x + A[i] * w, R[i].y + B[i] * w); } for (let i = N; i >= 0; i--) { const w = width(R[i], i) * k + plus * Math.min(1, width(R[i], i) / 2); c.lineTo(R[i].x - A[i] * w, R[i].y - B[i] * w); } c.closePath(); c.fill(); }
    c.globalAlpha = 1;
  }
  const speed = (P, t) => { const z = P[P.length - 1]; let i = P.length - 1; while (i > 0 && z.t - P[i].t < 0.04) i--; const d = z.t - P[i].t; return d > 0.004 && t - z.t < 0.05 ? Math.hypot(z.x - P[i].x, z.y - P[i].y) / d : 0; };
  return {
    clear() { strokes = []; },
    /** A block has been cut by this blade. power: 0..1, how long the streak is. */
    hit(blade, info, power, t) {
      if (!blade) return; const live = strokes.find((s) => s.id === blade.id && s.live); if (live) { live.power = Math.max(live.power, power); return; }
      const B = blade.points, done = from(blade); let i = B.length - 1; while (i > 0 && B[i - 1].t > done && B[i].t - B[i - 1].t < 0.07) { const x = B[i].x - B[i - 1].x, y = B[i].y - B[i - 1].y, l = Math.hypot(x, y); if (l > 1.5 && x * info.dirX + y * info.dirY < 0.2 * l) break; i--; }
      const P = B.slice(i).map((p) => ({ x: p.x, y: p.y, t: p.t })); if (P.length < 2) P.unshift({ x: P[0].x - info.dirX * 8, y: P[0].y - info.dirY * 8, t: P[0].t - 0.01 });
      strokes.push({ id: blade.id, hand: blade.side, P, last: P[P.length - 1].t, dx: info.dirX, dy: info.dirY, t0: t, live: true, end: 0, power });
    },
    draw(c, blades, t, box, colors, glow) {
      let any = false; c.lineJoin = 'round';
      const skin = (h) => (glow ? [[1.9, h.hot, 0.16, 5], [1.2, h.hot, 0.60, 1], [0.62, '#ffffff', 1, 0]] : [[1, '#05030c', 0.55, 5], [1, h.hot, 1, 1.5], [0.58, '#ffffff', 1, 0]]);
      for (const s of strokes) {
        const b = blades.find((q) => q.id === s.id);
        if (s.live) {                                                    // the thumb is still going: the cut goes with it; if it turns back this cut is over, and makes room for the next
          if (b) for (const p of b.points) if (p.t > s.last) { const z = s.P[s.P.length - 1], x = p.x - z.x, y = p.y - z.y, l = Math.hypot(x, y); if (l < 1.5) continue; if (x * s.dx + y * s.dy < 0.25 * l) { s.live = false; s.fade = 0.09; break; } s.P.push({ x: p.x, y: p.y, t: p.t }); s.last = p.t; s.dx += (x / l - s.dx) * 0.4; s.dy += (y / l - s.dy) * 0.4; }
          if (!b || !b.active || t - s.last > 0.05 || t - s.t0 > 0.24) s.live = false; if (!s.live) s.end = Math.max(t, s.t0 + (s.fade ? 0.04 : 0.07));
        }
        const a = t - s.t0, g = out(a / GROW), u = s.live ? 0 : Math.max(0, (t - s.end) / (s.fade || FADE)); if (u >= 1) { s.gone = true; continue; } any = true;
        const k = s.power, R = trace(s.P, box * (0.40 + 0.75 * k) * g, box * (0.38 + 0.85 * k) * g + box * 0.35 * out(u), box * 0.5); if (!R) continue;
        const W = box * (0.060 + 0.028 * k) * Math.pow(1 - u, 1.2), tail = 0.6 * u * u;
        ribbon(c, R, (p) => { const q = (p.s - tail) / (1 - tail); if (q <= 0 || q >= 1) return 0; const now = Math.pow(Math.sin(Math.PI * Math.pow(q, 1.5)), 0.75) * W, was = 7 * Math.min(1, Math.max(0, 1 - (s.t0 - p.t) / KEEP)) * Math.min(1, (1 - q) * 6); return was + (now - was) * g; }, skin(colors[s.hand]));
      }
      strokes = strokes.filter((s) => !s.gone);
      for (const b of blades) {                                          // no block cut (yet): the plain trail of the thumb, it too a little past the fingertip
        const done = from(b), P = b.points.filter((q) => q.t > t - KEEP && q.t >= done); if (P.length < 2) continue; const v = b.active ? Math.min(box * 0.34, speed(P, t) * 0.018) : 0, R = trace(P, P[0] === b.points[0] && done < 0 ? v : 0, v, box * 0.5); if (!R) continue; any = true;
        ribbon(c, R, (p) => 7 * Math.min(1, Math.max(0, 1 - (t - p.t) / KEEP)) * Math.min(1, (1 - p.s) * 6 + (v ? 0 : 0.5)) * Math.min(1, 0.15 + p.s * 4), skin(colors[b.side]));
      }
      return any;
    },
    get count() { return strokes.length; },
  };
}
