// Party Tunnel UI — from portrait to landscape without a jump: every piece of the interface slides from where it was to
// where it is going, while the whole screen turns (js/view.js).
//
// It works on any screen by itself. When the shape changes, the new layout is put in place at once; then every piece that
// shows is drawn, with a transform, where it was before, and brought home in half a second. The pieces are found by looking:
//   box    something with a background, a border or a shadow: position, width and height change
//   text   words: they move and grow, never squash, even inside a box that is changing shape
//   one    a picture made of parts (svg, logo, digits): moves and grows as a whole
//   full   what covers the whole screen: it goes on covering it while the screen turns
// Containers that paint nothing are only looked into. Something that shows in one of the two shapes only fades in; to fade out too
// it must be hidden with opacity (and position: absolute), not with display.
// An element can say it with data-glide: "one" = move it as a whole · "skip" = it just follows what holds it ·
// "fade" = away and back in the new place (strips that belong to an edge of the screen).
// Words that stand directly in a painted box squash with it: give them an element of their own (span, b…).
// What an interface needs for this: no size or condition taken from the window (see #ui in css/base.css).

const SAME_PX = 1.5, SAME_SCALE = 0.04;     // closer than this to what the holder does already: it just follows
const CLEAR = /^(transparent|rgba\(\d+, \d+, \d+, 0\))$/;

const lerp = (a, b, k) => a + (b - a) * k;
const clamp01 = (v) => (v > 0 ? (v < 1 ? v : 1) : 0);
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };

function paints(cs) {
  return !CLEAR.test(cs.backgroundColor) || cs.backgroundImage !== 'none' || cs.boxShadow !== 'none'
    || ['Top', 'Right', 'Bottom', 'Left'].some((s) => parseFloat(cs[`border${s}Width`]) > 0 && !CLEAR.test(cs[`border${s}Color`]));
}
const ownText = (el) => { for (const n of el.childNodes) if (n.nodeType === 3 && n.data.trim()) return true; return false; };
const isPicture = (el) => el instanceof SVGElement || el instanceof HTMLImageElement || el instanceof HTMLCanvasElement;

