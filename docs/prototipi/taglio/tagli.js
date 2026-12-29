// Trial — cuts with depth: the thumb cuts near, on the glass, and something of that cut goes down the corridor and splits the block.
// Everything is flat and drawn on a 2D sheet over the scene, with the perspective of the game (layout.js). World: metres, y up, the player at +z.
// Lengths of time are real seconds: `rate` (slow motion) keeps them the same for the eyes, or slows them down too (slow: true).
import { COLORS, WORLD, noteZ } from '../../../js/config.js';
import { CAM_DIST, drawZ, projectWorld } from '../../../js/render/layout.js';
import { createCuts } from '../../../js/render/cuts.js';

export const LOOKS = {
  ora: { name: 'Com’è ora', say: 'Il taglio resta dove passa il pollice.' },
  aria: { name: 'Lama d’aria', say: 'Il colpo si stacca dal pollice, vola nel corridoio e spacca il cubo. Parte anche quando tagli a vuoto.' },
  lunga: { name: 'Lama lunga', say: 'Dal pollice esce una lama che si allunga verso il fondo e spazza il corridoio con te.' },
  fila: { name: 'Tagli in fila', say: 'Il tuo taglio si ripete sempre più lontano, uno dopo l’altro, fino al cubo.' },
  squarcio: { name: 'Squarcio', say: 'Il pollice taglia qui, e laggiù l’aria si apre in due attorno al cubo.' },
};
const INK = '#05030c', FULL = { L: COLORS.TRAIL_L, R: COLORS.TRAIL_R }, LIGHT = { L: COLORS.NOTE_L_HOT, R: COLORS.NOTE_R_HOT }, N = 22;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), out = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3), mix = (a, b, u) => a + (b - a) * u;

