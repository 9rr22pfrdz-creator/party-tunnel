// Party Tunnel — 2D overlay (fx canvas): the cut of the thumbs (cuts.js), floating scores,
// ✕ marks for bad cuts, sparks (menus) and full-screen pulses. All drawing is in CSS px.

import { COLORS } from '../config.js';
import { createCuts } from './cuts.js';

const HAND = { L: COLORS.TRAIL_L, R: COLORS.TRAIL_R };
const POPUPS = 28;
const CROSSES = 10;
const POPUP_LIFE = 0.5, CROSS_LIFE = 0.55;
const POPUP_SIDE = 50;           // px: a score starts beside its note, on the outer side ...
const POPUP_DRIFT = 28;          // ... and slides further out, away from where the next arrows are read,
const POPUP_LIFT = 26, POPUP_RISE = 34;   // ... and up. Inner lanes: down, or it would cover the next arrow of the outer lane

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
  const cuts = createCuts(), hits = [];           // hits: the blocks cut since the last frame
  const styleCache = new Map();
  function rgba(rgb, a) {
    // quantized alpha keeps the cache tiny and avoids building strings every frame
    const q = Math.max(0, Math.min(20, Math.round(a * 20)));
    const key = (rgb[0] << 16 | rgb[1] << 8 | rgb[2]) * 32 + q;
    let s = styleCache.get(key);
    if (!s) { s = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${q / 20})`; styleCache.set(key, s); }
    return s;
  }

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
      cuts.shift(dx, dy);
    }
    w = boxW; h = boxH; cos = Math.cos(r); sin = Math.sin(r);
    scaleUI = Math.max(0.75, Math.min(1.6, Math.min(w, h) / 390));
    popupFont = `700 ${Math.round(15 * scaleUI)}px Unbounded, Outfit, system-ui, sans-serif`;
    dirty = true;
  }
  function setQuality(q) { quality = q; }

  /** Floating score, or a word in its place. pace (0..1] shortens its life on fast charts; down: it falls instead of rising. */
  function popup(x, y, score, color, pace = 1, down = false) {
    const p = popups[popCursor]; popCursor = (popCursor + 1) % POPUPS;
    const margin = (typeof score === 'string' ? 34 : 26) * scaleUI;               // the number stays on screen (portrait outer lanes)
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
  /** A block was cut by this blade: its path swells. dirX, dirY: which way (y down). */
  function cut(bladeId, dirX, dirY) { if (hits.length < 16) hits.push({ id: bladeId, dirX, dirY }); }
  function flash(kind) { flashKind = kind; flashAge = 0; }
  function clear() {
    for (const p of popups) p.alive = false;
    for (const c of crosses) c.alive = false;
    flashKind = null; sparkles.length = hits.length = 0; cuts.clear();
    dirty = true;
  }

  // ---- frame ------------------------------------------------------------------
  /** box: the side of a block, px. */
  function draw(fs, dt, paused, box = 60) {
    const blades = fs.blades || [], anyTrail = blades.length > 0;
    for (const q of hits) cuts.hit(blades.find((b) => b.id === q.id), q.dirX, q.dirY, fs.songTime, fs.rate || 1);
    hits.length = 0;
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

    if (cuts.draw(ctx, blades, fs.songTime, box, HAND, fs.rate || 1)) dirty = true;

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

  return { resize, setBox, setQuality, popup, cross, cut, sparks, flash, clear, clearCuts() { hits.length = 0; cuts.clear(); }, draw };
}
