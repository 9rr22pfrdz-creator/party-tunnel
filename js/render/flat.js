// Party Tunnel — what the flat look shares: plain sRGB colours (no lights, no glow pass), a little arithmetic and the GLSL that
// every shader of the scene starts with.
//
// Colours are written to the screen as they are: these shaders do not use Three's colour management, so a hex here is that hex there.

import * as THREE from 'three';
import { COLORS } from '../config.js';

export const uni = (value) => ({ value });
export const rgb = (hex) => { const v = parseInt(hex.slice(1), 16); return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; };
/** h in degrees, s and l 0..1. */
export function hsl(h, s, l) {
  const f = (n) => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  h = ((h % 360) + 360) % 360;
  return [f(0), f(8), f(4)];
}
/** The two hands: the full colour of a block and the light one of its rim. */
export const HANDS = {
  L: { full: rgb(COLORS.NOTE_L_BASE), light: rgb(COLORS.NOTE_L_HOT) },
  R: { full: rgb(COLORS.NOTE_R_BASE), light: rgb(COLORS.NOTE_R_HOT) },
};
export const vec3 = (c) => new THREE.Vector3(c[0], c[1], c[2]);

export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** What moves on the beat goes at once and then stands still. f: 0..1 inside the beat. */
export const quick = (f) => 1 - Math.pow(1 - f, 4);

/** Turning, and always the same "random" numbers. */
export const GLSL = /* glsl */`
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
`;
