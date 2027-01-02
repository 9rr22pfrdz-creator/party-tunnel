// Party Tunnel — shared constants. Every module imports from here so that
// rendering, hit detection and map generation agree on the same numbers.
// Units: world = meters, screen = CSS pixels, time = seconds.

export const VERSION = '1.16.0';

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
// Notes travel along -Z toward the camera at constant speed and are at z = HIT_Z exactly at their map time:
// that is where a cut is perfect, and the beat falls there. The glass (the hit circles, the camera) is at z = 0:
// a note reaches it a little later. HIT_Z was 0 until 1.8.0, too close to the player. Measured on a recording of
// the client and chosen by them on 29 December 2026; the same place on the screen on every level.
export const WORLD = {
  HIT_Z: -1.54,
  SPAWN_DIST: 48,               // notes appear this far behind the hit plane (fog hides the pop-in)
  DESPAWN_Z: 3.2,               // removed once past the camera side of the plane
};

/** z position of a note `timeUntilHit` seconds before its hit time (negative = already passed). */
export function noteZ(timeUntilHit, leadTime) {
  return WORLD.HIT_Z - timeUntilHit * (WORLD.SPAWN_DIST / leadTime);
}

// ---- Difficulty -----------------------------------------------------------
// leadTime: seconds a note is on screen before its hit time (approach time). It is the middle of the level: every chart carries its
// own, slower for roomy, slow songs and faster for dense, quick ones (`lead_of` in tools/validate_maps.py, docs/MAPPING.md §4.4).
// windowEarly / windowLate: how long before / after the perfect time a cut counts.
// windowEarly must stay below the shortest gap between two cuts of the same thumb, so a
// swipe can never reach the next note before the current one is due.
// On the screen a cut counts from about 7 m to the glass on every level. For a harder level (none yet): windowEarly
// below the shortest gap and well above SCORING.TIMING_FULL_WITHIN (0.10 is the least that still feels fair),
// windowLate about 0.03 more; tests/run.mjs plays an invented one to see that everything still holds.
// colorShift: seconds before the hit at which the note starts to light up; it is fully lit at windowEarly (see cutCue).
export const DIFFICULTY = {
  easy: {
    id: 'easy', label: 'Facile',
    leadTime: 2.2,
    windowEarly: 0.205,
    windowLate: 0.265,
    energyPenaltyScale: 0.6,
    colorShift: 0.62,
  },
  normal: {
    id: 'normal', label: 'Medio',
    leadTime: 1.95,
    windowEarly: 0.195,
    windowLate: 0.24,
    energyPenaltyScale: 0.75,
    colorShift: 0.62,
  },
  hard: {
    id: 'hard', label: 'Difficile',
    leadTime: 1.7,
    windowEarly: 0.175,
    windowLate: 0.22,
    energyPenaltyScale: 1.0,
    colorShift: 0.62,
  },
  expert: {
    id: 'expert', label: 'Esperto',
    leadTime: 1.4,
    windowEarly: 0.148,
    windowLate: 0.185,
    energyPenaltyScale: 1.0,    // not harsher than hard: errors already come faster here
    colorShift: 0.43,           // shorter cue, or too many notes would be changing color at once
  },
  expertplus: {                 // asked by the client on 25 December 2026: "for the super pros"
    id: 'expertplus', label: 'Esperto+',
    leadTime: 1.15,
    windowEarly: 0.12,
    windowLate: 0.152,
    energyPenaltyScale: 1.0,
    colorShift: 0.345,
  },
  insane: {                     // asked by the client on 1 January 2027: above all, "very many notes and very fast". Only songs that can feed it have it
    id: 'insane', label: 'Insane',
    leadTime: 0.95,
    windowEarly: 0.10,
    windowLate: 0.126,
    energyPenaltyScale: 1.0,
    colorShift: 0.29,
  },
};
export const DIFFICULTY_ORDER = ['easy', 'normal', 'hard', 'expert', 'expertplus', 'insane'];

// ---- Hit detection (all generous on purpose) -------------------------------
export const HIT = {
  // Hit circle radius = max(MIN_RADIUS_PX, RADIUS_FACTOR * min(laneSpacingPx, rowSpacingPx)).
  // The renderer computes it (projector.radius); these are the factors it must use.
  RADIUS_FACTOR: 0.828,         // 0.72 until 1.2.5: +15 %, chosen by the client. Beyond 0.87 a swipe one lane off counts too often
  MIN_RADIUS_PX: 53,
  DIR_TOLERANCE_DEG: 67.5,      // angle error accepted as a correct cut
  BAD_CUT_MIN_DEG: 112.5,       // clearly wrong direction → bad cut (only through the core)
  BAD_CUT_EARLY: 0.85,          // of windowEarly: before that a wrong swipe does nothing (it is the tail of the cut before), only a right one counts
  BAD_CUT_CORE: 0.52,           // fraction of radius considered the note's core (same px as before the +15 %)
  MIN_SWIPE_SPEED: 220,         // px/s — a still or crawling thumb never cuts
  DIR_SMOOTH_MS: 45,            // swipe direction = displacement over the last N ms
  TOUCH_DELAY_S: 0.06,          // a touch reaches the game this much after it happened, at most: a note is not lost before then
};

