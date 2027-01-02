// Party Tunnel — camera + hit-grid layout (pure math, no DOM, no WebGL).
//
// The camera sits CAM_DIST meters in front of the hit plane (z = 0) at "head
// height" and looks straight down the -Z corridor. Instead of pitching the
// camera down (which would keystone the grid) we use an off-axis projection
// ("lens shift"): the vanishing point of the corridor is placed where we want
// it on screen, above the grid, so the floor is visible and the notes fan out
// from the far end — while the hit grid stays
// an undistorted rectangle that we can size precisely per aspect ratio.
//
// Screen mapping of a world point (X, Y, z):  d = CAM_DIST - drawZ(z)
//   x = cx + f * X / d          y = cy - f * (Y - eyeY) / d       (CSS px)

import { LANES, ROWS, WORLD, HIT } from '../config.js';

export const CAM_DIST = 9.5;      // camera → hit plane (m): sets how strong the perspective rush is
export const NOTE_SIZE = 0.5;     // note cube edge (m) — constant; the grid spacing adapts instead
export const GRID_FLOOR_GAP = 0.5; // floor (y = 0) → bottom edge of the lowest row (m)
export const PAST_COMPRESS = 1.1; // m: notes past the hit plane ease out toward this drawn z
export const NEAR = 0.05;
export const FAR = 220;

// Phone upright: how far above the grid the corridor ends (share of the height). High, so that the cubes that follow stand
// above the first ones and not behind them. 0.13 until 1.17, 0.25 in 1.18.0 («si vede molto meglio, però è un po' troppo»): now halfway.
const RISE = 0.19;

// Far notes get a non-physical size boost so the arrow is readable early; a small one, or they cover each other.
const BOOST = 0.35;               // extra scale at full distance
const BOOST_U0 = 0.035, BOOST_U1 = 0.6; // ramp (fraction of SPAWN_DIST)

/** Drawn z for a physical note z: identity in front of the plane, eased once past it. */
export function drawZ(z) {
  return z <= 0 ? z : PAST_COMPRESS * (1 - Math.exp(-z / PAST_COMPRESS));
}

/** Size multiplier for a note at physical z (1 at and past the hit plane). */
export function sizeBoost(z) {
  if (z >= 0) return 1;
  let u = (-z / WORLD.SPAWN_DIST - BOOST_U0) / (BOOST_U1 - BOOST_U0);
  if (u <= 0) return 1;
  if (u > 1) u = 1;
  return 1 + BOOST * u * u * (3 - 2 * u);
}

/**
 * Compute the layout for a viewport.
 * @param {number} w css px
 * @param {number} h css px
 * @param {{top:number,bottom:number}} insets px occupied by the HUD
 */
export function computeLayout(w, h, insets) { return buildLayout(fitGrid(w, h, insets)); }

