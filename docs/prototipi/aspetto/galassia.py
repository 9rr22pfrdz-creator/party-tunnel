"""Paints a classic spiral galaxy seen from above (the page tilts it). python3 galassia.py [size] [out]
Values are stored as square roots, so the dark parts keep their detail; the shader squares them."""
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur
from concurrent.futures import ThreadPoolExecutor
S = int(sys.argv[1]) if len(sys.argv) > 1 else 2560; OUT = sys.argv[2] if len(sys.argv) > 2 else __file__.rsplit('/', 1)[0] + '/cielo/galassia.webp'
R = np.random.default_rng(5); T = R.random((1 << 16,)).astype(np.float32); F = np.float32
def noise(x, y, z):
    X, Y, Z = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32), np.floor(z).astype(np.int32); f = lambda t, i: (lambda u: u * u * u * (u * (u * 6 - 15) + 10))((t - i).astype(F))
    u, v, w = f(x, X), f(y, Y), f(z, Z); h = lambda a, b, c: T[((X + a) * 73856093 ^ (Y + b) * 19349663 ^ (Z + c) * 83492791) & 65535]; m = lambda a, b, t: a + (b - a) * t
    return m(m(m(h(0, 0, 0), h(1, 0, 0), u), m(h(0, 1, 0), h(1, 1, 0), u), v), m(m(h(0, 0, 1), h(1, 0, 1), u), m(h(0, 1, 1), h(1, 1, 1), u), v), w)
def fb(p, o, ridge=False, g=.5):
    x, y, z = p; a, s, n, w = .5, 0., 0., 1.
    for i in range(o):
        k = noise(x, y, z)
        if ridge: k = 1 - abs(k * 2 - 1); k = k * k * w; w = np.clip(k * 1.7, 0, 1)
        s = s + a * k; n += a; a *= g; x, y, z = (.8 * y + .6 * z) * 2.03 + 7.1, (-.8 * x + .36 * y - .48 * z) * 2.03 + 3.7, (-.6 * x - .48 * y + .64 * z) * 2.03 + 9.2
    return (s / n).astype(F)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def strip(y0, y1):
    y, x = np.mgrid[y0:y1, 0:S].astype(F); x = (x + .5) / S * 2 - 1; y = 1 - (y + .5) / S * 2; r0 = np.hypot(x, y)
    P = lambda k, o=0.: (x * k + o, y * k - o, np.full_like(x, 1.7 + o)); wx, wy = fb(P(2.2), 5) - .5, fb(P(2.2, 9.), 5) - .5; vx, vy = fb(P(9., 3.), 5) - .5, fb(P(9., 21.), 5) - .5; q = sm(.02, .35, r0)
    X, Y = x + wx * .15 * q + vx * .035 * q, y + wy * .15 * q + vy * .035 * q; r = np.hypot(X, Y) + 1e-4; a = np.arctan2(Y, X); l = np.log(r); ph = 2 * a - 5.4 * l + .5; ph2 = 2 * a - 3.6 * l + 2.1
    arm = np.exp((1.0 + 2.2 * sm(.1, .5, r)) * (np.cos(ph) - 1)); spur = np.exp(5 * (np.cos(ph2 * 1.) - 1)) * sm(.24, .5, r) * .42; twin = np.exp(6 * (np.cos(ph + 2.5) - 1)) * sm(.3, .55, r) * .35
    A = np.maximum(np.maximum(arm, spur), twin); disc = np.exp(-r * 3.1) * sm(1.0, .62, r0) * (1 + .5 * wx)
    c = lambda k, z, p=ph: (np.cos(p) * k, np.sin(p) * k, l * z)                                       # noise that runs along the arms
    n1, n2, n3 = fb(c(2.2, 5.), 8), fb(P(16., 5.), 7), fb(P(60., 2.), 4); clump = sm(.44, .80, fb(P(34., 8.), 6)); gas = A * (.10 + 2.3 * n1 * n1 * (.25 + 1.5 * n2) + .9 * clump * n1) + .09 * (.3 + 1.4 * n2 * n3 * 2)
    # dust: long threads on the inner side of each arm, with feathers that cross it
    f1, f2, f3 = fb(c(1.9, 5.2), 9, True, .60), fb((np.cos(ph2 - 1.2 * l) * 5, np.sin(ph2 - 1.2 * l) * 5, l * 9.), 8, True, .56), fb(P(13., 14.), 8, True, .58)
    side = .10 + np.exp(4.2 * (np.cos(ph + .95) - 1)) + .30 * np.exp(3 * (np.cos(ph2 + 1.) - 1)) * sm(.25, .5, r); tau = side * (4.6 * sm(.24, .66, f1) * (.12 + 1.5 * f3) + 3.0 * sm(.26, .64, f2) * (.1 + 1.4 * f3) + 1.1 * sm(.3, .6, f3)) * sm(.015, .13, r) * sm(1., .7, r0) * (.35 + .65 * sm(.5, .16, r) + .25)
    warm, white, blue = np.array([1., .69, .38], F), np.array([.78, .66, 1.], F), np.array([.26, .52, 1.], F); k = sm(.06, .42, r)[..., None]; young = np.clip(A * 1.4 * sm(.12, .4, r), 0, 1)[..., None]
    old = warm * (1 - k) + white * .55 * k; I = disc[..., None] * (old * (.30 + .25 * n2[..., None]) + (old * (1 - young) + blue * 1.5 * young) * gas[..., None] * 2.3)
    I += warm * (np.exp(-(r0 / .050) ** 1.1) * 1.5 + np.exp(-(r0 / .15) ** 1.0) * .62)[..., None]
    knots = sm(.58, .80, fb(P(30., 31.), 7)) * (arm + .5 * spur) ** 1.2 * sm(.13, .26, r) * disc; I += (np.array([1., .20, .36], F) * knots[..., None] * 5.5 + np.array([1., .8, .9], F) * (knots ** 2)[..., None] * 22)
    I *= np.exp(-tau[..., None] * np.array([.62, 1.0, 1.42], F)); return I.astype(F), (A * disc * np.exp(-tau)).astype(F), sm(.1, .4, r).astype(F)
