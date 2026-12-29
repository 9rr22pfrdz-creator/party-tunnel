// Trial — the stroke of the player, thrown down the corridor. There is only one mark on the screen: what the thumb draws. The fingertip is the point of the
// blade: every bit of the stroke, once drawn, leaves the glass and flies toward the bottom of the corridor, and the light it is made of stretches out in depth behind it.
//
// It is a real object in the scene (three.js), not a drawing over it: it gets smaller toward the vanishing point by itself, blocks that are nearer hide it,
// it lights the floor under it. It never opens sideways: each point keeps its place across the corridor, only the distance changes.
//
// Lengths of time are real seconds; `r` (song seconds per real second) keeps them so.
import { COLORS, WORLD, noteZ } from '../../../js/config.js';
import { CAM_DIST, drawZ } from '../../../js/render/layout.js';

/** speed: m/s down the corridor. tail: how far the light stretches behind the front, m. stay: how long that light stays tied to the glass, s.
 *  point: 1, that light comes to a point under the finger; 0, it is as tall as the stroke.
 *  slant: 0, the whole stroke is at the same distance, like a line that runs away; 1, every bit leaves when the thumb draws it (it bends like a whip). */
export const THROWS = {
  lancio: { speed: 130, tail: 13, stay: 0, body: 1, slant: 0.15, point: 0 },
  riga: { speed: 130, tail: 1.2, stay: 0, body: 0.8, slant: 0.1, point: 0 },
  scia: { speed: 130, tail: 60, stay: 0.14, body: 1, slant: 0.1, point: 1 },
};
// It is born on the glass, under the finger, and gathers speed: one sees one's own stroke, then it is gone. SNAP: how long it takes to leave, s.
const SNAP = 0.075, gone = (a, v) => (a <= 0 ? 0 : v * a * a / (a + SNAP)), when = (d, v) => (d <= 0 ? 0 : (d + Math.sqrt(d * d + 4 * v * d * SNAP)) / (2 * v));
const N = 22, MAX = 20, FAR_Z = 46, SLOW = 260, FAST = 800;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), out = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const FULL = { L: rgb(COLORS.NOTE_L_BASE), R: rgb(COLORS.NOTE_R_BASE) }, LIGHT = { L: rgb(COLORS.NOTE_L_HOT), R: rgb(COLORS.NOTE_R_HOT) };

const VERT = 'attribute vec3 aFull,aLight; attribute vec4 aQ; attribute float aSeed; varying vec3 vF,vL; varying vec4 vQ; varying float vS; void main(){ vS=aSeed; vF=aFull; vL=aLight; vQ=aQ; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }';
// aQ: which part (0 front, 1 body, 2 light on the floor), across, along, strength
const FRAG = `varying vec3 vF,vL; varying vec4 vQ; varying float vS; float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
void main(){ float k=vQ.x,u=vQ.y,s=vQ.z,a=vQ.w; vec3 c; float al;
  if(k<.5){ float m=abs(u),w=fwidth(m)*.9; c=mix(vec3(1.),vL,smoothstep(.42-w,.42+w,m)); c=mix(c,vec3(.02,.01,.05),smoothstep(.80-w,.80+w,m)); al=1.-smoothstep(1.-w*2.,1.,m); }
  else if(k<1.5){ float n=s*6.,i=floor(n),x=fract(n),g=fwidth(n)*.8,w=fwidth(u),len=.58+.42*h1(i*3.7+floor(vS+.5)),bar=(1.-smoothstep(len-w,len+w,u))*smoothstep(.06,.06+g,x)*(1.-smoothstep(.94-g,.94,x)),q=1.-u;      // a pane of light made of straight bars: they all point at the end of the corridor
    c=mix(vF*.8,mix(vF,vL,1.-smoothstep(.45-w,.45+w,u/len)),bar); c=mix(c,vec3(1.),bar*(1.-smoothstep(.10-w,.10+w,u/len))); al=mix(.12+.38*q,.55+.45*q,bar)*smoothstep(0.,.10,q); }
  else { float x=1.-abs(s),z=1.-u; c=vL; al=smoothstep(0.,.6,x)*z*z*.36; }
  gl_FragColor=vec4(c,clamp(al*a,0.,1.)); }`;

