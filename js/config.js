// Party Tunnel — shared constants. Every module imports from here so that
// rendering, hit detection and map generation agree on the same numbers.
// Units: world = meters, screen = CSS pixels, time = seconds.

export const VERSION = '1.0.0';

// ---- Grid ---------------------------------------------------------------
export const LANES = 4;          // lane 0 = leftmost … lane 3 = rightmost
export const ROWS = 3;           // row 0 = bottom … row 2 = top

// Cut directions, as unit vectors in SCREEN space (x right, y DOWN).
// The arrow drawn on a note points the way the thumb must travel.
const D = Math.SQRT1_2;
export const DIRS = {
  U:  { x: 0,  y: -1 },
  D:  { x: 0,  y: 1 },
  L:  { x: -1, y: 0 },
  R:  { x: 1,  y: 0 },
  UL: { x: -D, y: -D },
  UR: { x: D,  y: -D },
  DL: { x: -D, y: D },
  DR: { x: D,  y: D },
  ANY: null,                     // "dot" note: any swipe direction is fine
};
export const DIR_KEYS = ['U', 'D', 'L', 'R', 'UL', 'UR', 'DL', 'DR', 'ANY'];

// ---- World / motion -------------------------------------------------------
// Notes travel along -Z toward the camera at constant speed and reach the
// hit plane (z = HIT_Z) exactly at their map time.
export const WORLD = {
  HIT_Z: 0,
  SPAWN_DIST: 48,               // notes appear this far behind the hit plane (fog hides the pop-in)
  DESPAWN_Z: 3.2,               // removed once past the camera side of the plane
};

/** z position of a note `timeUntilHit` seconds before its hit time (negative = already passed). */
export function noteZ(timeUntilHit, leadTime) {
  return WORLD.HIT_Z - timeUntilHit * (WORLD.SPAWN_DIST / leadTime);
}

// ---- Difficulty -----------------------------------------------------------
// leadTime: seconds a note is on screen before its hit time (approach time).
// windowEarly / windowLate: how long before / after the perfect time a cut counts.
export const DIFFICULTY = {
  easy: {
    id: 'easy', label: 'Facile',
    leadTime: 2.0,
    windowEarly: 0.24,
    windowLate: 0.20,
    energyPenaltyScale: 0.6,
  },
  hard: {
    id: 'hard', label: 'Difficile',
    leadTime: 1.55,
    windowEarly: 0.20,
    windowLate: 0.17,
    energyPenaltyScale: 1.0,
  },
};

// ---- Hit detection (all generous on purpose) -------------------------------
export const HIT = {
  // Hit circle radius = max(MIN_RADIUS_PX, RADIUS_FACTOR * min(laneSpacingPx, rowSpacingPx)).
  // The renderer computes it (projector.radius); these are the factors it must use.
  RADIUS_FACTOR: 0.72,
  MIN_RADIUS_PX: 46,
  DIR_TOLERANCE_DEG: 67.5,      // angle error accepted as a correct cut
  BAD_CUT_MIN_DEG: 112.5,       // clearly wrong direction → bad cut (only through the core)
  BAD_CUT_CORE: 0.6,            // fraction of radius considered the note's core
  MIN_SWIPE_SPEED: 220,         // px/s — a still or crawling thumb never cuts
  DIR_SMOOTH_MS: 45,            // swipe direction = displacement over the last N ms
};

// ---- Scoring ------------------------------------------------------------
export const SCORING = {
  MAX_CUT: 100,
  TIMING_MAX: 60, TIMING_FULL_WITHIN: 0.06, TIMING_MIN: 24,   // linear from full → min at window edge
  ANGLE_MAX: 25,  ANGLE_FULL_WITHIN_DEG: 25, ANGLE_MIN: 8,    // linear to DIR_TOLERANCE_DEG; ANY notes always max
  CENTER_MAX: 15, CENTER_FULL_WITHIN: 0.35, CENTER_MIN: 4,    // distance of the swipe line from center / radius
  QUALITY: [ // first match wins
    { min: 90, id: 'perfect' },
    { min: 75, id: 'great' },
    { min: 55, id: 'good' },
    { min: 0,  id: 'ok' },
  ],
  // Multiplier: x1 → x2 → x4 → x8. Progress needed for each step up.
  MULT_LEVELS: [1, 2, 4, 8],
  MULT_STEP: [2, 4, 8],
  PROGRESS_GOOD_CUT: 1.0,       // cut score >= GOOD_CUT_SCORE
  PROGRESS_WEAK_CUT: 0.5,       // sloppier cut: streak still grows, but slower
  GOOD_CUT_SCORE: 70,
  // Ranks by final accuracy (% of max cut score over all notes)
  RANKS: [
    { min: 93, id: 'SS' },
    { min: 86, id: 'S' },
    { min: 76, id: 'A' },
    { min: 64, id: 'B' },
    { min: 50, id: 'C' },
    { min: 0,  id: 'D' },
  ],
};

// ---- Energy (life bar) ------------------------------------------------------
export const ENERGY = {
  START: 0.5,
  MAX: 1.0,
  HIT: 0.015,
  HIT_PERFECT: 0.02,
  MISS: 0.10,                   // multiplied by difficulty.energyPenaltyScale
  BAD_CUT: 0.12,
};

// ---- Timing of a play-through ---------------------------------------------
export const PLAY = {
  LEAD_IN: 2.2,                 // seconds of silence before the music starts (notes already flying)
  END_PAD: 1.6,                 // after the last note is judged / music ends, before results
};

// ---- Colors (psychedelic, on a very dark arena) ---------------------------
export const COLORS = {
  BG: '#05010d',
  // Notes: saturated base color far away → "hot" color at the cut moment.
  NOTE_L_BASE: '#ff1fb4',       // hot magenta  (left thumb)
  NOTE_L_HOT:  '#ffd21f',       // molten gold
  NOTE_R_BASE: '#12c8ff',       // electric cyan (right thumb)
  NOTE_R_HOT:  '#9dff1f',       // acid lime
  ARROW: '#ffffff',
  TRAIL_L: '#ff4fd8',
  TRAIL_R: '#3df2ff',
  MISS: '#ff3355',
  // Environment accents, cycled by the tunnel
  ACCENTS: ['#7b2cff', '#ff2ec4', '#00e5ff', '#b6ff00', '#ff7a00', '#ffe600'],
  QUALITY: { perfect: '#ffffff', great: '#ffe14d', good: '#7dffb0', ok: '#9aa3ff' },
};

// The color change is a timing cue: it starts LATE and accelerates.
// mix = 0 until COLOR_SHIFT.START seconds before the hit, then
// mix = ((START - timeUntilHit) / START) ^ EXPONENT, reaching 1 at the hit time.
export const COLOR_SHIFT = {
  START: 0.65,
  EXPONENT: 2.6,
};
export function colorShiftMix(timeUntilHit) {
  if (timeUntilHit >= COLOR_SHIFT.START) return 0;
  if (timeUntilHit <= 0) return 1;
  return Math.pow((COLOR_SHIFT.START - timeUntilHit) / COLOR_SHIFT.START, COLOR_SHIFT.EXPONENT);
}

// ---- Misc -------------------------------------------------------------------
export const STORAGE_KEY = 'partytunnel.v1';
export const DEFAULT_SETTINGS = {
  audioOffsetMs: 0,             // + = notes later (use with Bluetooth headphones)
  quality: 'auto',              // 'auto' | 'high' | 'low'
  noFail: false,
  volume: 1,
};
