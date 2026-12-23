#!/usr/bin/env python3
"""Party Tunnel - read the separate tracks of a song: which instrument strikes on which 16th.

    python3 tools/stems.py phonk1 DIR          writes analysis/parts/phonk1.json and prints it
    python3 tools/stems.py phonk1              prints the saved file again (no tracks needed)
    python3 tools/stems.py phonk1 --bars 12-15

DIR holds the tracks as Suno gives them ("Get Stems": 0_Drums.mp3, 1_Bass.mp3 ... any prefix that ends in a digit and _, or in -). They are NOT in
the repository and must not be added. The tracks belong to the song as downloaded; the game plays an edited copy
(tools/song_edits.json), so they are laid on assets/audio/<song>.mp3: same start, same jump.

What comes out, for every bar of the game's song, one character per 16th (. = nothing, 1-9 = how hard it strikes):
    kick, clap, hat     from the drums track (30-120 Hz, 1.2-5 kHz, 8-16 kHz)
    bass                from the bass track
    one row per other track, and melody = all of them together, with the pitch of each stroke
    lead                the note that was NOT there a 16th before, with its pitch. When an arpeggio or a repeated note fills
                        every 16th, `melody` is full and this row still shows the tune (synthwave). When the tune is
                        struck note by note (phonk1), `melody` is the better row
The names of the tracks are not reliable (phonk1: part of the cowbell is inside "Drums"): look at `drums-mid`, the
middle of the drums track, and trust your eyes when it strikes together with the melody.
"""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'analysis' / 'parts'
SR = 44100
HOP = 110
NAMES = 'C C# D D# E F F# G G# A A# B'.split()


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def lag_of(piece, whole):
    """Where `piece` starts inside `whole` (samples, may be negative), and how alike they are (0-1)."""
    import scipy.signal as ss
    c = ss.fftconvolve(whole, piece[::-1])
    i = int(np.argmax(c))
    at = i - (len(piece) - 1)
    seg = whole[max(0, at):at + len(piece)]
    return at, float(c[i] / (np.linalg.norm(piece) * np.linalg.norm(seg) + 1e-9))


def lay_out(song, total):
    """The tracks' own time for each moment of the game's song: [(from sample, shift)], pieces in order."""
    n = min(len(song), 20 * SR)
    a, ca = lag_of(song[SR:SR + n], total)
    first = a - SR
    tail = song[-(n + 2 * SR):-2 * SR]
    b, cb = lag_of(tail, total)
    second = b - (len(song) - n - 2 * SR)
    if abs(second - first) < 0.01 * SR:
        return [(0, first)], min(ca, cb)
    # one jump: the switch is where the first copy stops being the better one
    step = SR // 20
    err = []
    for s in range(0, len(song) - step, step):
        x = song[s:s + step]
        e = []
        for sh in (first, second):
            y = total[max(0, s + sh):s + sh + step]
            e.append(float(((x - y) ** 2).sum()) if s + sh >= 0 and len(y) == step else float((x ** 2).sum()) * 2)
        err.append(e)
    e = np.array(err)
    cost = np.concatenate([[0], np.cumsum(e[:, 0])]) + (e[:, 1].sum() - np.concatenate([[0], np.cumsum(e[:, 1])]))
    return [(0, first), (int(np.argmin(cost)) * step, second)], min(ca, cb)


def lay(x, pieces, n):
    out = np.zeros(n)
    for (s, sh), e in zip(pieces, [p[0] for p in pieces[1:]] + [n]):
        i = np.arange(s, e) + sh
        ok = (i >= 0) & (i < len(x))
        out[s:e][ok] = x[i[ok]]
    return out


def rises(y, lo, hi, n=1024, w=3):
    """How much the band lo-hi grows, frame by frame (HOP samples)."""
    import librosa
    Z = np.abs(librosa.stft(y.astype(np.float32), n_fft=n, hop_length=HOP))
    f = librosa.fft_frequencies(sr=SR, n_fft=n)
    ref = np.percentile(Z.max(0), 99) + 1e-9
    L = np.log1p(30 * Z[(f >= lo) & (f < hi)] / ref)
    return np.concatenate([np.zeros(w), np.maximum(0, L[:, w:] - L[:, :-w]).sum(0)])