export function createThrow(THREE, scene) {
  const PER = (N + 1) * 4 + 4, geo = new THREE.BufferGeometry(), size = { position: 3, aFull: 3, aLight: 3, aQ: 4, aSeed: 1 }, A = {};
  for (const k in size) { A[k] = new THREE.BufferAttribute(new Float32Array(MAX * PER * size[k]), size[k]); A[k].setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, A[k]); }
  const idx = []; for (let m = 0; m < MAX; m++) { const o = m * PER, quad = (a, b, c, d) => idx.push(o + a, o + b, o + c, o + b, o + d, o + c), F = (N + 1) * 4; quad(F, F + 1, F + 2, F + 3); for (let i = 0; i < N; i++) { const p = i * 4; quad(p + 2, p + 3, p + 6, p + 7); } for (let i = 0; i < N; i++) { const p = i * 4; quad(p, p + 1, p + 4, p + 5); } }
  geo.setIndex(idx); const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide })); mesh.frustumCulled = false; mesh.renderOrder = 12; geo.setDrawRange(0, 0); scene.add(mesh);

  let seed = 0, L = null, strokes = [], pens = new Map(), n = 0, kind = THROWS.lancio;
  const world = (x, y) => ({ x: (x - L.cx) * CAM_DIST / L.f, y: L.eyeY - (y - L.cy) * CAM_DIST / L.f });

  // ---- what the thumb draws. A stroke is one gesture: it ends when the thumb stops, turns back or lifts.
  const open = (pen, hand, p) => { pen.s = { hand, seed: Math.floor(Math.random() * 50), P: [p], dx: 0, dy: 0, live: true, hit: null, off: Infinity }; strokes.push(pen.s); if (strokes.length > MAX) strokes.shift(); };
  function close(pen, t) { const s = pen.s; pen.s = null; if (!s) return; pen.was = s; s.live = false; if (s.off === Infinity) s.off = t; if (s.P.length < 2) strokes = strokes.filter((q) => q !== s); }
  function draw(blades, t, r) {
    for (const b of blades) {
      let pen = pens.get(b.id); if (!pen) pens.set(b.id, pen = { s: null, last: -Infinity, x: 0, y: 0, go: 0 });
      for (const q of b.points) {
        if (q.t <= pen.last) continue; const first = pen.last === -Infinity, x = q.x - pen.x, y = q.y - pen.y, l = Math.hypot(x, y); if (!first && l < 1.2) continue;
        const v = first ? 0 : l / Math.max(0.002, (q.t - pen.last) / r), w = world(q.x, q.y), was = { ...world(pen.x, pen.y), px: pen.x, py: pen.y, t: pen.last, go: 0 }; pen.go += (clamp((v - SLOW) / (FAST - SLOW), 0, 1) - pen.go) * 0.55;
        if (!first) {
          if (pen.s && (q.t - pen.last > 0.06 * r || (x * pen.s.dx + y * pen.s.dy) < 0.15 * l)) close(pen, pen.last);
          if (!pen.s && pen.go > 0.12) { open(pen, b.side, was); pen.s.dx = x / l; pen.s.dy = y / l; }
          if (pen.s) { if (pen.go < 0.05) close(pen, q.t); else { pen.s.P.push({ ...w, px: q.x, py: q.y, t: q.t, go: pen.go }); pen.s.dx += (x / l - pen.s.dx) * 0.35; pen.s.dy += (y / l - pen.s.dy) * 0.35; } }
        }
        pen.last = q.t; pen.x = q.x; pen.y = q.y;
      }
      if (pen.s && (!b.active || t - pen.last > 0.05 * r)) close(pen, pen.last);
    }
    if (pens.size > 16) for (const id of pens.keys()) if (!blades.some((b) => b.id === id)) pens.delete(id);
  }

  /** The stroke in N equal pieces, a little longer than the thumb at both ends, smoothed. */
  function pieces(s, back, fore) {
    const P = s.P, z = P.length - 1, dir = (a, b) => { const x = b.x - a.x, y = b.y - a.y, l = Math.hypot(x, y) || 1; return [x / l, y / l]; }, a = dir(P[Math.min(z, 3)], P[0]), b = dir(P[Math.max(0, z - 3)], P[z]);
    const Q = [{ ...P[0], x: P[0].x + a[0] * back, y: P[0].y + a[1] * back }, ...P, { ...P[z], x: P[z].x + b[0] * fore, y: P[z].y + b[1] * fore }], D = [0]; for (let i = 1; i < Q.length; i++) D.push(D[i - 1] + Math.hypot(Q[i].x - Q[i - 1].x, Q[i].y - Q[i - 1].y));
    const len = D[D.length - 1], R = []; if (len < 0.05) return null; let k = 1;
    for (let i = 0; i <= N; i++) { const d = len * i / N; while (k < Q.length - 1 && D[k] < d) k++; const u = (d - D[k - 1]) / (D[k] - D[k - 1] || 1), p = Q[k - 1], q = Q[k]; R.push({ x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u, t: p.t + (q.t - p.t) * u, go: p.go + (q.go - p.go) * u }); }
    for (let m = 0; m < 3; m++) for (let i = 1, q = R[0]; i < N; i++) { const o = { ...R[i] }; for (const c of ['x', 'y', 't', 'go']) o[c] = (q[c] + 2 * R[i][c] + R[i + 1][c]) / 4; q = R[i]; R[i] = o; }
    R.len = len; return R;
  }
  const put = (i, x, y, z, hand, a, b, c, d) => { A.position.setXYZ(i, x, y, z); A.aFull.setXYZ(i, ...FULL[hand]); A.aLight.setXYZ(i, ...LIGHT[hand]); A.aQ.setXYZW(i, a, b, c, d); A.aSeed.setX(i, seed); };

  /** One stroke, as it is now. Says if there is still something to see. */
  function shape(s, t, r) {
    seed = s.seed;
    const hot = s.hit ? out((t - s.hit.t) / r / 0.05) : 0, R = pieces(s, 0.20 + 0.10 * hot, 0.10 + 0.14 * hot), v = kind.speed; if (!R) return s.live; const o = n * PER; let near = -1e9, x0 = 1e9, x1 = -1e9, zf = 0;
    const F = R.map((p) => {
      const a = Math.max(0, (t - s.P[0].t - Math.max(0, p.t - s.P[0].t) * kind.slant) / r), z = -gone(a, v); near = Math.max(near, z); zf = Math.min(zf, z);
      let x = p.x, y = p.y; if (s.hit) { const k = clamp(z / s.hit.z, 0, 1) * hot; x += s.hit.x * k; y += s.hit.y * k; }                                   // it goes where the block is
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); return { x, y, z: z + 0.15, a, go: p.go };
    });
    if (near < -FAR_Z || n >= MAX) return s.live; const strong = s.hit ? 1 : 0.8, past = s.hit ? clamp((t - s.hit.t) / r - s.hit.fly, 0, 1) : 0, dim = strong * (1 - 0.35 * out(past / 0.14));
    const tip = s.P[s.P.length - 1], sx = (p) => p.x * CAM_DIST / (CAM_DIST - p.z), sy = (p) => (p.y - L.eyeY) * CAM_DIST / (CAM_DIST - p.z);
    for (let i = 0; i <= N; i++) {
      const p = F[i], g = F[Math.max(0, i - 1)], q = F[Math.min(N, i + 1)], u = i / N, dx = sx(q) - sx(g), dy = sy(q) - sy(g), l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, fade = 1 - clamp((-p.z - FAR_Z * 0.45) / (FAR_Z * 0.55), 0, 1);
      const w = (0.060 + 0.022 * hot) * Math.pow(CAM_DIST / (CAM_DIST - p.z), -0.45) * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 1.15))), 0.6) * clamp(0.25 + p.go, 0, 1), al = fade * clamp(p.go * 3, 0, 1);
      put(o + i * 4, p.x + nx * w, p.y + ny * w, p.z, s.hand, 0, 1, u, al * Math.max(0.5, dim)); put(o + i * 4 + 1, p.x - nx * w, p.y - ny * w, p.z, s.hand, 0, -1, u, al * Math.max(0.5, dim));
      const free = Math.max(0, p.a - kind.stay), bz = kind.stay ? 0.15 - gone(free, v * 1.25) : 0.15, back = Math.min(0.15, Math.max(p.z, Math.min(bz, p.z + kind.tail)));
      put(o + i * 4 + 2, p.x, p.y, p.z, s.hand, 1, 0, u, al * dim * kind.body); put(o + i * 4 + 3, p.x + (tip.x - p.x) * kind.point, p.y + (tip.y - p.y) * kind.point, back, s.hand, 1, 1, u, al * dim * kind.body);
    }
    const f = o + (N + 1) * 4, xa = x0 - 0.45, xb = x1 + 0.45, back = Math.min(0, zf + 5), lit = dim * (1 - clamp(-zf / FAR_Z, 0, 1)) * clamp(-zf / 1.5, 0, 1);                                    // the light it throws on the floor
    put(f, xa, 0.02, zf, s.hand, 2, 0, -1, lit); put(f + 1, xb, 0.02, zf, s.hand, 2, 0, 1, lit); put(f + 2, xa, 0.02, back, s.hand, 2, 1, -1, lit); put(f + 3, xb, 0.02, back, s.hand, 2, 1, 1, lit);
    n++; return true;
  }

  return {
    set kind(k) { kind = THROWS[k] || THROWS.lancio; mesh.visible = !!THROWS[k]; strokes = []; pens.clear(); geo.setDrawRange(0, 0); },
    clear() { strokes = []; pens.clear(); geo.setDrawRange(0, 0); },
    /** A block was cut by this blade. Says after how many real seconds the stroke gets there. */
    hit(note, bladeId, t, r, lead) {
      const pen = pens.get(bladeId), s = pen && (pen.s || pen.was), z0 = noteZ(note.t - t, lead), own = WORLD.SPAWN_DIST / lead * r, age = s ? (t - s.P[0].t) / r * (1 - kind.slant * 0.5) : 0; let fly = 0; for (let i = 0; i < 6; i++) fly = clamp(when(-z0 - 0.2 - own * fly, kind.speed) - age, 0, 0.12); if (!s) return fly;
      if (s.hit) return fly;                                                                   // one stroke, more blocks: the first says where it goes
      const T = { x: L.laneX[note.lane], y: L.rowY[note.row] }, P = s.P, z = P.length - 1, x = P[z].x - P[0].x, y = P[z].y - P[0].y, l = Math.hypot(x, y) || 1, ux = x / l, uy = y / l, ex = T.x - P[0].x, ey = T.y - P[0].y, along = ex * ux + ey * uy, keep = clamp(along, 0.15 * l, l + 0.12);
      s.hit = { t, fly, z: Math.min(-0.5, drawZ(noteZ(note.t - t - fly * r, lead))), x: T.x - (P[0].x + ux * keep), y: T.y - (P[0].y + uy * keep) }; return fly;
    },
    draw(blades, t, r, layout) {
      L = layout; n = 0; draw(blades, t, r); strokes = strokes.filter((s) => shape(s, t, r) || s.live); geo.setDrawRange(0, n * (6 + N * 12)); if (n) for (const k in A) { A[k].clearUpdateRanges(); A[k].addUpdateRange(0, n * PER * size[k]); A[k].needsUpdate = true; }
    },
    get count() { return n; },
  };
}
