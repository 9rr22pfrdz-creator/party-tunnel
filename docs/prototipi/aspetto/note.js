// Prototype — the notes: still a block that splits in two, but with a character of its own. Local space: the cut goes from +y to -y.
// A strip runs along the cut, the white arrow sits where the cut starts, warm = left, cool = right.
import { THREE, U, Solid, rgb } from './kit.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { DIRS, WORLD, SCORING, noteZ, colorShiftMix } from '../../../js/config.js';
import { NOTE_SIZE, drawZ, sizeBoost } from '../../../js/render/layout.js';

export const HANDS = { L: { far: '#ff9a00', hot: '#ffe42e' }, R: { far: '#00a9c9', hot: '#3dffcf' } };
/** The colours of each block: left, right, arrow. The player of this page can change them. */
export const COLOURS = {}, START = (st) => (st === 'cubo' ? { L: '#ffffff', R: '#ffffff', A: '#0b0b10' } : isFlat(st) ? { L: '#ff8a00', R: '#00b0dc', A: '#ffffff' } : { L: '#ffe42e', R: '#3dffcf', A: '#ffffff' });
/** A flat block has a full colour, deep enough for a white arrow to be read on it, and a light for its rim: the light one of the same hand. */
export const isFlat = (st) => st === 'contorno' || st === 'piatto';
const LIGHT = { L: '#ffe42e', R: '#3dffcf' };
/** How a flat block says that it is time to cut: it lights up with its own colour, never with white, and the arrow stays as it is. */
export const FILLS = { tutto: 'Tutto insieme', scatto: 'Con lo scatto finale', centro: 'Dal centro', bordi: 'Dai bordi', taglio: 'Nel verso del taglio', grana: 'A granelli', strisce: 'A strisce', gradini: 'A gradini' };
/** Full marks for the time: this many seconds before or after the right moment (the same as SCORING.TIMING_FULL_WITHIN). */
export const RIGHT = SCORING.TIMING_FULL_WITHIN;
const INK = '#2b0f3a', CREAM = '#fff6e0', MAX = 90, BITS = 420;
const rb = (w, h, d, r = 0.12) => new RoundedBoxGeometry(w, h, d, 3, r);
const V = (y0, w, t, drop) => [[-w, y0], [-w, y0 - t], [0, y0 - t - drop], [w, y0 - t], [w, y0], [0, y0 - drop]];   // low, wide arrow
const arrow = (s, z, big = 1) => s.cut(V(0.375, 0.375 * big, 0.17, 0.15).map(([x, y]) => [x * 1.13, y + (y > 0.2 ? 0.045 : -0.055)]), 0.05, { tint: 3, glow: 1, at: [0, 0, z] })
  .cut(V(0.36, 0.345 * big, 0.145, 0.15), 0.07, { tint: 2, glow: 1, at: [0, 0, z + 0.012] });