def strikes(d, P):
    """The strongest rise around each 16th, 0-1."""
    v = np.zeros(len(P))
    for i, t in enumerate(P):
        s = d[max(0, int((t - .035) * SR / HOP)):int((t + .045) * SR / HOP)]
        if len(s):
            v[i] = s.max()
    return np.clip(v / (np.percentile(v[v > 0], 97) if (v > 0).any() else 1), 0, 1)


def pitches(y, P, v):
    """MIDI note right after each stroke (harmonic sum over 110 ms), None where nothing strikes."""
    n = 8192
    win, f = np.hanning(int(.11 * SR)), np.fft.rfftfreq(n, 1 / SR)
    out = []
    for t, s in zip(P, v):
        i = int((t + .02) * SR)
        x = y[i:i + len(win)]
        if s < .3 or len(x) < len(win):
            out.append(None)
            continue
        Z = np.log1p(np.abs(np.fft.rfft(x * win, n)))
        best = max(range(40, 97), key=lambda m: sum(Z[np.argmin(abs(f - 440 * 2 ** ((m - 69) / 12) * k))] / k ** .5 for k in (1, 2, 3, 4, 5)))
        out.append(best)
    return out


def new_notes(y, P, lo=48, hi=84):
    """The note that comes in on each 16th: how much the one that grows most (with its octaves and its fifth) grows
    from just before the 16th to just after it, 0-1, and which one it is (MIDI). A note struck again hardly grows."""
    import librosa
    sr, hop = SR // 2, 128
    C = np.abs(librosa.cqt(librosa.resample(y.astype(np.float32), orig_sr=SR, target_sr=sr), sr=sr, hop_length=hop,
                           fmin=librosa.midi_to_hz(lo), n_bins=2 * (hi + 24 - lo), bins_per_octave=24))[::2]
    L = np.log1p(30 * C / (np.percentile(C.max(0), 99) + 1e-9))
    mean = lambda a, b: L[:, int(max(0, a) * sr / hop):int(max(0, b) * sr / hop) + 1].mean(1)
    v, who = np.zeros(len(P)), []
    for i, t in enumerate(P):
        if t + .12 < len(y) / SR:
            d = np.maximum(0, mean(t + .035, t + .12) - mean(t - .075, t - .015))
            s = sum(w * d[k:k + hi - lo] for k, w in ((0, 1), (12, .7), (19, .4), (24, .4)))
            v[i] = s.max()
        who.append(lo + int(np.argmax(s)) if v[i] else None)
    v = np.clip(v / (np.percentile(v, 97) or 1), 0, 1)
    return v, [m if x >= .3 else None for m, x in zip(who, v)]


def bars_of(song):
    a = json.loads((ROOT / 'analysis' / (song + '.json')).read_text())
    P = np.array(a['grid']['pulses'])
    return P[int(np.argmin(np.abs(P - a['downbeats'][0]))):]