// ---- Scoring ------------------------------------------------------------
export const SCORING = {
  MAX_CUT: 100,
  TIMING_MAX: 60, TIMING_FULL_WITHIN: 0.06, TIMING_MIN: 24,   // linear from full → min at window edge
  WORD_FROM: 0.75,              // of the way to the edge of the window: from there the cut says EARLY or LATE instead of its points (which count all the same)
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

// ---- Marathon: all the songs in a row (js/game/marathon.js) ----------------------
// Asked by the client on 29 December 2026: harder to survive than a song, a mistake allowed now and then, and every one
// takes the multiplier back to x1. The bar has four notches: a mistake empties one, about seventy cuts fill it again.
export const MARATHON = {
  RULES: {
    energy: { START: 1, MAX: 1, HIT: 0.003, HIT_PERFECT: 0.004, MISS: 0.25, BAD_CUT: 0.25 },
    scale: 1,                   // the same on every difficulty
    levels: [1, 2, 4, 8, 12, 16],
    steps: [2, 4, 8, 50, 100],  // x16 after 164 cuts in a row: here long streaks make the difference
    broken: 9,                  // all of them
  },
  REST_S: 1.75,                    // at least this long from the moment a song comes in to its first note
  OUT_S: 0.35,                  // and from the last note to the moment it leaves
  AHEAD_S: 1,                   // the change is prepared this much ahead
};

// ---- Timing of a play-through ---------------------------------------------
export const PLAY = {
  LEAD_IN: 2.2,                 // seconds of silence before the music starts (notes already flying)
  END_PAD: 1.6,                 // after the last note is judged / music ends, before results
};

// ---- Colors ----------------------------------------------------------------
export const COLORS = {
  BG: '#05010d',
  // Notes: BASE is the full colour of a block, HOT its rim from the moment a cut counts (js/render/notes.js).
  // Left is warm, right is cool, all the way, also for red-green colour-blind eyes. No background uses the
  // yellow and the sea green of the rims (js/render/worlds.js), and the white arrow is read on both colours.
  NOTE_L_BASE: '#ff8a00',       // orange (left thumb)
  NOTE_L_HOT:  '#ffe42e',
  NOTE_R_BASE: '#00b0dc',       // azure (right thumb)
  NOTE_R_HOT:  '#3dffcf',
  ARROW: '#ffffff',
  TRAIL_L: '#ff8a00',
  TRAIL_R: '#00b0dc',
  MISS: '#ff3355',
  QUALITY: { perfect: '#ffffff', great: '#ffe14d', good: '#7dffb0', ok: '#9aa3ff' },
  WORD: { EARLY: '#c7b0ff', LATE: '#ff7d92' },    // in place of the points, at the edges of the window (SCORING.WORD_FROM)
};

// The light of a block is a timing cue, and it tells the truth: it is full exactly when a cut starts to count.
export const COLOR_SHIFT = 0.65;    // s before the hit, where a difficulty does not say it
/** How much a block is lit: 0 until `start` seconds before the hit, 1 from `early` (windowEarly) on. The renderer shapes what is in between. */
export function cutCue(timeUntilHit, start = COLOR_SHIFT, early = 0.2) {
  const k = (start - timeUntilHit) / Math.max(1e-3, start - early);
  return k < 0 ? 0 : k > 1 ? 1 : k;
}

// ---- Misc -------------------------------------------------------------------
export const STORAGE_KEY = 'partytunnel.v1';
export const DEFAULT_SETTINGS = {
  audioOffsetMs: 0,             // + = notes later (use with Bluetooth headphones)
  quality: 'auto',              // 'auto' | 'high' | 'low'
  noFail: false,
  block: 'full',                // 'full' | 'outline': how the blocks are drawn
  volume: 1,
  hitSound: 'light',            // 'off' | 'light' | 'strong': the blow of a block that is cut
  haptics: 'strong',            // 'off' | 'light' | 'strong': only in the phone app (js/native.js)
  lang: null,                   // 'it', 'pt-BR'…; null = the language of the phone
};
