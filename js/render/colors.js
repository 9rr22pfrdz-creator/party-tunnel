// Party Tunnel — color helpers for the renderer.
// All colors handed to shaders are LINEAR sRGB floats. Note color ramps are
// interpolated in OKLCH (shorter hue arc) so the midpoint of the base → hot
// shift stays vivid instead of going muddy as a plain RGB lerp would.

import { COLORS } from '../config.js';

export function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** '#rrggbb' → [r, g, b] linear floats. */
export function hexToLinear(hex, out = [0, 0, 0]) {
  const v = parseInt(hex.slice(1), 16);
  out[0] = srgbToLinear(((v >> 16) & 255) / 255);
  out[1] = srgbToLinear(((v >> 8) & 255) / 255);
  out[2] = srgbToLinear((v & 255) / 255);
  return out;
}

// ---- OKLab / OKLCH (Björn Ottosson's matrices) ----------------------------
function linearToOklab(r, g, b, out) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  out[0] = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
  out[1] = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
  out[2] = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  return out;
}
function oklabToLinear(L, a, b, out) {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.2914855480 * b, 3);
  out[0] = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  out[1] = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  out[2] = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
  return out;
}
export function linearToOklch(rgb, out = [0, 0, 0]) {
  const lab = linearToOklab(rgb[0], rgb[1], rgb[2], [0, 0, 0]);
  out[0] = lab[0];
  out[1] = Math.hypot(lab[1], lab[2]);
  out[2] = Math.atan2(lab[2], lab[1]);
  return out;
}
const inGamut = (c) => c[0] >= -1e-4 && c[0] <= 1.0001 && c[1] >= -1e-4 && c[1] <= 1.0001 && c[2] >= -1e-4 && c[2] <= 1.0001;
/** OKLCH → linear sRGB, reducing chroma (keeping hue + lightness) until it fits the gamut. */
export function oklchToLinear(L, C, h, out = [0, 0, 0]) {
  oklabToLinear(L, C * Math.cos(h), C * Math.sin(h), out);
  if (!inGamut(out)) {
    let lo = 0, hi = C;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) * 0.5;
      oklabToLinear(L, mid * Math.cos(h), mid * Math.sin(h), out);
      if (inGamut(out)) lo = mid; else hi = mid;
    }
    oklabToLinear(L, lo * Math.cos(h), lo * Math.sin(h), out);
  }
  out[0] = Math.min(1, Math.max(0, out[0]));
  out[1] = Math.min(1, Math.max(0, out[1]));
  out[2] = Math.min(1, Math.max(0, out[2]));
  return out;
}

/** Interpolate two linear colors in OKLCH along the shorter hue arc. */
export function mixOklch(a, b, t, out = [0, 0, 0]) {
  const A = linearToOklch(a), B = linearToOklch(b);
  let dh = B[2] - A[2];
  if (dh > Math.PI) dh -= 2 * Math.PI; else if (dh < -Math.PI) dh += 2 * Math.PI;
  // Keep chroma up through the middle (a lerp of chroma alone dips slightly).
  const C = (A[1] + (B[1] - A[1]) * t) * (1 + 0.12 * Math.sin(Math.PI * t));
  return oklchToLinear(A[0] + (B[0] - A[0]) * t, C, A[2] + dh * t, out);
}

/** Lookup table (n entries × rgb, linear) from color a to color b in OKLCH. */
export function makeRamp(hexA, hexB, n = 64) {
  const a = hexToLinear(hexA), b = hexToLinear(hexB);
  const lut = new Float32Array(n * 3);
  const tmp = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    mixOklch(a, b, i / (n - 1), tmp);
    lut[i * 3] = tmp[0]; lut[i * 3 + 1] = tmp[1]; lut[i * 3 + 2] = tmp[2];
  }
  return lut;
}

/** Sample a ramp at t ∈ [0,1] (linear interpolation between entries) into out[off..off+2]. */
export function sampleRamp(lut, t, out, off = 0) {
  const n = lut.length / 3;
  const x = Math.min(1, Math.max(0, t)) * (n - 1);
  const i = Math.min(n - 2, x | 0), f = x - i;
  const j = i * 3;
  out[off] = lut[j] + (lut[j + 3] - lut[j]) * f;
  out[off + 1] = lut[j + 1] + (lut[j + 4] - lut[j + 1]) * f;
  out[off + 2] = lut[j + 2] + (lut[j + 5] - lut[j + 2]) * f;
  return out;
}

/** Hue (degrees) → a vivid linear color (OKLCH with high chroma, clipped to gamut). */
export function hueColor(deg, L = 0.7, C = 0.25, out = [0, 0, 0]) {
  // Convert an HSL-style hue to an OKLCH hue by going through sRGB once.
  const h = ((deg % 360) + 360) % 360 / 60;
  const x = 1 - Math.abs((h % 2) - 1);
  let r = 0, g = 0, b = 0;
  if (h < 1) { r = 1; g = x; } else if (h < 2) { r = x; g = 1; } else if (h < 3) { g = 1; b = x; }
  else if (h < 4) { g = x; b = 1; } else if (h < 5) { r = x; b = 1; } else { r = 1; b = x; }
  const lch = linearToOklch([srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)]);
  return oklchToLinear(L, C, lch[2], out);
}

/**
 * Environment palette: COLORS.ACCENTS, optionally pulled toward the song theme
 * hues (alternating A / B) so each song has its own mood. Returns a
 * Float32Array of 6 × rgb (linear).
 */
export function makePalette(theme) {
  const n = COLORS.ACCENTS.length;
  const pal = new Float32Array(n * 3);
  const tmp = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const acc = hexToLinear(COLORS.ACCENTS[i]);
    if (theme && Number.isFinite(theme.hueA) && Number.isFinite(theme.hueB)) {
      const th = hueColor(i % 2 === 0 ? theme.hueA : theme.hueB, 0.68, 0.26);
      mixOklch(acc, th, 0.5, tmp);
    } else {
      tmp[0] = acc[0]; tmp[1] = acc[1]; tmp[2] = acc[2];
    }
    pal[i * 3] = tmp[0]; pal[i * 3 + 1] = tmp[1]; pal[i * 3 + 2] = tmp[2];
  }
  return pal;
}

/** Smoothly cycle through a palette: position p (any real), wraps around. */
export function samplePalette(pal, p, out, off = 0) {
  const n = pal.length / 3;
  let x = p % n; if (x < 0) x += n;
  const i = x | 0, f = x - i, j = ((i + 1) % n) * 3, k = i * 3;
  const s = f * f * (3 - 2 * f);
  out[off] = pal[k] + (pal[j] - pal[k]) * s;
  out[off + 1] = pal[k + 1] + (pal[j + 1] - pal[k + 1]) * s;
  out[off + 2] = pal[k + 2] + (pal[j + 2] - pal[k + 2]) * s;
  return out;
}
