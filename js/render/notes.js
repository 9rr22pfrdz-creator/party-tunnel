// Party Tunnel — notes: instanced rounded cubes with glowing edges and a dark
// outline, white arrow / dot faces, soft halos, chain ribbons, double links, cut halves, shatter debris, sparks,
// miss ghosts and the drifting cubes of the menu attract mode.
// Every visual is pooled and drawn with a handful of instanced draw calls.
//
// Which hand: hue (warm = left, cool = right) all the way to the cut. No extra marks around the
// cube: the client found them confusing next to the arrow. Nothing here may push a cube toward white: that would erase the hue exactly
// when it matters (uPeak keeps every channel ratio intact).

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COLORS, COLOR_SHIFT, DIRS, WORLD, colorShiftMix, noteZ } from '../config.js';
import { NOTE_SIZE, drawZ, sizeBoost, projectWorld } from './layout.js';
import { makeRamp, sampleRamp, hexToLinear } from './colors.js';
import { createBeams } from './beams.js';

const MAX_BODIES = 220;
const MAX_HALOS = 140;
const CH = 96;                 // chain notes in flight (charts use 2-3 links; roomy on purpose)
const MAX_LINKS = 12;          // double links in flight
const RIBBONS = CH + MAX_LINKS;
const LINK_SCALE = 0.64;       // chain links are smaller cubes
const HALF = NOTE_SIZE / 2;
const HALF_LIFE = 0.28;        // s, cut halves
const DEBRIS_LIFE = 0.55;
const GHOST_LIFE = 0.5;        // s, missed note fade
// Effects get out of the way faster on fast charts: what is left of a cut must not hide the next
// note of the same slot (Esperto: as little as 0.18 s later). 1 down to Difficile, 0.7 on Esperto.
const FX_FULL_LEAD = 1.55, FX_MIN_PACE = 0.6;
const TAU = Math.PI * 2;
// Order cue: notes wait dim and light up as their turn comes (seconds before the hit).
const WAIT_BODY = 0.5, WAIT_ARROW = 0.78, WAIT_FROM = 1.0, READY_AT = 0.45;
// Double link: a thin line between two notes of different hands due together.
const LINK_FROM = 1.0, LINK_TO = 0.15, SAME_TIME = 0.012;
const LINK_COL = [0.72, 0.56, 1.0];
// Trial (?cubo=…, docs/TODO.md): the arrow sits on the side where the cut starts. '1' chevron, '2' full triangle, '3' blade;
// '1a'…'1f' and '2a'…'2f' = the same, lower and lower (height in cube edges); '4a' '4b' '4c' = a straight bar, thicker and thicker.
// Anything else = the chevron in the middle.
const TRIAL_TALL = { 1: [0.30, 0.25, 0.20, 0.155, 0.11, 0.07, 0.035], 2: [0.335, 0.28, 0.23, 0.18, 0.135, 0.095, 0.06], 3: [0], 4: [0.165, 0.13, 0.165, 0.20] };
function trialArrow(code) {
  const m = /^([1-4])([a-f]?)$/.exec(code || ''), tall = m && TRIAL_TALL[m[1]][m[2] ? m[2].charCodeAt(0) - 96 : 0];
  return Number.isFinite(tall) ? { kind: +m[1], tall } : { kind: 0, tall: 0 };
}
const ARROW_SIZE = 0.86, ARROW_SIZE_LINK = 0.78, DOT_SIZE = 0.76;   // in cube edges
const DECOR_DIRS = ['U', 'DR', 'L', 'UR', 'D', 'UL', 'R', 'DL'];

const BODY_VERT = /* glsl */`
attribute vec3 aColor;
attribute vec4 aParams;   // x glow, y brightness, z flash, w miss
attribute vec4 aClip;     // note-local clip plane normal, w > 0.5 → clipped half
varying vec3 vLocal;
varying vec3 vN;
varying vec3 vV;
varying vec3 vColor;
varying vec4 vParams;
varying vec4 vClip;
void main() {
  vLocal = position;
  mat4 m = modelMatrix * instanceMatrix;
  vec4 mv = viewMatrix * m * vec4(position, 1.0);
  vN = normalize(mat3(viewMatrix) * (mat3(m) * normal));
  vV = -mv.xyz;
  vColor = aColor; vParams = aParams; vClip = aClip;
  gl_Position = projectionMatrix * mv;
}`;