export function createTrial(canvas) {
  const c = canvas.getContext('2d'), base = createCuts(); let L = null, w = 1, h = 1, dpr = 1, look = 'aria', fx = [], strokes = new Map(), dirty = false, lead = 1.5, zones = null;
  const at = (x, y, z) => projectWorld(L, x, y, Math.min(z, 4), { x: 0, y: 0 });
  const world = (px, py) => ({ x: (px - L.cx) * CAM_DIST / L.f, y: L.eyeY - (py - L.cy) * CAM_DIST / L.f });
  const size = (z) => CAM_DIST / (CAM_DIST - z);                                  // 1 on the glass, smaller down the corridor

  // ---- shapes
  function fill(P, color, ink = 0, alpha = 1) {
    c.globalAlpha = alpha; c.beginPath(); for (const p of P) c.lineTo(p.x, p.y); c.closePath();
    if (ink > 0) { c.lineJoin = 'round'; c.lineWidth = ink * 2; c.strokeStyle = INK; c.stroke(); }
    c.fillStyle = color; c.fill();
  }
  /** A straight cut, pointed at both ends. C: its middle; d: which way; half: half its length; wide: half its width (m). */
  function needle(C, d, half, wide, colors, ink, alpha = 1) {
    const n = { x: -d.y, y: d.x };
    colors.forEach(([color, k], j) => {
      const A = [], B = [], K = j ? half * (0.9 - 0.1 * j) : half;
      for (let i = 0; i <= N; i++) { const u = -1 + 2 * i / N, q = Math.pow(Math.max(0, 1 - Math.abs(u + 0.15 * (1 - u * u)) ** 1.7), 1) * wide * k, x = C.x + d.x * u * K, y = C.y + d.y * u * K; A.push(at(x + n.x * q, y + n.y * q, C.z)); B.unshift(at(x - n.x * q, y - n.y * q, C.z)); }
      fill(A.concat(B), color, j ? 0 : ink, alpha);
    });
  }
  /** The blade of air: a crescent, pointed at both ends, that opens toward the bottom of the corridor. C: the middle of its front. p: the side it bends to. */
  function crescent(C, d, p, half, bend, deep, thick, hand, alpha, ink) {
    const arc = (k) => { const P = []; for (let i = 0; i <= N; i++) { const u = -1 + 2 * i / N, q = 1 - u * u, b = bend * (q * (1 - k) - 1 + 0), z = C.z + deep * (1 - q * (1 - k * 0.5)); P.push(at(C.x + d.x * u * half + p.x * b, C.y + d.y * u * half + p.y * b, z)); } return P; };
    const front = arc(0), band = (k) => front.concat(arc(k).reverse());
    fill(band(thick), FULL[hand], ink, alpha); fill(band(thick * 0.62), LIGHT[hand], 0, alpha); fill(band(thick * 0.26), '#ffffff', 0, alpha);
  }
  /** The side a crescent bends to: across the swipe, toward the far end of the corridor. */
  function side(S, d) {
    const vx = -S.x, vy = L.eyeY - S.y; let n = { x: -d.y, y: d.x }; const s = vx * n.x + vy * n.y; if (Math.abs(s) < 0.06 ? n.x * (S.x > 0 ? -1 : 1) < 0 : s < 0) n = { x: -n.x, y: -n.y }; return n;
  }

  // ---- what flies. Every one has: t0 (song seconds), from S to T (world), d the swipe, fly how long it takes to arrive (real s)
  const DRAW = {
    aria(e, a) {
      const v = Math.max(60, (e.T.z - 0.4 > -1 ? 6 : -e.T.z) / Math.max(0.03, e.fly)), after = Math.max(0, a - e.fly), life = e.empty ? 0.20 : 0.17; if (after > life) return false;
      const u = clamp(a / e.fly, 0, 1), o = after / life, z = u < 1 ? mix(0.3, e.T.z, u) : e.T.z - v * 0.62 * life * out(o), k = out(u);
      const C = { x: mix(e.S.x, e.T.x, k), y: mix(e.S.y, e.T.y, k), z }, g = e.empty ? 0.72 : 1, open = mix(0.42, 0.86, out(a / 0.09)) * (1 + 0.35 * o) * g, thin = (1 - o * o) * (e.empty ? 0.6 : 1);
      for (const [back, al] of [[0.030, 0.28], [0.016, 0.5]]) if (a > back) { const zb = Math.min(0.3, z + v * back); crescent({ x: C.x, y: C.y, z: zb }, e.d, e.p, open * 0.94, open * 0.52, 1.6, 0.16 * thin, e.hand, al * (1 - o) * (e.empty ? 0.5 : 1), 0); }
      crescent(C, e.d, e.p, open, open * 0.55, 1.6, 0.62 * thin, e.hand, e.empty ? 0.6 * (1 - o) : 1 - o * o * o, 3 * size(z) * thin);
      return true;
    },
    fila(e, a) {
      const n = 3, step = Math.max(0.017, e.fly / n), life = 0.11; if (a > step * (n + 2) + life) return false;
      for (let i = n + 2; i >= 1; i--) {
        const b = a - i * step; if (b < 0 || b > life) continue; const u = i / n, hit = i === n && !e.empty, o = b / life, z = u <= 1 ? mix(0.3, e.T.z, u) : e.T.z - (u - 1) * n * 4, m = Math.min(1, u);
        const k = (hit ? 1.35 : u > 1 ? 0.75 : 0.95) * (e.empty ? 0.7 : 1);
        needle({ x: mix(e.S.x, e.T.x, m), y: mix(e.S.y, e.T.y, m), z }, e.d, 0.66 * k * mix(0.55, 1.1, out(b / 0.05)), 0.075 * k * Math.pow(1 - o, 1.3), [[FULL[e.hand], 1], [hit ? '#ffffff' : LIGHT[e.hand], 0.55]], 2.5 * size(z), e.empty ? 0.55 : 1);
      }
      return true;
    },
    squarcio(e, a) {
      const life = 0.22, b = a - e.fly; if (b > life) return false; if (b < 0) return true; const o = b / life, g = out(b / 0.05), k = e.empty ? 0.6 : 1;
      const open = 0.15 * k * Math.min(1, b / 0.035) * Math.pow(1 - Math.max(0, (o - 0.25) / 0.75), 2), half = mix(0.5, 1.15, g) * k;
      needle(e.T, e.d, half * 1.06, open + 0.045 * (1 - o), [[FULL[e.hand], 1]], 2.5, e.empty ? 0.6 : 1); needle(e.T, e.d, half, open + 0.018 * (1 - o), [['#ffffff', 1]], 0); needle(e.T, e.d, half * 0.92, open * 0.72, [[INK, 1]], 0);
      return true;
    },
  };

  /** The long blade: one thing, held by the thumb. It lies in the corridor, from the fingertip to its point far away; what it sweeps stays in the air for a moment.
   *  The point goes a little ahead of the hand, in the direction of the swipe: aiming lower reaches lower. */
  const SWEEP = 0.15, arms = new Map();
  function long(blades, t, r, far) {
    let any = false; const tip = -far.ahead - 3.5;
    for (const b of blades) {
      let m = arms.get(b.id); if (!m) arms.set(b.id, m = { P: [], last: -1e9, hot: -9, go: 0 }); m.hand = b.side; const B = b.points;
      for (let i = 1; i < B.length; i++) {
        const p = B[i]; if (p.t <= m.last) continue; m.last = p.t; const o = B[Math.max(0, i - 4)], T = Math.max(0.004, (p.t - o.t) / r), dx = p.x - o.x, dy = p.y - o.y, l = Math.hypot(dx, dy) || 1, v = l / T;
        m.go += (clamp((v - 350) / 700, 0, 1) - m.go) * 0.5; const s = world(p.x, p.y), ahead = (0.18 + far.reach * 0.55) * m.go; m.P.push({ x: s.x, y: s.y, fx: s.x + dx / l * ahead, fy: s.y - dy / l * ahead, t: p.t, go: m.go });
      }
    }
    for (const [id, m] of arms) {
      m.P = m.P.filter((p) => t - p.t < SWEEP * r); if (!m.P.length) { if (!blades.some((b) => b.id === id)) arms.delete(id); continue; } if (m.P.length < 2) continue; any = true;
      const z = m.P.length - 1, hot = clamp(1 - (t - m.hot) / r / 0.16, 0, 1), age = (p) => clamp(1 - (t - p.t) / r / SWEEP, 0, 1) * p.go, A = m.P.map((p) => at(p.x, p.y, 0.2)), F = m.P.map((p) => at(p.fx, p.fy, tip)), col = FULL[m.hand], lit = LIGHT[m.hand];
      for (let i = 0; i < z; i++) {
        const k = age(m.P[i + 1]); if (k < 0.02) continue; const g = c.createLinearGradient(A[i + 1].x, A[i + 1].y, F[i + 1].x, F[i + 1].y); g.addColorStop(0, col + 'ff'); g.addColorStop(0.6, lit + 'cc'); g.addColorStop(1, hot > 0 ? '#ffffff' : lit + '99');
        c.globalAlpha = k * (0.55 + 0.35 * hot); c.fillStyle = g; c.beginPath(); c.moveTo(A[i].x, A[i].y); c.lineTo(A[i + 1].x, A[i + 1].y); c.lineTo(F[i + 1].x, F[i + 1].y); c.lineTo(F[i].x, F[i].y); c.closePath(); c.fill();
      }
      const a = A[z], f = F[z], k = Math.min(1, age(m.P[z]) * 1.6); if (k < 0.05) continue; const l = Math.hypot(f.x - a.x, f.y - a.y) || 1, nx = -(f.y - a.y) / l, ny = (f.x - a.x) / l, W = L.boxPx * (0.11 + 0.03 * hot);
      const edge = (q) => { const X = [], Y = []; for (let i = 0; i <= 8; i++) { const u = i / 8, e = W * q * (u < 0.12 ? 0.4 + 5 * u : 1 - 0.86 * (u - 0.12) / 0.88), x = a.x + (f.x - a.x) * u, y = a.y + (f.y - a.y) * u; X.push({ x: x + nx * e, y: y + ny * e }); Y.unshift({ x: x - nx * e, y: y - ny * e }); } return X.concat(Y); };
      fill(edge(1), lit, 3, k); fill(edge(0.55), '#ffffff', 0, k);
    }
    return any;
  }

  // ---- swipes that meet nothing: the blade leaves all the same, lighter, when the thumb stops, turns or lifts
  function empties(blades, t, r, far) {
    for (const b of blades) {
      let s = strokes.get(b.id); if (!s) strokes.set(b.id, s = { last: b.points.length ? b.points[0].t : t, x: 0, y: 0, dx: 0, dy: 0, len: 0, t0: t, cut: -1, done: false });
      const P = b.points; let end = false, px = s.x, py = s.y;
      for (const p of P) {
        if (p.t <= s.last && s.len) continue; if (!s.len && !s.dx && !s.dy) { if (s.seen) { const x = p.x - s.x, y = p.y - s.y, l = Math.hypot(x, y); if (l > 2) { s.dx = x / l; s.dy = y / l; s.len = l; s.t0 = s.last; } } else { s.x = p.x; s.y = p.y; s.seen = true; } s.last = Math.max(s.last, p.t); if (s.len) { s.x = p.x; s.y = p.y; } continue; }
        const x = p.x - s.x, y = p.y - s.y, l = Math.hypot(x, y); if (l < 1.5) continue;
        if (x * s.dx + y * s.dy < 0.2 * l) { end = true; px = s.x; py = s.y; finish(s, px, py, t, r, far, b); s.dx = x / l; s.dy = y / l; s.len = l; s.t0 = s.last; s.x = p.x; s.y = p.y; s.last = p.t; s.done = false; continue; }
        s.dx += (x / l - s.dx) * 0.4; s.dy += (y / l - s.dy) * 0.4; s.len += l; s.x = p.x; s.y = p.y; s.last = p.t;
      }
      if (!end && s.len && !s.done && (!b.active || t - s.last > 0.045 * r)) { finish(s, s.x, s.y, t, r, far, b); s.done = true; if (b.active) { s.len = 0; s.dx = s.dy = 0; } }
    }
    if (strokes.size > 12) for (const id of strokes.keys()) if (!blades.some((b) => b.id === id)) strokes.delete(id);
  }
  function finish(s, x, y, t, r, far, b) {
    const time = (s.last - s.t0) / r; if (s.done || s.cut >= s.t0 - 0.02 * r || s.len < L.boxPx * 0.8 || s.len / Math.max(0.01, time) < 500) return;
    const l = Math.hypot(s.dx, s.dy) || 1, d = { x: s.dx / l, y: -s.dy / l }, S = world(x - s.dx * s.len * 0.4, y - s.dy * s.len * 0.4), T = { x: S.x + d.x * 0.2, y: S.y + d.y * 0.2, z: -far.ahead - 5 };
    fx.push({ kind: look, S, T, d, p: side(S, d), hand: b.side, t0: t, fly: look === 'squarcio' ? 0 : 0.075, empty: true });
  }

  return {
    get look() { return look; }, set look(v) { look = v; fx = []; base.clear(); },
    size(W, H, ratio) { w = W; h = H; dpr = Math.min(2, ratio || 1); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; },
    clear() { fx = []; strokes.clear(); arms.clear(); base.clear(); },
    /** A block was cut. Says after how many real seconds it splits: the time the blade takes to get there. */
    cut(note, info, blade, t, session, r, far) {
      lead = session.leadTime; if (look === 'ora') base.hit(blade, info.dirX, info.dirY, t, r); const s = strokes.get(info.bladeId), m = arms.get(info.bladeId); if (s) s.cut = t; if (m) m.hot = t; if (look === 'ora' || look === 'lunga' || !blade) return 0;
      const p = blade.points[blade.points.length - 1], l = Math.hypot(info.dirX, info.dirY) || 1, d = { x: info.dirX / l, y: -info.dirY / l }, S = world(mix(p.x, info.x, 0.4), mix(p.y, info.y, 0.4)), z0 = noteZ(note.t - t, lead);
      const fly = look === 'aria' ? clamp(-z0 / 105, 0.034, 0.085) : look === 'fila' ? clamp(-z0 / 130, 0.040, 0.075) : 0, T = { x: L.laneX[note.lane], y: L.rowY[note.row], z: Math.min(0.4, drawZ(noteZ(note.t - t - fly * r, lead)) + 0.25) };
      const link = note.chain && note.chain.index > 0, e = { kind: look, S, T, d, p: side(S, d), hand: note.hand === 'R' ? 'R' : 'L', t0: t, fly };
      if (!link) fx.push(e); return fly;
    },
    /** Where a cut counts right now: for every block that is lit, the circles a thumb may pass through (regole.js). null: not shown. */
    set zones(z) { zones = z; },
    /** One picture. blades: the thumbs; t: song time; r: rate; far: { ahead, reach }. */
    draw(blades, t, r, far, layout) {
      L = layout; if (look !== 'ora' && look !== 'lunga') empties(blades, t, r, far);
      if (!blades.length && !fx.length && !arms.size && !dirty && !zones) return; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, w, h); dirty = false;
      if (zones) { dirty = true; for (const { hand, circles } of zones) { c.beginPath(); for (const q of circles) { c.moveTo(q.x + q.r, q.y); c.arc(q.x, q.y, q.r, 0, Math.PI * 2); } c.globalAlpha = 0.30; c.fillStyle = LIGHT[hand]; c.fill(); } c.globalAlpha = 1; }
      if (look === 'lunga') { if (long(blades, t, r, far)) dirty = true; } else if (base.draw(c, blades, t, L.boxPx * (look === 'ora' ? 1 : 0.8), FULL, r)) dirty = true; c.globalAlpha = 1;
      fx = fx.filter((e) => DRAW[e.kind](e, (t - e.t0) / r)); if (fx.length) dirty = true; c.globalAlpha = 1;
    },
    setLayout(l) { L = l; },
  };
}
