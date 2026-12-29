// Trial — the stroke of the player, with some depth. There is only one mark on the screen, what the thumb draws: the fingertip is the point of the blade, and every
// bit of the stroke, once drawn, leaves the glass, slips a little way into the corridor and goes out there, with a pane of light between itself and the glass.
//
// It is only for the eyes: where and when a block can be cut is the business of the game (js/game/session.js) and does not change. It never goes far from the finger.
// It is a real object in the scene (three.js), so the perspective is the one of the corridor; it is drawn over the blocks, because the player must always see their cut.
//
// Lengths of time are real seconds; `r` (song seconds per real second) keeps them so.
import { COLORS } from '../../../js/config.js';
import { CAM_DIST } from '../../../js/render/layout.js';

/** deep: how far it goes, times the depth chosen. quick: how fast it gets there, s. hold: how long the light stays on the glass before it follows, s. life: when it is gone, s. */
export const THROWS = {
  lancio: { deep: 1, quick: 0.055, hold: 0.080, life: 0.25 },
  scia: { deep: 1.45, quick: 0.060, hold: 0.150, life: 0.29 },
};
/** Metres into the corridor (a block is half a metre wide). */
export const DEPTHS = { poco: 1.5, medio: 2.7, tanto: 4.2 };

const N = 24, MAX = 16, SLOW = 120, FAST = 520, BAR = 0.21, NEAR = 1.15;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), out = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const FULL = { L: rgb(COLORS.NOTE_L_BASE), R: rgb(COLORS.NOTE_R_BASE) }, LIGHT = { L: rgb(COLORS.NOTE_L_HOT), R: rgb(COLORS.NOTE_R_HOT) };

const VERT = 'attribute vec3 aFull,aLight; attribute vec4 aQ; attribute float aSeed; varying vec3 vF,vL; varying vec4 vQ; varying float vS; void main(){ vS=aSeed; vF=aFull; vL=aLight; vQ=aQ; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }';
// aQ: which part (0 the stroke, 1 the pane), across, along, strength
const FRAG = `varying vec3 vF,vL; varying vec4 vQ; varying float vS; float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
void main(){ float k=vQ.x,u=vQ.y,s=vQ.z,a=vQ.w; vec3 c; float al;
  if(k<.5){ float m=abs(u),w=fwidth(m)*.9; c=mix(vec3(1.),vL,smoothstep(.46-w,.46+w,m)); c=mix(c,vec3(.02,.01,.05),smoothstep(.79-w,.79+w,m)); al=1.-smoothstep(1.-w*2.,1.,m); }
  else { float i=floor(s),x=fract(s),g=fwidth(s)*.8,w=fwidth(u),len=.62+.38*h1(i*3.7+floor(vS+.5)),bar=(1.-smoothstep(len-w,len+w,u))*smoothstep(.05,.05+g,x)*(1.-smoothstep(.95-g,.95,x)),q=1.-u;      // straight bars of light: they all point at the end of the corridor
    c=mix(vF*.86,mix(vF,vL,1.-smoothstep(.5-w,.5+w,u/len)),bar); al=mix(.34+.58*q,.70+.30*q,bar); }
  gl_FragColor=vec4(c,clamp(al*a,0.,1.)); }`;

