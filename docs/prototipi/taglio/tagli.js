// Trial — the cuts one can choose in the page: the one of the game, flat, on the 2D sheet over the scene, and the strokes with depth of lancio.js. Only the look changes.
import { COLORS } from '../../../js/config.js';
import { createCuts } from '../../../js/render/cuts.js';
import { createThrow, THROWS } from './lancio.js';

export const LOOKS = {
  ora: { name: 'Com’è ora', say: 'Il taglio del gioco: resta piatto dove passa il pollice.' },
  lancio: { name: 'Lancio', say: 'Il tratto parte da sotto il dito, entra appena nel corridoio e si spegne lì.' },
  scia: { name: 'Lancio lungo', say: 'La luce resta attaccata al vetro un attimo di più: il colpo sembra avere spessore.' },
};
export const FAR = {
  poco: { name: 'Poca', say: 'Il tratto si stacca appena dal dito.' },
  medio: { name: 'Media', say: 'Un po’ più dentro, sempre vicino al dito.' },
  tanto: { name: 'Di più', say: 'Il massimo che ha senso: poi torna a sembrare che voli via.' },
};
const FULL = { L: COLORS.TRAIL_L, R: COLORS.TRAIL_R }, LIGHT = { L: COLORS.NOTE_L_HOT, R: COLORS.NOTE_R_HOT };

export function createTrial(canvas, { THREE, scene }) {
  const c = canvas.getContext('2d'), base = createCuts(), air = createThrow(THREE, scene); let w = 1, h = 1, dpr = 1, look = 'lancio', dirty = false, zones = null;
  return {
    get look() { return look; }, set look(v) { look = v; air.kind = v; base.clear(); dirty = true; },
    set depth(k) { air.depth = k; },
    size(W, H, ratio) { w = W; h = H; dpr = Math.min(2, ratio || 1); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; },
    clear() { base.clear(); air.clear(); dirty = true; },
    /** A block was cut. */
    cut(info, blade, t, r) { if (look === 'ora') base.hit(blade, info.dirX, info.dirY, t, r); else air.hit(info.bladeId, t); },
    /** Where the thumb may pass right now, one circle for every block that is lit. null: not shown. */
    set zones(z) { zones = z; },
    /** Before the picture: the strokes with depth are part of the scene. */
    fly(blades, t, r, L) { if (THROWS[look]) air.draw(blades, t, r, L); },
    /** After it: what is flat. blades: the thumbs; t: song time; r: rate. */
    draw(blades, t, r, L) {
      const flat = !THROWS[look]; if (!(flat && blades.length) && !dirty && !zones) return; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, w, h); dirty = false;
      if (zones) { dirty = true; c.globalAlpha = 0.30; for (const q of zones) { c.beginPath(); c.arc(q.x, q.y, q.r, 0, Math.PI * 2); c.fillStyle = LIGHT[q.hand]; c.fill(); } c.globalAlpha = 1; }
      if (flat && base.draw(c, blades, t, L.boxPx, FULL, r)) dirty = true; c.globalAlpha = 1;
    },
  };
}
