// Party Tunnel — which way is up, and the turn between portrait and landscape. Pure state, no DOM.
//
// Two rectangles:
//   the glass  sw × sh, what the page fills (CSS px)
//   the box    w × h, the same screen as the player sees it: upright, turned by `roll` degrees (clockwise) on the glass
// In a browser the page itself is turned by the browser: the glass changes shape and the roll stays 0. In the phone app the
// page never turns (js/native.js, PT_VIEW): the glass is always the same, so nothing has to be built again, and the box rolls.
//
// Everything in the game lives in box coordinates (interface, notes, thumbs, cuts). During a turn the box is already the new
// one; `k` goes 0 → 1 and says how much of the way from the old picture to the new one is done. Whoever draws starts, at
// k = 0, from exactly what was on the screen, measured from the middle of the box: the middle never moves.

export const TURN_S = 0.52;
const STIFF = 13;               // 1/s: starts at once, settles softly (critically damped spring)
const MAX_STEP_S = 1 / 30;      // a slow frame delays the turn instead of making it jump

const spring = (t) => 1 - (1 + STIFF * t) * Math.exp(-STIFF * t);
export const turnEase = (t) => (t <= 0 ? 0 : t >= TURN_S ? 1 : spring(t) / spring(TURN_S));

// From one landscape to the other (half a turn) iOS turns the edges of its window over the glass, always clockwise: they show, black.
// The picture goes round with them: same way, same time, same start and stop (the usual cubic-bezier .42, 0, .58, 1).
export const HALF_S = 0.6;
export const halfEase = (t) => {
  const x = Math.max(0, Math.min(1, t / HALF_S));
  let u = x;
  for (let i = 0; i < 6; i++) u -= (((0.52 * u - 0.78) * u + 1.26) * u - x) / ((1.56 * u - 1.56) * u + 1.26);
  return u * u * (3 - 2 * u);
};
const near = (a, b) => Math.abs(a - b) < 0.5;

export function createView() {
  let from = 0, to = 0, t = 0, started = false, first = true, half = false;
  let cos = 1, sin = 0;
  const v = {
    sw: 1, sh: 1, w: 1, h: 1,
    roll: 0,                    // degrees, now
    k: 1,                       // 0..1, part of the turn done
    moving: false,
    rev: 0,                     // changes whenever toBox() gives something else

    /**
     * The glass changed size, or the phone was turned. angle: 0, 90, 180 or 270, where the player's up is.
     * other: something else of the shape changed (the borders to keep free).
     * @returns {'same'|'size'|'turn'|'late'} 'turn' = portrait ↔ landscape (or upside down): worth a movement. 'size' = put it
     * there. 'late' = a correction of the shape under way (iOS says the final size late): the movement goes on, to there.
     */
    set({ w, h, angle = 0, other = false }, smooth = true) {
      const quarter = ((Math.round(angle / 90) % 4) + 4) % 4;
      const nw = quarter % 2 ? h : w, nh = quarter % 2 ? w : h;
      const goal = v.moving ? to : v.roll;
      const delta = 180 - ((goal - quarter * 90) % 360 + 540) % 360;      // the short way round; half a turn goes clockwise
      if (!first && !other && near(v.sw, w) && near(v.sh, h) && near(v.w, nw) && near(v.h, nh) && delta === 0) return 'same';
      const turned = !first && smooth && (delta !== 0 || (v.w > v.h) !== (nw > nh));
      const late = !turned && v.moving && smooth;
      const otherGlass = !first && !(near(v.sw, w) && near(v.sh, h));
      first = false;
      v.sw = w; v.sh = h; v.w = nw; v.h = nh; v.rev++;
      to = goal + delta;
      if (otherGlass && delta) aim(v.roll + delta);   // the app's window became another one (iPad): already upright, only slide
      if (turned) { half = delta === 180; from = v.roll; t = 0; started = false; v.k = 0; v.moving = true; } else if (!late) finish();
      return turned ? 'turn' : late ? 'late' : 'size';
    },

    /** One frame of the turn. The first one draws the old picture (k = 0). */
    step(dt) {
      if (!v.moving) return;
      if (started) t += Math.min(dt, MAX_STEP_S);
      started = true;
      if (t >= (half ? HALF_S : TURN_S)) { finish(); return; }
      v.k = (half ? halfEase : turnEase)(t);
      aim(from + (to - from) * v.k);
    },

    /** A point of the glass (clientX, clientY) in box coordinates. */
    toBox(x, y) {
      const dx = x - v.sw / 2, dy = y - v.sh / 2;
      return { x: dx * cos + dy * sin + v.w / 2, y: dy * cos - dx * sin + v.h / 2 };
    },
  };
  function aim(roll) {
    v.roll = roll; v.rev++;
    const q = roll / 90;
    if (Number.isInteger(q)) { cos = [1, 0, -1, 0][((q % 4) + 4) % 4]; sin = [0, 1, 0, -1][((q % 4) + 4) % 4]; }
    else { cos = Math.cos(roll * Math.PI / 180); sin = Math.sin(roll * Math.PI / 180); }
  }
  function finish() {
    v.moving = false; v.k = 1;
    to = ((to % 360) + 360) % 360;
    aim(to);
  }
  return v;
}
