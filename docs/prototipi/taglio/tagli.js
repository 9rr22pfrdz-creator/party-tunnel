// Trial — the cuts one can choose in the page. "Com'è ora" and the long blade are flat, drawn on a 2D sheet over the scene; the thrown strokes are in lancio.js.
import { COLORS } from '../../../js/config.js';
import { CAM_DIST, projectWorld } from '../../../js/render/layout.js';
import { createCuts } from '../../../js/render/cuts.js';
import { createThrow, THROWS } from './lancio.js';

export const LOOKS = {
  ora: { name: 'Com’è ora', say: 'Il taglio resta dove passa il pollice.' },
  lancio: { name: 'Lancio', say: 'Il tuo tratto nasce sotto il dito e parte: vola in fondo al corridoio con la sua luce dietro.' },
  riga: { name: 'Solo la riga', say: 'Come Lancio, ma vola soltanto il tratto, pulito, senza luce dietro.' },
  scia: { name: 'Lancio lungo', say: 'La luce resta attaccata al dito e si allunga fino in fondo, poi si stacca.' },
  lunga: { name: 'Lama lunga', say: 'Quella di prima: una lama attaccata al pollice, che spazza il corridoio.' },
};
const INK = '#05030c', FULL = { L: COLORS.TRAIL_L, R: COLORS.TRAIL_R }, LIGHT = { L: COLORS.NOTE_L_HOT, R: COLORS.NOTE_R_HOT };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), out = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3), THROWN = (k) => !!THROWS[k];

export function createTrial(canvas, { THREE, scene }) {
  const c = canvas.getContext('2d'), base = createCuts(), air = createThrow(THREE, scene); let L = null, w = 1, h = 1, dpr = 1, look = 'lancio', dirty = false, zones = null;
  const at = (x, y, z) => projectWorld(L, x, y, Math.min(z, 4), { x: 0, y: 0 });
  const world = (px, py) => ({ x: (px - L.cx) * CAM_DIST / L.f, y: L.eyeY - (py - L.cy) * CAM_DIST / L.f });
  const size = (z) => CAM_DIST / (CAM_DIST - z);                                  // 1 on the glass, smaller down the corridor

  // ---- shapes
  function fill(P, color, ink = 0, alpha = 1) {
    c.globalAlpha = alpha; c.beginPath(); for (const p of P) c.lineTo(p.x, p.y); c.closePath();
    if (ink > 0) { c.lineJoin = 'round'; c.lineWidth = ink * 2; c.strokeStyle = INK; c.stroke(); }
    c.fillStyle = color; c.fill();
  }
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

  return {
    get look() { return look; }, set look(v) { look = v; air.kind = v; arms.clear(); base.clear(); dirty = true; },
    size(W, H, ratio) { w = W; h = H; dpr = Math.min(2, ratio || 1); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; },
    clear() { arms.clear(); base.clear(); air.clear(); dirty = true; },
    /** A block was cut. Says after how many real seconds it splits: the time the stroke takes to get there. */
    cut(note, info, blade, t, session, r) {
      if (THROWN(look)) return air.hit(note, info.bladeId, t, r, session.leadTime); if (look === 'ora') { base.hit(blade, info.dirX, info.dirY, t, r); return 0; }
      const m = arms.get(info.bladeId); if (m) m.hot = t; return 0;
    },
    /** Where a cut counts right now: for every block that is lit, the circles a thumb may pass through (regole.js). null: not shown. */
    set zones(z) { zones = z; },
    /** Before the picture: the strokes that fly are part of the scene. */
    fly(blades, t, r, layout) { L = layout; if (THROWN(look)) air.draw(blades, t, r, L); },
    /** After it: what is flat. blades: the thumbs; t: song time; r: rate; far: { ahead, reach }. */
    draw(blades, t, r, far, layout) {
      L = layout; const flat = !THROWN(look); if (!(flat && blades.length) && !arms.size && !dirty && !zones) return; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, w, h); dirty = false;
      if (zones) { dirty = true; for (const { hand, circles } of zones) { c.beginPath(); for (const q of circles) { c.moveTo(q.x + q.r, q.y); c.arc(q.x, q.y, q.r, 0, Math.PI * 2); } c.globalAlpha = 0.30; c.fillStyle = LIGHT[hand]; c.fill(); } c.globalAlpha = 1; }
      if (look === 'lunga') { if (long(blades, t, r, far)) dirty = true; } else if (flat && base.draw(c, blades, t, L.boxPx, FULL, r)) dirty = true; c.globalAlpha = 1;
    },
    setLayout(l) { L = l; },
  };
}
