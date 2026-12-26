// Party Tunnel UI — scrolling while the player's screen lies turned on the glass (the phone app in landscape, js/view.js).
// Browsers scroll along the glass, not along the player's screen, so there the finger is followed by hand: drag, momentum,
// a touch stops it. When nothing is turned this does nothing and the lists are scrolled by the system.
//
// data-scroll="y" a list that goes up and down · data-scroll="x" a row that goes left and right (it may stand inside a list)

const SLOP_PX = 8;            // below this it is still a tap
const FRICTION = 0.998;       // speed left after 1 ms (the iPhone's own number)
const MIN_SPEED = 0.03;       // px/ms

const room = (b, axis) => (axis === 'x' ? b.scrollWidth - b.clientWidth : b.scrollHeight - b.clientHeight);
/** The nearest box around el that has something to scroll; axis 'x' | 'y' | undefined = either. */
export function scrollerOf(el, axis) {
  for (let b = el instanceof Element ? el.closest('[data-scroll]') : null; b; b = b.parentElement && b.parentElement.closest('[data-scroll]')) {
    const a = b.dataset.scroll || 'y';
    if ((!axis || a === axis) && room(b, a) > 1) return b;
  }
  return null;
}

/** @param {HTMLElement} root  @param {() => {turned: boolean, cos: number, sin: number}} lie  how the screen lies now */
export function installTurnedScroll(root, lie) {
  let box = null, axis = 'y', id = -1, target = null, moved = false, gliding = false, eatClick = false;
  let start = [0, 0], last = 0, pos = 0, lay = 0;
  let trail = [];              // [time, position of the finger], the last tenth of a second

  // the finger along the player's axes
  const at = (e, l) => ({ x: e.clientX * l.cos + e.clientY * l.sin, y: e.clientY * l.cos - e.clientX * l.sin });
  const put = (v) => {
    pos = Math.max(0, Math.min(room(box, axis), v));
    if (axis === 'x') box.scrollLeft = pos; else box.scrollTop = pos;
    return pos === v;
  };

  root.addEventListener('pointerdown', (e) => {
    const l = lie();
    if (id !== -1) return;
    eatClick = false;                                               // no click came after the last drag
    if (!l.turned) return;
    eatClick = gliding && box.contains(e.target);                   // the touch that stops the list chooses nothing
    if (eatClick) gliding = false;
    if (e.defaultPrevented || !scrollerOf(e.target)) return;        // sliders keep their finger
    id = e.pointerId; target = e.target; moved = false;
    const p = at(e, l);
    lay = l.sin; start = [p.x, p.y];
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const l = lie(), p = at(e, l);
    if (l.sin !== lay) { id = -1; return; }                         // the phone is being turned: the list lets go
    if (!moved) {
      const dx = Math.abs(p.x - start[0]), dy = Math.abs(p.y - start[1]);
      if (Math.max(dx, dy) < SLOP_PX) return;
      axis = dx > dy ? 'x' : 'y';
      const b = scrollerOf(target, axis);
      if (!b) { id = -1; return; }
      gliding = false;
      box = b; pos = axis === 'x' ? b.scrollLeft : b.scrollTop;
      moved = eatClick = true; last = p[axis]; trail = [[e.timeStamp, last]];
      return;
    }
    const v = p[axis];
    put(pos - (v - last));
    last = v;
    trail.push([e.timeStamp, v]);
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