export function createThrow(THREE, scene) {
  const PER = (N + 1) * 4, geo = new THREE.BufferGeometry(), size = { position: 3, aFull: 3, aLight: 3, aQ: 4, aSeed: 1 }, A = {};
  for (const k in size) { A[k] = new THREE.BufferAttribute(new Float32Array(MAX * PER * size[k]), size[k]); A[k].setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, A[k]); }
  const idx = []; for (let m = 0; m < MAX; m++) for (const part of [2, 0]) for (let i = 0; i < N; i++) { const p = m * PER + i * 4 + part; idx.push(p, p + 1, p + 4, p + 1, p + 5, p + 4); }
  geo.setIndex(idx); const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide })); mesh.frustumCulled = false; mesh.renderOrder = 10.5; geo.setDrawRange(0, 0); scene.add(mesh);

  let seed = 0, L = null, strokes = [], pens = new Map(), n = 0, kind = THROWS.lancio, depth = DEPTHS.medio;
  const world = (x, y) => ({ x: (x - L.cx) * CAM_DIST / L.f, y: L.eyeY - (y - L.cy) * CAM_DIST / L.f });

  // ---- what the thumb draws. A stroke is one gesture: it ends when the thumb stops, turns back or lifts.
  const open = (pen, hand, p) => { pen.s = { hand, seed: Math.floor(Math.random() * 50), P: [p], dx: 0, dy: 0, live: true, hit: null }; strokes.push(pen.s); if (strokes.length > MAX) strokes.shift(); };
  function close(pen) { const s = pen.s; pen.s = null; if (!s) return; pen.was = s; s.live = false; if (s.P.length < 2) strokes = strokes.filter((q) => q !== s); }
  function draw(blades, t, r) {
    for (const b of blades) {
      let pen = pens.get(b.id); if (!pen) pens.set(b.id, pen = { s: null, last: -Infinity, x: 0, y: 0, go: 0 });
      for (const q of b.points) {
        if (q.t <= pen.last) continue; const first = pen.last === -Infinity, x = q.x - pen.x, y = q.y - pen.y, l = Math.hypot(x, y); if (!first && l < 1.2) continue;
        const v = first ? 0 : l / Math.max(0.002, (q.t - pen.last) / r), w = world(q.x, q.y), was = { ...world(pen.x, pen.y), t: pen.last, go: 0 }; pen.go += (clamp((v - SLOW) / (FAST - SLOW), 0, 1) - pen.go) * 0.55;
        if (!first) {
          if (pen.s && (q.t - pen.last > 0.06 * r || (x * pen.s.dx + y * pen.s.dy) < 0.15 * l)) close(pen);
          if (!pen.s && pen.go > 0.12) { open(pen, b.side, was); pen.s.dx = x / l; pen.s.dy = y / l; }
          if (pen.s) { if (pen.go < 0.05) close(pen); else { pen.s.P.push({ ...w, t: q.t, go: pen.go }); pen.s.dx += (x / l - pen.s.dx) * 0.35; pen.s.dy += (y / l - pen.s.dy) * 0.35; } }
        }
        pen.last = q.t; pen.x = q.x; pen.y = q.y;
      }
      if (pen.s && (!b.active || t - pen.last > 0.05 * r)) close(pen);
    }
    if (pens.size > 16) for (const id of pens.keys()) if (!blades.some((b) => b.id === id)) pens.delete(id);
  }

  /** The stroke in N equal pieces, a little longer than the thumb at both ends, smoothed. d: metres from where the thumb began. */
  function pieces(s, back, fore) {
    const P = s.P, z = P.length - 1, dir = (a, b) => { const x = b.x - a.x, y = b.y - a.y, l = Math.hypot(x, y) || 1; return [x / l, y / l]; }, a = dir(P[Math.min(z, 3)], P[0]), b = dir(P[Math.max(0, z - 3)], P[z]);
    const Q = [{ ...P[0], x: P[0].x + a[0] * back, y: P[0].y + a[1] * back }, ...P, { ...P[z], x: P[z].x + b[0] * fore, y: P[z].y + b[1] * fore }], D = [0]; for (let i = 1; i < Q.length; i++) D.push(D[i - 1] + Math.hypot(Q[i].x - Q[i - 1].x, Q[i].y - Q[i - 1].y));
    const len = D[D.length - 1], R = []; if (len < 0.05) return null; let k = 1;
    for (let i = 0; i <= N; i++) { const d = len * i / N; while (k < Q.length - 1 && D[k] < d) k++; const u = (d - D[k - 1]) / (D[k] - D[k - 1] || 1), p = Q[k - 1], q = Q[k]; R.push({ x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u, t: p.t + (q.t - p.t) * u, go: p.go + (q.go - p.go) * u, d: d - back }); }
    for (let m = 0; m < 3; m++) for (let i = 1, q = R[0]; i < N; i++) { const o = { ...R[i] }; for (const c of ['x', 'y', 't', 'go']) o[c] = (q[c] + 2 * R[i][c] + R[i + 1][c]) / 4; q = R[i]; R[i] = o; }
    return R;
  }
  const put = (i, x, y, z, hand, a, b, c, d) => { A.position.setXYZ(i, x, y, z); A.aFull.setXYZ(i, ...FULL[hand]); A.aLight.setXYZ(i, ...LIGHT[hand]); A.aQ.setXYZW(i, a, b, c, d); A.aSeed.setX(i, seed); };

  /** One stroke, as it is now. Says if there is still something to see. */
  function shape(s, t, r) {
    seed = s.seed; const hot = s.hit === null ? 0 : out((t - s.hit) / r / 0.05), R = pieces(s, 0.20 + 0.14 * hot, 0.16 + 0.20 * hot); if (!R) return s.live; if ((t - R[N].t) / r > kind.life || n >= MAX) return s.live;
    // the bits drawn later hurry after the first ones: the stroke stays straight, as it was drawn, while it goes in
    // far from the middle of the screen the same depth looks much bigger: there it goes in less, so that it never leaves the finger
    const o0 = s.P[0], o1 = s.P[s.P.length - 1], side = Math.hypot((o0.x + o1.x) / 2, (o0.y + o1.y) / 2 - L.eyeY), D = depth * kind.deep, q0 = D / (CAM_DIST + D) * Math.min(1, NEAR / (side || 1)), deep = CAM_DIST * q0 / (1 - q0), into = (a) => -deep * (1 - Math.exp(-Math.max(0, a) / kind.quick)), F = R.map((p) => { const a = Math.max(0, (t - p.t) / r), b = a + Math.min(0.055, Math.max(0, p.t - s.P[0].t) / r * 0.7); return { x: p.x, y: p.y, z: into(b), back: into(b - kind.hold), k: clamp(1 - a / kind.life, 0, 1), go: p.go, d: p.d }; });
    const sx = (p) => p.x * CAM_DIST / (CAM_DIST - p.z), sy = (p) => (p.y - L.eyeY) * CAM_DIST / (CAM_DIST - p.z), o = n * PER;
    for (let i = 0; i <= N; i++) {
      const p = F[i], g = F[Math.max(0, i - 1)], q = F[Math.min(N, i + 1)], u = i / N, dx = sx(q) - sx(g), dy = sy(q) - sy(g), l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, al = clamp(p.go * 3, 0, 1);
      const w = (0.060 + 0.014 * hot) * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 1.25))), 0.65) * clamp(0.25 + p.go, 0, 1) * Math.pow(p.k, 0.55);
      put(o + i * 4, p.x + nx * w, p.y + ny * w, p.z, s.hand, 0, 1, u, al * Math.min(1, p.k * 3)); put(o + i * 4 + 1, p.x - nx * w, p.y - ny * w, p.z, s.hand, 0, -1, u, al * Math.min(1, p.k * 3));
      const e = al * Math.min(1, p.k * 1.9) * Math.min(1, Math.min(u, 1 - u) * 9); put(o + i * 4 + 2, p.x, p.y, p.z, s.hand, 1, 0, p.d / BAR + 40, e); put(o + i * 4 + 3, p.x, p.y, p.back, s.hand, 1, 1, p.d / BAR + 40, e);
    }
    n++; return true;
  }

  return {
    set kind(k) { kind = THROWS[k] || THROWS.lancio; mesh.visible = !!THROWS[k]; strokes = []; pens.clear(); geo.setDrawRange(0, 0); },
    set depth(k) { depth = DEPTHS[k] || DEPTHS.medio; },
    clear() { strokes = []; pens.clear(); geo.setDrawRange(0, 0); },
    /** A block was cut by this blade: the stroke swells a little. */
    hit(bladeId, t) { const pen = pens.get(bladeId), s = pen && (pen.s || pen.was); if (s && s.hit === null) s.hit = t; },
    draw(blades, t, r, layout) {
      L = layout; n = 0; draw(blades, t, r); strokes = strokes.filter((s) => shape(s, t, r)); geo.setDrawRange(0, n * N * 12); if (n) for (const k in A) { A[k].clearUpdateRanges(); A[k].addUpdateRange(0, n * PER * size[k]); A[k].needsUpdate = true; }
    },
  };
}
