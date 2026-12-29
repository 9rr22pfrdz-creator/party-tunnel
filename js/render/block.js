// Party Tunnel — the shape of a block and of the arrow on it, for the notes (notes.js) and for the cube of the menus (menucube.js).
//
// Local space: 1 is the side of the block, the player is at +z, the arrow stands on the side where the cut starts (+y).

import * as THREE from 'three';

/** The dark edge of the arrow and of the block. */
export const INK = '#2b0f3a';
/** full: the block is filled; outline: dark inside, with a wide coloured border, and it fills up. arrow: size; hull: half the side of the outer edge. */
export const STYLES = { full: { arrow: 0.94, hull: 0.575, corner: 0.2 }, outline: { arrow: 0.9, hull: 0.54, corner: 0.185 } };

/** A block with soft corners: seen from the front a square with round corners (r), its rims rounded too (e). h: half the side, d: half the depth. */
function soft(h, r, e, d = h) {
  const N = 9, M = 5, p = [], n = [], L = [];
  const ring = (k, z, a) => { const o = []; for (let q = 0; q < 4; q++) for (let i = 0; i <= N; i++) { const t = (q + i / N) * Math.PI / 2, x = Math.cos(t), y = Math.sin(t), sx = q === 0 || q === 3 ? 1 : -1, sy = q < 2 ? 1 : -1, R = Math.max(0.004, r - k); o.push([sx * (h - r) + x * R, sy * (h - r) + y * R, z, x * Math.cos(a), y * Math.cos(a), Math.sin(a)]); } return o; };
  for (let i = 0; i <= M; i++) { const a = Math.PI / 2 * (1 - i / M); L.push(ring(e * (1 - Math.cos(a)), d - e + e * Math.sin(a), a)); }
  for (let i = 0; i <= M; i++) { const a = -Math.PI / 2 * i / M; L.push(ring(e * (1 - Math.cos(a)), -d + e + e * Math.sin(a), a)); }
  const tri = (...q) => q.forEach((v) => { p.push(v[0], v[1], v[2]); n.push(v[3], v[4], v[5]); }), c = L[0].length;
  for (let j = 0; j < L.length - 1; j++) for (let i = 0; i < c; i++) { const k = (i + 1) % c, A = L[j], B = L[j + 1]; tri(A[i], B[i], B[k]); tri(A[i], B[k], A[k]); }
  const F = L[0], K = L[L.length - 1];
  for (let i = 0; i < c; i++) { const k = (i + 1) % c; tri([0, 0, d, 0, 0, 1], F[i], F[k]); tri([0, 0, -d, 0, 0, -1], K[k], K[i]); }
  return { p, n };
}
/** The arrow: low and wide, along the side where the cut starts. grow: its dark edge is the same shape, a little larger. */
function chevron(big, grow, z) {
  const [y0, w, t] = grow ? [0.375, 0.375 * big, 0.17] : [0.36, 0.345 * big, 0.145], drop = 0.15;
  let P = [[-w, y0], [-w, y0 - t], [0, y0 - t - drop], [w, y0 - t], [w, y0], [0, y0 - drop]];
  if (grow) P = P.map(([x, y]) => [x * 1.13, y + (y > 0.2 ? 0.045 : -0.055)]);
  const g = new THREE.ShapeGeometry(new THREE.Shape(P.map(([x, y]) => new THREE.Vector2(x, y)))).toNonIndexed(), p = Array.from(g.attributes.position.array);
  for (let i = 2; i < p.length; i += 3) p[i] = z;
  return { p, n: Array.from({ length: p.length }, (_, i) => (i % 3 === 2 ? 1 : 0)) };
}
/** Several shapes in one; aPart says which is which: 0 the block, 1 the edge of the arrow, 2 the arrow. */
function join(...shapes) {
  const g = new THREE.BufferGeometry(), p = [], n = [], k = [];
  shapes.forEach((s, i) => { for (const x of s.p) p.push(x); for (const x of s.n) n.push(x); for (let j = 0; j < s.p.length / 3; j++) k.push(i); });
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(k, 1));
  return g;
}
/** The block with its arrow; o: one of STYLES. */
export const blockShape = (o) => join(soft(0.5, 0.15, 0.02), chevron(o.arrow, true, 0.54), chevron(o.arrow, false, 0.562));
/** The edge outside it: seen from behind, it draws an outline. */
export const hullShape = (o) => join(soft(o.hull, o.corner, 0.02, 0.51));
