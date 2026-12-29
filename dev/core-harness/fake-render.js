// Throwaway stand-in for js/render/index.js used ONLY by dev/core-harness.html to test the core
// engine before / independently of the WebGL renderer. Implements the SPEC renderer API with a
// 2D canvas: perspective projector, notes with arrows and color shift, cut/miss/bad markers, trails.
import { LANES, ROWS, HIT, DIRS, COLORS, noteZ, cutCue } from '../../js/config.js';

const CAM = 5;              // camera distance from the hit plane (world m)

function hex(c) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mix(a, b, t) { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`; }

export function createRenderer({ glCanvas, fxCanvas }) {
  const g = glCanvas.getContext('2d');
  const f = fxCanvas.getContext('2d');
  let W = 1, H = 1, dpr = 1, quality = 'high', scene = 'menu';
  let insets = { top: 0, bottom: 0 };
  let projector = null;
  const fx = [];
  const counts = { cut: 0, miss: 0, bad: 0, frames: 0 };
  let fps = 60, acc = 0, n = 0;

  function layout() {
    const landscape = W >= H;
    const top = insets.top || 0, bottom = insets.bottom || 0;
    const availH = Math.max(100, H - top - bottom);
    const gridW = landscape ? W * 0.55 : W * 0.9;
    const gridH = landscape ? availH * 0.62 : H * 0.3;
    const cx = W / 2;
    const cy = landscape ? top + availH * 0.56 : H * 0.68;
    const laneSpacingPx = gridW / LANES, rowSpacingPx = gridH / ROWS;
    const vp = { x: cx, y: landscape ? H * 0.42 : H * 0.45 };
    const slot = (lane, row) => ({ x: cx + (lane - (LANES - 1) / 2) * laneSpacingPx, y: cy - (row - (ROWS - 1) / 2) * rowSpacingPx });
    projector = {
      laneSpacingPx, rowSpacingPx,
      radius: Math.max(HIT.MIN_RADIUS_PX, HIT.RADIUS_FACTOR * Math.min(laneSpacingPx, rowSpacingPx)),
      slot,
      project(lane, row, z) {
        const s = slot(lane, row);
        const scale = CAM / Math.max(0.05, CAM - z);
        return { x: vp.x + (s.x - vp.x) * scale, y: vp.y + (s.y - vp.y) * scale, scale };
      },
      vp,
    };
  }

  function drawArrow(ctx, x, y, size, dir) {
    const v = DIRS[dir];
    ctx.fillStyle = COLORS.ARROW;
    if (!v) { ctx.beginPath(); ctx.arc(x, y, size * 0.16, 0, Math.PI * 2); ctx.fill(); return; }
    const a = Math.atan2(v.y, v.x);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(size * 0.32, 0);
    ctx.lineTo(-size * 0.12, -size * 0.3);
    ctx.lineTo(-size * 0.12, size * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  return {
    resize(cssW, cssH, d) {
      W = cssW; H = cssH; dpr = d || 1;
      for (const c of [glCanvas, fxCanvas]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      layout();
    },
    setQuality(q) { quality = q; },
    setSong() {},
    setBlock() {},
    setScene(s) { scene = s; },
    setInsets(i) { insets = { top: i.top || 0, bottom: i.bottom || 0 }; layout(); },
    loadMap() { fx.length = 0; },
    getProjector() { return projector; },
    frame(fs) {
      counts.frames++;
      acc += fs.dt; n++;
      if (acc > 0.5) { fps = n / acc; acc = 0; n = 0; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      f.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = COLORS.BG;
      g.fillRect(0, 0, W, H);
      f.clearRect(0, 0, W, H);
      const lv = fs.levels || { bass: 0 };
      // tunnel rings
      const P = projector;
      if (!P) return;
      for (let i = 0; i < 10; i++) {
        const z = -((i * 5 + (fs.songTime * 12) % 5));
        const s = CAM / (CAM - z);
        g.strokeStyle = ['#7b2cff', '#e61fff', '#a81fff'][i % 3];
        g.globalAlpha = 0.18 + 0.4 * lv.bass * s;
        g.lineWidth = 2;
        const w = W * 1.1 * s, h = H * 1.1 * s;
        g.strokeRect(P.vp.x - w / 2, P.vp.y - h / 2, w, h);
      }
      g.globalAlpha = 1;
      if (scene !== 'game') return;
      // hit grid
      g.strokeStyle = 'rgba(255,255,255,0.12)';
      for (let l = 0; l < LANES; l++) for (let r = 0; r < ROWS; r++) {
        const s = P.slot(l, r);
        g.strokeRect(s.x - P.laneSpacingPx * 0.4, s.y - P.rowSpacingPx * 0.4, P.laneSpacingPx * 0.8, P.rowSpacingPx * 0.8);
      }
      // notes, far first
      const notes = fs.notes.slice().sort((a, b) => b.t - a.t);
      for (const nt of notes) {
        const tu = nt.t - fs.songTime;
        const z = noteZ(tu, fs.leadTime);
        const p = P.project(nt.lane, nt.row, z);
        if (p.scale > 3) continue;
        const boost = 1 + Math.max(0, 1 - p.scale) * 0.6;
        const size = Math.min(P.laneSpacingPx, P.rowSpacingPx) * 0.8 * p.scale * boost * (nt.chain && nt.chain.index > 0 ? 0.7 : 1);
        const base = nt.hand === 'L' ? COLORS.NOTE_L_BASE : COLORS.NOTE_R_BASE;
        const hot = nt.hand === 'L' ? COLORS.NOTE_L_HOT : COLORS.NOTE_R_HOT;
        let col = mix(base, hot, cutCue(tu, fs.colorShift, fs.early));
        g.globalAlpha = Math.min(1, 0.25 + p.scale);
        if (nt.state === 'missed') { col = COLORS.MISS; g.globalAlpha = 0.35; }
        if (nt.state === 'bad') { col = '#888'; g.globalAlpha = 0.5; }
        if (nt.state === 'cut') continue;
        g.fillStyle = '#120720';
        g.strokeStyle = col;
        g.lineWidth = Math.max(1.5, 4 * p.scale);
        g.fillRect(p.x - size / 2, p.y - size / 2, size, size);
        g.strokeRect(p.x - size / 2, p.y - size / 2, size, size);
        drawArrow(g, p.x, p.y, size, nt.dir);
        g.globalAlpha = 1;
      }
      // effects
      const now = fs.now;
      for (let i = fx.length - 1; i >= 0; i--) {
        const e = fx[i];
        const age = (now - e.at) / 1000;
        if (age > 0.6) { fx.splice(i, 1); continue; }
        f.globalAlpha = 1 - age / 0.6;
        f.fillStyle = e.color;
        f.font = '700 18px Outfit, sans-serif';
        f.textAlign = 'center';
        f.fillText(e.text, e.x, e.y - age * 40);
        if (e.line) {
          f.strokeStyle = e.color; f.lineWidth = 3;
          f.beginPath(); f.moveTo(e.x - e.dx * 60, e.y - e.dy * 60); f.lineTo(e.x + e.dx * 60, e.y + e.dy * 60); f.stroke();
        }
      }
      f.globalAlpha = 1;
      // trails
      for (const b of fs.blades) {
        const pts = b.points;
        if (pts.length < 2) continue;
        f.strokeStyle = b.side === 'L' ? COLORS.TRAIL_L : COLORS.TRAIL_R;
        f.lineWidth = 6; f.lineCap = 'round';
        f.beginPath();
        let started = false;
        for (const p of pts) {
          if (fs.songTime - p.t > 0.14) continue;
          if (!started) { f.moveTo(p.x, p.y); started = true; } else f.lineTo(p.x, p.y);
        }
        f.stroke();
      }
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.font = '12px monospace';
      g.fillText(`fake renderer · cut ${counts.cut} miss ${counts.miss} bad ${counts.bad} · ${quality}`, 8, H - 8);
    },
    noteCut(note, info) {
      counts.cut++;
      fx.push({ at: performance.now(), x: info.x, y: info.y, text: String(info.score), color: COLORS.QUALITY[info.quality] || '#fff', line: true, dx: info.dirX, dy: info.dirY });
    },
    noteMissed(note) {
      counts.miss++;
      if (!projector) return;
      const s = projector.slot(note.lane, note.row);
      fx.push({ at: performance.now(), x: s.x, y: s.y, text: '✕', color: COLORS.MISS });
    },
    noteBadCut(note, info) {
      counts.bad++;
      fx.push({ at: performance.now(), x: info.x, y: info.y, text: '✕', color: '#ff8800', line: true, dx: info.dirX, dy: info.dirY });
    },
    flash(kind) { fx.push({ at: performance.now(), x: W / 2, y: H * 0.3, text: kind.toUpperCase(), color: '#fff' }); },
    getStats() { return { fps, quality, ...counts }; },
  };
}
