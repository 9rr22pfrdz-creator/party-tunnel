"""Cuts a piece of four songs and of their charts for the prototype (brani/ is not kept in the project). Run from the root of the project."""
import json, subprocess, os, sys
import numpy as np
from scipy.signal import butter, sosfiltfilt
def bass(mp3, a, b, bpm, down):
    """The blows of the bass one feels: at most two in a bar, each with its strength 0..1. They move the sky."""
    sr = 11025; x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{a}', '-t', f'{b - a}', '-i', mp3, '-ac', '1', '-ar', f'{sr}', '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32)
    h = sr // 100; e = lambda lo, hi: (lambda y: np.sqrt((y[:len(y) // h * h].reshape(-1, h) ** 2).mean(1) + 1e-9))(sosfiltfilt(butter(4, [lo, hi], 'band', fs=sr, output='sos'), x)); L = e(35, 120)
    up = np.array([max(0, L[i:i + 5].max() - L[max(0, i - 6):i + 1].min()) for i in range(len(L))]); beat = 60 / bpm; out = []
    for j, d in enumerate(down[:-1]):
        n = max(1, round((down[j + 1] - d) / beat * 2)); c = []
        for k in range(n):
            i = int((d - a + k * beat / 2) * 100); w = up[max(0, i - 3):i + 6]
            if len(w): c.append((float(w.max()) * float(L[i:i + 14].mean() if len(L[i:i + 14]) else 0) ** .5, max(0, i - 3 + int(w.argmax())) / 100, k))
        for half in (c[:n // 2], c[n // 2:]):
            if half: v, t, k = max(half, key=lambda q: q[0] * (1.25 if q[2] in (0, n // 2) else 1)); out.append([t, v, (1. if j % 4 == 0 else .82) if k == 0 else .62])
    top = np.percentile([v for _, v, _ in out], 85) or 1; r = []
    for t, v, w in out:
        k = min(1, v / top)
        if k > .28 and (not r or t - r[-1][0] > beat * .9): r.append([round(t, 2), round(k * w, 2)])
    return r
OUT = 'docs/prototipi/aspetto/brani'; os.makedirs(OUT, exist_ok=True)
PIECES = [('tramonto', 'moombahton', 32.4791, 16), ('arcade', 'chiptune', 77.9, 28), ('notte', 'phonk1', 22.1, 20), ('palco', 'electrohouse', 45.7, 20)]
for w, q in (('luna', 'afrohouse'), ('alieno', 'psytrance'), ('gemelli', 'synthwave'), ('stella', 'hardstyle'), ('nebulosa', 'dubstep')):      # from two bars before the first drop, about 37 seconds
    m = json.load(open(f'maps/{q}.hard.json')); PIECES.append((w, q, next(e['t'] for e in m['events'] if e['type'] == 'drop'), round(37 / (240 / m['bpm']))))
# the other songs of the night album: a quiet part, a rise, a drop, what follows and another drop. The last number: how many bars before the first drop it starts
PIECES = [q for q in PIECES if q[0] != 'notte'] + [('notte', 'phonk1', 22.1, 26, 8), ('scie', 'phonk2', 14.7, 29, 6), ('incrocio', 'bigbeat', 71.9, 24, 2), ('circuito', 'drumandbass', 21.9, 32, 10)]
only = sys.argv[1:]                                                            # python3 prepara.py scie circuito: only those
for w, s, drop, bars, *early in PIECES:
    if only and w not in only: continue
    m = json.load(open(f'maps/{s}.hard.json')); db = m['downbeats']; i = min(range(len(db)), key=lambda k: abs(db[k] - drop)) - (early[0] if early else 2)
    a = db[i]; b = min(db[min(len(db) - 1, i + 2 + bars)], m['duration']); out = {}; blows = bass(f'assets/audio/{s}.mp3', a, b, m['bpm'], [q for q in db if a - .01 <= q <= b + .01])
    for d in ('normal', 'hard', 'expert'):
        x = json.load(open(f'maps/{s}.{d}.json'))
        out[d] = {'difficulty': d, 'bpm': x['bpm'], 'leadTime': x['leadTime'], 'duration': round(b - a, 3), 'musicEnd': round(b - a, 3), 'first': 0.0, 'bass': blows, 'events': [{'t': round(e['t'] - a, 3), 'type': e['type']} for e in x['events'] if a - 0.1 <= e['t'] < b],
                  'notes': [{**n, 't': round(n['t'] - a, 4)} for n in x['notes'] if a + 0.8 < n['t'] < b - 0.35]}
    json.dump(out, open(f'{OUT}/{w}.json', 'w'), separators=(',', ':'))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{a}', '-t', f'{b - a}', '-i', f'assets/audio/{s}.mp3', '-af', f'afade=t=in:d=0.02,afade=t=out:st={b - a - 0.25}:d=0.25', '-b:a', '160k', '-map_metadata', '-1', f'{OUT}/{w}.mp3'], check=True)
    print(w, s, len(blows), 'blows', blows[:6], round(a, 2), round(b - a, 1), 's', {d: len(v['notes']) for d, v in out.items()}, os.path.getsize(f'{OUT}/{w}.mp3') // 1024, 'KB')