// aInfo.y (tint): 0 its own colour, 1 the colour of the hand, 0.5 a darker shade of it
/** Rings of eight corners, one behind the other: a cut stone. [half, corner, z] */
function gem(rings, k = 1) {
  const R = rings.map(([h, c, z]) => [[h - c, h], [h, h - c], [h, c - h], [h - c, -h], [c - h, -h], [-h, c - h], [-h, h - c], [c - h, h]].map(([x, y]) => [x * k, y * k, z * k])), p = [], T = (...q) => q.forEach((a) => p.push(...a));
  for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j < 8; j++) { const a = R[i][j], b = R[i][(j + 1) % 8], c = R[i + 1][j], d = R[i + 1][(j + 1) % 8]; T(a, b, c); T(b, d, c); }
  for (let j = 1; j < 7; j++) { T(R[0][0], R[0][j + 1], R[0][j]); const e = R[R.length - 1]; T(e[0], e[j], e[j + 1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.computeVertexNormals();
  const N = g.attributes.normal, P = g.attributes.position; let out = 0; for (let i = 0; i < P.count; i++) out += N.getX(i) * P.getX(i) + N.getY(i) * P.getY(i) + N.getZ(i) * P.getZ(i);
  if (out < 0) { const a = P.array; for (let i = 0; i < a.length; i += 9) for (let j = 0; j < 3; j++) { const t = a[i + 3 + j]; a[i + 3 + j] = a[i + 6 + j]; a[i + 6 + j] = t; } g.computeVertexNormals(); }
  return g;
}
/** A block with soft corners: seen from the front a square with round corners (r), its rims rounded too (e). h: half the side, d: half the depth. */
function soft(h, r, e, d = h) {
  const N = 9, M = 5, ring = (k, z, a) => { const o = []; for (let q = 0; q < 4; q++) for (let i = 0; i <= N; i++) { const t = (q + i / N) * Math.PI / 2, x = Math.cos(t), y = Math.sin(t), sx = q === 0 || q === 3 ? 1 : -1, sy = q < 2 ? 1 : -1, R = Math.max(0.004, r - k); o.push([sx * (h - r) + x * R, sy * (h - r) + y * R, z, x * Math.cos(a), y * Math.cos(a), Math.sin(a)]); } return o; };
  const L = []; for (let i = 0; i <= M; i++) { const a = Math.PI / 2 * (1 - i / M); L.push(ring(e * (1 - Math.cos(a)), d - e + e * Math.sin(a), a)); } for (let i = 0; i <= M; i++) { const a = -Math.PI / 2 * i / M; L.push(ring(e * (1 - Math.cos(a)), -d + e + e * Math.sin(a), a)); }
  const p = [], n = [], T = (...q) => q.forEach((v) => { p.push(v[0], v[1], v[2]); n.push(v[3], v[4], v[5]); }), c = L[0].length;
  for (let j = 0; j < L.length - 1; j++) for (let i = 0; i < c; i++) { const k = (i + 1) % c, A = L[j], B = L[j + 1]; T(A[i], B[i], B[k]); T(A[i], B[k], A[k]); }
  const F = L[0], K = L[L.length - 1]; for (let i = 0; i < c; i++) { const k = (i + 1) % c; T([0, 0, d, 0, 0, 1], F[i], F[k]); T([0, 0, -d, 0, 0, -1], K[k], K[i]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); return g;
}
/** One corner of the cage: it follows the round corner of the block. */
const claw = (x, y, h, r, w, l) => { const o = [], N = 7; for (let i = 0; i <= N; i++) { const t = i / N * Math.PI / 2; o.push([h - r + Math.cos(t) * r, h - r + Math.sin(t) * r]); } o.unshift([h, l]); o.push([l, h], [l, h - w]); const R = Math.max(0.02, r - w); for (let i = N; i >= 0; i--) { const t = i / N * Math.PI / 2; o.push([h - w - R + Math.cos(t) * R, h - w - R + Math.sin(t) * R]); } o.push([h - w, l]); const q = o.map(([a, b]) => [a * x, b * y]); return x * y < 0 ? q.reverse() : q; };
const STONE = [[0.35, 0.09, 0.5], [0.45, 0.13, 0.36], [0.5, 0.17, 0.14], [0.5, 0.17, 0.02], [0.34, 0.12, -0.3], [0.12, 0.04, -0.52]];
function boulder(k = 1) {
  const g = new THREE.SphereGeometry(1, 30, 20), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), m = Math.pow(x ** 4 + y ** 4 + z ** 4, 0.25), w = 1 + 0.045 * Math.sin(x * 5 + 1) + 0.05 * Math.sin(y * 6 + z * 3) + 0.035 * Math.sin(x * 11 - y * 7); P.setXYZ(i, x / m * 0.49 * w * k, y / m * 0.49 * w * k, z / m * 0.47 * k); }
  g.computeVertexNormals(); return g;
}
export const STYLES = {
  energia: { name: 'Energia', space: 1, halo: 1, bits: 'shard', fill: '#ffffff', build: () => arrow(new Solid().add(soft(0.5, 0.2, 0.085), { tint: 1 }), 0.515, 0.96).geo(), hull: () => new Solid().add(soft(0.536, 0.235, 0.1, 0.515)).geo() },
  nucleo: { name: 'Nucleo', space: 1, halo: 1, bits: 'shard', fill: '#ffffff', build() {
    const s = new Solid().add(soft(0.43, 0.14, 0.055), { tint: 1 });
    for (const x of [-1, 1]) for (const y of [-1, 1]) s.cut(claw(x, y, 0.5, 0.2, 0.125, 0.13), 1, { c: '#2a3148', c2: '#59658a' }).add(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10), { c: '#ffffff', glow: 1, at: [x * 0.375, y * 0.375, 0.505], rot: [Math.PI / 2, 0, 0] });
    return arrow(s, 0.52, 0.92).geo();
  }, hull: () => new Solid().add(soft(0.54, 0.235, 0.05, 0.52)).geo() },
  materia: { name: 'Materia', space: 1, halo: 1, bits: 'shard', fill: '#ffffff', build: () => arrow(new Solid().add(soft(0.5, 0.2, 0.075), { tint: 1 }), 0.515, 0.96).geo(), hull: () => new Solid().add(soft(0.536, 0.235, 0.09, 0.515)).geo() },
  contorno: { name: 'Contorno', space: 2, halo: 1, bits: 'quad', fill: '#ffffff', build: () => arrow(new Solid().add(soft(0.5, 0.15, 0.02), { tint: 1 }), 0.515, 0.9).geo(), hull: () => new Solid().add(soft(0.54, 0.185, 0.02, 0.51)).geo() },
  piatto: { name: 'Piatto', space: 2, halo: 1, bits: 'quad', fill: '#ffffff', build: () => arrow(new Solid().add(soft(0.5, 0.15, 0.02), { tint: 1 }), 0.515, 0.94).geo(), hull: () => new Solid().add(soft(0.575, 0.2, 0.02, 0.51)).geo() },
  cristallo: { name: 'Cristallo', space: 1, bits: 'shard', fill: '#ffffff', build: () => arrow(new Solid().add(gem(STONE), { tint: 1 }), 0.53, 0.92).geo(), hull: () => new Solid().add(gem(STONE, 1.075)).geo() },
  cubo: { name: 'Cubo', space: 1, any: 1, bits: 'shard', fill: '#ffffff', build: () => arrow(new Solid().add(rb(1, 1, 1, 0.09), { tint: 1 }), 0.505, 1).geo(), hull: () => new Solid().add(rb(1.07, 1.07, 1.03, 0.12)).geo() },
  satellite: { name: 'Satellite', space: 1, bits: 'shard', fill: '#ffffff', build() {
    const s = new Solid().add(rb(0.62, 0.9, 0.6, 0.07), { tint: 1 });
    for (const y of [-0.41, 0.41]) s.add(rb(0.66, 0.1, 0.64, 0.03), { c: '#dfe5ee', at: [0, y, 0] });
    for (const k of [-1, 1]) { s.box(0.1, 0.07, 0.07, { c: '#dfe5ee', at: [k * 0.34, 0, 0] }).box(0.25, 0.78, 0.05, { tint: 0.5, at: [k * 0.5, 0, 0] }); for (let i = 0; i < 4; i++) s.box(0.2, 0.155, 0.06, { c: '#24407e', c2: '#3a63b4', at: [k * 0.5, -0.283 + i * 0.189, 0.004] }); }
    return arrow(s, 0.34, 0.86).geo();
  }, hull: () => new Solid().add(rb(0.74, 1.02, 0.66, 0.08)).box(1.33, 0.86, 0.09).geo() },
  capsula: { name: 'Capsula', space: 1, bits: 'shard', fill: '#ffffff', build() {
    const s = new Solid().add(gem([[0.46, 0.13, 0.46], [0.5, 0.15, 0.4], [0.5, 0.15, -0.44], [0.44, 0.12, -0.5]]), { c: '#8f9bb0', c2: '#e6ebf3' });
    s.add(gem([[0.37, 0.1, 0.51], [0.39, 0.11, 0.46], [0.39, 0.11, 0.3]]), { tint: 1 }); s.box(0.05, 1.012, 0.93, { c: '#2b3247' }); for (const x of [-0.3, 0.3]) s.box(0.1, 0.05, 0.03, { tint: 1, at: [x, -0.44, 0.47] });
    return arrow(s, 0.545, 0.92).geo();
  }, hull: () => new Solid().add(gem([[0.52, 0.15, 0.47], [0.55, 0.16, 0.4], [0.55, 0.16, -0.46]])).geo() },
  meteora: { name: 'Meteora', space: 1, bits: 'shard', fill: '#ffffff', build: () => arrow(new Solid().add(boulder(), { tint: 1 }), 0.54, 0.92).geo(), hull: () => new Solid().add(boulder(1.085)).geo() },
  pacco: { name: 'Pacco regalo', bits: 'paper', fill: CREAM, build() {
    const s = new Solid().add(rb(1, 1, 1), { tint: 1 });
    s.add(rb(0.3, 1.05, 1.05, 0.05), { c: INK });
    for (const k of [-1, 1]) s.tube([[0, 0.5, 0.1], [k * 0.16, 0.74, 0.1], [k * 0.38, 0.73, 0.1], [k * 0.33, 0.56, 0.1], [0, 0.5, 0.1]], 0.075, { c: INK }, 18, 5);
    s.ball(0.1, { c: INK, at: [0, 0.54, 0.1] }, 8);
    return arrow(s, 0.535).geo();
  }, hull: () => new Solid().add(rb(1.13, 1.13, 1.1, 0.16)).geo() },
  pixel: { name: 'Pixel', bits: 'cube', fill: '#ffffff', build() {
    const s = new Solid(), u = 1 / 8;
    s.box(1, 0.76, 1, { tint: 1 }).box(0.76, 1, 1, { tint: 1 }).box(0.88, 0.88, 1.001, { tint: 1 });
    for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) {
      const X = Math.abs(x - 3.5), edge = x === 0 || y === 0 || x === 7 || y === 7, corner = X > 3 && Math.abs(y - 3.5) > 3;
      if (corner) continue;
      if (edge) s.box(u, u, 0.1, { tint: (x === 0 || y === 7) ? 1 : 0.5, c: (x === 0 || y === 7) ? '#ffffff' : '#ffffff', at: [(x - 3.5) * u, (y - 3.5) * u, 0.5] });
      const row = 6 - Math.floor(3.4 - X), on = (y === row - 0 || y === row - 1) && X < 3;
      if (on) { s.box(u, u, 0.12, { tint: 2, glow: 1, at: [(x - 3.5) * u, (y - 3.5) * u, 0.53] }); s.box(u * 1.5, u * 1.5, 0.05, { tint: 3, glow: 1, at: [(x - 3.5) * u, (y - 3.5) * u, 0.53] }); }
    }
    return s.geo();
  }, hull: () => new Solid().box(1.12, 0.88, 1.06).box(0.88, 1.12, 1.06).box(1, 1, 1.06).geo() },
  lanterna: { name: 'Lanterna', bits: 'ember', fill: '#fff3b8', build() {
    const s = new Solid().add(rb(0.94, 0.94, 0.94, 0.2), { tint: 1, glow: 0.75 });
    for (const y of [-0.2, 0.02]) s.box(0.97, 0.022, 0.97, { tint: 0.5, at: [0, y - 0.05, 0] });
    s.add(rb(0.84, 0.12, 0.84, 0.05), { c: INK, at: [0, 0.5, 0] }).add(rb(0.84, 0.12, 0.84, 0.05), { c: INK, at: [0, -0.5, 0] });
    s.box(0.07, 0.2, 0.07, { c: '#e8453c', at: [0, -0.62, 0.2] });
    for (const x of [-0.45, 0.45]) s.box(0.05, 0.96, 0.05, { c: INK, at: [x, 0, 0.45] });
    return arrow(s, 0.5, 0.95).geo();
  }, hull: () => new Solid().add(rb(1.07, 1.12, 1.0, 0.16)).geo() },
  caramella: { name: 'Caramella', bits: 'paper', fill: '#ff5c8a', build() {
    const s = new Solid().add(rb(0.84, 0.94, 0.84, 0.26), { tint: 1 });
    for (const k of [-1, 1]) {                                    // the twisted paper: it says which way the cut does NOT go
      s.cut([[0, 0.07], [0.12, 0.12], [0.24, 0.36], [0.27, 0.22], [0.31, 0.12], [0.29, 0], [0.31, -0.12], [0.27, -0.22], [0.24, -0.36], [0.12, -0.12], [0, -0.07]].map(([x, y]) => [k * (x + 0.38), y]), 0.12, { tint: 0.5 });
      s.box(0.05, 0.2, 0.2, { c: CREAM, at: [k * 0.45, 0, 0] });
    }
    return arrow(s, 0.44, 0.9).geo();
  }, hull: () => { const s = new Solid().add(rb(0.97, 1.07, 0.9, 0.28)); for (const k of [-1, 1]) s.cut([[0, 0.16], [0.1, 0.2], [0.25, 0.46], [0.38, 0.2], [0.37, 0], [0.38, -0.2], [0.25, -0.46], [0.1, -0.2], [0, -0.16]].map(([x, y]) => [k * (x + 0.36), y]), 0.2); return s.geo(); } },
  gelatina: { name: 'Gelatina', bits: 'drop', fill: '#ffffff', build() {
    const s = new Solid().add(rb(1, 1, 1, 0.24), { tint: 1 });
    s.add(rb(0.62, 0.07, 0.04, 0.03), { c: '#ffffff', glow: 1, at: [-0.03, -0.36, 0.5] });
    for (const [x, y, r] of [[0.3, -0.18, 0.055], [-0.28, -0.12, 0.04], [0.08, -0.2, 0.03]]) s.ball(r, { c: '#ffffff', glow: 1, at: [x, y, 0.49] }, 8);
    return arrow(s, 0.52).geo();
  }, hull: () => new Solid().add(rb(1.11, 1.11, 1.06, 0.28)).geo() },
};
const PATTERN = { pacco: 1, pixel: 0, lanterna: 2, caramella: 3, gelatina: 4, cristallo: 5, satellite: 6, capsula: 7, meteora: 8, cubo: 9, energia: 10, nucleo: 11, materia: 12, piatto: 13, contorno: 14 };

