// Party Tunnel — the bridge to the phone app (app/ios). In a browser there is no app: nothing here does anything.
//
// Before the page starts the app sets
//   window.PT_NATIVE = { platform: 'ios', haptics: bool, langs: ['it-IT', …], save: string | null }
// It sets window.PT_AWAY while it is not in front (a phone call, the Control Centre).
// The page never turns inside the app: when the player turns the phone, the app holds the page still on the glass, sets
//   window.PT_VIEW = { glass: [width, height], angle: 0 | 90 | 180 | 270, insets: [top, right, bottom, left] }
// (the page's size, where up is now, clockwise, and the borders to keep free as seen by the player) and dispatches the event 'ptview'. The game
// turns itself, in one movement and without building the picture again (js/view.js). Same thing for a future Android app.
// It listens to webkit.messageHandlers.pt for
//   { k: 'play', on }        a song is on: keep the screen awake and the vibration motor ready
//   { k: 'taps', e: [...] }  vibration now: [[seconds from now, intensity 0-1, sharpness 0-1], ...]
//   { k: 'save', v }         copy of the saved data: iOS may clear localStorage, never this
// What a tap feels like is decided here, so it can be tuned without touching the app.

export const NATIVE = globalThis.PT_NATIVE || null;

export const HAPTIC_LEVELS = { off: 0, light: 0.55, strong: 1 };
const DOUBLE_S = 0.012;         // two notes this close are one double (same as the charts)
const DOUBLE_JOIN_MS = 80;      // its second cut inside this time adds nothing: one strong tap, not a rattle
const CUT = {                   // [intensity, sharpness]: the better the cut, the crisper the tap
  perfect: [0.9, 0.75], great: [0.78, 0.6], good: [0.66, 0.45], ok: [0.55, 0.35],
};
const DOUBLE = [1, 0.85];
const BAD = [0.5, 0.05];                                                 // wrong way: dull
const FAIL = [[0, 0.8, 0.1], [0.09, 0.62, 0.08], [0.18, 0.46, 0.06], [0.28, 0.32, 0.04], [0.39, 0.2, 0.02]];
const PARTY = [[0, 0.7, 0.5], [0.12, 0.85, 0.65], [0.24, 1, 0.85]];      // full combo or new record

function toApp(msg) {
  try { globalThis.webkit.messageHandlers.pt.postMessage(msg); } catch (e) { /* no app */ }
}

/** A song is on (or not): screen awake, vibration motor ready. */
let songOn = false;
export function playing(on) {
  on = !!on;
  if (!NATIVE || on === songOn) return;          // a second "off" would stop the motor in the middle of a tap
  songOn = on;
  toApp({ k: 'play', on });
}

/** Second copy of the saves, for createStorage(). null in a browser. */
export const nativeBackup = NATIVE && {
  load: () => (typeof NATIVE.save === 'string' ? NATIVE.save : null),
  save: (raw) => toApp({ k: 'save', v: raw }),
};

/**
 * Vibration on the cuts. A missed note is silent: the player did nothing there.
 * @param {{ send?: function, now?: function, available?: boolean }} [o] for the tests
 */
export function createHaptics({ send = (e) => toApp({ k: 'taps', e }), now = () => performance.now(), available = !!(NATIVE && NATIVE.haptics) } = {}) {
  let gain = HAPTIC_LEVELS.strong;
  let doubles = new Set();      // ids of the notes that belong to a double
  let recent = [];              // ms of the last taps
  let lastT = -1e9, lastMs = -1e9;

  function play(events, busy = 1) {
    if (!available || !gain) return;
    send(events.map(([t, i, s]) => [t, Math.round(i * gain * busy * 1000) / 1000, s]));
  }

  return {
    available,
    setLevel(id) { gain = HAPTIC_LEVELS[id] ?? HAPTIC_LEVELS.strong; },
    /** New song: find the doubles. @param {Array<{id, t, hand}>} notes sorted by time */
    begin(notes) {
      doubles = new Set(); recent = []; lastT = -1e9; lastMs = -1e9;
      for (let i = 1; i < notes.length; i++) {
        for (let j = i - 1; j >= 0 && notes[i].t - notes[j].t <= DOUBLE_S; j--) {
          if (notes[i].hand !== notes[j].hand) { doubles.add(notes[i].id); doubles.add(notes[j].id); }
        }
      }
    },
    cut(note, quality) {
      const ms = now(), twin = doubles.has(note.id);
      if (twin && Math.abs(note.t - lastT) <= DOUBLE_S && ms - lastMs < DOUBLE_JOIN_MS) return;
      if (twin) lastT = note.t;
      lastMs = ms;
      recent = recent.filter((x) => ms - x < 1000);
      recent.push(ms);
      const busy = Math.max(0.75, 1 - 0.06 * Math.max(0, recent.length - 4));    // a fast run must not become a buzz
      const [i, s] = twin ? DOUBLE : CUT[quality] || CUT.ok;
      play([[0, i, s]], busy);
    },
    bad() { play([[0, BAD[0], BAD[1]]]); },
    fail() { play(FAIL); },
    party() { play(PARTY); },
    sample() { play([[0, CUT.perfect[0], CUT.perfect[1]]]); },
  };
}
