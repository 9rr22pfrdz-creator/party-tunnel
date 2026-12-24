// Party Tunnel — the psychedelic arena: kaleidoscopic portal backdrop, glass
// floor with converging neon lanes, beat-synced neon frames rushing at the
// player (with fake floor reflections), drop lasers, streaming particles and
// the subtle brackets that mark the hit plane. Everything stays dark on
// average so the notes are the brightest, most saturated things on screen.

import * as THREE from 'three';
import { COLORS, WORLD, noteZ } from '../config.js';
import { CAM_DIST, NOTE_SIZE } from './layout.js';
import { hexToLinear, makePalette, samplePalette } from './colors.js';
import { createBeams } from './beams.js';

const MAX_RINGS = 40;            // per side (real + mirrored = 2×)
const RING_FAR = 78;             // frames appear this far down the corridor
const MENU_BPM = 100;
const MENU_SPEED = 13;           // m/s in the attract mode
// The scenery that is not tied to the beat runs faster than the notes: with the long lens of
// layout.js (CAM_DIST) true speed would look slow at the edges of the screen, where speed is felt.
const RUSH = 1.7;
const STREAKS_HIGH = 26, STREAKS_LOW = 14, STREAK_LEN = 96;
const PARTICLES_HIGH = 520, PARTICLES_LOW = 200;
const BG = hexToLinear(COLORS.BG);

