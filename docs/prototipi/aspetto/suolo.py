"""Grounds to fly over, that repeat without a seam. python3 suolo.py  → cielo/suolo_luna.webp, cielo/suolo_alieno.webp
Red and green: how the ground leans; blue: how light it is (Moon) or where it glows (alien world)."""
import os, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur
from scipy.spatial import cKDTree
D = os.path.dirname(os.path.abspath(__file__)) + '/cielo/'; S = 1536; R = np.random.default_rng(11); F = np.float32
fx, fy = np.meshgrid(np.fft.rfftfreq(S) * S, np.fft.fftfreq(S) * S); fr = np.hypot(fx, fy); fr[0, 0] = 1
def field(b, lo=1, hi=1e9):
    s = np.fft.irfft2(np.fft.rfft2(R.standard_normal((S, S))) * fr ** -b * (fr >= lo) * np.exp(-(fr / hi) ** 2), s=(S, S)); s -= s.mean(); return (s / s.std()).astype(F)
def save(n, H, k, B):
    gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * k; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * k; f = lambda g: .5 + .5 * g / np.sqrt(1 + g * g)
    Image.fromarray((np.stack([f(gx), f(gy), np.clip(B, 0, 1)], -1) * 255).astype('uint8')).save(D + n, quality=86, method=5); print(n, os.path.getsize(D + n) // 1024, 'KB')
# the Moon: craters of every size, the small ones without number
H = field(3.0, 1, 200) * .010 + field(2.6, 24, 300) * .00035; A = .55 + .10 * field(1.7); yy, xx = np.mgrid[0:S, 0:S].astype(F) / S
for r0, r1, n in ((.085, .15, 5), (.04, .08, 16), (.018, .04, 60), (.008, .018, 230), (.0035, .008, 1500)):
    for _ in range(n):
        r = r0 * (r1 / r0) ** R.random(); cx, cy = R.random(2); w = int(r * 3 * S) + 2; ix = np.arange(int(cx * S) - w, int(cx * S) + w); iy = np.arange(int(cy * S) - w, int(cy * S) + w); X, Y = np.meshgrid(ix / S - cx, iy / S - cy)
        wob = 1 + .025 * np.sin(np.arctan2(Y, X) * 5 + r * 999) + .02 * np.sin(np.arctan2(Y, X) * 9 + r * 1999); d = np.hypot(X, Y) / r * wob; old = R.random(); dep = r * .20 * (.25 + .75 * old * old)
        h = np.where(d < 1, np.maximum(d ** 2.4, .16) - 1, 0) * dep + np.exp(-((d - 1.02) / np.where(d < 1, .13, .34)) ** 2) * dep * .34
        if r > .06: h += np.exp(-(d / .17) ** 2) * dep * .55
        g = np.ix_(iy % S, ix % S); np.add.at(H, g, h) if w * 2 > S else H.__setitem__(g, H[g] * np.where(d < 1, .55 + .45 * np.clip(d, 0, 1) ** 4, 1) + h)
        if old > .8 and r < .06: A[g] += np.exp(-np.maximum(d - .6, 0) * 1.6) * .22 * (.5 + .5 * np.sin(np.arctan2(Y, X) * 13 + r * 5000) ** 2)
save('suolo_luna.webp', blur(H, .6, mode='wrap').astype(F), S * .55, A * .8 + .05)
# the alien world: plates pushed up by something bright that flows below
w1, w2 = field(2.6, 1, 40) * .020, field(2.6, 1, 40) * .020; P = np.stack([(xx + w1) % 1, (yy + w2) % 1], -1).reshape(-1, 2)
def cells(n):
    q = R.random((n, 2)); d, i = cKDTree(q, boxsize=1).query(P, k=2, workers=3); return ((d[:, 1] - d[:, 0]).reshape(S, S) * n ** .5).astype(F), i[:, 0].reshape(S, S)
c1, i1 = cells(90); c2, i2 = cells(900); c3, _ = cells(7000); big = field(2.3, 1, 90); lift = R.random(90).astype(F)[i1]; m = 1 / (1 + np.exp(-big * 3))                       # m: 1 mountains, 0 plains
riv = np.exp(-np.abs(field(2.4, 2, 60)) * 26) 
H = m * (.022 * np.clip(1 - np.abs(field(2.7, 4, 260)) * .8, -1, 1) + .012 * big) + (1 - m) * (np.minimum(c1 * 5, 1) * (.010 + .012 * lift) + np.minimum(c2 * 4, 1) * .0035 + np.minimum(c3 * 4, 1) * .0009) - riv * .012 + field(2.6, 30, 300) * .0003
G = np.exp(-c1 * 11) * (.35 + .65 / (1 + np.exp(-4 * field(2., 2, 30)))) * (1 - m * .8) + .42 * np.exp(-c2 * 9) * np.clip(field(2., 2, 30), 0, 1) * (1 - m) + riv * .95; G = np.clip(G + blur(G, 9, mode='wrap') * .35, 0, 1)
save('suolo_alieno.webp', blur(H, .8, mode='wrap').astype(F), S * .50, G)
