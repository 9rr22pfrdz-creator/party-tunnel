// Party Tunnel — the cut of the player. There is only one ribbon: the path of the thumb. When a block is cut that same path swells,
// starts a little before the point where the thumb began, shoots a little past the fingertip and goes out quickly.
// One size, always the same (asked by the client on 29 December 2026: it used to grow with the streak and became too wide).
//
// Drawn on the 2D sheet over the scene (fx2d.js), in px of the player's screen. Times are song seconds: `rate` (practice) keeps
// every length of time the same for the eyes.

const POWER = 0.25;                                  // how much bigger than the plain swipe, 0..1
const KEEP = 0.15, GROW = 0.055, FADE = 0.17, N = 26;
const out = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

export function createCuts() {
  let strokes = [];
  const doneBy = (b) => { let t = -1e9; for (const s of strokes) if (s.id === b.id) t = Math.max(t, s.last); return t; };
  /** Which way the path goes at one end, over the last `reach` pixels: one trembling sample must not bend the tip. */
  function way(P, end, reach) {
    const a = end ? P.length - 1 : 0, d = end ? -1 : 1; let i = a;
    while (i + d >= 0 && i + d < P.length && Math.hypot(P[i].x - P[a].x, P[i].y - P[a].y) < reach) i += d;
    const x = P[a].x - P[i].x, y = P[a].y - P[i].y, l = Math.hypot(x, y) || 1; return [x / l, y / l];
  }
  /** The path cut into N equal pieces, longer at both ends. Every point: x, y, when, 0..1 along. */
  function trace(P, back, fore, reach) {
    const [ax, ay] = way(P, false, reach), [bx, by] = way(P, true, reach), a = P[0], z = P[P.length - 1];
    const Q = [{ x: a.x + ax * back, y: a.y + ay * back, t: a.t }, ...P, { x: z.x + bx * fore, y: z.y + by * fore, t: z.t }], D = [0];
    for (let i = 1; i < Q.length; i++) D.push(D[i - 1] + Math.hypot(Q[i].x - Q[i - 1].x, Q[i].y - Q[i - 1].y));
    const len = D[D.length - 1]; if (len < 6) return null;
    const R = []; let k = 1;
    for (let i = 0; i <= N; i++) { const d = len * i / N; while (k < Q.length - 1 && D[k] < d) k++; const u = (d - D[k - 1]) / (D[k] - D[k - 1] || 1), p = Q[k - 1], q = Q[k]; R.push({ x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u, t: p.t + (q.t - p.t) * u, s: i / N }); }
    for (let n = 0; n < 2; n++) for (let i = 1, px = R[0].x, py = R[0].y; i < N; i++) { const x = R[i].x, y = R[i].y; R[i].x = (px + 2 * x + R[i + 1].x) / 4; R[i].y = (py + 2 * y + R[i + 1].y) / 4; px = x; py = y; }      // touches come in straight pieces: round them
    return R;
  }
  /** Dark under, the colour of the hand, a white heart: it is read on any background. */
  function ribbon(c, R, width, color) {
    const A = [], C = [], W = R.map(width);
    for (let i = 0; i <= N; i++) { const p = R[Math.max(0, i - 1)], q = R[Math.min(N, i + 1)], l = Math.hypot(q.x - p.x, q.y - p.y) || 1; A.push(-(q.y - p.y) / l); C.push((q.x - p.x) / l); }
    for (const [k, col, al, plus] of [[1, '#05030c', 0.55, 5], [1, color, 1, 1.5], [0.58, '#ffffff', 1, 0]]) {
      c.globalAlpha = al; c.fillStyle = col; c.beginPath();
      for (let i = 0; i <= N; i++) { const w = W[i] * k + plus * Math.min(1, W[i] / 2); c.lineTo(R[i].x + A[i] * w, R[i].y + C[i] * w); }
      for (let i = N; i >= 0; i--) { const w = W[i] * k + plus * Math.min(1, W[i] / 2); c.lineTo(R[i].x - A[i] * w, R[i].y - C[i] * w); }
      c.closePath(); c.fill();
    }
    c.globalAlpha = 1;
  }
  const speed = (P, t, r) => { const z = P[P.length - 1]; let i = P.length - 1; while (i > 0 && z.t - P[i].t < 0.04 * r) i--; const d = (z.t - P[i].t) / r; return d > 0.004 && t - z.t < 0.05 * r ? Math.hypot(z.x - P[i].x, z.y - P[i].y) / d : 0; };
  return {
    clear() { strokes = []; },
    /** The box of the player has moved from the middle (the phone is being turned). */
    shift(dx, dy) { for (const s of strokes) for (const p of s.P) { p.x += dx; p.y += dy; } },
    /** A block has been cut by this blade. dirX, dirY: which way (y down). */
    hit(blade, dirX, dirY, t, r = 1) {
      if (!blade || !blade.points.length || strokes.some((s) => s.id === blade.id && s.live)) return;
      const B = blade.points, done = doneBy(blade); let i = B.length - 1;
      while (i > 0 && B[i - 1].t > done && B[i].t - B[i - 1].t < 0.07 * r) { const x = B[i].x - B[i - 1].x, y = B[i].y - B[i - 1].y, l = Math.hypot(x, y); if (l > 1.5 && x * dirX + y * dirY < 0.2 * l) break; i--; }
      const P = B.slice(i).map((p) => ({ x: p.x, y: p.y, t: p.t })); if (P.length < 2) P.unshift({ x: P[0].x - dirX * 8, y: P[0].y - dirY * 8, t: P[0].t - 0.01 });
      strokes.push({ id: blade.id, hand: blade.side, P, last: P[P.length - 1].t, dx: dirX, dy: dirY, t0: t, live: true, end: 0, fade: 0 });
    },
    /** c: the 2D context; box: the side of a block, px; colors: { L, R }. Says whether it drew something. */
    draw(c, blades, t, box, colors, r = 1) {
      let any = false; c.lineJoin = 'round';
      for (const s of strokes) {
        const b = blades.find((q) => q.id === s.id);
        if (s.live) {                               // the thumb is still going: the cut goes with it; if it turns back this cut is over, and makes room for the next
          if (b) for (const p of b.points) if (p.t > s.last) {
            const z = s.P[s.P.length - 1], x = p.x - z.x, y = p.y - z.y, l = Math.hypot(x, y); if (l < 1.5) continue;
            if (x * s.dx + y * s.dy < 0.25 * l) { s.live = false; s.fade = 0.09; break; }
            s.P.push({ x: p.x, y: p.y, t: p.t }); s.last = p.t; s.dx += (x / l - s.dx) * 0.4; s.dy += (y / l - s.dy) * 0.4;
          }
          if (!b || !b.active || t - s.last > 0.05 * r || t - s.t0 > 0.24 * r) s.live = false;
          if (!s.live) s.end = Math.max(t, s.t0 + (s.fade ? 0.04 : 0.07) * r);
        }
        const a = (t - s.t0) / r, g = out(a / GROW), u = s.live ? 0 : Math.max(0, (t - s.end) / r / (s.fade || FADE)); if (u >= 1 || a < -0.5) { s.gone = true; continue; } any = true;
        const R = trace(s.P, box * (0.40 + 0.75 * POWER) * g, box * (0.38 + 0.85 * POWER) * g + box * 0.35 * out(u), box * 0.5); if (!R) continue;
        const W = box * (0.060 + 0.028 * POWER) * Math.pow(1 - u, 1.2), tail = 0.6 * u * u;
        ribbon(c, R, (p) => { const q = (p.s - tail) / (1 - tail); if (q <= 0 || q >= 1) return 0; const now = Math.pow(Math.sin(Math.PI * Math.pow(q, 1.5)), 0.75) * W, before = 7 * Math.min(1, Math.max(0, 1 - (s.t0 - p.t) / r / KEEP)) * Math.min(1, (1 - q) * 6); return before + (now - before) * g; }, colors[s.hand]);
      }
      strokes = strokes.filter((s) => !s.gone);
      for (const b of blades) {                    // no block cut (yet): the plain trail of the thumb, it too a little past the fingertip
        const done = doneBy(b), P = b.points.filter((q) => q.t > t - KEEP * r && q.t >= done); if (P.length < 2) continue;
        const v = b.active ? Math.min(box * 0.34, speed(P, t, r) * 0.018) : 0, R = trace(P, P[0] === b.points[0] && done < 0 ? v : 0, v, box * 0.5); if (!R) continue; any = true;
        ribbon(c, R, (p) => 7 * Math.min(1, Math.max(0, 1 - (t - p.t) / r / KEEP)) * Math.min(1, (1 - p.s) * 6 + (v ? 0 : 0.5)) * Math.min(1, 0.15 + p.s * 4), colors[b.side]);
      }
      return any;
    },
  };
}