const VERT = /* glsl */`
attribute vec3 color,aGo; attribute vec2 aInfo; attribute vec4 aCol,aCut; attribute vec2 aFx; varying vec3 vGo;
uniform vec2 uBend; uniform float uTime,uWob; varying vec3 vC,vP,vN,vCol; varying vec2 vI; varying vec4 vCut; varying vec2 vF; varying vec3 vE;
void main(){ vec3 p=position; vP=p; vE=(inverse(instanceMatrix)*vec4(cameraPosition,1.)).xyz; vN=normalize(mat3(instanceMatrix)*normal); vC=color; vI=aInfo; vCol=aCol.rgb; vCut=aCut; vF=aFx; vGo=aGo;
  if(uWob>0.){ float k=sin(uTime*11.+aFx.x*40.+p.y*3.)*.045; p.x*=1.+k; p.y*=1.-k; }
  vec4 w=instanceMatrix*vec4(p,1.); float d=max(0.,-w.z); w.y-=uBend.y*d*d; w.x+=uBend.x*d*d; gl_Position=projectionMatrix*viewMatrix*w; }`;
const FRAG = /* glsl */`
uniform float uPat,uHow; varying vec3 vGo; uniform vec3 uFill,uInk,uArr,uArr2; uniform float uHull,uTime,uBeat; uniform vec3 uA,uB; varying vec3 vC,vP,vN,vCol,vE; varying vec2 vI; varying vec4 vCut; varying vec2 vF;
/** Something that flows and never repeats: x threads of light, y how dense. */
vec2 flow(vec3 p){ float t=uTime*1.7+vF.x*30.; p=p*3.1+vF.x*vec3(17.,31.,11.); p+=.62*sin(p.yzx*1.7+vec3(0.,t,-t*.7)); p+=.34*sin(p.zxy*3.1+vec3(t*1.3,0.,t)); float a=dot(cos(p*1.13),sin(p.zxy*1.61+1.3)); return vec2(.055/(.055+abs(a-.15)),.5+.33*a); }
/** Looking into the cube: light gathered along the ray. in_: half the size of what glows. */
vec3 inside(vec3 P,vec3 D,vec3 hand,float in_){ vec3 s=vec3(0.),deep=hand*hand*vec3(.50,.42,.55); float a=0.; for(int i=0;i<6;i++){ vec3 q=P+D*(.05+float(i)*.15); if(max(max(abs(q.x),abs(q.y)),abs(q.z))>in_+.02) break; vec2 f=flow(q); float k=exp(-float(i)*.42),co=exp(-dot(q,q)*5.); s+=(hand*(f.y*f.y*.46+co*.40)+mix(hand,vec3(1.),.80)*f.x*(.62+.85*co))*k; a+=k; }
  return deep*.62+s*.52*(1.+.22*uBeat); }
/** The face left by the cut: it burns in the middle, and cools at the rim. */
vec3 section(vec3 P,vec3 hand,float in_){ vec2 f=flow(P*1.2); float m=max(max(abs(P.x),abs(P.y)),abs(P.z))/in_; vec3 c=mix(vec3(1.),mix(hand,vec3(1.),.35),smoothstep(.15,.75,m)); c=mix(c,hand*(.55+.6*f.y),smoothstep(.55,.95,m)); c+=vec3(1.)*f.x*.35*(1.-m*.7); return mix(c,vec3(1.),.75*smoothstep(.90,.95,m)*smoothstep(1.02,.99,m)); }
float S(float e,float x){float w=fwidth(x)*.75+1e-5;return smoothstep(e-w,e+w,x);}
/** How far out we are in a square with round corners: h at its border. */
float rd(vec2 p,float h,float r){ vec2 q=abs(p)-(h-r); return length(max(q,0.))+min(max(q.x,q.y),0.)+h-r; }
uniform vec3 uAccL,uAccR;
/** How much of its colour this point of the face has by now, 0..1. s: when its turn comes, W: how soft the passage is. */
float full(vec2 p){ float k=vGo.x,s,W=.7; if(k<=0.) return 0.; if(k>.995) return 1.; if(uHow<.5) return k; if(uHow<1.5) return .34*k*k;
  if(uHow<2.5) s=rd(p,.5,.15)*2.; else if(uHow<3.5) s=1.-rd(p,.5,.15)*2.; else if(uHow<4.5) s=.5-p.y; else if(uHow<5.5){ vec2 g=floor((p+.5)*11.); s=fract(sin(dot(g+floor(vF.x*50.),vec2(12.9898,78.233)))*43758.5453); W=.22; }
  else if(uHow<6.5){ s=abs(fract((p.x+p.y)*2.)*2.-1.); W=.30; } else return floor(k*4.+.01)/4.;
  return clamp((k*(1.+W)-clamp(s,0.,1.))/W,0.,1.); }
void main(){
  if(vCut.w>.5 && dot(vP.xy,vCut.xy)<vCut.z) discard;
  if(uHull>.5){ gl_FragColor=vec4(uPat>12.5?mix(uInk,vF.y<.5?uAccL:uAccR,vGo.z):uInk,1.); return; }
  if(uPat>12.5&&vI.y<1.5){ vec3 hd=vCol; float m=rd(vP.xy,.5,.15),w=fwidth(m)*.8; if(!gl_FrontFacing){ gl_FragColor=vec4(vCut.w>.5?mix(vF.y<.5?uAccL:uAccR,vec3(1.),.25):hd*.4,1.); return; }
    if(abs(vN.z)<.5||vP.z<0.){ gl_FragColor=vec4(hd*(uPat>13.5?.30:.46),1.); return; }                                                            // flat colours, no light and no shade
    vec3 c,acc=vF.y<.5?uAccL:uAccR,lit=mix(hd,acc,.16*vGo.y); float f=full(vP.xy),dg=vP.x+vP.y,dw=fwidth(dg)*.8,tw=smoothstep(-dw,dw,dg);                          // dark and soft while it waits, its own full colour when a cut counts; the rim takes the light one
    if(uPat>13.5){ c=mix(vec3(.03,.02,.05),hd*.30,.12+.12*uBeat); c=mix(c,lit*mix(.90,1.,tw),f); c=mix(c,mix(hd,acc,vGo.x*.6),smoothstep(.385-w,.385+w,m)); c=mix(c,mix(mix(hd,vec3(1.),.5),acc,vGo.x),smoothstep(.455-w,.455+w,m)); }
    else { c=mix(hd*mix(.80,1.,tw)*.42,lit*mix(.90,1.,tw),f); c=mix(c,mix(mix(hd,vec3(1.),.35)*.8,acc,vGo.x),smoothstep(.425-w,.425+w,m)); }
    gl_FragColor=vec4(c,1.); return; }
  if(!gl_FrontFacing&&uPat>9.5&&vCut.w>.5){ vec3 D=normalize(vP-vE); float dn=dot(D.xy,vCut.xy),t=(vCut.z-dot(vE.xy,vCut.xy))/(abs(dn)<1e-4?1e-4:dn); gl_FragColor=vec4(section(vE+D*t,vCol,uPat>10.5&&uPat<11.5?.44:.5),1.); return; }
  if(!gl_FrontFacing&&uPat>4.5&&vCut.w>.5){ float m=max(abs(vP.y),abs(vP.z)); gl_FragColor=vec4(mix(mix(vCol,vec3(1.),.88),vCol*.82,smoothstep(.02,.44,m)),1.); return; }
  if(!gl_FrontFacing){ gl_FragColor=vec4(vCut.w>.5?mix(uFill,vCol,.18+.22*step(.5,fract((vP.y+vP.z)*3.))):vCol*.5,1.); return; }
  bool left=vF.y<.5; vec3 hand=vCol, dark=hand*vec3(.62,.5,.62), lite=mix(hand,vec3(1.),.42), c=vC;
  vec2 q=vP.xy; if(abs(vN.z)<.5) q=abs(vP.x)>abs(vP.y)?vP.zy:vP.xz;
  if(vI.y>1.5){ gl_FragColor=vec4(vI.y>2.5?uArr2:uArr,1.); return; }
  if(uPat>9.5&&vI.y>.4){ vec3 N=normalize(vN),D=normalize(vP-vE),lr=mix(uB,uA,smoothstep(-.6,.6,N.x+N.y*.5)); float m=uPat>10.5&&uPat<11.5?rd(vP.xy,.43,.14):rd(vP.xy,.5,.2),fw=fwidth(m),up=dot(N,normalize(vec3(-.35,.8,.3)));
    if(uPat>11.5){ vec3 g=vP*vec3(2.7,2.7,2.7)+vF.x*9.; g+=.18*sin(g.yzx*2.3); vec3 i0=floor(g),id=i0,o0=vec3(0.); float a=9.,b=9.; for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){ vec3 n=i0+vec3(x,y,z),o=fract(sin(vec3(dot(n,vec3(127.1,311.7,74.7)),dot(n,vec3(269.5,183.3,246.1)),dot(n,vec3(113.5,271.9,124.6))))*43758.5),d=abs(g-n-o*.9); float e=max(max(d.x,d.y),d.z)*.6+length(d)*.5; if(e<a){ b=a; a=e; id=n; o0=o; } else if(e<b) b=e; }
      float cr=1.-smoothstep(.02,.085+fw*2.,b-a),gl=exp(-(b-a)*7.); vec3 M=normalize(N+(o0-.5)*1.15); float li=smoothstep(-.35,.95,dot(M,normalize(vec3(-.4,.75,.55)))),sp=pow(max(0.,dot(reflect(D,M),normalize(vec3(-.3,.8,.5)))),14.);      // splinters pressed together, each with its own face; what is inside shines through the cracks
      vec3 k=mix(hand*hand*vec3(.34,.26,.42),hand*1.02,li*(.55+.45*o0.x)); k+=mix(hand,vec3(1.),.7)*sp*.55+lr*.08*(1.-abs(N.z)); k+=hand*gl*(.35+.30*uBeat); k=mix(k,mix(hand,vec3(1.),.72+.2*uBeat),cr*.92); float ed=1.-smoothstep(.008,.008+fw*1.3,abs(m-.412)); gl_FragColor=vec4(mix(k,mix(hand,vec3(1.),.5),ed*.55*step(.93,N.z)),1.); return; }
    float in_=uPat>10.5?.43:.5; c=inside(vP,D,hand,in_); float e1=in_-(uPat>10.5?.062:.095),ed=1.-smoothstep(.010,.010+fw*1.3,abs(m-e1)),fr=step(.93,N.z);
    c=mix(c,mix(hand,vec3(1.),.62),ed*fr*.85); c+=hand*exp(-abs(m-e1)*16.)*.30*fr;                                                       // the edge that holds it
    if(fr<.5){ c=mix(hand*hand*.55,mix(hand,vec3(1.),.45),smoothstep(-.5,.9,up)); c+=lr*.22*smoothstep(.2,1.,abs(N.x)+abs(N.y)); }          // the bevel takes a little of the light of the place
    gl_FragColor=vec4(c,1.); return; }
  if(vI.y>.9){ c=hand;
    if(uPat<1.5&&uPat>.5){ float k; if(left) k=S(.5,abs(fract((q.x+q.y)*2.6)*2.-1.)); else { vec2 g=q*4.6; g.x+=mod(floor(g.y),2.)*.5; k=1.-S(.3,length(fract(g)-.5)); } c=mix(hand,lite,k*.85); }
    if(uPat>1.5&&uPat<2.5) c=mix(hand,lite,smoothstep(.75,.0,length(vP.xy-vec2(0.,-.12))));
    if(uPat>2.5&&uPat<3.5){ float k=left?S(.5,abs(fract(q.y*2.3+.25)*2.-1.)):S(.5,abs(fract((q.x-q.y)*2.)*2.-1.)); c=mix(hand,vec3(1.,.97,.9),k*.9); }
    if(uPat>3.5) c=mix(mix(hand,lite,.55),hand*.86,smoothstep(.12,.5,max(abs(vP.x),abs(vP.y))));
    if(uPat<.5) c=mix(hand,lite,step(.499,vP.y)+step(vP.x,-.499)*.6*step(.0,.1));
    if(uPat>4.5&&uPat<5.5){ vec3 N=normalize(vN); float m=max(max(abs(vP.x),abs(vP.y)),(abs(vP.x)+abs(vP.y))*.80); vec3 dp=hand*hand*vec3(.42,.36,.5);
      float up=dot(N,normalize(vec3(-.35,.8,.3))); float tb=step(.93,N.z)*step(.3,vP.z);
      c=mix(dp,hand,smoothstep(-.7,.55,up)); c=mix(c,mix(hand,vec3(1.),.62),smoothstep(.45,.95,up));                                   // the bevels take the light one by one
      vec2 g=vP.xy; float st=abs(g.x-g.y*.55-.06); vec3 in_=mix(mix(hand,vec3(1.),.22),dp*1.5,smoothstep(.02,.42,length(g*vec2(1.,.9)-vec2(.0,-.10)))); in_=mix(in_,hand*1.05,.45); in_+=vec3(1.)*(.20*(1.-smoothstep(.05,.065,st))+.10*(1.-smoothstep(.015,.025,abs(st-.105)))); c=mix(c,in_,tb);
      c+=vec3(1.)*.55*(1.-smoothstep(.0,.014+fwidth(m),abs(m-.352)))*step(.3,vP.z); c+=hand*.35*(1.-smoothstep(.0,.012+fwidth(m),abs(m-.452)))*step(.2,vP.z); gl_FragColor=vec4(c,1.); return; }
    if(uPat>5.5&&uPat<6.5){ vec2 g=q*7.; vec2 i=floor(g); float h=fract(sin(dot(i,vec2(12.9,78.2)))*43758.5),d=fract(g.x)+fract(g.y)>1.?1.:0.; c=mix(hand*.78,lite,.25+.55*fract(h+d*.37)); }
    if(uPat>6.5&&uPat<7.5){ float m=max(abs(vP.x),abs(vP.y)); c=mix(lite,hand,smoothstep(.0,.36,m)); c*=1.-.25*S(.93,fract(vP.y*8.)); gl_FragColor=vec4(c,1.); return; }
    if(uPat>8.5){ vec3 N=normalize(vN); float m=max(abs(vP.x),abs(vP.y)),fr=step(.93,N.z); float li=.62+.38*smoothstep(-.5,.75,dot(N,normalize(vec3(-.3,.75,.6)))); c=hand*mix(li,.94+.10*(vP.y+.5),fr); c*=1.-.16*fr*(1.-smoothstep(.0,.008+fwidth(m),abs(m-.425))); gl_FragColor=vec4(c,1.); return; }
    if(uPat>7.5){ vec3 g=vP*4.2+vF.x*9.; vec3 i=floor(g); float a=9.,b=9.; for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){ vec3 n=i+vec3(x,y,z); vec3 o=fract(sin(vec3(dot(n,vec3(127.1,311.7,74.7)),dot(n,vec3(269.5,183.3,246.1)),dot(n,vec3(113.5,271.9,124.6))))*43758.5); float e=length(g-n-o*.85); if(e<a){b=a;a=e;}else if(e<b)b=e; }
      float ck=1.-smoothstep(.05,.26,b-a); float l0=smoothstep(-.3,.7,dot(vN,vec3(-.35,.7,.55))); vec3 rk=vec3(.40,.37,.40)*(.35+.9*l0)*(.75+.5*fract(a*3.)); c=mix(rk,mix(hand,vec3(1.,.97,.85),smoothstep(.6,1.,ck)*.45),ck); gl_FragColor=vec4(c,1.); return; }
  } else if(vI.y>.4) c=dark;
  float l=smoothstep(-.35,.55,dot(vN,vec3(.25,.75,.6)));
  c*=mix(mix(vec3(.55,.42,.62),vec3(1.),l),vec3(1.),vI.x);
  gl_FragColor=vec4(c,1.);
}`;