// ---------------------------------------------------------------- shaders
const BG_VERT = /* glsl */`
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BG_FRAG = /* glsl */`
uniform vec2 uMid;      // middle of the screen, drawing-buffer px
uniform vec2 uTurn;     // cos, sin of the phone's roll
uniform vec2 uVP;       // vanishing point from the middle, upright, drawing-buffer px (y up)
uniform float uTall;    // height of the upright screen, px
uniform float uUnit;    // px per unit radius
uniform float uTime;
uniform float uEnergy;
uniform float uPulse;
uniform float uDrop;
uniform float uBass;
uniform float uFail;
uniform float uFlash;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uColC;
uniform vec3 uBG;
void main() {
  vec2 s = gl_FragCoord.xy - uMid;
  s = vec2(s.x * uTurn.x - s.y * uTurn.y, s.x * uTurn.y + s.y * uTurn.x);
  vec2 p = (s - uVP) / uUnit;
  float r = length(p);
  float a = atan(p.y, p.x);
  float t = uTime;
  // Kaleidoscope: 8 mirrored wedges, slowly turning.
  float w = 6.2831853 / 8.0;
  float ka = mod(a + t * 0.06, w);
  ka = abs(ka - w * 0.5);
  float lr = log(r + 0.003);
  float s1 = sin(lr * 6.0 + ka * 5.0 - t * 1.6);
  float s2 = sin(lr * 10.5 - ka * 8.0 - t * 2.4 + s1 * 1.3);
  float pat = pow(0.5 + 0.5 * s1, 3.0) * 0.7 + pow(0.5 + 0.5 * s2, 6.0) * 0.6;
  // A wreath around the middle: the middle itself is where the arrows are read.
  float fall = exp(-r * 2.2) * smoothstep(0.02, 0.36, r) * 1.25;
  vec3 hue = mix(uColA, uColB, 0.5 + 0.5 * sin(lr * 2.2 - t * 0.5 + ka * 3.0));
  float amt = 0.24 + 0.22 * uEnergy + 0.14 * uBass + 0.3 * uDrop;
  vec3 c = uBG + hue * pat * fall * amt;
  // Portal rim at the end of the tunnel.
  float pr = 0.11 * (1.0 + 0.08 * uPulse + 0.2 * uDrop);
  float rim = exp(-pow((r - pr) / (0.018 + 0.01 * uPulse + 0.02 * uDrop), 2.0));
  c += mix(uColB, uColC, 0.5 + 0.5 * sin(a * 3.0 + t * 1.3)) * rim * (0.09 + 0.12 * uPulse + 0.35 * uDrop);
  // Soft inner glow and faint rotating rays.
  c += uColA * exp(-r * r * 160.0) * (0.05 + 0.12 * uDrop);
  float rays = pow(0.5 + 0.5 * sin(a * 10.0 + t * 0.35 + sin(lr * 3.0 - t) * 0.6), 10.0);
  c += uColC * rays * exp(-r * 1.6) * smoothstep(0.04, 0.4, r) * (0.025 + 0.05 * uEnergy + 0.12 * uDrop);
  // Slow aurora wash across the sky (very low intensity, psychedelic hue drift).
  float sky = smoothstep(-0.05, 0.45, p.y);
  float au = 0.5 + 0.5 * sin(p.x * 2.3 + t * 0.21 + sin(p.y * 3.1 - t * 0.17) * 1.8);
  float band = 0.5 + 0.5 * sin(r * 5.0 - t * 0.6 + a * 2.0);
  // Two pure hues with dark between them (a plain mix of opposite hues is mud).
  c += (uColA * smoothstep(0.55, 1.0, au) + uColC * smoothstep(0.45, 0.0, au)) * sky * band * (0.04 + 0.045 * uEnergy + 0.05 * uDrop);
  // Vignette keeps the edges deep.
  c *= 1.0 - 0.55 * smoothstep(0.35, 1.2, length(s) / uTall);
  c += uColC * uFlash * 0.25 * exp(-r * 1.5);
  float g = dot(c, vec3(0.3, 0.55, 0.15));
  c = mix(c, vec3(g * 1.6, g * 0.25, g * 0.35), uFail);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const FLOOR_VERT = /* glsl */`
varying vec3 vW;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FLOOR_FRAG = /* glsl */`
uniform float uLane;
uniform float uTravel;
uniform float uPulse;
uniform float uBass;
uniform float uEnergy;
uniform float uDrop;
uniform float uFail;
uniform vec3 uColL;
uniform vec3 uColR;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uBG;
varying vec3 vW;
void main() {
  float x = vW.x, z = vW.z;
  float dist = max(0.0, -z);
  float fog = exp(-dist / 34.0);
  vec3 c = uBG * 1.6 + uColA * 0.012;
  // Neon lane boundaries converging to the portal.
  float q = x / uLane + 2.0;
  float fq = fwidth(q);
  float k = floor(q + 0.5);
  float d = abs(q - k);
  float inside = step(-0.5, q) * step(q, 4.5);
  float line = (1.0 - smoothstep(0.0, fq * 1.2 + 0.012, d)) * inside;
  float halo = exp(-d * uLane / 0.09) * inside;
  vec3 lc = k < 1.5 ? uColL : (k > 2.5 ? uColR : mix(uColL, uColR, 0.5) * 0.8 + 0.12);
  float outer = (k < 0.5 || k > 3.5) ? 1.0 : 0.55;
  float lanes = (line * 0.4 + halo * 0.12) * outer * (0.35 + 0.45 * uPulse + 0.35 * uBass + 0.25 * uEnergy);
  c += lc * lanes * fog;
  // Faint scrolling grid on the wide floor (synthwave), dim and fogged.
  float gx = x / 1.6;
  float gz = (z - uTravel) / 1.6;
  vec2 gw = fwidth(vec2(gx, gz));
  vec2 gd = abs(fract(vec2(gx, gz)) - 0.5);
  float gl = max(1.0 - smoothstep(0.0, gw.x * 1.5, 0.5 - gd.x), 1.0 - smoothstep(0.0, gw.y * 1.5, 0.5 - gd.y));
  gl *= (1.0 - inside * 0.85) * smoothstep(0.4, 0.05, max(gw.x, gw.y));
  c += mix(uColA, uColB, 0.5 + 0.5 * sin(z * 0.05 + uTravel * 0.02)) * gl * 0.06 * fog * (0.6 + uPulse + uDrop);
  // Reflection of the portal glow running down the middle of the floor.
  c += mix(uColA, uColB, 0.5) * exp(-abs(x) * 0.7) * (1.0 - fog) * (0.05 + 0.12 * uDrop);
  float gray = dot(c, vec3(0.3, 0.55, 0.15));
  c = mix(c, vec3(gray * 1.5, gray * 0.2, gray * 0.3), uFail);
  float alpha = smoothstep(96.0, 55.0, dist);
  gl_FragColor = vec4(c, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const RING_VERT = /* glsl */`
attribute float aSide;
attribute vec4 aCol;      // rgb, intensity
attribute vec4 aRing;     // x sharpness, y mirrored (0/1), z white core amount, w phase
attribute vec3 aCol2;     // second color: the hue drifts around the frame
varying float vSide;
varying vec4 vCol;
varying vec3 vCol2;
varying vec4 vRing;
varying float vY;
varying float vAng;
void main() {
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vY = wp.y;
  vAng = atan(position.y, position.x);
  vCol2 = aCol2;
  vSide = aSide;
  vCol = aCol;
  vRing = aRing;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const RING_FRAG = /* glsl */`
uniform float uFail;
uniform float uTime;
varying float vSide;
varying vec4 vCol;
varying vec3 vCol2;
varying vec4 vRing;
varying float vY;
varying float vAng;
void main() {
  float mirrored = vRing.y;
  if (mirrored < 0.5 && vY < 0.0) discard;
  if (mirrored > 0.5 && vY > 0.0) discard;
  float v = vSide;
  float core = exp(-v * v * vRing.x);
  float glow = exp(-v * v * 2.2) * 0.3;
  float g = 0.5 + 0.5 * sin(vAng * 2.0 + vRing.w);
  vec3 base = mix(vCol.rgb, vCol2, smoothstep(0.45, 0.8, g));
  float chase = pow(0.5 + 0.5 * sin(vAng * 4.0 - uTime * 3.0 + vRing.w * 2.0), 12.0);
  vec3 c = base * (core + glow) * (1.0 + 0.6 * chase) + mix(base, vec3(1.0), 0.45) * core * core * (vRing.z + 0.25 * chase);
  c *= min(1.0, 1.1 / max(1e-4, max(c.r, max(c.g, c.b)) * vCol.a));     // saturated neon, never a white tube
  float k = vCol.a;
  if (mirrored > 0.5) k *= 0.2 * exp(vY * 0.9);   // dim, fading reflection in the glass floor
  float gray = dot(c, vec3(0.3, 0.55, 0.15));
  c = mix(c, vec3(gray * 1.4, gray * 0.15, gray * 0.25), uFail);
  gl_FragColor = vec4(c * k, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const PART_VERT = /* glsl */`
attribute vec4 aSeed;     // angle, radius factor, phase, hue
uniform float uTravel;
uniform float uLen;
uniform vec2 uCenter;
uniform vec2 uRad;
uniform float uSize;
uniform float uPx;
uniform float uBright;
uniform float uTime;
uniform vec3 uPal[6];
varying vec3 vC;
void main() {
  float z = ${CAM_DIST.toFixed(2)} - mod(aSeed.z * uLen - uTravel, uLen) - 1.0;
  float a = aSeed.x;
  float rr = aSeed.y;
  vec3 p = vec3(cos(a) * rr * uRad.x, uCenter.y + sin(a) * rr * uRad.y, z);
  p.y = max(p.y, 0.08);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float depth = max(0.3, -mv.z);
  gl_PointSize = clamp(uSize * uPx / depth, 1.0, 22.0);
  float hp = aSeed.w * 6.0 + uTime * 0.15;
  int i0 = int(mod(floor(hp), 6.0));
  int i1 = int(mod(floor(hp) + 1.0, 6.0));
  vec3 col = mix(uPal[i0], uPal[i1], fract(hp));
  float fadeFar = smoothstep(-95.0, -60.0, z);
  float fadeNear = smoothstep(${CAM_DIST.toFixed(2)} - 0.3, ${CAM_DIST.toFixed(2)} - 4.0, z);
  float tw = 0.7 + 0.3 * sin(uTime * 7.0 + aSeed.w * 60.0);
  vC = col * uBright * fadeFar * fadeNear * tw;
  gl_Position = projectionMatrix * mv;
}`;

const PART_FRAG = /* glsl */`
varying vec3 vC;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r2 = dot(d, d) * 4.0;
  float a = exp(-r2 * 3.5) - 0.03;
  if (a <= 0.0) discard;
  gl_FragColor = vec4(vC * a, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- helpers
function smooth(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
function hash(n) {
  const s = Math.sin(n * 91.345 + 47.853) * 43758.5453;
  return s - Math.floor(s);
}

/** Chamfered-rectangle (octagon) band, centered at the origin, vertices on z = 0. */
function makeFrameGeometry(rx, ry, chamfer, width) {
  const pts = [
    [rx - chamfer, ry], [-(rx - chamfer), ry], [-rx, ry - chamfer], [-rx, -(ry - chamfer)],
    [-(rx - chamfer), -ry], [rx - chamfer, -ry], [rx, -(ry - chamfer)], [rx, ry - chamfer],
  ];
  const n = pts.length;
  const pos = [], side = [], idx = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    // outward miter normal
    let e1x = p[0] - a[0], e1y = p[1] - a[1], e2x = b[0] - p[0], e2y = b[1] - p[1];
    let l1 = Math.hypot(e1x, e1y), l2 = Math.hypot(e2x, e2y);
    const n1x = e1y / l1, n1y = -e1x / l1, n2x = e2y / l2, n2y = -e2x / l2;
    let mx = n1x + n2x, my = n1y + n2y;
    const ml = Math.hypot(mx, my); mx /= ml; my /= ml;
    const scale = 1 / Math.max(0.5, mx * n1x + my * n1y);
    const hw = width * 0.5 * scale;
    // CCW winding → (e1y,-e1x) points outward for this point order (clockwise list) — sign fixed below
    pos.push(p[0] - mx * hw, p[1] - my * hw, 0, p[0] + mx * hw, p[1] + my * hw, 0);
    side.push(-1, 1);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2, b = ((i + 1) % n) * 2;
    idx.push(a, a + 1, b + 1, a, b + 1, b);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  g.setIndex(idx);
  return g;
}

// ---------------------------------------------------------------- module
export function createEnvironment(scene) {
  const U = (v) => ({ value: v });
  let palette = makePalette(null);
  const colA = new THREE.Vector3(), colB = new THREE.Vector3(), colC = new THREE.Vector3();
  const colL = new THREE.Vector3(...hexToLinear(COLORS.NOTE_L_BASE));
  const colR = new THREE.Vector3(...hexToLinear(COLORS.NOTE_R_BASE));
  const bgVec = new THREE.Vector3(...BG);

  // ---- background ---------------------------------------------------------
  const bgGeo = new THREE.BufferGeometry();
  bgGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const bgMat = new THREE.ShaderMaterial({
    vertexShader: BG_VERT, fragmentShader: BG_FRAG,
    uniforms: {
      uMid: U(new THREE.Vector2(1, 1)), uTurn: U(new THREE.Vector2(1, 0)), uVP: U(new THREE.Vector2()), uUnit: U(400), uTall: U(400),
      uTime: U(0), uEnergy: U(0), uPulse: U(0), uDrop: U(0), uBass: U(0), uFail: U(0), uFlash: U(0),
      uColA: U(colA), uColB: U(colB), uColC: U(colC), uBG: U(bgVec),
    },
    depthTest: false, depthWrite: false,
  });
  const bg = new THREE.Mesh(bgGeo, bgMat);
  bg.frustumCulled = false;
  bg.renderOrder = -10;
  scene.add(bg);

  // ---- floor --------------------------------------------------------------
  const floorGeo = new THREE.PlaneGeometry(70, 104, 1, 1);
  floorGeo.rotateX(-Math.PI / 2);
  floorGeo.translate(0, 0, CAM_DIST + 2 - 52);
  const floorMat = new THREE.ShaderMaterial({
    vertexShader: FLOOR_VERT, fragmentShader: FLOOR_FRAG,
    uniforms: {
      uLane: U(1), uTravel: U(0), uPulse: U(0), uBass: U(0), uEnergy: U(0), uDrop: U(0), uFail: U(0),
      uColL: U(colL), uColR: U(colR), uColA: U(colA), uColB: U(colB), uBG: U(bgVec),
    },
    transparent: true, depthWrite: false,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.frustumCulled = false;
  floor.renderOrder = -5;
  scene.add(floor);

  // ---- frames (rings) -------------------------------------------------------
  const ringMat = new THREE.ShaderMaterial({
    vertexShader: RING_VERT, fragmentShader: RING_FRAG,
    uniforms: { uFail: U(0), uTime: U(0) },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  let ringGeo = null, rings = null, ringCol = null, ringPar = null, ringCol2 = null;
  let ringCY = 1.8, ringRX = 3, ringRY = 1.8;
  function buildRings(rx, ry) {
    const shape = makeFrameGeometry(rx, ry, Math.min(rx, ry) * 0.42, 0.24);
    if (rings) {                 // same frames, other proportions: only their corners move
      ringGeo.attributes.position.array.set(shape.attributes.position.array);
      ringGeo.attributes.position.needsUpdate = true;
      return;
    }
    ringGeo = shape;
    ringCol = new THREE.InstancedBufferAttribute(new Float32Array(MAX_RINGS * 2 * 4), 4);
    ringPar = new THREE.InstancedBufferAttribute(new Float32Array(MAX_RINGS * 2 * 4), 4);
    ringCol2 = new THREE.InstancedBufferAttribute(new Float32Array(MAX_RINGS * 2 * 3), 3);
    ringCol.setUsage(THREE.DynamicDrawUsage); ringPar.setUsage(THREE.DynamicDrawUsage); ringCol2.setUsage(THREE.DynamicDrawUsage);
    ringGeo.setAttribute('aCol', ringCol); ringGeo.setAttribute('aRing', ringPar); ringGeo.setAttribute('aCol2', ringCol2);
    rings = new THREE.InstancedMesh(ringGeo, ringMat, MAX_RINGS * 2);
    rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    rings.frustumCulled = false;
    rings.count = 0;
    rings.renderOrder = 0;
    scene.add(rings);
  }

  // ---- particles -------------------------------------------------------------
  const partGeo = new THREE.BufferGeometry();
  {
    const seeds = new Float32Array(PARTICLES_HIGH * 4);
    for (let i = 0; i < PARTICLES_HIGH; i++) {
      seeds[i * 4] = hash(i * 1.1) * Math.PI * 2;
      seeds[i * 4 + 1] = 0.75 + 1.1 * Math.pow(hash(i * 2.3 + 4), 0.8);
      seeds[i * 4 + 2] = hash(i * 3.7 + 9);
      seeds[i * 4 + 3] = hash(i * 5.9 + 2);
    }
    partGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(PARTICLES_HIGH * 3), 3));
    partGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 4));
  }
  const palUniform = [];
  for (let i = 0; i < 6; i++) palUniform.push(new THREE.Vector3());
  const partMat = new THREE.ShaderMaterial({
    vertexShader: PART_VERT, fragmentShader: PART_FRAG,
    uniforms: {
      uTravel: U(0), uLen: U(100), uCenter: U(new THREE.Vector2(0, 1.8)), uRad: U(new THREE.Vector2(3, 1.8)),
      uSize: U(0.06), uPx: U(800), uBright: U(0.6), uTime: U(0), uPal: U(palUniform),
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const particles = new THREE.Points(partGeo, partMat);
  particles.frustumCulled = false;
  particles.renderOrder = 1;
  scene.add(particles);

  // ---- lasers + speed streaks + hit-plane brackets (one beams draw call) --
  const beams = createBeams(80, { core: 22, glow: 0.35, white: 0.35, peak: 1.2, renderOrder: 5 });
  scene.add(beams.mesh);

  // ---- state -------------------------------------------------------------------
  let L = null;
  let quality = 'high';
  let sceneKind = 'menu';
  let beats = null, isDown = null, firstDown = 0, mapEvents = [], sections = [];
  let evIdx = 0, prevT = -1e9;
  let kCache = 0;
  let pulse = 0, downPulse = 0, lastBeatK = -1e9;
  let energy = 0.25, drop = 0, build = 0, flashWhite = 0, fail = 0, failTarget = 0, finish = 0;
  let lvBass = 0, lvMid = 0, lvHigh = 0, lvRms = 0;
  let travel = 0, menuClock = 0, hueT = 0;
  const shocks = [{ t: -1 }, { t: -1 }, { t: -1 }];
  let shockN = 0;
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
  const Z = new THREE.Vector3(0, 0, 1);
  const c3 = [0, 0, 0], c4 = [0, 0, 0], c5 = [0, 0, 0];
  const white = [1, 1, 1];

  function beatTime(k) {
    if (beats && beats.length >= 2) {
      const n = beats.length;
      if (k < 0) return beats[0] + k * (beats[1] - beats[0]);
      if (k >= n) return beats[n - 1] + (k - n + 1) * (beats[n - 1] - beats[n - 2]);
      return beats[k];
    }
    return k * 60 / MENU_BPM;
  }
  function beatIndexAt(t) {
    // largest k with beatTime(k) <= t
    if (beats && beats.length >= 2) {
      const n = beats.length;
      if (t < beats[0]) return Math.floor((t - beats[0]) / (beats[1] - beats[0]));
      if (t >= beats[n - 1]) return n - 1 + Math.floor((t - beats[n - 1]) / (beats[n - 1] - beats[n - 2]));
      let k = Math.min(Math.max(kCache, 0), n - 2);
      if (beats[k] <= t && t < beats[k + 1]) return k;
      if (k + 1 < n - 1 && beats[k + 1] <= t && t < beats[k + 2]) return (kCache = k + 1);
      let lo = 0, hi = n - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (beats[m] <= t) lo = m; else hi = m; }
      return (kCache = lo);
    }
    return Math.floor(t * MENU_BPM / 60);
  }
  function isDownbeat(k) {
    if (isDown && k >= 0 && k < isDown.length) return isDown[k] === 1;
    return ((k - firstDown) % 4 + 4) % 4 === 0;
  }

  function setLayout(layout) {
    L = layout;
    const rx = Math.max(layout.gridW / 2 + 1.35, 2.7);
    const top = Math.max(layout.eyeY + 1.5, layout.rowY[layout.rowY.length - 1] + 1.3);
    ringRX = rx; ringRY = top / 2; ringCY = ringRY - 0.02;
    buildRings(ringRX, ringRY);
    floorMat.uniforms.uLane.value = layout.laneSpacing;
    partMat.uniforms.uCenter.value.set(0, ringCY);
    partMat.uniforms.uRad.value.set(ringRX, ringRY);
  }
  function setPixelInfo(dpr, screen) {
    if (!L) return;
    bgMat.uniforms.uMid.value.set(screen.sw / 2 * dpr, screen.sh / 2 * dpr);
    bgMat.uniforms.uTurn.value.set(screen.cos, screen.sin);
    bgMat.uniforms.uVP.value.set((L.cx - L.w / 2) * dpr, (L.h / 2 - L.cy) * dpr);
    bgMat.uniforms.uUnit.value = L.unit * dpr * 0.9;
    bgMat.uniforms.uTall.value = L.tall * dpr;
    partMat.uniforms.uPx.value = L.f * dpr;
  }
  function setQuality(q) {
    quality = q;
    partGeo.setDrawRange(0, q === 'low' ? PARTICLES_LOW : PARTICLES_HIGH);
  }
  function setTheme(theme) { palette = makePalette(theme || null); }
  function setScene(s) {
    sceneKind = s;
    fail = failTarget = 0; drop = 0; build = 0; finish = 0;
    if (s === 'menu') { beats = null; isDown = null; mapEvents = []; sections = []; }
  }
  function loadMap(map) {
    beats = map && Array.isArray(map.beats) && map.beats.length >= 2 ? map.beats : null;
    if (!beats && map && map.bpm > 0) {
      const iv = 60 / map.bpm, n = Math.ceil((map.duration || 240) / iv) + 1;
      beats = new Array(n); for (let i = 0; i < n; i++) beats[i] = i * iv;
    }
    isDown = null; firstDown = 0;
    if (beats) {
      isDown = new Uint8Array(beats.length);
      const db = map && Array.isArray(map.downbeats) ? map.downbeats : null;
      if (db && db.length) {
        let j = 0;
        for (let k = 0; k < beats.length; k++) {
          while (j < db.length && db[j] < beats[k] - 0.03) j++;
          if (j < db.length && Math.abs(db[j] - beats[k]) <= 0.03) isDown[k] = 1;
        }
        for (let k = 0; k < beats.length; k++) if (isDown[k]) { firstDown = k; break; }
      } else {
        for (let k = 0; k < beats.length; k += 4) isDown[k] = 1;
      }
    }
    mapEvents = map && Array.isArray(map.events) ? map.events.slice().sort((a, b) => a.t - b.t) : [];
    sections = map && Array.isArray(map.sections) ? map.sections : [];
    evIdx = 0; prevT = -1e9; kCache = 0; lastBeatK = -1e9;
    fail = failTarget = 0; drop = 0; build = 0; finish = 0; shockN = 0;
    for (const s of shocks) s.t = -1;
  }
  function flash(kind) {
    if (kind === 'start') { flashWhite = 1; spawnShock(); }
    else if (kind === 'finish') { finish = 1; drop = Math.max(drop, 0.8); spawnShock(); }
    else if (kind === 'fail') { failTarget = 1; }
  }
  function spawnShock() {
    const s = shocks[shockN % shocks.length]; shockN++;
    s.t = 0;
  }

  function sectionAt(t) {
    for (let i = 0; i < sections.length; i++) {
      const s = sections[i];
      if (t >= s.t0 && t < s.t1) return s;
    }
    return null;
  }

  function update(fs, dt) {
    if (!L) return;
    const game = sceneKind === 'game';
    let st, speed;
    if (game) {
      st = fs.songTime;
      const lead = fs.leadTime > 0 ? fs.leadTime : 2;
      speed = WORLD.SPAWN_DIST / lead;
    } else {
      menuClock += dt;
      st = Number.isFinite(fs.songTime) ? fs.songTime : menuClock;
      speed = MENU_SPEED;
    }
    hueT += dt;

    // audio levels: fast attack, smooth release
    const lv = fs.levels || null;
    const rel = Math.exp(-dt * 7);
    lvBass = Math.max(lv ? lv.bass || 0 : 0, lvBass * rel);
    lvMid = Math.max(lv ? lv.mid || 0 : 0, lvMid * rel);
    lvHigh = Math.max(lv ? lv.high || 0 : 0, lvHigh * rel);
    lvRms = Math.max(lv ? lv.rms || 0 : 0, lvRms * rel);

    // beat pulses
    const kNow = beatIndexAt(st);
    lastBeatK = kNow;
    const bt = beatTime(kNow), bt1 = beatTime(kNow + 1);
    const beatLen = Math.max(0.2, bt1 - bt);
    pulse = Math.exp(-Math.max(0, st - bt) * 7);
    downPulse = isDownbeat(kNow) ? Math.exp(-Math.max(0, st - bt) * 4) : downPulse * Math.exp(-dt * 6);

    // sections / events
    let targetE = game ? 0.35 : 0.2;
    if (game) {
      const sec = sectionAt(st);
      if (sec) {
        targetE = Math.min(1, Math.max(0, Number(sec.energy) || 0));
        if (sec.kind === 'drop') targetE = Math.max(targetE, 0.85);
        if (sec.kind === 'build') build = Math.min(1, build + dt * 0.25);
        else build = Math.max(0, build - dt * 0.8);
      }
      if (st < prevT - 0.3) { // seek backwards → re-scan events
        evIdx = 0; while (evIdx < mapEvents.length && mapEvents[evIdx].t <= st) evIdx++;
      }
      while (evIdx < mapEvents.length && mapEvents[evIdx].t <= st) {
        const ev = mapEvents[evIdx++];
        if (st - ev.t < 0.5) {
          if (ev.type === 'drop') { drop = 1; spawnShock(); }
          else if (ev.type === 'build') build = Math.max(build, 0.3);
        }
      }
      prevT = st;
    }
    energy += (targetE - energy) * Math.min(1, dt * 1.5);
    drop *= Math.exp(-dt * 0.9);
    flashWhite *= Math.exp(-dt * 3.5);
    finish *= Math.exp(-dt * 0.8);
    fail += (failTarget - fail) * Math.min(1, dt * 2.5);

    // palette colors for this frame
    const ph = hueT * 0.08 + kNow * 0.02;
    samplePalette(palette, ph, c3); colA.set(c3[0], c3[1], c3[2]);
    samplePalette(palette, ph + 2.0, c3); colB.set(c3[0], c3[1], c3[2]);
    samplePalette(palette, ph + 4.0, c3); colC.set(c3[0], c3[1], c3[2]);

    const slow = 1 - 0.75 * fail;
    travel += speed * (game ? 0.55 : 0.6) * RUSH * (1 + 0.9 * drop + 0.3 * build) * slow * dt;

    // ---- background
    const bu = bgMat.uniforms;
    bu.uTime.value += dt * (0.6 + 0.6 * energy + 0.8 * drop) * slow;
    bu.uEnergy.value = energy; bu.uPulse.value = Math.max(pulse * 0.6, downPulse);
    bu.uDrop.value = Math.min(1, drop + finish * 0.6); bu.uBass.value = lvBass;
    bu.uFail.value = fail; bu.uFlash.value = flashWhite;

    // ---- floor
    const fu = floorMat.uniforms;
    fu.uTravel.value = travel; fu.uPulse.value = pulse * 0.5 + downPulse * 0.5;
    fu.uBass.value = lvBass; fu.uEnergy.value = energy; fu.uDrop.value = drop; fu.uFail.value = fail;
    ringMat.uniforms.uFail.value = fail;
    ringMat.uniforms.uTime.value = hueT;

    // ---- frames
    let n = 0;
    const tLo = st - (CAM_DIST - 0.4) / speed, tHi = st + RING_FAR / speed;
    const k0 = beatIndexAt(tLo), k1 = beatIndexAt(tHi) + 1;
    const bright = (0.42 + 0.4 * energy + 0.35 * lvBass + 0.3 * drop) * (1 - 0.5 * fail) * (game ? 1 : 0.7);
    for (let k = k0; k <= k1 && n < MAX_RINGS - 4; k++) {
      const tb = beatTime(k);
      const down = isDownbeat(k);
      n = addRing(n, k, tb, st, speed, down ? 2 : 1, bright);
      const tm = (tb + beatTime(k + 1)) * 0.5;
      if (game && beatTime(k + 1) - tb > 0.24 && n < MAX_RINGS - 4) n = addRing(n, k + 0.5, tm, st, speed, 0, bright);
    }
    // shockwaves (start / drop / finish): fast bright frames racing out of the portal
    for (let si = 0; si < shocks.length; si++) {
      const s = shocks[si];
      if (s.t < 0) continue;
      s.t += dt;
      if (s.t > 1.0) { s.t = -1; continue; }
      const z = -RING_FAR + s.t * (RING_FAR + CAM_DIST) / 0.9;
      if (z > CAM_DIST - 0.3 || n >= MAX_RINGS) continue;
      P.set(0, ringCY, z); Q.setFromAxisAngle(Z, s.t * 1.2);
      const sc = 1 + 0.15 * s.t;
      n = writeRing(n, P, Q, sc, 1, 1, 1, 2.2 * (1 - s.t), 10, 0.8);
    }
    // mirror copies for the floor reflection
    for (let i = 0; i < n; i++) {
      rings.getMatrixAt(i, M);
      M.elements[1] = -M.elements[1]; M.elements[5] = -M.elements[5]; M.elements[9] = -M.elements[9]; M.elements[13] = -M.elements[13];
      rings.setMatrixAt(n + i, M);
      for (let c = 0; c < 4; c++) { ringCol.array[(n + i) * 4 + c] = ringCol.array[i * 4 + c]; ringPar.array[(n + i) * 4 + c] = ringPar.array[i * 4 + c]; }
      for (let c = 0; c < 3; c++) ringCol2.array[(n + i) * 3 + c] = ringCol2.array[i * 3 + c];
      ringPar.array[(n + i) * 4 + 1] = 1;
    }
    const total = n * 2;
    rings.count = total;
    rings.visible = total > 0;
    if (total > 0) {
      markAll(rings.instanceMatrix, total); markAll(ringCol, total); markAll(ringPar, total); markAll(ringCol2, total);
    }

    // ---- particles
    const pu = partMat.uniforms;
    pu.uTravel.value = travel * 1.4;
    pu.uTime.value = hueT;
    pu.uBright.value = (0.35 + 0.35 * energy + 0.5 * lvHigh + 0.6 * drop) * (1 - 0.6 * fail);
    pu.uSize.value = quality === 'low' ? 0.075 : 0.06;
    for (let i = 0; i < 6; i++) { samplePalette(palette, i, c3); palUniform[i].set(c3[0], c3[1], c3[2]); }

    // ---- lasers + brackets
    beams.begin();
    const laser = game ? Math.max(smooth(0.62, 0.95, energy) * 0.7, drop, finish) * (1 - fail) : 0;
    if (laser > 0.02) addLasers(st, laser);
    addStreaks((0.3 + 0.35 * energy + 0.5 * drop + 0.25 * build) * (1 - fail) * (game ? 1 : 0.6));
    addBrackets(pulse, downPulse);
    beams.commit();
  }

  function markAll(a, count) {
    a.clearUpdateRanges(); a.addUpdateRange(0, count * a.itemSize); a.needsUpdate = true;
  }
  function addRing(n, k, tb, st, speed, kind, bright) {
    const z = noteZ(tb - st, WORLD.SPAWN_DIST / speed);
    if (z < -RING_FAR || z > CAM_DIST - 0.4) return n;
    const far = smooth(-RING_FAR * 0.9, -8, z);
    const farDim = far * far * far * far;
    const near = 0.15 + 0.85 * smooth(2.5, -6, z);
    const gone = smooth(CAM_DIST - 0.4, CAM_DIST - 2.5, z);
    // While a frame is still small it crosses the zone where the next arrows are read: keep it faint.
    const read = 0.3 + 0.7 * smooth(0.8, 2.0, L.f * ringRX / (CAM_DIST - z) / L.laneSpacingPx);
    const onBeat = Math.exp(-z * z / 6);                        // flares as it crosses the hit plane
    samplePalette(palette, k * 0.5 + hueT * 0.12, c4);
    samplePalette(palette, k * 0.5 + hueT * 0.12 + 1.6, c5);
    const tw = sceneKind === 'game' ? 0.06 : 0.12;
    const rot = Math.sin(k * 0.9) * 0.09 + k * tw * 0.5 + hueT * 0.03;
    P.set(0, ringCY, z);
    Q.setFromAxisAngle(Z, rot * (kind === 2 ? 0.2 : 1));
    let inten, sharp, wc;
    if (kind === 2) { inten = bright * 1.3 * (1 + 0.8 * onBeat); sharp = 16; wc = 0.35; }
    else if (kind === 1) { inten = bright * 0.95 * (1 + 0.6 * onBeat); sharp = 22; wc = 0.2; }
    else { inten = bright * 0.4; sharp = 40; wc = 0.1; }
    inten = Math.min(inten * farDim * near * gone * read, 1.15) * (1 + flashWhite * 1.5);
    if (flashWhite > 0.05) { c4[0] += (1 - c4[0]) * flashWhite; c4[1] += (1 - c4[1]) * flashWhite; c4[2] += (1 - c4[2]) * flashWhite; }
    const scale = kind === 2 ? 1.0 + 0.03 * downPulse : 1.0;
    return writeRing(n, P, Q, scale, c4[0], c4[1], c4[2], inten, sharp, wc, c5, k * 1.7);
  }
  function writeRing(n, p, q, sc, r, g, b, inten, sharp, wc, col2, phase) {
    S.set(sc, sc, sc);
    M.compose(p, q, S);
    rings.setMatrixAt(n, M);
    const i = n * 4;
    ringCol.array[i] = r; ringCol.array[i + 1] = g; ringCol.array[i + 2] = b; ringCol.array[i + 3] = inten;
    ringPar.array[i] = sharp; ringPar.array[i + 1] = 0; ringPar.array[i + 2] = wc; ringPar.array[i + 3] = phase || 0;
    const j = n * 3;
    if (col2) { ringCol2.array[j] = col2[0]; ringCol2.array[j + 1] = col2[1]; ringCol2.array[j + 2] = col2[2]; }
    else { ringCol2.array[j] = r; ringCol2.array[j + 1] = g; ringCol2.array[j + 2] = b; }
    return n + 1;
  }

  function addLasers(t, amt) {
    const zFar = -72;
    // 1) thin star-burst from the portal, slowly turning, opening toward the viewer
    const NF = quality === 'low' ? 4 : 6;
    for (let i = 0; i < NF; i++) {
      samplePalette(palette, i * 1.3 + hueT * 0.4, c3);
      const flick = 0.8 + 0.2 * Math.sin(t * 23 + i * 7.1);
      const a = i / NF * Math.PI * 2 + t * 0.45 * (i % 2 ? 1 : -1);
      const x0 = Math.cos(a) * ringRX * 0.6, y0 = ringCY + Math.sin(a) * ringRY * 0.6;
      const x1 = Math.cos(a) * ringRX * 2.6, y1 = ringCY + Math.sin(a) * ringRY * 2.6;
      if (y1 < 0.2) continue;                                  // keep them off the floor
      beams.push(x0, y0, zFar, x1, y1, -8, c3[0], c3[1], c3[2], 1.1 * amt * flick, 0.035, 0.09, 0.9, 0.0);
    }
    // 2) tall sweeping side lasers rising from beside the track (Beat Saber style)
    const NS = quality === 'low' ? 4 : 8;
    for (let i = 0; i < NS; i++) {
      const side = i % 2 ? 1 : -1;
      const row = i >> 1;
      const z0 = -16 - row * 13;
      const x0 = side * (ringRX + 1.2 + row * 0.6);
      const th = side * (0.25 + 0.45 * Math.sin(t * (0.9 + row * 0.23) + row * 1.7));
      const len = 34;
      const x1 = x0 + Math.sin(th) * len, y1 = Math.cos(th) * len;
      samplePalette(palette, row * 1.1 + 3 + hueT * 0.3, c3);
      const flick = 0.75 + 0.25 * Math.sin(t * 17 + i * 3.3);
      beams.push(x0, 0.0, z0, x1, y1, z0 - 6, c3[0], c3[1], c3[2], 1.25 * amt * flick, 0.07, 0.12, 1.0, 0.0);
    }
  }

  /** Thin lines of light flying along the walls and the ceiling (never across the middle). */
  function addStreaks(amt) {
    if (amt < 0.02) return;
    const n = quality === 'low' ? STREAKS_LOW : STREAKS_HIGH;
    for (let i = 0; i < n; i++) {
      const a = -0.35 + (Math.PI + 0.7) * hash(i * 4.7 + 1);
      const rr = 1.0 + 0.75 * hash(i * 6.1 + 3);
      const x = Math.cos(a) * ringRX * rr, y = ringCY + Math.sin(a) * ringRY * rr;
      const u = (((travel * 1.5) / STREAK_LEN + hash(i * 8.3)) % 1 + 1) % 1;
      const z = CAM_DIST - STREAK_LEN * (1 - u);
      const len = 5 + 7 * hash(i * 2.9);
      samplePalette(palette, i * 0.61 + hueT * 0.15, c3);
      beams.push(x, Math.max(0.1, y), z - len, x, Math.max(0.1, y), z, c3[0], c3[1], c3[2],
        amt * smooth(0.12, 0.45, u), 0.012, 0.03, 0.0, 1.0);
    }
  }

  function addBrackets(pu, dp) {
    const x0 = L.laneX[0] - NOTE_SIZE / 2 - 0.12, x1 = L.laneX[L.laneX.length - 1] + NOTE_SIZE / 2 + 0.12;
    const y0 = L.rowY[0] - NOTE_SIZE / 2 - 0.12, y1 = L.rowY[L.rowY.length - 1] + NOTE_SIZE / 2 + 0.12;
    const arm = Math.min(0.34, (x1 - x0) * 0.12);
    const z = -0.3;
    const inten = (0.32 + 0.25 * pu + 0.25 * dp) * (1 - 0.6 * fail) * (sceneKind === 'game' ? 1 : 0.0);
    if (inten <= 0.01) return;
    const r = 0.75 + 0.25 * colA.x, g = 0.75 + 0.25 * colA.y, b = 0.8 + 0.2 * colA.z;
    const w = 0.022;
    const corners = 4;
    for (let c = 0; c < corners; c++) {
      const cx = c % 2 ? x1 : x0, cy = c < 2 ? y0 : y1;
      const sx = c % 2 ? -1 : 1, sy = c < 2 ? 1 : -1;
      beams.push(cx, cy, z, cx + sx * arm, cy, z, r, g, b, inten, w, w, 1, 0.15);
      beams.push(cx, cy, z, cx, cy + sy * arm, z, r, g, b, inten, w, w, 1, 0.15);
    }
  }

  function clear() {
    for (const s of shocks) s.t = -1;
    drop = 0; flashWhite = 0; finish = 0;
  }

  return {
    setLayout, setPixelInfo, setQuality, setTheme, setScene, loadMap, flash, update, clear,
    get debug() { return { energy, drop, pulse, rings: rings ? rings.count : 0 }; },
  };
}
