// The time of the song, without jumps. What the sound card says goes ahead in steps (on the iPhone up to about 20 ms: more than one picture),
// and blocks placed on it come forward in jerks. Between two steps the time is carried on with the clock of the page, as the game does (js/audio.js).
const WINDOW = 1.5, DROP = 0.06, SNAP = 0.05, SLEW = 0.08, AHEAD = 0.12;
export function createClock() {
  let win = [], max = 0, base = null, last = -1, lat = null;
  return {
    /** raw: seconds the sound card says; real: seconds of the page now; at: seconds of the page this picture stands for. */
    now(raw, real, at = real) {
      if (raw !== last) {
        last = raw; const d = raw - real; if (win.length && d < max - DROP) { win = []; base = null; }
        win.push([real, d]); while (win.length > 1 && win[0][0] < real - WINDOW) win.shift(); max = -1e9; for (const w of win) if (w[1] > max) max = w[1];
        base = base === null || Math.abs(max - base) > SNAP ? max : base + (max - base) * SLEW;
      }
      return Math.min(at + (base ?? raw - real), raw + AHEAD);
    },
    /** How late the sound leaves the phone. */
    latency(ac) { const o = ac.outputLatency, b = ac.baseLatency, l = Math.min(0.5, o > 0 ? o : b > 0 ? b : 0); lat = lat === null || Math.abs(l - lat) > 0.1 ? l : lat + (l - lat) * 0.02; return lat; },
  };
}