export function createGlide(root) {
  let nodes = null;           // pieces on the move, holders before what they hold
  let scrolls = [];           // [scroller, scrollTop, scrollLeft]
  let loose = [];             // lists that do not cut what they hold for now

  // ---- looking: where is everything (px from the middle of the screen, as laid out: root is not turned here)
  /** @returns {{ list: object[], scrollers: Element[] }} */
  function look() {
    const o = root.getBoundingClientRect(), mx = o.left + o.width / 2, my = o.top + o.height / 2;
    const list = [], scrollers = [];
    const boxOf = (r) => ({ cx: r.left + r.width / 2 - mx, cy: r.top + r.height / 2 - my, w: r.width, h: r.height });
    const covers = (b) => b.w >= o.width - 1 && b.h >= o.height - 1 && Math.abs(b.cx) < 1 && Math.abs(b.cy) < 1;
    const range = document.createRange();

    (function into(parent, holder, clip) {
      for (const el of parent.children) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility !== 'visible') continue;
        const say = el.dataset ? el.dataset.glide : undefined;
        if (say === 'skip') continue;
        const rect = el.getBoundingClientRect(), box = boxOf(rect);
        // a screen often paints its shade with ::before (looked at only here: it costs)
        const painted = paints(cs) || (covers(box) && ['::before', '::after'].some((p) => { const c = getComputedStyle(el, p); return c.content !== 'none' && paints(c); }));
        let kind = say || (painted ? 'box' : isPicture(el) ? 'one' : ownText(el) ? 'text' : '');
        if (kind === 'box' && covers(box)) kind = 'full';
        let me = holder;
        if (kind && (rect.width > 0 && rect.height > 0)) {
          let at = box;
          if (kind === 'text') { range.selectNodeContents(el); at = boxOf(range.getBoundingClientRect()); at.font = parseFloat(cs.fontSize); at.fromLeft = cs.textAlign === 'start' || cs.textAlign === 'left'; }
          at.op = parseFloat(cs.opacity);
          me = { el, kind, holder, at, frame: box, clip, cs: {
            transform: cs.transform, origin: cs.transformOrigin,
          } };
          // a veil that blurs what is behind: its borders move, a transform would stretch the blur too
          me.veil = kind === 'full' && !el.childElementCount && cs.position === 'absolute' && /blur/.test(cs.backdropFilter || cs.webkitBackdropFilter);
          if (kind === 'box') { me.even = /^[\d.]+px$/.test(cs.borderRadius); at.round = me.even ? Math.min(parseFloat(cs.borderRadius), box.w / 2, box.h / 2) : 0; }
          list.push(me);
        }
        if (kind === 'text' || kind === 'one' || kind === 'fade') continue;
        let inner = me === holder ? clip : null;       // cut once, at the outermost piece in the scroller
        if (el.hasAttribute('data-scroll') && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)) { inner = box; scrollers.push(el); }
        into(el, me, inner);
      }
    })(root, null, null);
    return { list, scrollers };
  }

  /** Part of the piece hidden by the edges of its scroller: [top, right, bottom, left], 0..1 of its size. */
  function hiddenPart(n) {
    if (!n.clip) return null;
    const b = n.frame, c = n.clip;
    return [
      clamp01(((c.cy - c.h / 2) - (b.cy - b.h / 2)) / b.h), clamp01(((b.cx + b.w / 2) - (c.cx + c.w / 2)) / b.w),
      clamp01(((b.cy + b.h / 2) - (c.cy + c.h / 2)) / b.h), clamp01(((c.cx - c.w / 2) - (b.cx - b.w / 2)) / b.w),
    ];
  }

  /** The point its transforms turn around, px from the middle of the screen. */
  function originOf(n) {
    const [ox, oy] = n.cs.origin.split(' ').map(parseFloat);
    const w = n.el.offsetWidth || n.frame.w, h = n.el.offsetHeight || n.frame.h;
    if (n.cs.transform === 'none') return [n.frame.cx - w / 2 + ox, n.frame.cy - h / 2 + oy];
    const m = new DOMMatrix(n.cs.transform), x = w / 2 - ox, y = h / 2 - oy;
    return [n.frame.cx - (m.a * x + m.c * y + m.e), n.frame.cy - (m.b * x + m.d * y + m.f)];
  }

  // ---- moving
  /** Where the piece is drawn at k; what covers the screen covers it at any roll. */
  function placeAt(n, k, cover) {
    const v = n.now;
    if (n.kind === 'full') { v.cx = v.cy = 0; v.w = cover.w; v.h = cover.h; return v; }
    v.cx = lerp(n.old.cx, n.at.cx, k); v.cy = lerp(n.old.cy, n.at.cy, k);
    v.w = lerp(n.old.w, n.at.w, k); v.h = lerp(n.old.h, n.at.h, k);
    return v;
  }

  /** n.m = [ax, bx, ay, by]: from the laid-out place to the drawn one, x → ax·x + bx. n.s = the same, seen from its holder. */
  function solve(n, k, cover) {
    const p = n.holder ? n.holder.m : null;
    if (n.follows) { n.m = p || [1, 0, 1, 0]; return; }
    let ax, bx, ay, by;
    if (n.fresh) {                                    // was not there: rides with its holder, undistorted
      const cx = p ? p[0] * n.laid.cx + p[1] : n.laid.cx, cy = p ? p[2] * n.laid.cy + p[3] : n.laid.cy;
      ax = ay = 1; bx = cx - n.laid.cx; by = cy - n.laid.cy;
    } else if (n.kind === 'fade' && k >= 0.5) {
      ax = ay = 1; bx = by = 0;
    } else {
      const v = placeAt(n, n.kind === 'fade' ? 0 : k, cover);
      if (n.kind === 'text' || n.kind === 'one') {
        ax = ay = lerp(n.grow, 1, k); v.w = n.laid.w * ax; v.h = n.laid.h * ay;
        // words that begin at the left keep their beginning, whatever is cut off or wrapped at the end
        if (n.at.fromLeft) v.cx = lerp(n.old.cx - n.old.w / 2, n.at.cx - n.at.w / 2, k) + v.w / 2;
      } else { ax = v.w / n.laid.w; ay = v.h / n.laid.h; }
      bx = v.cx - ax * n.laid.cx; by = v.cy - ay * n.laid.cy;
    }
    n.m = [ax, bx, ay, by];
    n.s = p ? [ax / p[0], (bx - p[1]) / p[0], ay / p[2], (by - p[3]) / p[2]] : n.m;
  }

  function draw(n, k) {
    const st = n.el.style, [ax, bx, ay, by] = n.s;
    if (n.veil) { st.inset = `${((n.laid.h - n.now.h) / 2).toFixed(1)}px ${((n.laid.w - n.now.w) / 2).toFixed(1)}px`; return; }
    st.translate = `${(bx - n.o[0] * (1 - ax)).toFixed(2)}px ${(by - n.o[1] * (1 - ay)).toFixed(2)}px`;
    st.scale = `${ax.toFixed(4)} ${ay.toFixed(4)}`;
    if (n.corners) {                                  // stretched, its corners stay round
      const r = lerp(n.old.round, n.at.round, k);
      st.borderRadius = `${(r / n.m[0]).toFixed(2)}px / ${(r / n.m[2]).toFixed(2)}px`;
    }
    if (n.fades) {
      n.seen = n.leaves ? n.old.seen * (1 - smooth(k / 0.4))
        : n.fresh ? smooth((k - 0.45) / 0.55)
          : n.comes ? smooth((k - 0.6) / 0.4)
            : n.kind === 'fade' ? (k < 0.5 ? n.old.seen : 1) * smooth(Math.abs(k - 0.5) / 0.4 - 0.25)
              : lerp(n.old.seen, 1, smooth(k / 0.4));
      n.op = n.fresh ? n.at.op : lerp(n.old.op, n.at.op, smooth(k / 0.4));
      st.opacity = (n.op * n.seen).toFixed(3);
      n.wrote = st.opacity;
    }
  }
  function cut(n, k) {
    const c = n.cut.map((v, i) => lerp(n.cutOld[i], v, k));
    n.el.style.clipPath = c.some((v) => v > 0.001) ? `inset(${c.map((v) => (v > 0.001 ? `${(v * 100).toFixed(2)}%` : '-40px')).join(' ')})` : '';
  }

  function clean() {
    if (!nodes) return;
    for (const n of nodes) {
      const st = n.el.style;
      st.translate = st.scale = st.willChange = st.clipPath = '';
      if (st.transition.startsWith('none')) st.transition = n.own.transition;          // unless somebody changed it meanwhile
      if (n.fades && st.opacity === n.wrote) st.opacity = n.own.opacity;
      if (n.corners) st.borderRadius = '';
      if (n.veil) st.inset = '';
    }
    root.classList.remove('is-turning');
    for (const el of loose) el.classList.remove('is-loose');
    loose = [];
    for (const [el, top, left] of scrolls) { if (el.scrollTop !== top) el.scrollTop = top; if (el.scrollLeft !== left) el.scrollLeft = left; }
    nodes = null; scrolls = [];
  }

  return {
    get moving() { return !!nodes; },

    /**
     * change() gives the interface its new shape; root must be straight (no transform) meanwhile.
     * k > 0: the shape under way is corrected, the pieces go on from where they are and come from where they came.
     */
    begin(change, cover, k = 0) {
      const before = new Map();
      if (nodes) {                                    // turned again half way: from where the pieces are drawn now
        for (const n of nodes) {
          if (n.fresh) continue;
          const [ax, bx, ay, by] = n.m, b = n.laid;
          before.set(n.el, { cx: ax * b.cx + bx, cy: ay * b.cy + by, w: ax * b.w, h: ay * b.h, font: n.at.font * ay, round: lerp(n.old.round, n.at.round, n.k), op: n.fades && k === 0 ? n.op : n.old.op, seen: k > 0 ? n.old.seen : n.fades ? n.seen : 1, cut: k > 0 ? n.cutOld : n.cutNow || null });
        }
        // a screen that opened during the turn is where it is
        const known = new Set(nodes.map((n) => n.el));
        for (const n of look().list) if (!known.has(n.el) && !nodes.some((m) => m.fresh && m.el.contains(n.el))) before.set(n.el, { ...n.at, seen: 1, cut: hiddenPart(n) });
        clean();
      } else {
        for (const n of look().list) before.set(n.el, { ...n.at, seen: 1, cut: hiddenPart(n) });
      }
      change();
      const { list, scrollers } = look();
      for (const n of list) n.cut = hiddenPart(n);
      scrolls = scrollers.map((el) => [el, el.scrollTop, el.scrollLeft]);
      loose = [...root.querySelectorAll('[data-scroll]')].filter((el) => getComputedStyle(el).visibility === 'visible');
      for (const el of loose) el.classList.add('is-loose');
      root.classList.add('is-turning');               // scrollers stop cutting: each piece is cut by itself, on its way
      const laid = scrollers.length ? new Map(look().list.map((n) => [n.el, n])) : null;
      nodes = list.filter((n) => {
        const l = laid ? laid.get(n.el) : n;
        if (!l) return false;
        n.laid = l.at; n.frame = l.frame;
        n.o = originOf(n);
        n.old = before.get(n.el);
        n.fresh = !n.old;
        n.now = { cx: 0, cy: 0, w: 0, h: 0 };
        if (n.old && (n.kind === 'text' || n.kind === 'one')) {
          n.grow = n.kind === 'text' && n.old.font ? n.old.font / n.at.font : Math.sqrt((n.old.w * n.old.h) / (n.at.w * n.at.h));
        }
        if (n.old && k > 0 && n.kind !== 'fade') {                    // corrected on the way: drawn where it is now, home at the same time as before
          const back = (now, end) => (now - k * end) / (1 - k);
          if (n.grow) n.grow = back(n.grow, 1);
          for (const q of ['cx', 'cy', 'w', 'h', 'font', 'round']) n.old[q] = back(n.old[q], n.at[q]);
        }
        return true;
      });
      const alive = new Set(nodes);
      nodes = nodes.filter((n) => {
        while (n.holder && !alive.has(n.holder)) n.holder = n.holder.holder;
        if (n.holder && (n.holder.fresh || n.holder.riding)) { n.riding = true; return false; }     // fades in with its holder
        n.cutOld = (n.old && n.old.cut) || [0, 0, 0, 0];
        if (!n.cut && n.cutOld.some((v) => v > 0)) n.cut = [0, 0, 0, 0];      // the list does not scroll any more
        if (n.cut && !n.cut.some((v) => v > 0) && !n.cutOld.some((v) => v > 0)) n.cut = null;
        // scrolled out of sight in one of the two shapes: it fades instead of crossing what is there
        n.leaves = !!n.cut && !n.fresh && n.cut.some((v) => v >= 0.999);
        n.comes = !!n.cut && !n.fresh && !n.leaves && n.cutOld.some((v) => v >= 0.999);
        if (n.old && n.old.op === undefined) n.old.op = n.at.op;
        n.fades = n.fresh || (n.old && Math.abs(n.old.op - n.at.op) > 0.01) || n.leaves || n.comes || n.kind === 'fade' || n.old.seen < 0.999;
        solve(n, 0, cover);
        const [ax, , ay] = n.s, dx = n.s[0] * n.laid.cx + n.s[1] - n.laid.cx, dy = n.s[2] * n.laid.cy + n.s[3] - n.laid.cy;
        const still = Math.abs(ax - 1) < SAME_SCALE && Math.abs(ay - 1) < SAME_SCALE && Math.abs(dx) < SAME_PX && Math.abs(dy) < SAME_PX;
        n.follows = still && !n.fades && n.kind !== 'full';
        if (n.follows) solve(n, 0, cover);
        n.corners = !n.follows && !n.fresh && n.kind === 'box' && n.even && n.at.round > 1 && Math.abs(Math.log(n.m[0] / n.m[2])) > 0.15;
        return true;
      });
      for (const n of nodes) {
        const st = n.el.style;
        n.own = { transition: st.transition, opacity: st.opacity };
        if (n.follows || n.veil) continue;
        st.willChange = 'transform';
        if (n.kind !== 'full' || n.fades) st.transition = 'none';      // a screen that opens during the turn goes on fading in
      }
      this.step(k, cover);
    },

    /** One frame. k 0 → 1; cover = { w, h }: size of an upright rectangle that hides the whole glass at this roll. */
    step(k, cover) {
      if (!nodes) return;
      if (k >= 1) { clean(); return; }
      for (const n of nodes) {
        n.k = k;
        solve(n, k, cover);
        if (!n.follows) draw(n, k);
        if (n.cut) { cut(n, k); n.cutNow = n.cut.map((v, i) => lerp(n.cutOld[i], v, k)); }
      }
    },

    /** Everything home at once. */
    stop: clean,
  };
}