const BODY_FRAG = /* glsl */`
uniform float uHalf;
uniform vec3 uMiss;
uniform float uEdgeGain;
uniform float uPeak;      // brightest channel allowed (> 1 feeds the bloom)
varying vec3 vLocal;
varying vec3 vN;
varying vec3 vV;
varying vec3 vColor;
varying vec4 vParams;
varying vec4 vClip;
void main() {
  if (vClip.w > 0.5 && dot(vLocal, vClip.xyz) < 0.0) discard;
  vec3 a = abs(vLocal) / uHalf;
  float mx = max(a.x, max(a.y, a.z));
  float mn = min(a.x, min(a.y, a.z));
  float mid = a.x + a.y + a.z - mx - mn;          // 2nd largest: ~1 on edges, ~0 at face centers
  float edge = smoothstep(0.7, 0.96, mid);
  float glow = vParams.x, bright = vParams.y, flash = vParams.z, miss = vParams.w;
  vec3 col = mix(vColor, uMiss, miss);
  vec3 n = normalize(vN);
  vec3 v = normalize(vV);
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.0);
  // Glassy colored face: deep in the middle (white arrow contrast), luminous toward the rim.
  float inner = smoothstep(0.05, 0.98, mid);
  vec3 c = col * (0.22 + 0.42 * inner * inner);
  // Glossy sheen: fake reflection of a bright ceiling + a soft diagonal streak.
  float up = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
  float streak = smoothstep(0.75, 0.95, 1.0 - abs(vLocal.x + vLocal.y - 0.12) / uHalf * 0.9);
  c += mix(col, vec3(1.0), 0.3) * (pow(up, 5.0) * 0.16 + streak * 0.05 * (1.0 - miss));
  c += col * fres * 0.45;
  // Glowing edges — HDR so the bloom pass picks them up; ramps with the color shift.
  c += col * (edge * (0.6 + uEdgeGain * glow) + 0.22 * glow * inner);
  // Perfect-time flash, in the hand's own hue.
  c += mix(col, vec3(1.0), 0.35) * edge * flash * 1.6 + col * flash * 0.35;
  if (!gl_FrontFacing) c = mix(col, vec3(1.0), 0.15) * (0.75 + 0.45 * glow);  // molten interior of a cut half
  c *= min(1.0, uPeak / max(1e-4, max(c.r, max(c.g, c.b))));   // brighter, never whiter
  gl_FragColor = vec4(c * bright, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Dark outline: the same cubes, back faces only, pushed outward by a fixed number of pixels, so a
// cube stays separate from the one behind it and from the rings.
const OUTLINE_VERT = /* glsl */`
uniform vec2 uPx;         // outline width in clip units (x, y)
void main() {
  mat4 m = modelViewMatrix * instanceMatrix;
  vec4 p = projectionMatrix * m * vec4(position, 1.0);
  vec2 n = (mat3(m) * normal).xy;
  p.xy += n / max(1e-4, length(n)) * uPx * p.w;
  gl_Position = p;
}`;
const OUTLINE_FRAG = /* glsl */`
uniform vec3 uCol;
void main() {
  gl_FragColor = vec4(uCol, 1.0);
  #include <colorspace_fragment>
}`;

// Arrow (or dot), one quad per cube. The quad undoes the 45° roll of the diagonal cubes.
const ARROW_VERT = /* glsl */`
attribute vec4 aArrow;    // angle on screen, size (cube edges), kind (0 chevron, 1 dot), alpha
attribute float aRoll;    // cube roll
attribute vec3 aColor;
attribute vec4 aClip;
uniform float uHalf;
uniform float uMark;
varying vec2 vUv;
varying float vKind;
varying float vAlpha;
varying vec3 vColor;
varying vec3 vLocal;
varying vec4 vClip;
void main() {
  vec2 s = position.xy * (uMark > 0.5 ? 1.45 : 1.0);       // an arrow on the side reaches the corners of a rolled cube
  float c = cos(aRoll), sn = sin(aRoll);
  vec3 local = vec3(vec2(c * s.x + sn * s.y, c * s.y - sn * s.x) * uHalf * 2.0, uHalf + 0.004);
  c = cos(aArrow.x); sn = sin(aArrow.x);
  vUv = vec2(c * s.x + sn * s.y, c * s.y - sn * s.x) / aArrow.y;
  vLocal = local;
  vKind = aArrow.z; vAlpha = aArrow.w; vColor = aColor; vClip = aClip;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(local, 1.0);
}`;

const ARROW_FRAG = /* glsl */`
varying vec2 vUv;
varying float vKind;
varying float vAlpha;
varying vec3 vColor;
varying vec3 vLocal;
varying vec4 vClip;
uniform float uMark, uTall;
float sdSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}
float roundFace(vec2 p) { return length(max(abs(p) - 0.29, 0.0)) - 0.17; }     // < 0 inside the round corners of the cube
// Arrows on the entry side (x = -0.5), pointing +x, in cube edges.
float entryArrow(vec2 p, float kind, float tall) {
  p.y = abs(p.y);
  if (kind < 1.5) return sdSeg(p, vec2(-0.36 + tall, 0.0), vec2(-0.36, 0.36)) - 0.08;      // 1 the chevron, moved and wider
  if (kind < 2.5) {                                                                        // 2 full triangle, round corners
    vec2 a = vec2(-0.365, 0.33), b = vec2(-0.365 + tall, 0.0);
    float side = dot(p - b, normalize(vec2(a.y - b.y, b.x - a.x)));
    float inside = max(side, a.x - p.x);
    return (inside < 0.0 ? inside : min(sdSeg(p, a, b), sdSeg(p, vec2(a.x, 0.0), a))) - 0.035;
  }
  if (kind > 3.5) {                                                                        // 4 bar: the face of the cube, shrunk by the same
    float m = 0.085, r = 0.03;                                                             //   margin all round (so its corners run parallel
    float face = length(max(abs(p) - 0.32, 0.0)) - (0.18 - m);                             //   to those of the cube), cut straight
    vec2 q = vec2(face, p.x + 0.5 - m - tall) + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }
  float u = clamp((p.x + 0.46) / 0.67, 0.0, 1.0);                                          // 3 blade: the whole side, hollow flanks
  float d = (p.y - 0.44 * pow(1.0 - u, 1.7) - 0.02) * mix(0.6, 1.0, u);
  return max(d, max(roundFace(p), p.x - 0.2));
}
void main() {
  if (vClip.w > 0.5 && dot(vLocal, vClip.xyz) < 0.0) discard;
  vec2 p = vUv;
  float d;
  if (vKind > 0.5) {
    d = length(p) - 0.2;                                   // dot note
  } else {
    // Bold chevron pointing +x (the cut direction).
    vec2 apex = vec2(0.2, 0.0);
    d = min(sdSeg(p, apex, vec2(-0.09, 0.33)), sdSeg(p, apex, vec2(-0.09, -0.33))) - 0.085;
  }
  if (uMark > 0.5 && vKind < 0.5) d = entryArrow(p * 0.86, uMark, uTall);
  float aa = max(fwidth(d) * 0.8, 0.004);
  float fill = 1.0 - smoothstep(-aa, aa, d);
  float halo = exp(-max(d, 0.0) * 16.0) * (1.0 - fill) * step(max(abs(vUv.x), abs(vUv.y)), 0.62);
  vec4 o = vec4(vec3(1.0) * fill + vColor * halo * 0.9, max(fill, halo * 0.8)) * vAlpha;
  if (uMark > 0.5) o *= max(fill, 1.0 - smoothstep(0.0, 0.03, roundFace(p * 0.86)));     // no glow past the cube
  if (o.a < 0.003) discard;
  gl_FragColor = o;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const HALO_VERT = /* glsl */`
attribute vec3 aPos;
attribute vec4 aHalo;     // size (m), intensity
attribute vec3 aColor;
varying vec2 vUv;
varying vec3 vC;
void main() {
  vec4 mv = viewMatrix * vec4(aPos, 1.0);
  mv.xy += position.xy * aHalo.x;
  vUv = position.xy * 2.0;
  vC = aColor * aHalo.y;
  gl_Position = projectionMatrix * mv;
}`;
const HALO_FRAG = /* glsl */`
varying vec2 vUv;
varying vec3 vC;
void main() {
  float r2 = dot(vUv, vUv);
  float a = max(0.0, exp(-r2 * 3.2) - 0.04);
  gl_FragColor = vec4(vC * a, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function dynAttr(geo, name, n, max, instanced = true) {
  const a = instanced
    ? new THREE.InstancedBufferAttribute(new Float32Array(max * n), n)
    : new THREE.BufferAttribute(new Float32Array(max * n), n);
  a.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute(name, a);
  return a;
}

function smooth(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Small deterministic hash → [0,1). */
function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function dirAngle(dir) {
  const d = DIRS[dir];
  return d ? Math.atan2(-d.y, d.x) : 0;
}

// Diagonal notes: the whole cube is rolled 45° (diamond), so the arrow sits
// exactly like on a straight note (pointing at the middle of an edge).
const DIAG_ROLL = Math.PI / 4;
function bodyRoll(dir) {
  return dir === 'UL' || dir === 'UR' || dir === 'DL' || dir === 'DR' ? DIAG_ROLL : 0;
}
function arrowSize(dir, link) {
  return !DIRS[dir] ? DOT_SIZE : link ? ARROW_SIZE_LINK : ARROW_SIZE;
}

export function createNotes(scene, trialCode = '') {
  const trial = trialArrow(trialCode);
  // ---- bodies -----------------------------------------------------------
  const bodyGeo = new RoundedBoxGeometry(NOTE_SIZE, NOTE_SIZE, NOTE_SIZE, 3, 0.09);
  const bColor = dynAttr(bodyGeo, 'aColor', 3, MAX_BODIES);
  const bParams = dynAttr(bodyGeo, 'aParams', 4, MAX_BODIES);
  const bClip = dynAttr(bodyGeo, 'aClip', 4, MAX_BODIES);
  const bodyMat = new THREE.ShaderMaterial({
    vertexShader: BODY_VERT, fragmentShader: BODY_FRAG,
    uniforms: {
      uHalf: { value: HALF },
      uMiss: { value: new THREE.Vector3(...hexToLinear('#5a2a33')) },
      uEdgeGain: { value: 0.9 },
      uPeak: { value: 1.16 },
    },
    side: THREE.DoubleSide,
  });
  const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, MAX_BODIES);
  bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bodies.frustumCulled = false;
  bodies.count = 0;
  bodies.renderOrder = 2;
  scene.add(bodies);

  // ---- outlines (live notes only: they are always the first bodies) ------
  const outMat = new THREE.ShaderMaterial({
    vertexShader: OUTLINE_VERT, fragmentShader: OUTLINE_FRAG,
    uniforms: { uPx: { value: new THREE.Vector2() }, uCol: { value: new THREE.Vector3(...hexToLinear(COLORS.BG)) } },
    side: THREE.BackSide,
  });
  const outGeo = new RoundedBoxGeometry(NOTE_SIZE, NOTE_SIZE, NOTE_SIZE, 1, 0.09);   // a silhouette needs few triangles
  const outlines = new THREE.InstancedMesh(outGeo, outMat, 1);
  outlines.instanceMatrix = bodies.instanceMatrix;                // same cubes, no second upload
  outlines.frustumCulled = false;
  outlines.count = 0;
  outlines.renderOrder = 2;
  scene.add(outlines);

  // ---- arrows / dots ----------------------------------------------------
  const arrowGeo = new THREE.PlaneGeometry(1, 1);
  const aArrow = dynAttr(arrowGeo, 'aArrow', 4, MAX_BODIES);
  const aRoll = dynAttr(arrowGeo, 'aRoll', 1, MAX_BODIES);
  const aColor = dynAttr(arrowGeo, 'aColor', 3, MAX_BODIES);
  const aClip = dynAttr(arrowGeo, 'aClip', 4, MAX_BODIES);
  const arrowMat = new THREE.ShaderMaterial({
    vertexShader: ARROW_VERT, fragmentShader: ARROW_FRAG,
    uniforms: { uHalf: { value: HALF }, uMark: { value: trial.kind }, uTall: { value: trial.tall } },
    transparent: true, depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const arrows = new THREE.InstancedMesh(arrowGeo, arrowMat, MAX_BODIES);
  arrows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  arrows.frustumCulled = false;
  arrows.count = 0;
  arrows.renderOrder = 3;
  scene.add(arrows);

  // ---- halos (soft additive glow around notes) ----------------------------
  const haloGeo = new THREE.InstancedBufferGeometry();
  haloGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  haloGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const hPos = dynAttr(haloGeo, 'aPos', 3, MAX_HALOS);
  const hHalo = dynAttr(haloGeo, 'aHalo', 4, MAX_HALOS);
  const hColor = dynAttr(haloGeo, 'aColor', 3, MAX_HALOS);
  haloGeo.instanceCount = 0;
  const haloMat = new THREE.ShaderMaterial({
    vertexShader: HALO_VERT, fragmentShader: HALO_FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const halos = new THREE.Mesh(haloGeo, haloMat);
  halos.frustumCulled = false;
  halos.renderOrder = 4;
  scene.add(halos);

  // ---- chain ribbons + double links, sparks (beams) ---------------------
  const ribbons = createBeams(RIBBONS, { core: 9, glow: 0.55, white: 0.1, flow: 0.6, peak: 1.1, renderOrder: 1 });
  scene.add(ribbons.mesh);
  const sparks = createBeams(480, { core: 6, glow: 0.3, white: 0.5, renderOrder: 6 });
  scene.add(sparks.mesh);

  // ---- colors -----------------------------------------------------------
  const ramps = {
    L: makeRamp(COLORS.NOTE_L_BASE, COLORS.NOTE_L_HOT, 64),
    R: makeRamp(COLORS.NOTE_R_BASE, COLORS.NOTE_R_HOT, 64),
  };
  const missCol = hexToLinear(COLORS.MISS);

  // ---- pools ------------------------------------------------------------
  // Flying pieces: cut halves and shatter debris.
  const PIECES = 96;
  const pieces = [];
  for (let i = 0; i < PIECES; i++) {
    pieces.push({
      alive: false, kind: 0, age: 0, life: 1,
      p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(),
      axis: new THREE.Vector3(1, 0, 0), spin: 0, scale: 1,
      clip: new THREE.Vector3(), clipOn: 0, color: [0, 0, 0], glow: 1, miss: 0,
      dir: 'D', link: false, hasArrow: false,
    });
  }
  let pieceCursor = 0;
  function allocPiece() {
    for (let k = 0; k < PIECES; k++) {
      const i = (pieceCursor + k) % PIECES;
      if (!pieces[i].alive) { pieceCursor = (i + 1) % PIECES; return pieces[i]; }
    }
    // all busy: recycle the oldest-looking one
    const pc = pieces[pieceCursor]; pieceCursor = (pieceCursor + 1) % PIECES; return pc;
  }

  const SPARKS = 420;
  const sp = { n: 0, px: new Float32Array(SPARKS * 3), pv: new Float32Array(SPARKS * 3),
    col: new Float32Array(SPARKS * 3), age: new Float32Array(SPARKS), life: new Float32Array(SPARKS),
    alive: new Uint8Array(SPARKS) };
  let sparkCursor = 0;
  function spawnSpark(x, y, z, vx, vy, vz, r, g, b, life) {
    const i = sparkCursor; sparkCursor = (sparkCursor + 1) % SPARKS;
    sp.alive[i] = 1; sp.age[i] = 0; sp.life[i] = life;
    sp.px[i * 3] = x; sp.px[i * 3 + 1] = y; sp.px[i * 3 + 2] = z;
    sp.pv[i * 3] = vx; sp.pv[i * 3 + 1] = vy; sp.pv[i * 3 + 2] = vz;
    sp.col[i * 3] = r; sp.col[i * 3 + 1] = g; sp.col[i * 3 + 2] = b;
  }

  const GHOSTS = 24;
  const ghosts = [];
  for (let i = 0; i < GHOSTS; i++) ghosts.push({ alive: false, t: 0, lane: 0, row: 0, hand: 'L', dir: 'D', link: false, t0: 0 });
  let ghostCursor = 0;

  // Event queue: cuts/misses are applied at the next frame (current song time).
  const EVQ = 64;
  const events = [];
  for (let i = 0; i < EVQ; i++) events.push({ type: 0, note: null, dirX: 0, dirY: 0, x: NaN, y: NaN, score: 0, quality: '' });
  let evN = 0;

  // Chain scratch
  const chId = new Int32Array(CH), chIdx = new Int32Array(CH);
  const chPos = new Float32Array(CH * 3), chCol = new Float32Array(CH * 3), chBright = new Float32Array(CH);
  let chN = 0;

  // Scratch math objects (no per-frame allocation)
  const M = new THREE.Matrix4();
  const P = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
  const E = new THREE.Euler();
  const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3();
  const col = [0, 0, 0], col2 = [0, 0, 0];
  const scr = { x: 0, y: 0 };

  let L = null;              // layout
  let nb = 0, na = 0, nh = 0, nLive = 0;
  let quality = 'high';
  let haloGain = 0.55;
  let fx = null;             // 2D fx (popups, ✕ marks)
  let pace = 1;              // life of cut effects (see FX_FULL_LEAD)

  function setLayout(layout) {
    L = layout;
    const px = 1.25 + 0.75 * Math.min(1, L.boxPx / 68);        // css px
    outMat.uniforms.uPx.value.set(2 * px / L.w, 2 * px / L.h);
  }
  function setQuality(q) { quality = q; haloGain = q === 'low' ? 1.0 : 0.55; }
  function setFx(f) { fx = f; }

  function pushBody(pos, quat, scale, r, g, b, glow, bright, flash, miss, clipOn, cx, cy, cz) {
    if (nb >= MAX_BODIES) return -1;
    S.set(scale, scale, scale);
    M.compose(pos, quat, S);
    bodies.setMatrixAt(nb, M);
    let i = nb * 3;
    bColor.array[i] = r; bColor.array[i + 1] = g; bColor.array[i + 2] = b;
    i = nb * 4;
    bParams.array[i] = glow; bParams.array[i + 1] = bright; bParams.array[i + 2] = flash; bParams.array[i + 3] = miss;
    bClip.array[i] = cx; bClip.array[i + 1] = cy; bClip.array[i + 2] = cz; bClip.array[i + 3] = clipOn;
    return nb++;
  }
  /** Arrow of the body just pushed (its matrix is still in M). */
  function pushArrow(dir, link, alpha, r, g, b, clipOn, cx, cy, cz) {
    if (na >= MAX_BODIES) return;
    const angle = dirAngle(dir), size = arrowSize(dir, link), kind = DIRS[dir] ? 0 : 1;
    arrows.setMatrixAt(na, M);
    let i = na * 4;
    aRoll.array[na] = bodyRoll(dir);
    aArrow.array[i] = angle; aArrow.array[i + 1] = size; aArrow.array[i + 2] = kind; aArrow.array[i + 3] = alpha;
    aClip.array[i] = cx; aClip.array[i + 1] = cy; aClip.array[i + 2] = cz; aClip.array[i + 3] = clipOn;
    i = na * 3;
    aColor.array[i] = r; aColor.array[i + 1] = g; aColor.array[i + 2] = b;
    na++;
  }
  function pushHalo(x, y, z, size, inten, r, g, b) {
    if (nh >= MAX_HALOS || inten <= 0.001) return;
    let i = nh * 3;
    hPos.array[i] = x; hPos.array[i + 1] = y; hPos.array[i + 2] = z;
    hColor.array[i] = r; hColor.array[i + 1] = g; hColor.array[i + 2] = b;
    i = nh * 4;
    hHalo.array[i] = size; hHalo.array[i + 1] = inten;
    nh++;
  }

  /** Drawn transform of a live note at song time `st`: fills P, Q; returns scale. */
  function noteTransform(note, st, lead) {
    const tu = note.t - st;
    const z = noteZ(tu, lead);
    P.set(L.laneX[note.lane] || 0, L.rowY[note.row] || 0, drawZ(z));
    // Spin-in: arrives slightly rotated / tilted and settles well before it must be read.
    const u = tu / lead;
    // Subtle: at most ~20° of roll, fully settled half a lead time before the hit (1.0 s on
    // Facile, 0.63 s on Esperto).
    const k = smooth(0.5, 1.0, u);
    const h1 = hash(note.id * 1.37 + 0.5) - 0.5, h2 = hash(note.id * 2.11 + 1.7) - 0.5;
    E.set(h1 * 0.5 * k, h2 * 0.5 * k, (h1 > 0 ? 1 : -1) * (0.6 + 0.8 * Math.abs(h2)) * 0.36 * k + bodyRoll(note.dir));
    Q.setFromEuler(E);
    const link = note.chain && note.chain.index > 0;
    return sizeBoost(z) * (link ? LINK_SCALE : 1);
  }

  function update(fs, scene, dtSim) {
    nb = 0; na = 0; nh = 0; nLive = 0; chN = 0;
    ribbons.begin(); sparks.begin();
    if (!L) { commit(); return; }
    const st = fs.songTime;
    const lead = fs.leadTime > 0 ? fs.leadTime : 2;
    const shift = fs.colorShift > 0 ? fs.colorShift : COLOR_SHIFT.START;   // color cue length (difficulty)
    const waitFrom = Math.min(WAIT_FROM, 0.85 * lead);
    pace = Math.max(FX_MIN_PACE, Math.min(1, 1 - (FX_FULL_LEAD - lead)));

    // 1) queued judgement events → pieces / sparks / popups
    for (let i = 0; i < evN; i++) applyEvent(events[i], st, lead, shift);
    evN = 0;

    // 2) live notes
    const notes = scene === 'game' ? fs.notes : null;
    if (notes) {
      for (let i = 0; i < notes.length; i++) {
        const note = notes[i];
        if (!note || note.state !== 'incoming') continue;
        const tu = note.t - st;
        if (tu > lead + 0.02) continue;
        const z = noteZ(tu, lead);
        if (z > WORLD.DESPAWN_Z) continue;
        let scale = noteTransform(note, st, lead);
        const mix = colorShiftMix(tu, shift);
        sampleRamp(ramps[note.hand === 'R' ? 'R' : 'L'], mix, col);
        const u = tu / lead;
        const bright = smooth(1.0, 0.88, u);                       // light up and grow out of the portal
        scale *= smooth(1.0, 0.92, u);
        const fl = Math.exp(-(tu * tu) / (0.04 * 0.04));            // rim flash at the perfect time
        const late = tu < 0 ? smooth(0, -0.2, tu) : 0;             // passed the plane: start dimming
        const b = bright * (1 - 0.45 * late);
        const ready = 1 - smooth(READY_AT, waitFrom, tu);          // 0 waiting its turn → 1 next to be cut
        const body = b * (WAIT_BODY + (1 - WAIT_BODY) * ready);
        pushBody(P, Q, scale, col[0], col[1], col[2], mix, body, fl, 0, 0, 0, 0, 0);
        const link = !!(note.chain && note.chain.index > 0);
        pushArrow(note.dir, link, b * (WAIT_ARROW + (1 - WAIT_ARROW) * ready), col[0], col[1], col[2], 0, 0, 0, 0);
        const hs = NOTE_SIZE * scale * (2.0 + 0.5 * mix);
        pushHalo(P.x, P.y, P.z - 0.05, hs, haloGain * body * (0.24 + 0.22 * mix + 0.35 * fl), col[0], col[1], col[2]);
        if (note.chain && chN < CH) {
          chId[chN] = note.chain.id; chIdx[chN] = note.chain.index;
          chPos[chN * 3] = P.x; chPos[chN * 3 + 1] = P.y; chPos[chN * 3 + 2] = P.z;
          chCol[chN * 3] = col[0]; chCol[chN * 3 + 1] = col[1]; chCol[chN * 3 + 2] = col[2];
          chBright[chN] = body * (0.55 + 0.45 * mix);
          chN++;
        }
        if (!link && tu < LINK_FROM && tu > LINK_TO) linkDouble(notes, i, tu, lead, b);
      }
      nLive = nb;
      // chain ribbons: element k-1 → k
      for (let i = 0; i < chN; i++) {
        if (chIdx[i] === 0) continue;
        for (let j = 0; j < chN; j++) {
          if (chId[j] !== chId[i] || chIdx[j] !== chIdx[i] - 1) continue;
          const a = j * 3, c = i * 3;
          const br = Math.min(chBright[i], chBright[j]);
          ribbons.push(chPos[a], chPos[a + 1], chPos[a + 2], chPos[c], chPos[c + 1], chPos[c + 2],
            chCol[c], chCol[c + 1], chCol[c + 2], 1.4 * br, 0.13, 0.1, 1, 1);
          break;
        }
      }
    }
    ribbons.material.uniforms.uFlow.value = st;

    // 3) miss ghosts
    for (let i = 0; i < GHOSTS; i++) {
      const g = ghosts[i];
      if (!g.alive) continue;
      const age = st - g.t0;
      if (age > GHOST_LIFE || age < -0.5) { g.alive = false; continue; }
      const z = noteZ(g.t - st, lead);
      P.set(L.laneX[g.lane] || 0, (L.rowY[g.row] || 0) - 1.2 * age * age, drawZ(z));
      E.set(-age * 1.4, 0, bodyRoll(g.dir)); Q.setFromEuler(E);
      const k = 1 - age / GHOST_LIFE;
      sampleRamp(ramps[g.hand === 'R' ? 'R' : 'L'], colorShiftMix(g.t - st, shift), col);
      const sc = (g.link ? LINK_SCALE : 1) * (0.35 + 0.65 * k);
      pushBody(P, Q, sc, col[0], col[1], col[2], 0, 0.5 + 0.4 * k, 0, 0.92, 0, 0, 0, 0);
      pushArrow(g.dir, g.link, 0.35 * k, missCol[0], missCol[1], missCol[2], 0, 0, 0, 0);
    }

    // 4) flying pieces
    for (let i = 0; i < PIECES; i++) {
      const pc = pieces[i];
      if (!pc.alive) continue;
      pc.age += dtSim;
      if (pc.age >= pc.life) { pc.alive = false; continue; }
      pc.v.y -= 7.5 * dtSim;
      pc.v.multiplyScalar(Math.exp(-0.8 * dtSim));
      pc.p.addScaledVector(pc.v, dtSim);
      Q2.setFromAxisAngle(pc.axis, pc.spin * dtSim);
      pc.q.premultiply(Q2);
      const k = 1 - pc.age / pc.life;
      // pieces burn away (shrink while staying lit) instead of turning into dark occluders
      const bright = 0.8 + 0.35 * k;
      const sc = pc.scale * Math.pow(k, pc.kind === 0 ? 0.65 : 0.5);
      pushBody(pc.p, pc.q, sc, pc.color[0], pc.color[1], pc.color[2], pc.glow * (0.4 + 0.6 * k), bright, 0, pc.miss,
        pc.clipOn, pc.clip.x, pc.clip.y, pc.clip.z);
      if (pc.hasArrow) {
        pushArrow(pc.dir, pc.link, bright, pc.color[0], pc.color[1], pc.color[2],
          pc.clipOn, pc.clip.x, pc.clip.y, pc.clip.z);
      }
    }

    // 5) sparks
    for (let i = 0; i < SPARKS; i++) {
      if (!sp.alive[i]) continue;
      sp.age[i] += dtSim;
      const life = sp.life[i];
      if (sp.age[i] >= life) { sp.alive[i] = 0; continue; }
      const j = i * 3;
      const drag = Math.exp(-3.2 * dtSim);
      sp.pv[j] *= drag; sp.pv[j + 1] = sp.pv[j + 1] * drag - 6 * dtSim; sp.pv[j + 2] *= drag;
      sp.px[j] += sp.pv[j] * dtSim; sp.px[j + 1] += sp.pv[j + 1] * dtSim; sp.px[j + 2] += sp.pv[j + 2] * dtSim;
      const k = 1 - sp.age[i] / life;
      const tl = 0.045;
      sparks.push(sp.px[j], sp.px[j + 1], sp.px[j + 2],
        sp.px[j] - sp.pv[j] * tl, sp.px[j + 1] - sp.pv[j + 1] * tl, sp.px[j + 2] - sp.pv[j + 2] * tl,
        sp.col[j], sp.col[j + 1], sp.col[j + 2], 1.6 * k, 0.022 * (0.4 + 0.6 * k), 0.004, 1, 0.0);
    }

    // 6) menu attract-mode decor: a few lazy cubes drifting through the tunnel
    if (scene === 'menu') drawDecor(st);

    commit();
  }

  /** notes[i] (left hand) due together with a right-hand note → line between them, behind the cubes. */
  function linkDouble(notes, i, tu, lead, bright) {
    const a = notes[i];
    if (a.hand === 'R') return;
    let best = null, bd = 1e9;
    for (let s = -1; s <= 1; s += 2) {
      for (let j = i + s; j >= 0 && j < notes.length; j += s) {
        const o = notes[j];
        if (!o || Math.abs(o.t - a.t) > SAME_TIME) break;       // sorted by time
        if (o.state !== 'incoming' || (o.chain && o.chain.index > 0)) continue;
        const d = Math.abs(o.lane - a.lane) + Math.abs(o.row - a.row);
        if (o.hand === 'R') { if (d < bd) { bd = d; best = o; } } else if (o.id < a.id) return;   // stack: one line
      }
    }
    if (!best) return;
    const z = drawZ(noteZ(tu, lead)) - NOTE_SIZE * 0.3;
    const k = bright * smooth(LINK_FROM, LINK_FROM - 0.2, tu) * smooth(LINK_TO, LINK_TO + 0.12, tu);
    ribbons.push(L.laneX[a.lane], L.rowY[a.row], z, L.laneX[best.lane], L.rowY[best.row], z,
      LINK_COL[0], LINK_COL[1], LINK_COL[2], 0.75 * k, 0.05, 0.05, 1, 1);
  }

  function drawDecor(t) {
    const N = 7;
    for (let i = 0; i < N; i++) {
      const per = 9 + 3 * hash(i * 9.1);
      const ph = ((t / per + hash(i * 3.3)) % 1 + 1) % 1;
      const z = -64 + ph * 50;
      const ang = hash(i * 5.7) * TAU + t * 0.05;
      const rad = 1.6 + 1.4 * hash(i * 7.9);
      P.set(Math.cos(ang) * rad * 1.5, L.eyeY - 0.3 + Math.sin(ang) * rad * 0.75, z);
      E.set(t * 0.3 + i, t * 0.4 + i * 2, t * 0.2 + i * 0.7); Q.setFromEuler(E);
      const hand = i % 2 ? 'R' : 'L';
      sampleRamp(ramps[hand], 0.5 + 0.5 * Math.sin(t * 0.4 + i), col);
      const fade = smooth(0, 0.2, ph) * smooth(1, 0.75, ph);
      pushBody(P, Q, 1, col[0], col[1], col[2], 0.6, 0.75 * fade, 0, 0, 0, 0, 0, 0);
      pushArrow(DECOR_DIRS[i % 8], false, 0.8 * fade, col[0], col[1], col[2], 0, 0, 0, 0);
      pushHalo(P.x, P.y, P.z, NOTE_SIZE * 2.4, haloGain * 0.6 * fade, col[0], col[1], col[2]);
    }
  }

  function mark(a, count, n) {
    a.clearUpdateRanges(); a.addUpdateRange(0, count * n); a.needsUpdate = true;
  }
  function commit() {
    bodies.count = nb; outlines.count = nLive; arrows.count = na; haloGeo.instanceCount = nh;
    bodies.visible = nb > 0; outlines.visible = nLive > 0; arrows.visible = na > 0; halos.visible = nh > 0;
    if (nb > 0) {
      mark(bodies.instanceMatrix, nb, 16); mark(bColor, nb, 3); mark(bParams, nb, 4); mark(bClip, nb, 4);
    }
    if (na > 0) {
      mark(arrows.instanceMatrix, na, 16); mark(aArrow, na, 4); mark(aRoll, na, 1); mark(aColor, na, 3); mark(aClip, na, 4);
    }
    if (nh > 0) { mark(hPos, nh, 3); mark(hHalo, nh, 4); mark(hColor, nh, 3); }
    ribbons.commit(); sparks.commit();
  }

  // ---- events -------------------------------------------------------------
  function queue(type, note, info) {
    if (!note) return;
    if (evN >= EVQ) return;
    const e = events[evN++];
    e.type = type; e.note = note;
    e.dirX = info && Number.isFinite(info.dirX) ? info.dirX : NaN;
    e.dirY = info && Number.isFinite(info.dirY) ? info.dirY : NaN;
    e.x = info && Number.isFinite(info.x) ? info.x : NaN;
    e.y = info && Number.isFinite(info.y) ? info.y : NaN;
    e.score = info && Number.isFinite(info.score) ? info.score : NaN;
    e.quality = (info && info.quality) || '';
  }

  function applyEvent(e, st, lead, shift) {
    const note = e.note;
    e.note = null;
    if (!note || !L || !(note.lane >= 0 && note.row >= 0)) return;
    if (e.type === 2) { // miss → ghost
      const g = ghosts[ghostCursor]; ghostCursor = (ghostCursor + 1) % GHOSTS;
      g.alive = true; g.t = note.t; g.lane = note.lane; g.row = note.row; g.hand = note.hand;
      g.dir = note.dir; g.link = !!(note.chain && note.chain.index > 0); g.t0 = st;
      return;
    }
    const scale = noteTransform(note, st, lead);   // fills P (position) and Q (rotation)
    const tu = note.t - st;
    sampleRamp(ramps[note.hand === 'R' ? 'R' : 'L'], Math.max(colorShiftMix(tu, shift), 0.85), col);
    // Swipe direction in world (screen y is down).
    let sx = e.dirX, sy = -e.dirY;
    if (!Number.isFinite(sx) || !Number.isFinite(sy) || sx * sx + sy * sy < 1e-4) {
      const d = DIRS[note.dir];
      sx = d ? d.x : 1; sy = d ? -d.y : 0;
    }
    const sl = Math.hypot(sx, sy) || 1; sx /= sl; sy /= sl;
    const nx = -sy, ny = sx;                         // cut-plane normal (in the screen plane)
    let px = e.x, py = e.y;
    if (!Number.isFinite(px) || !Number.isFinite(py)) {
      projectWorld(L, P.x, P.y, P.z, scr); px = scr.x; py = scr.y;
    }
    const link = !!(note.chain && note.chain.index > 0);
    const out = note.lane < 2 ? -1 : 1;              // away from the middle

    if (e.type === 1) {
      // ---- clean cut: two halves -----------------------------------------
      Q2.copy(Q).invert();
      V1.set(nx, ny, 0).applyQuaternion(Q2);         // clip normal in note-local space
      for (let s = -1; s <= 1; s += 2) {
        const pc = allocPiece();
        pc.alive = true; pc.kind = 0; pc.age = 0; pc.life = HALF_LIFE * pace;
        pc.p.copy(P); pc.q.copy(Q);
        const sp0 = 3.0 + 0.8 * Math.random();
        // fly apart along the cut normal + follow the swipe; never shoot up into the incoming notes
        pc.v.set(nx * s * sp0 + sx * 1.8, ny * s * sp0 + sy * (sy > 0 ? 0.6 : 1.8), 0.4 + Math.random() * 0.4);
        if (pc.v.y > 1.2) pc.v.y = 1.2;
        // ... nor toward the middle, where the next arrows are read
        if (pc.v.x * out < 0) pc.v.x *= 0.3;
        pc.v.x += 1.5 * out;
        pc.axis.set(sx, sy, 0); pc.spin = s * (5 + 3 * Math.random());
        pc.scale = scale; pc.clipOn = 1; pc.clip.copy(V1).multiplyScalar(s);
        pc.color[0] = col[0]; pc.color[1] = col[1]; pc.color[2] = col[2];
        pc.glow = 1.0; pc.miss = 0;
        pc.hasArrow = true; pc.dir = note.dir; pc.link = link;
      }
      // sparks along the swipe, hot color → white
      const nS = (quality === 'low' ? 12 : 22) >> (link ? 1 : 0);
      for (let i = 0; i < nS; i++) {
        const a = (Math.random() - 0.5) * 1.6;
        const sp1 = 4 + Math.random() * 6;
        const dx = sx * Math.cos(a) - sy * Math.sin(a), dy = sx * Math.sin(a) + sy * Math.cos(a);
        const side = (Math.random() - 0.5) * 2.5;
        const w = Math.random();
        spawnSpark(P.x, P.y, P.z + 0.1,
          dx * sp1 + nx * side, dy * sp1 + ny * side + 1.0, (Math.random() - 0.5) * 1.5,
          col[0] + (1 - col[0]) * w * 0.35, col[1] + (1 - col[1]) * w * 0.35, col[2] + (1 - col[2]) * w * 0.35,
          0.22 + Math.random() * 0.3);
      }
      // one number per swing: the links of a chain would pile them up on the same spot
      if (fx && !link && Number.isFinite(e.score)) fx.popup(px, py, Math.round(e.score), COLORS.QUALITY[e.quality] || '#ffffff', pace, note.lane === 1 || note.lane === 2);
    } else if (e.type === 3) {
      // ---- bad cut: shatter into debris + ✕ -------------------------------
      const nD = quality === 'low' ? 6 : 9;
      for (let i = 0; i < nD; i++) {
        const pc = allocPiece();
        pc.alive = true; pc.kind = 1; pc.age = 0; pc.life = DEBRIS_LIFE * (0.7 + 0.5 * Math.random());
        V2.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        pc.p.copy(P).addScaledVector(V2, NOTE_SIZE * 0.25 * scale);
        pc.v.copy(V2).multiplyScalar(2 + Math.random() * 3); pc.v.y += 1.2;
        pc.q.copy(Q);
        pc.axis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
        pc.spin = 8 + Math.random() * 8;
        pc.scale = scale * (0.22 + Math.random() * 0.18);
        pc.clipOn = 0; pc.clip.set(0, 0, 0);
        pc.color[0] = col[0]; pc.color[1] = col[1]; pc.color[2] = col[2];
        pc.glow = 0.8; pc.miss = 0.55; pc.hasArrow = false;
      }
      for (let i = 0; i < 12; i++) {
        V2.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.3).normalize();
        const s1 = 3 + Math.random() * 4;
        spawnSpark(P.x, P.y, P.z, V2.x * s1, V2.y * s1, V2.z * s1, missCol[0], missCol[1], missCol[2], 0.25 + Math.random() * 0.2);
      }
      if (fx) fx.cross(px, py);
    }
  }

  function clear() {
    for (const pc of pieces) pc.alive = false;
    sp.alive.fill(0);
    for (const g of ghosts) g.alive = false;
    evN = 0;
    nb = na = nh = nLive = 0;
    ribbons.begin(); sparks.begin();
    commit();
  }

  return {
    setLayout, setQuality, setFx, update, clear,
    noteCut(note, info) { queue(1, note, info); },
    noteMissed(note) { queue(2, note, null); },
    noteBadCut(note, info) { queue(3, note, info); },
    /** For the projector self-test: drawn world position of a live note. */
    debugPosition(note, st, lead, out) {
      noteTransform(note, st, lead); return out.copy(P);
    },
    get counts() { return { bodies: nb, arrows: na, halos: nh, ribbons: ribbons.count, sparks: sparks.count }; },
  };
}
