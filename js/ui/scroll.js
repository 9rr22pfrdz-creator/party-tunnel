// Party Tunnel UI — scrolling lists while the player's screen lies turned on the glass (the phone app in landscape,
// js/view.js). Browsers scroll along the glass, not along the player's screen, so there the finger is followed by hand:
// drag, momentum, a touch stops it. When nothing is turned this does nothing and the lists are scrolled by the system.

const SLOP_PX = 8;            // below this it is still a tap
const FRICTION = 0.998;       // speed left after 1 ms (the iPhone's own number)
const MIN_SPEED = 0.03;       // px/ms

/** @param {HTMLElement} root  @param {() => {turned: boolean, cos: number, sin: number}} lie  how the screen lies now */
export function installTurnedScroll(root, lie) {
  let box = null, id = -1, moved = false, gliding = false, eatClick = false;
  let start = [0, 0], last = 0, pos = 0, lay = 0;
  let trail = [];              // [time, position of the finger], the last tenth of a second

  const down = (e, l) => e.clientY * l.cos - e.clientX * l.sin;      // the player's vertical
  const side = (e, l) => e.clientX * l.cos + e.clientY * l.sin;
  const put = (y) => {
    const max = box.scrollHeight - box.clientHeight;
    pos = Math.max(0, Math.min(max, y));
    box.scrollTop = pos;
    return pos === y;
  };

  root.addEventListener('pointerdown', (e) => {
    const l = lie();
    if (id !== -1) return;
    eatClick = false;                                               // no click came after the last drag
    if (!l.turned) return;
    eatClick = gliding && box.contains(e.target);                   // the touch that stops the list chooses nothing
    if (eatClick) gliding = false;
    if (e.defaultPrevented || !(e.target instanceof Element)) return;   // sliders keep their finger
    const b = e.target.closest('[data-scroll]');
    if (!b || b.scrollHeight <= b.clientHeight + 1) return;
    gliding = false;
    box = b; id = e.pointerId; moved = false; pos = b.scrollTop;
    lay = l.sin; last = down(e, l); start = [side(e, l), last]; trail = [[e.timeStamp, last]];
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const l = lie(), y = down(e, l);
    if (l.sin !== lay) { id = -1; return; }                         // the phone is being turned: the list lets go
    if (!moved) {
      const dx = Math.abs(side(e, l) - start[0]), dy = Math.abs(y - start[1]);
      if (Math.max(dx, dy) < SLOP_PX) return;
      if (dx > dy) { id = -1; return; }
      moved = eatClick = true; last = y;
    }
    put(pos - (y - last));
    last = y;
    trail.push([e.timeStamp, y]);
    while (trail.length > 2 && e.timeStamp - trail[0][0] > 100) trail.shift();
  });
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = -1;
    if (!moved || e.type === 'pointercancel') return;
    const [t0, y0] = trail[0], [t1, y1] = trail[trail.length - 1];
    let v = t1 > t0 && e.timeStamp - t1 < 60 ? -(y1 - y0) / (t1 - t0) : 0;      // held still before lifting: no momentum
    let t = performance.now();
    gliding = Math.abs(v) > MIN_SPEED;
    const step = (now) => {
      if (!gliding) return;
      const dt = Math.min(50, Math.max(0, now - t)); t = now;
      const f = Math.pow(FRICTION, dt);
      gliding = put(pos + v * (1 - f) / -Math.log(FRICTION)) && Math.abs(v *= f) > MIN_SPEED && box.isConnected && lie().turned;
      if (gliding) requestAnimationFrame(step);
    };
    if (gliding) requestAnimationFrame(step);
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  root.addEventListener('click', (e) => {
    if (!eatClick) return;
    eatClick = false;
    e.stopPropagation(); e.preventDefault();
  }, true);
}