n = 16; e = np.linspace(0, S, n + 1).astype(int)
with ThreadPoolExecutor(3) as ex: Q = list(ex.map(lambda i: strip(e[i], e[i + 1]), range(n)))
I, D, K = (np.concatenate([q[j] for q in Q]) for j in range(3)); D = np.clip(D, 0, None); k = S / 2560
# stars: many faint ones that follow the light, fewer blue clusters on the arms
for cnt, pw, lum, br, tint in ((1500000, .9, .55, .55, (1., .86, .72)), (420000, 1.7, 1.5, .6, (.55, .74, 1.)), (22000, 2.2, 10., 1.0, (.62, .80, 1.)), (1500, 2.6, 60., 1.5, (.80, .90, 1.))):
    p = (D ** pw * (K if pw > 1 else 1)).ravel(); cs = np.cumsum(p, dtype=np.float64); at = np.searchsorted(cs, R.random(int(cnt * k * k)) * cs[-1]); m = np.bincount(at, weights=lum * (R.random(len(at)) ** 5 + .06), minlength=S * S).reshape(S, S).astype(F)
    I += blur(m, br * k)[..., None] * np.array(tint, F) * .30
I += np.stack([blur(I[..., j], 16 * k) for j in range(3)], -1) * .16; I *= 1.5; m = I.max(-1, keepdims=True); I = I / np.maximum(m, 1e-6) * (1 - np.exp(-m * .92)); I = np.sqrt(np.clip(I, 0, 1))
im = Image.fromarray((I * 255 + R.random(I.shape) * .8).clip(0, 255).astype('uint8')); im.save(OUT, quality=88, method=6) if OUT.endswith('webp') else im.save(OUT)