/** The few numbers a layout is made of: cell sizes, middle of the grid (gc) and vanishing point (cy), px. */
export function fitGrid(w, h, insets) {
  w = Math.max(64, w || 0); h = Math.max(64, h || 0);
  const insTop = Math.max(0, (insets && insets.top) || 0);
  const insBot = Math.max(0, (insets && insets.bottom) || 0);
  const portrait = w / h < 1.0;
  const topSafe = insTop + 6, botSafe = h - insBot - 6;
  const availH = Math.max(80, botSafe - topSafe);

  let ls, rs, b, Wpx, Hpx, gc, cy;
  if (!portrait) {
    Hpx = Math.min(0.61 * h, availH * 0.96);
    Wpx = 0.53 * w;
    rs = Hpx / 2.8; b = 0.8 * rs; ls = (Wpx - b) / 3;
    if (ls < rs) { ls = Wpx / 3.8; b = 0.8 * ls; rs = (Hpx - b) / 2; }
    if (ls > 1.7 * rs) ls = 1.7 * rs;          // ultra-wide screens: keep cells sane
    Hpx = 2 * rs + b;
    gc = clamp(0.548 * h, topSafe + Hpx / 2, botSafe - Hpx / 2);
    // Vanishing point just above the grid (and below the HUD): seen a little from above, the note that comes
    // later stands higher on the screen, as in portrait. Tied to the grid, so tablets keep their ceiling.
    cy = Math.max(insTop + 8, gc - 0.6 * Hpx);
  } else {
    Wpx = 0.9 * w;
    ls = Wpx / 3.8; rs = ls * 0.96; b = 0.8 * Math.min(ls, rs);
    Hpx = 2 * rs + b;
    if (Hpx > availH * 0.9) { const k = availH * 0.9 / Hpx; ls *= k; rs *= k; b *= k; Hpx *= k; }
    gc = clamp(0.665 * h, Math.max(topSafe, h * 0.5) + Hpx / 2, botSafe - Hpx / 2);
    cy = Math.max(topSafe + 0.05 * h, gc - Hpx / 2 - RISE * h); // corridor above the grid
  }
  return { w, h, portrait, ls, rs, b, gc, cy, unit: Math.min(w, h), tall: h, insets: { top: insTop, bottom: insBot } };
}

/** On the way from one screen shape to another (k 0 → 1): in the box of the new one, what was measured from the old middle. */
export function mixGrid(from, to, k) {
  if (k >= 1) return to;
  const mix = (a, b) => a + (b - a) * k;
  return {
    ...to,
    ls: mix(from.ls, to.ls), rs: mix(from.rs, to.rs), b: mix(from.b, to.b),
    gc: to.h / 2 + mix(from.gc - from.h / 2, to.gc - to.h / 2),
    cy: to.h / 2 + mix(from.cy - from.h / 2, to.cy - to.h / 2),
    unit: mix(from.unit, to.unit), tall: mix(from.tall, to.tall),
  };
}

/** The `from` that makes mixGrid(from, to, k) equal to `now`. */
export function unmixGrid(now, to, k) {
  const f = (a, b) => (a - k * b) / (1 - k);
  return {
    ...to,
    ls: f(now.ls, to.ls), rs: f(now.rs, to.rs), b: f(now.b, to.b),
    gc: to.h / 2 + f(now.gc - now.h / 2, to.gc - to.h / 2), cy: to.h / 2 + f(now.cy - now.h / 2, to.cy - to.h / 2),
    unit: f(now.unit, to.unit), tall: f(now.tall, to.tall),
  };
}