def read(song, folder):
    P = bars_of(song)
    game = load(ROOT / 'assets' / 'audio' / (song + '.mp3'))
    raw = {}
    for f in sorted(Path(folder).iterdir()):
        m = re.search(r'(?:^|\d[_ ]|[-(] ?)([A-Za-z_ ]+)\)?\.(mp3|wav|flac|m4a)$', f.name)     # 0_Lead_Vocals.mp3 -> lead vocals
        if m:
            raw[m[1].replace('_', ' ').strip().lower()] = load(f)
    if 'drums' not in raw or len(raw) < 2:
        raise SystemExit('%s: no "Drums" track among %s' % (folder, sorted(raw)))
    n = max(map(len, raw.values()))
    total = sum(np.pad(x, (0, n - len(x))) for x in raw.values())
    pieces, alike = lay_out(game, total)
    T = {k: lay(x, pieces, len(game)) for k, x in raw.items()}
    s = sum(T.values())
    left = float(((game - s * (game @ s) / (s @ s)) ** 2).sum() / (game ** 2).sum())
    print('%s: %d tracks, start %+.1f ms%s, what the tracks do not explain: %.0f %%' % (
        song, len(T), 1000 * pieces[0][1] / SR,
        '' if len(pieces) < 2 else ', jump at %.2f s back %.2f s' % (pieces[1][0] / SR, (pieces[0][1] - pieces[1][1]) / SR), 100 * left))
    if left > .25:
        raise SystemExit('the tracks do not fit the song: other song, or another version of it')
    loud = {k: float(np.sqrt((x ** 2).mean())) for k, x in T.items()}
    tuned = [k for k in T if k not in ('drums', 'percussion', 'bass') and loud[k] > .03 * max(loud.values())]
    rows = {'kick': strikes(rises(T['drums'], 30, 120), P), 'clap': strikes(rises(T['drums'], 1200, 5000), P),
            'hat': strikes(rises(T['drums'], 8000, 16000), P), 'drums-mid': strikes(rises(T['drums'], 550, 1100), P)}
    if 'percussion' in T:
        rows['percussion'] = strikes(rises(T['percussion'], 200, 8000), P)
    if 'bass' in T:
        rows['bass'] = strikes(rises(T['bass'], 30, 250), P)
    mel = sum(T[k] for k in tuned) if tuned else np.zeros(len(game))
    rows['melody'] = strikes(rises(mel, 250, 6000), P)
    rows['lead'], lead = new_notes(mel, P)
    for k in tuned:
        rows[k] = strikes(rises(T[k], 250, 6000), P) * min(1, 3 * loud[k] / max(loud[q] for q in tuned))
    notes = {'melody': pitches(mel, P, rows['melody']), 'lead': lead}
    if 'bass' in T:
        notes['bass'] = pitches(T['bass'], P, rows['bass'])
    nb = -(-len(P) // 16)
    digit = lambda v: ''.join('.' if x < .15 else str(min(9, int(x * 10))) for x in v).ljust(16, '.')
    data = {'song': song, 'about': 'strokes per 16th, one string per bar from bar 0 (tools/stems.py); pitch: step -> note',
            'unexplained': round(left, 3), 'loudness': {k: round(v, 3) for k, v in loud.items()},
            'parts': {k: [digit(v[16 * b:16 * b + 16]) for b in range(nb)] for k, v in rows.items()},
            'pitch': {k: [{str(i): NAMES[p % 12] + str(p // 12 - 1) for i, p in enumerate(v[16 * b:16 * b + 16]) if p} for b in range(nb)]
                      for k, v in notes.items()}}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / (song + '.json')).write_text(json.dumps(data, indent=1, ensure_ascii=False) + '\n')
    return data


def show(data, first, last):
    P = bars_of(data['song'])
    keys = list(data['parts'])
    tune = 'lead' if 'lead' in data['pitch'] else 'melody'
    print('bar    s  ' + ' '.join('%-16s' % k for k in keys) + ' %s notes' % tune)
    for b in range(first, min(last + 1, len(data['parts'][keys[0]]))):
        print('%3d %5.1f ' % (b, P[min(16 * b, len(P) - 1)]) + ' '.join(data['parts'][k][b] for k in keys)
              + ' ' + ' '.join('%s:%s' % x for x in data['pitch'][tune][b].items()))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('song')
    ap.add_argument('folder', nargs='?')
    ap.add_argument('--bars', default='0-999')
    o = ap.parse_args()
    data = read(o.song, o.folder) if o.folder else json.loads((OUT / (o.song + '.json')).read_text())
    a, _, b = o.bars.partition('-')
    show(data, int(a), int(b or a))


if __name__ == '__main__':
    sys.exit(main())