export function createNotes(scene) {
  const root = new THREE.Group(); scene.add(root);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), E = new THREE.Euler(), C = [0, 0, 0];
  const ramp = { L: [[1, 1, 1], [1, 1, 1]], R: [[1, 1, 1], [1, 1, 1]] }, uArr = { value: new THREE.Color(1, 1, 1) }, uArr2 = { value: new THREE.Color(0, 0, 0) };
  /** The colour chosen is the one at the moment of the cut; far away it is a little deeper. */
  function paint() {
    const c = COLOURS[style] || (COLOURS[style] = START(style)), was = START(style);
    for (const k of ['L', 'R']) { const own = c[k] === was[k], flat = isFlat(style), light = flat ? (own ? rgb(LIGHT[k]) : rgb(c[k]).map((x) => x * 0.55 + 0.45)) : rgb(c[k]), h = rgb(c[k]);
      ramp[k][1] = light; ramp[k][0] = flat ? h : own && style !== 'cubo' ? rgb({ L: '#ff9a00', R: '#00a9c9' }[k]) : h.map((x) => x * 0.86);
      HANDS[k].hot = flat ? '#' + light.map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('') : c[k]; U[k === 'L' ? 'uHandL' : 'uHandR'].value.setRGB(...light); }
    const a = rgb(c.A); uArr.value.setRGB(...a); if (a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11 > 0.45) uArr2.value.setRGB(...rgb(INK)); else uArr2.value.setRGB(1, 1, 1);
  }
  let how = 'tutto', rule = 'pieno'; const uHow = { value: 0 }; let L = null, set = null, style = 'pacco', floats = true, halves = [], bits = [], cur = 0;
  function pool(geo, hull, st) {
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: hull ? THREE.BackSide : THREE.DoubleSide,
      uniforms: { uBend: U.uBend, uTime: U.uTime, uBeat: U.uBeat, uA: U.uA, uB: U.uB, uWob: { value: st === 'gelatina' ? 1 : 0 }, uPat: { value: PATTERN[st] }, uFill: { value: new THREE.Color(...rgb(STYLES[st].fill)) }, uInk: { value: new THREE.Color(...rgb(INK)) }, uHull: { value: hull ? 1 : 0 }, uArr, uArr2, uHow, uAccL: U.uHandL, uAccR: U.uHandR } }), MAX);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.renderOrder = 10;
    return m;
  }
  function make(st) {
    if (set) for (const m of [set.body, set.hull, set.halo].filter(Boolean)) { root.remove(m); m.geometry.dispose(); m.material.dispose(); }
    style = st; const g = STYLES[st].build(), h = STYLES[st].hull();
    const at = { aCol: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), aCut: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), aFx: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2), aGo: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3) };
    for (const k in at) { at[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, at[k]); h.setAttribute(k, at[k]); }
    set = { body: pool(g, false, st), hull: pool(h, true, st), at }; set.hull.instanceMatrix = set.body.instanceMatrix; root.add(set.hull, set.body);
    if (STYLES[st].halo) {
      const q = new THREE.PlaneGeometry(2.5, 2.5); for (const k in at) q.setAttribute(k, at[k]);
      set.halo = new THREE.InstancedMesh(q, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uBend: U.uBend, uBeat: U.uBeat, uFlat: { value: isFlat(st) ? 1 : 0 } }, vertexShader: 'attribute vec4 aCol,aCut; attribute vec3 aGo; uniform vec2 uBend; uniform float uFlat; varying vec3 vC; varying vec2 vQ; varying float vK; void main(){ vQ=position.xy; vC=aCol.rgb; vK=(1.-.75*aCut.w)*mix(1.,.30+.55*aGo.x+.75*aGo.z+.7*aGo.y,uFlat); vec4 w=instanceMatrix*vec4(position.xy,-.56,1.); float d=max(0.,-w.z); w.y-=uBend.y*d*d; w.x+=uBend.x*d*d; gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader: 'uniform float uBeat; varying vec3 vC; varying vec2 vQ; varying float vK; void main(){ float m=max(0.,length(max(abs(vQ)-.42,0.))); gl_FragColor=vec4(vC*vC*(exp(-m*5.5)-.012)*(.42+.20*uBeat)*vK,1.); }' }), MAX);
      set.halo.instanceMatrix = set.body.instanceMatrix; set.halo.frustumCulled = false; set.halo.renderOrder = 9; root.add(set.halo);
    } halves = []; paint();
  }
  // ---- what flies out of a cut
  const bg = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({ side: THREE.DoubleSide,
    vertexShader: 'attribute vec3 aC;varying vec3 vC;varying vec3 vN;void main(){vC=aC;vN=mat3(instanceMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 vC;varying vec3 vN;void main(){gl_FragColor=vec4(vC*(.78+.22*smoothstep(-.4,.6,normalize(vN).y)),1.);}' }), BITS);
  const bc = new THREE.InstancedBufferAttribute(new Float32Array(BITS * 3), 3); bg.geometry.setAttribute('aC', bc); bg.frustumCulled = false; bg.renderOrder = 11; bg.count = 0; root.add(bg);
  for (let i = 0; i < BITS; i++) bits.push({ on: false });
  const PARTY = ['#ff4f79', '#ffd23f', '#3ddad7', '#ffffff', '#ff8a3d', '#b26bff'].map(rgb);
  function burst(x, y, dx, dy, hand, n) {
    const kind = STYLES[style].bits, [a, b] = ramp[hand];
    for (let i = 0; i < n; i++) {
      const p = bits[cur]; cur = (cur + 1) % BITS; const s = Math.random() < 0.5 ? -1 : 1, f = Math.random();
      const v = 1.2 + 3.6 * f, w = (Math.random() - 0.5) * 2.4;
      Object.assign(p, { on: true, x: x + (Math.random() - 0.5) * 0.35, y: y + (Math.random() - 0.5) * 0.35, z: 0.1 + Math.random() * 0.3, vx: dx * v * 0.8 - dy * s * v * 0.75 + w, vy: dy * v * 0.8 + dx * s * v * 0.75 + (kind === 'shard' ? 0 : 1.6) + w * 0.4, vz: Math.random() * 2.4,
        rx: kind === 'quad' ? 0 : Math.random() * 6, ry: kind === 'quad' ? 0 : Math.random() * 6, wx: kind === 'quad' ? 0 : (Math.random() - 0.5) * 18, wy: kind === 'quad' ? 0 : (Math.random() - 0.5) * 18, age: 0, life: 0.55 + Math.random() * 0.5,
        s: kind === 'shard' ? [0.012 + f * 0.014, 0.035 + f * 0.06, 0.01] : kind === 'paper' ? [0.09, 0.055, 0.006] : kind === 'cube' ? [0.1, 0.1, 0.1] : kind === 'quad' ? [0.03 + f * 0.035, 0.03 + f * 0.035, 0.004] : kind === 'drop' ? [0.075, 0.075, 0.075] : [0.045, 0.045, 0.045],
        g: kind === 'shard' ? 0 : kind === 'ember' ? -1.5 : kind === 'paper' ? 5 : 9, drag: kind === 'paper' ? 2.6 : 1, c: kind === 'paper' && f < 0.75 ? PARTY[(Math.random() * 6) | 0] : f < 0.5 ? a : f < 0.85 ? b : [1, 1, 1] });
    }
  }
  /** How full, how near the right moment, whether a cut counts by now. left: seconds to the right moment. «mentre»: it starts to fill when a cut starts to count and is full at the right moment.
   *  «pieno»: it starts earlier, and it is full when a cut starts to count. */
  const NONE = [0, 0, 0], G = [0, 0, 0]; let when_ = { early: 0.2, shift: 0.65 };
  function go(left) {
    if (!isFlat(style)) return NONE; const e = when_.early, open = left <= e ? 1 : 0, k = rule === 'pieno' ? (when_.shift - left) / (when_.shift - e) : 1 - left / e;
    G[0] = Math.max(0, Math.min(1, k)); G[1] = Math.max(0, Math.min(1, 1 - (Math.abs(left) - RIGHT) / 0.02)); G[2] = open; return G;
  }
  let i = 0;
  function put(x, y, z, rz, s, c, cut, seed, hand, rx = 0, ry = 0, go = NONE) {
    if (i >= MAX) return; const k = NOTE_SIZE * s;
    E.set(rx, ry, rz, 'ZXY'); M.compose(P.set(x, y, z), Q.setFromEuler(E), Sc.set(k, k, k)); set.body.setMatrixAt(i, M);
    set.at.aCol.setXYZW(i, c[0], c[1], c[2], 1); set.at.aCut.setXYZW(i, cut ? cut[0] : 0, cut ? cut[1] : 0, 0, cut ? 1 : 0); set.at.aFx.setXY(i, seed, hand === 'L' ? 0 : 1); set.at.aGo.setXYZ(i, go[0], go[1], go[2]); i++;
  }
  const mixC = (hand, k) => { const [a, b] = ramp[hand]; for (let j = 0; j < 3; j++) C[j] = a[j] + (b[j] - a[j]) * k; return C; };
  const angle = (n) => { const d = DIRS[n.dir]; return d ? Math.atan2(d.x, d.y) : 0; };
  make(style);
  return {
    setStyle(s) { if (s !== style) make(s); }, setFill(h, r) { how = h; rule = r; uHow.value = Object.keys(FILLS).indexOf(h); }, paint, setSpace(v) { floats = !!v; }, get style() { return style; },
    setLayout(l) { L = l; }, clear() { halves = []; for (const b of bits) b.on = false; },
    cut(n, info, power = 0) {
      const x = L.laneX[n.lane], y = L.rowY[n.row], z = Math.min(0.4, drawZ(noteZ(-(info.dt || 0), 1.5)));
      const dx = info.dirX, dy = -info.dirY;
      for (const s of [-1, 1]) halves.push({ x, y, z, a: angle(n), s, dx, dy, age: 0, hand: n.hand, c: mixC(n.hand, isFlat(style) ? 0 : 1).slice(), go: go(-(info.dt || 0)).slice(), r: 2.4 + Math.random() * 2 });
      burst(x, y, dx, dy, n.hand, 22 + Math.round(power * 26));
    },
    miss(n) { n._lost = true; },
    update(fs, dt) {
      if (!L) return; i = 0; when_.early = fs.early ?? 0.2; when_.shift = fs.colorShift;
      const vis = fs.notes;
      for (let k = vis.length - 1; k >= 0; k--) {
        const n = vis[k], left = n.t - fs.songTime; if (n.state === 'cut') continue;
        const z = noteZ(left, fs.leadTime); if (z < -WORLD.SPAWN_DIST) continue;
        const lost = n.state !== 'incoming', born = Math.min(1, (WORLD.SPAWN_DIST + z) / 6), gone = lost ? Math.max(0, 1 + (left + 0.2) * 3.2) : 1; if (gone <= 0) continue;
        const pop = born < 1 ? 1 - Math.pow(1 - born, 3) : 1;                  // the size does not beat with the music: a block that swells and shrinks seems to come forward in jerks
        const g = lost ? NONE : go(left); let c = mixC(n.hand, isFlat(style) ? 0 : colorShiftMix(left, fs.colorShift)); if (lost) c = STYLES[style].space ? [c[0] * 0.25 + 0.12, c[1] * 0.25 + 0.12, c[2] * 0.25 + 0.14] : [c[0] * 0.5 + 0.2, c[1] * 0.5 + 0.2, c[2] * 0.5 + 0.2];
        put(L.laneX[n.lane], L.rowY[n.row] - (lost ? (1 - gone) * 0.4 : 0), drawZ(z), angle(n), sizeBoost(z) * pop * gone, c, null, n.id * 0.37 % 1, n.hand, 0, 0, g);
      }
      for (const h of halves) {
        h.age += dt; const t = h.age, u = t / 0.42; if (u >= 1) continue;
        const px = -h.dy * h.s, py = h.dx * h.s, e = 1.9 * (1 - Math.exp(-t * 5));         // away from each other, then down
        const ca = Math.cos(-h.a), sa = Math.sin(-h.a);
        put(h.x + px * e * 0.42 + h.dx * e * 0.35, h.y + py * e * 0.42 + h.dy * e * 0.35 - (floats ? 0 : 4.5) * t * t, h.z + t * 1.2, h.a - h.s * t * h.r, 1 - u * u * u, h.c, [px * ca - py * sa, px * sa + py * ca], 0, h.hand, 0, h.s * t * 3.2, h.go);
      }
      halves = halves.filter((h) => h.age < 0.42);
      set.body.count = set.hull.count = i; if (set.halo) set.halo.count = i; set.body.instanceMatrix.needsUpdate = true; for (const k in set.at) set.at[k].needsUpdate = true;
      let j = 0;
      for (const p of bits) {
        if (!p.on) continue; p.age += dt; if (p.age >= p.life) { p.on = false; continue; }
        const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.wx * dt; p.ry += p.wy * dt;
        const k = 1 - Math.pow(p.age / p.life, 4); E.set(p.rx, p.ry, 0, 'XYZ'); M.compose(P.set(p.x, p.y, p.z), Q.setFromEuler(E), Sc.set(p.s[0] * k, p.s[1] * k, p.s[2] * k)); bg.setMatrixAt(j, M); bc.setXYZ(j, p.c[0], p.c[1], p.c[2]); j++;
      }
      bg.count = j; bg.instanceMatrix.needsUpdate = true; bc.needsUpdate = true;
    },
  };
}