export function buildLayout(g) {
  const { w, h, portrait, ls, rs, b, gc, cy } = g;
  const Wpx = 3 * ls + b, Hpx = 2 * rs + b;
  const cx = w / 2;
  const f = b * CAM_DIST / NOTE_SIZE;          // focal length (px) so a note box at z = 0 is b px
  const lsW = ls * NOTE_SIZE / b, rsW = rs * NOTE_SIZE / b;   // world spacing (m)
  const laneX = new Array(LANES), rowY = new Array(ROWS);
  for (let i = 0; i < LANES; i++) laneX[i] = (i - (LANES - 1) / 2) * lsW;
  const row0 = GRID_FLOOR_GAP + NOTE_SIZE / 2;
  for (let j = 0; j < ROWS; j++) rowY[j] = row0 + j * rsW;
  const Yc = row0 + (ROWS - 1) / 2 * rsW;
  const eyeY = Yc + (gc - cy) * CAM_DIST / f;  // makes the grid center land on gc
  const radius = Math.max(HIT.MIN_RADIUS_PX, HIT.RADIUS_FACTOR * Math.min(ls, rs));
  return {
    w, h, portrait, f, cx, cy, eyeY, laneX, rowY,
    laneSpacing: lsW, rowSpacing: rsW,
    laneSpacingPx: ls, rowSpacingPx: rs, boxPx: b, radius,
    grid: { x0: cx - Wpx / 2, x1: cx + Wpx / 2, y0: gc - Hpx / 2, y1: gc + Hpx / 2 },
    gridW: (LANES - 1) * lsW + NOTE_SIZE, gridH: (ROWS - 1) * rsW + NOTE_SIZE, gridCY: Yc,
    unit: g.unit, tall: g.tall, insets: g.insets,
  };
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

/** Screen position of a world point (drawn coordinates). */
export function projectWorld(L, X, Y, zDrawn, out) {
  const d = CAM_DIST - zDrawn;
  out.x = L.cx + L.f * X / d;
  out.y = L.cy - L.f * (Y - L.eyeY) / d;
  return out;
}

/** Projector entry: note slot (lane,row) at physical z → {x, y, scale}. */
export function projectNote(L, lane, row, z, out) {
  const d = CAM_DIST - drawZ(z);
  out.x = L.cx + L.f * L.laneX[lane] / d;
  out.y = L.cy - L.f * (L.rowY[row] - L.eyeY) / d;
  out.scale = (CAM_DIST / d) * sizeBoost(z);
  return out;
}

/** Build the public projector (SPEC) for a layout. Returns fresh objects (callers may keep them). */
export function makeProjector(L) {
  const valid = (lane, row) => lane >= 0 && lane < LANES && row >= 0 && row < ROWS;
  return {
    slot(lane, row) {
      if (!valid(lane, row)) return { x: NaN, y: NaN };
      const p = projectNote(L, lane, row, 0, { x: 0, y: 0, scale: 1 });
      return { x: p.x, y: p.y };
    },
    project(lane, row, z) {
      if (!valid(lane, row) || !Number.isFinite(z)) return { x: NaN, y: NaN, scale: 0 };
      return projectNote(L, lane, row, z, { x: 0, y: 0, scale: 1 });
    },
    radius: L.radius,
    laneSpacingPx: L.laneSpacingPx,
    rowSpacingPx: L.rowSpacingPx,
    // extras (not in SPEC, harmless): grid rect in px and the vanishing point
    grid: { ...L.grid },
    vanish: { x: L.cx, y: L.cy },
  };
}

/** The layout's box on the glass: the glass in px, the turn as cos/sin of the clockwise roll (js/view.js). */
export function makeScreen(sw, sh, rollDeg = 0) {
  const q = rollDeg / 90, r = rollDeg * Math.PI / 180, i = ((q % 4) + 4) % 4;
  const exact = Number.isInteger(q);
  return { sw, sh, roll: r, cos: exact ? [1, 0, -1, 0][i] : Math.cos(r), sin: exact ? [0, 1, 0, -1][i] : Math.sin(r) };
}

/** Configure a THREE.PerspectiveCamera for the layout (off-axis frustum), its box turned and centred on the glass. */
export function applyCamera(camera, L, screen = makeScreen(L.w, L.h)) {
  camera.position.set(0, L.eyeY, CAM_DIST);
  camera.rotation.set(0, 0, 0);
  camera.near = NEAR; camera.far = FAR;
  camera.updateMatrixWorld(true);
  const n = NEAR;
  const left = -L.cx * n / L.f, right = (L.w - L.cx) * n / L.f;
  const top = L.cy * n / L.f, bottom = (L.cy - L.h) * n / L.f;
  camera.projectionMatrix.makePerspective(left, right, top, bottom, n, FAR);
  const { sw, sh, cos, sin } = screen, e = camera.projectionMatrix.elements;
  const xx = L.w * cos / sw, xy = L.h * sin / sw, yx = -L.w * sin / sh, yy = L.h * cos / sh;
  for (let c = 0; c < 16; c += 4) {
    const x = e[c], y = e[c + 1];
    e[c] = xx * x + xy * y; e[c + 1] = yx * x + yy * y;
  }
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  // Never let anything recompute it from fov/aspect.
  camera.updateProjectionMatrix = function () {};
}
