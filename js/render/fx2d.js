// Party Tunnel — 2D overlay (fx canvas): thumb trails as glowing additive
// ribbons, floating cut scores, ✕ marks for bad cuts, sparks (menus) and full-screen pulses.
// All drawing is in CSS px; nothing is allocated per frame.

import { COLORS } from '../config.js';

const TRAIL_S = 0.14;            // trail length in seconds
const MAXP = 96;                 // max resampled points per trail
const POPUPS = 28;
const CROSSES = 10;
const POPUP_LIFE = 0.5, CROSS_LIFE = 0.55;
const POPUP_SIDE = 50;           // px: a score starts beside its note, on the outer side ...
const POPUP_DRIFT = 28;          // ... and slides further out, away from where the next arrows are read,
const POPUP_LIFT = 26, POPUP_RISE = 34;   // ... and up. Inner lanes: down, or it would cover the next arrow of the outer lane
const WHITE = [255, 255, 255];

function hexRgb(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export function createFx2D(canvas) {
  const ctx = canvas.getContext('2d', { alpha: true });
  let sw = 1, sh = 1, dpr = 1;                     // the glass
  let w = 1, h = 1, cos = 1, sin = 0;             // the player's box on it (js/view.js): everything is drawn in its px
  let scaleUI = 1, popupFont = '';
  let dirty = true;
  const trailL = hexRgb(COLORS.TRAIL_L), trailR = hexRgb(COLORS.TRAIL_R);
  const styleCache = new Map();
  function rgba(rgb, a) {
    // quantized alpha keeps the cache tiny and avoids building strings every frame
    const q = Math.max(0, Math.min(20, Math.round(a * 20)));
    const key = (rgb[0] << 16 | rgb[1] << 8 | rgb[2]) * 32 + q;
    let s = styleCache.get(key);
    if (!s) { s = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${q / 20})`; styleCache.set(key, s); }
    return s;
  }

  // scratch buffers for trail geometry
  const px = new Float32Array(MAXP), py = new Float32Array(MAXP), pa = new Float32Array(MAXP);
  const lx = new Float32Array(MAXP), ly = new Float32Array(MAXP), rx = new Float32Array(MAXP), ry = new Float32Array(MAXP);

  const popups = [];
  for (let i = 0; i < POPUPS; i++) popups.push({ alive: false, x: 0, y: 0, drift: 0, vy: -1, age: 0, life: 1, text: '', rgb: [255, 255, 255] });
  let popCursor = 0;
  const crosses = [];
  for (let i = 0; i < CROSSES; i++) crosses.push({ alive: false, x: 0, y: 0, age: 0 });
  let crossCursor = 0;
  const textCache = new Map();

  const sparkles = [];              // only after a cut in the menus: 36, gone in half a second

  let flashKind = null, flashAge = 0;
  let quality = 'high';

  function resize(cssW, cssH, ratio) {
    sw = Math.max(1, cssW); sh = Math.max(1, cssH);
    dpr = Math.max(1, Math.min(ratio || 1, quality === 'low' ? 1.25 : 2));
    canvas.width = Math.round(sw * dpr); canvas.height = Math.round(sh * dpr);
    canvas.style.width = sw + 'px'; canvas.style.height = sh + 'px';
    dirty = true;
  }
  function setBox(boxW, boxH, rollDeg) {
    const dx = (boxW - w) / 2, dy = (boxH - h) / 2, r = rollDeg * Math.PI / 180;
    if (dx || dy) {               // what is on the screen keeps its place from the middle
      for (const p of popups) { p.x += dx; p.y += dy; }
      for (const c of crosses) { c.x += dx; c.y += dy; }
    }
    w = boxW; h = boxH; cos = Math.cos(r); sin = Math.sin(r);
    scaleUI = Math.max(0.75, Math.min(1.6, Math.min(w, h) / 390));
    popupFont = `700 ${Math.round(15 * scaleUI)}px Unbounded, Outfit, system-ui, sans-serif`;
    dirty = true;
  }
  function setQuality(q) { quality = q; }

  /** Floating score. pace (0..1] shortens its life on fast charts; down: it falls instead of rising. */
  function popup(x, y, score, color, pace = 1, down = false) {
    const p = popups[popCursor]; popCursor = (popCursor + 1) % POPUPS;
    const margin = 26 * scaleUI;               // the number stays on screen (portrait outer lanes)
    const out = (x < w / 2 ? -1 : 1) * scaleUI, keep = (v) => Math.max(margin, Math.min(w - margin, v));
    p.alive = true; p.x = keep(x + POPUP_SIDE * out); p.y = y; p.age = 0; p.life = POPUP_LIFE * pace;
    p.drift = keep(p.x + POPUP_DRIFT * out) - p.x; p.vy = down ? 1 : -1;
    let t = textCache.get(score);
    if (t === undefined) { t = String(score); textCache.set(score, t); }
    p.text = t;
    const c = hexRgb(color || '#ffffff');
    p.rgb[0] = c[0]; p.rgb[1] = c[1]; p.rgb[2] = c[2];
  }
  function cross(x, y) {
    const c = crosses[crossCursor]; crossCursor = (crossCursor + 1) % CROSSES;
    c.alive = true; c.x = x; c.y = y; c.age = 0;
  }
  /** Sparks along a swipe (dx, dy: unit vector). */
  function sparks(x, y, dx, dy, color) {
    for (let i = 0; i < 36; i++) {
      const a = (Math.random() - 0.5) * 1.3, v = 250 + Math.random() * 650, c = Math.cos(a), s = Math.sin(a);
      sparkles.push({ x, y, vx: (dx * c - dy * s) * v, vy: (dx * s + dy * c) * v, age: 0, life: 0.25 + Math.random() * 0.35, color: Math.random() < 0.4 ? '#fff' : color });
    }
  }
  function flash(kind) { flashKind = kind; flashAge = 0; }
  function clear() {
    for (const p of popups) p.alive = false;
    for (const c of crosses) c.alive = false;
    flashKind = null; sparkles.length = 0;
    dirty = true;
  }

  // ---- trails ---------------------------------------------------------------
  let trail = TRAIL_S;                   // in song time: practice can be slower or faster
  function drawTrail(blade, now) {
    const pts = blade.points;
    if (!pts || pts.length < 2) return false;
    const tMin = now - trail;
    // first point inside the window (keep one older point to anchor the tail)
    let s = pts.length - 1;
    while (s > 0 && pts[s - 1].t >= tMin) s--;
    if (s > 0) s--;
    const last = pts[pts.length - 1];
    if (last.t < tMin - 0.02) return false;
    // resample with Catmull-Rom (3 sub-steps per segment)
    let n = 0;
    for (let i = s; i < pts.length - 1 && n < MAXP - 4; i++) {
      const p0 = pts[Math.max(s, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      const sub = 3;
      for (let k = 0; k < sub && n < MAXP - 1; k++) {
        const u = k / sub, u2 = u * u, u3 = u2 * u;
        const x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * u + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3);
        const y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * u + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3);
        const t = p1.t + (p2.t - p1.t) * u;
        px[n] = x; py[n] = y; pa[n] = 1 - (now - t) / trail; n++;
      }
    }
    px[n] = last.x; py[n] = last.y; pa[n] = 1 - (now - last.t) / trail; n++;
    if (n < 2) return false;
    // ribbon edges
    const base = 9 * scaleUI;
    for (let i = 0; i < n; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
      let dx = px[i1] - px[i0], dy = py[i1] - py[i0];
      const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      let a = Math.max(0, Math.min(1, pa[i]));
      a = a * a * (3 - 2 * a);
      const hw = base * a;
      lx[i] = px[i] - dy * hw; ly[i] = py[i] + dx * hw;
      rx[i] = px[i] + dy * hw; ry[i] = py[i] - dx * hw;
    }
    const rgb = blade.side === 'R' ? trailR : trailL;
    const headA = Math.max(0, Math.min(1, pa[n - 1]));
    // three passes: wide soft glow, colored body, white-hot core
    fillRibbon(n, 2.6, rgba(rgb, 0.16 * (0.4 + 0.6 * headA)));
    fillRibbon(n, 1.25, rgba(rgb, 0.5 * (0.4 + 0.6 * headA)));
    fillRibbon(n, 0.38, rgba(WHITE, 0.85 * (0.3 + 0.7 * headA)));
    if (blade.active && headA > 0.6) {
      ctx.fillStyle = rgba(rgb, 0.35);
      ctx.beginPath(); ctx.arc(last.x, last.y, base * 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgba(WHITE, 0.75);
      ctx.beginPath(); ctx.arc(last.x, last.y, base * 0.55, 0, Math.PI * 2); ctx.fill();
    }
    return true;
  }
  function fillRibbon(n, k, style) {
    ctx.fillStyle = style;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = px[i] + (lx[i] - px[i]) * k, y = py[i] + (ly[i] - py[i]) * k;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    // round-ish head cap
    const hx = px[n - 1], hy = py[n - 1];
    const r = Math.hypot(lx[n - 1] - hx, ly[n - 1] - hy) * k;
    if (r > 0.5) {
      const a0 = Math.atan2(ly[n - 1] - hy, lx[n - 1] - hx);
      ctx.arc(hx, hy, r, a0, a0 - Math.PI, true);
    }
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(px[i] + (rx[i] - px[i]) * k, py[i] + (ry[i] - py[i]) * k);
    ctx.closePath();
    ctx.fill();
  }

  // ---- frame ------------------------------------------------------------------
  function draw(fs, dt, paused) {
    const blades = fs.blades;
    const anyTrail = blades && blades.length > 0;
    let anyPop = sparkles.length > 0;
    for (let i = 0; i < POPUPS && !anyPop; i++) if (popups[i].alive) anyPop = true;
    for (let i = 0; i < CROSSES && !anyPop; i++) if (crosses[i].alive) anyPop = true;
    if (!dirty && !anyTrail && !anyPop && !flashKind) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, sw, sh);
    ctx.setTransform(dpr * cos, dpr * sin, -dpr * sin, dpr * cos,
      dpr * (sw - cos * w + sin * h) / 2, dpr * (sh - sin * w - cos * h) / 2);
    const all = Math.hypot(sw, sh) / 2;                 // the whole glass, however it is turned
    dirty = false;
    const adv = paused ? 0 : dt;

    // full-screen pulses
    if (flashKind) {
      flashAge += dt;
      const life = flashKind === 'finish' ? 1.4 : flashKind === 'fail' ? 1.3 : 0.6;
      const k = 1 - flashAge / life;
      if (k <= 0) flashKind = null;
      else {
        const e = k * k;
        if (flashKind === 'fail') {
          const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
          g.addColorStop(0, 'rgba(255,30,60,0)');
          g.addColorStop(1, `rgba(255,30,60,${(0.55 * e).toFixed(3)})`);
          ctx.fillStyle = g; ctx.fillRect(w / 2 - all, h / 2 - all, 2 * all, 2 * all);
        } else {
          ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, Math.max(w, h) * 0.8);
          if (flashKind === 'finish') {
            g.addColorStop(0, `rgba(255,240,160,${(0.5 * e).toFixed(3)})`);
            g.addColorStop(0.45, `rgba(255,60,200,${(0.3 * e).toFixed(3)})`);
            g.addColorStop(1, `rgba(40,220,255,${(0.18 * e).toFixed(3)})`);
          } else {
            g.addColorStop(0, `rgba(255,255,255,${(0.42 * e).toFixed(3)})`);
            g.addColorStop(1, `rgba(140,90,255,${(0.12 * e).toFixed(3)})`);
          }
          ctx.fillStyle = g; ctx.fillRect(w / 2 - all, h / 2 - all, 2 * all, 2 * all);
          ctx.globalCompositeOperation = 'source-over';
        }
        dirty = true;
      }
    }

    // trails (additive)
    if (anyTrail) {
      ctx.globalCompositeOperation = 'lighter';
      const now = fs.songTime;
      trail = TRAIL_S * (fs.rate || 1);
      for (let i = 0; i < blades.length; i++) if (drawTrail(blades[i], now)) dirty = true;
      ctx.globalCompositeOperation = 'source-over';
    }

    // sparks
    for (let i = sparkles.length - 1; i >= 0; i--) {
      const s = sparkles[i]; s.age += dt; dirty = true;
      if (s.age >= s.life) { sparkles.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 900 * dt;
      ctx.globalAlpha = 1 - s.age / s.life; ctx.strokeStyle = s.color; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // ✕ marks
    for (let ci = 0; ci < CROSSES; ci++) {
      const c = crosses[ci];
      if (!c.alive) continue;
      c.age += adv;
      if (c.age >= CROSS_LIFE) { c.alive = false; continue; }
      const k = c.age / CROSS_LIFE;
      const pop = k < 0.15 ? 0.6 + 0.4 * (k / 0.15) * 1.25 : 1.05 - 0.05 * k;
      const s = 13 * scaleUI * pop;
      ctx.globalAlpha = 1 - k * k;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,51,85,0.35)'; ctx.lineWidth = 9 * scaleUI;
      ctx.beginPath();
      ctx.moveTo(c.x - s, c.y - s); ctx.lineTo(c.x + s, c.y + s);
      ctx.moveTo(c.x + s, c.y - s); ctx.lineTo(c.x - s, c.y + s);
      ctx.stroke();
      ctx.strokeStyle = COLORS.MISS; ctx.lineWidth = 3.5 * scaleUI;
      ctx.stroke();
      ctx.globalAlpha = 1;
      dirty = true;
    }

    // floating scores
    let fontSet = false;
    for (let pi = 0; pi < POPUPS; pi++) {
      const p = popups[pi];
      if (!p.alive) continue;
      p.age += adv;
      if (p.age >= p.life) { p.alive = false; continue; }
      if (!fontSet) {
        ctx.font = popupFont;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        fontSet = true;
      }
      const k = p.age / p.life;
      const ease = 1 - (1 - k) * (1 - k);
      const x = p.x + p.drift * ease;
      const a = k < 0.1 ? k / 0.1 : 1 - Math.pow((k - 0.1) / 0.9, 2);
      const y = p.y + p.vy * (POPUP_LIFT + POPUP_RISE * ease) * scaleUI;
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = 'rgba(5,1,13,0.75)';
      ctx.fillText(p.text, x + 1.5, y + 2);
      ctx.globalAlpha = a;
      ctx.fillStyle = rgba(p.rgb, 1);
      ctx.fillText(p.text, x, y);
      ctx.globalAlpha = 1;
      dirty = true;
    }
  }

  return { resize, setBox, setQuality, popup, cross, sparks, flash, clear, draw };
}
