#!/usr/bin/env python3
"""Generate the Party Tunnel app icons (PNG) with Pillow.

Motif: a psychedelic neon tunnel (twisting rounded frames that recede toward a
glowing portal) with a magenta note cube and a white arrow in front.
Rendered at 4x and downsampled for clean anti-aliasing.

Usage: python3 generate_icons.py  (writes icon-180/192/512.png, favicon-32.png next to this file)
"""
import colorsys
import math
import os

from PIL import Image, ImageChops, ImageDraw, ImageFilter

BG = (5, 1, 13)
ACCENTS = ['#7b2cff', '#ff2ec4', '#00e5ff', '#b6ff00', '#ff7a00', '#ffe600']
MAGENTA = (255, 31, 180)
OUT_DIR = os.path.dirname(os.path.abspath(__file__))


def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def rounded_square_points(cx, cy, half, radius, angle, steps=10):
    """Polygon approximating a rounded square, rotated by `angle` (radians)."""
    pts = []
    r = min(radius, half)
    inner = half - r
    corners = [(inner, inner, 0), (-inner, inner, 90), (-inner, -inner, 180), (inner, -inner, 270)]
    for (ox, oy, a0) in corners:
        for i in range(steps + 1):
            a = math.radians(a0 + 90 * i / steps)
            x = ox + r * math.cos(a)
            y = oy + r * math.sin(a)
            ca, sa = math.cos(angle), math.sin(angle)
            pts.append((cx + x * ca - y * sa, cy + x * sa + y * ca))
    return pts


def glow_layer(size, draw_fn, blur):
    layer = Image.new('RGB', (size, size), (0, 0, 0))
    draw_fn(ImageDraw.Draw(layer))
    return layer.filter(ImageFilter.GaussianBlur(blur))


def render(px):
    S = px * 4  # supersample
    c = S / 2
    img = Image.new('RGB', (S, S), BG)

    # Deep radial haze (purple → black)
    haze = Image.new('RGB', (S, S), (0, 0, 0))
    hd = ImageDraw.Draw(haze)
    for i in range(40, 0, -1):
        t = i / 40
        col = tuple(int(v * (1 - t) ** 1.6) for v in (90, 20, 150))
        r = S * 0.72 * t
        hd.ellipse([c - r, c - r, c + r, c + r], fill=col)
    img = ImageChops.add(img, haze.filter(ImageFilter.GaussianBlur(S * 0.02)))

    # Tunnel frames: geometric recession + twist, colors cycling through the accents.
    frames = 16
    def draw_frames(d, width_scale, bright):
        for k in range(frames):
            depth = k / (frames - 1)
            half = S * 0.66 * (0.80 ** k)
            if half < S * 0.035:
                continue
            ang = math.radians(7.5 * k)
            col = hex_rgb(ACCENTS[k % len(ACCENTS)])
            fade = (1 - depth) ** 0.6 * bright
            col = tuple(int(v * fade) for v in col)
            w = max(2, int(S * 0.020 * (0.84 ** k) * width_scale))
            pts = rounded_square_points(c, c, half, half * 0.32, ang)
            d.line(pts + [pts[0]], fill=col, width=w, joint='curve')

    img = ImageChops.add(img, glow_layer(S, lambda d: draw_frames(d, 3.2, 0.85), S * 0.018))
    img = ImageChops.add(img, glow_layer(S, lambda d: draw_frames(d, 1.0, 1.0), S * 0.002))

    # Portal glow at the vanishing point
    def portal(d):
        for i in range(24, 0, -1):
            t = i / 24
            r = S * 0.09 * t
            h = (0.83 + 0.25 * (1 - t)) % 1
            rr, gg, bb = colorsys.hsv_to_rgb(h, 0.7, 1 - t * 0.6)
            d.ellipse([c - r, c - r, c + r, c + r], fill=(int(rr * 255), int(gg * 255), int(bb * 255)))
    img = ImageChops.add(img, glow_layer(S, portal, S * 0.03))

    # Note cube (front), slightly below center
    cy = c + S * 0.08
    half = S * 0.17
    cube_glow = glow_layer(S, lambda d: d.rounded_rectangle(
        [c - half * 1.05, cy - half * 1.05, c + half * 1.05, cy + half * 1.05],
        radius=half * 0.36, fill=MAGENTA), S * 0.05)
    img = ImageChops.add(img, cube_glow)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([c - half, cy - half, c + half, cy + half], radius=half * 0.34,
                        fill=(30, 4, 34), outline=MAGENTA, width=int(S * 0.018))
    # Inner bevel highlight
    ih = half * 0.80
    d.rounded_rectangle([c - ih, cy - ih, c + ih, cy + ih], radius=ih * 0.30,
                        outline=(120, 20, 95), width=int(S * 0.006))
    # White chevron pointing down (cut direction), with glow
    cw = half * 0.62
    chev = [(c - cw, cy - cw * 0.42), (c, cy + cw * 0.50), (c + cw, cy - cw * 0.42)]
    img = ImageChops.add(img, glow_layer(S, lambda dd: dd.line(chev, fill=(255, 190, 240), width=int(S * 0.07), joint='curve'), S * 0.02))
    d = ImageDraw.Draw(img)
    d.line(chev, fill=(255, 255, 255), width=int(S * 0.05), joint='curve')
    for p in (chev[0], chev[2]):
        r = S * 0.025
        d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=(255, 255, 255))

    return img.resize((px, px), Image.LANCZOS)


def main():
    base = render(512)
    base.save(os.path.join(OUT_DIR, 'icon-512.png'), optimize=True)
    for size in (192, 180):
        render(size).save(os.path.join(OUT_DIR, 'icon-%d.png' % size), optimize=True)
    base.resize((32, 32), Image.LANCZOS).save(os.path.join(OUT_DIR, 'favicon-32.png'), optimize=True)
    print('icons written to', OUT_DIR)


if __name__ == '__main__':
    main()
