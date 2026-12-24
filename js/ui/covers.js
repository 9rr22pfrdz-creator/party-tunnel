// Party Tunnel UI — generated psychedelic song covers (pure CSS layers, animated with
// transforms only). The look is derived from the song theme hues so each song is distinct.
import { h } from './dom.js';

function hashString(s) {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); }
  return x >>> 0;
}

/**
 * @param {object} song  catalog entry ({ id, title, theme: { hueA, hueB } })
 * @param {number} index position in the catalog (used to pick a pattern family)
 */
export function createCover(song, index = 0) {
  const ha = Number(song?.theme?.hueA ?? 300);
  const hb = Number(song?.theme?.hueB ?? 185);
  const seed = hashString(String(song?.id ?? index));
  const variant = index % 3;               // 0 = bloom (petals), 1 = vortex (spiral), 2 = prism (stripes)
  const spin = 14 + (seed % 9);             // seconds per revolution
  const dir = seed & 1 ? 'normal' : 'reverse';
  const hc = (ha + hb) / 2 + (Math.abs(ha - hb) > 180 ? 180 : 0); // third hue between the two

  const el = h('div', {
    class: `cover cover--v${variant}`,
    'aria-hidden': 'true',
    'data-glide': 'skip',
    style: `--ha:${ha};--hb:${hb};--hc:${Math.round(hc) % 360};--spin:${spin}s;--spin-dir:${dir}`,
  }, [
    h('div', { class: 'cv-spin' }),
    h('div', { class: 'cv-spin2' }),
    h('div', { class: 'cv-rings' }),
    h('div', { class: 'cv-core' }),
    h('div', { class: 'cv-shade' }),
  ]);
  return el;
}
