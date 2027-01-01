#!/usr/bin/env python3
"""Party Tunnel - write down the tune of a song: the line people would hum, note by note, and how much each note counts.

    python3 tools/tune.py phonk1 DIR [--model nmp.onnx]     DIR = the separate tracks, as for tools/stems.py (run that one first)
    python3 tools/tune.py phonk1 [--bars 12-15]             prints what is already written
    python3 tools/tune.py chiptune --sheet                  takes the tune from tools/tunes/chiptune.txt, written by a person, instead of the machine's ear

Adds to analysis/parts/<song>.json the row `tune` (one character per 16th: . = nothing, 1-9 = how much the ear holds on to that note),
its pitches and its lengths in 16ths. This is the row a chart must let the player hear (docs/MAPPING.md, "the tune").

How: every track but drums, percussion and bass goes through Basic Pitch (Spotify, Apache 2.0, a small note transcriber:
`pip download --no-deps basic-pitch`, the model is basic_pitch/saved_models/icassp_2022/nmp.onnx inside the wheel), then on each 16th the
highest of the clearly heard notes that START there is kept. A note counts more when it is loud, when it lasts or is followed by a rest,
when it is higher than its neighbours, when it comes after a silence. An arpeggio on every 16th so keeps its accents only.
It is a machine's ear: wrong here and there, blind to rhymes and words. Where it disagrees with the recording, trust the recording:
write the tune down in tools/tunes/<song>.txt (`bar | step:note-length step:note ...`, `bar = bar` for a repeat) and run it with --sheet.
"""
import argparse
import json
import os
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import stems as ST  # noqa: E402

LOW, HIGH = 52, 98          # E3 .. D7: below it is the bass
FPS = 22050 / 256            # of the constant-Q picture
NFPS = 142 * 22050 / 36164  # of Basic Pitch: 142 frames for every 36164 samples


def heard(y, model):
    """Basic Pitch on a mono signal at 22050 Hz: (notes sounding, notes starting), frames x 88 keys from A0."""
    import onnxruntime as ort
    o = ort.SessionOptions()
    o.intra_op_num_threads = 2
    s = ort.InferenceSession(str(model), o, providers=['CPUExecutionProvider'])
    N, lap = 43844, 30 * 256
    hop, x, out = N - lap, np.concatenate([np.zeros(lap // 2, np.float32), y.astype(np.float32)]), ([], [])
    for a in range(0, len(x), hop):
        w = x[a:a + N]
        w = np.pad(w, (0, N - len(w)))[None, :, None]
        note, onset = s.run(['StatefulPartitionedCall:1', 'StatefulPartitionedCall:2'], {s.get_inputs()[0].name: w})
        out[0].append(note[0, 15:-15])
        out[1].append(onset[0, 15:-15])
    return tuple(np.concatenate(k) for k in out)


def tune_of(y, P, model):
    """On each 16th of P: weight 0-1, MIDI note, length in 16ths."""
    import librosa
    y = librosa.resample(y.astype(np.float32), orig_sr=ST.SR, target_sr=22050)
    y = y / (np.percentile(np.abs(y), 99.5) + 1e-9) * .5
    note, onset = heard(y, model)
    C = np.abs(librosa.cqt(y, sr=22050, hop_length=256, fmin=27.5, n_bins=88))
    loud = 20 * np.log10(np.maximum(C, 1e-6))
    loud = np.clip((loud - np.percentile(loud.max(0), 95) + 36) / 36, 0, 1).T          # 0 = 36 dB under the loud notes
    n = len(note)
    at = lambda t: int(round(t * NFPS))
    lo, hi = LOW - 21, HIGH - 21
    P = np.asarray(P)
    step = float(np.median(np.diff(P)))
    O = onset[:, lo:hi]
    f, p = np.nonzero((O[1:-1] > .3) & (O[1:-1] >= O[:-2]) & (O[1:-1] > O[2:]))           # every start of a note
    f, v = f + 1, O[f + 1, p]
    # the transcriber hears a little late or early: take away its usual distance from the 16ths
    near = lambda t: np.abs(P[:, None] - t[None]).argmin(0)
    d = f / NFPS - P[near(f / NFPS)]
    late = float(np.angle((v * np.exp(2j * np.pi * d / step)).sum()) * step / 2 / np.pi)
    S = np.zeros((len(P), hi - lo))
    for t, k, x in zip(f / NFPS - late, p, v):
        i = int(np.abs(P - t).argmin())
        c = int(round(P[i] * FPS))
        if abs(P[i] - t) < .55 * step and c + 6 < len(loud) and at(t) + 7 < n:
            held = note[at(t) + 1:at(t) + 7, lo + k].mean()
            if held > .2:
                S[i, k] = max(S[i, k], x * loud[c:c + 6, lo + k].mean())
    for i in range(1, len(P)):                                                             # the same start read twice
        S[i][S[i] < .8 * S[i - 1]] = 0
    w, who, long_ = np.zeros(len(P)), [None] * len(P), [0] * len(P)
    for i, t in enumerate(P):
        s = S[i]
        if s.max() < .16:
            continue
        k = max(j for j in np.flatnonzero(s >= .55 * s.max()))                           # the top voice among the clear ones
        e = at(t) + 3
        while e < n - 1 and note[e, lo + k] > .18 and onset[e, lo + k] < .5:
            e += 1
        w[i], who[i], long_[i] = s[k], k + LOW, max(1, round((e - at(t)) / NFPS / step))
    # a voice that only doubles the one before an octave away, or answers far below, is not the tune
    idx = [i for i in range(len(P)) if who[i]]
    for i in idx:
        near = [who[j] for j in idx if abs(j - i) <= 8]
        if who[i] < np.median(near) - 9:
            w[i] *= .45
    idx = [i for i in idx if w[i] > .12]
    out = weigh(w, who, idx)
    print('   starts read %+.0f ms from the 16ths' % (1000 * late))
    return out, who, [l if out[i] else 0 for i, l in enumerate(long_)]


def weigh(w, who, idx):
    """How much the ear holds on to each note: loud, followed by room, after a silence, above its neighbours. 0-1."""
    out = np.zeros(len(w))
    for q, i in enumerate(idx):
        prev, nxt = idx[q - 1] if q else -99, idx[q + 1] if q + 1 < len(idx) else 10 ** 6
        alone = min(nxt - i, 8) / 8                                                       # room after it: it rings
        new = min(i - prev, 6) / 6                                                        # silence before it
        top = float(q > 0 and who[i] > who[idx[q - 1]]) * .5 + float(q + 1 < len(idx) and who[i] > who[idx[q + 1]]) * .5
        out[i] = min(1, w[i] / .6) * (.35 + .3 * alone + .15 * new + .2 * top)
    ref = np.percentile(out[out > 0], 92) if (out > 0).any() else 1
    return np.clip(out / ref * .9, 0, .99)


def sheet(song, n):
    """tools/tunes/<song>.txt on n 16ths: weight, MIDI note, length."""
    bars = {}
    for i, line in enumerate((ST.ROOT / 'tools' / 'tunes' / (song + '.txt')).read_text().splitlines(), 1):
        line = '' if line.lstrip().startswith('#') else line.strip()
        if not line:
            continue
        b, sign, rest = line.partition('|' if '|' in line else '=')
        if sign == '=':
            bars[int(b)] = bars[int(rest)]
            continue
        bars[int(b)] = []
        for word in rest.split():
            m = ST.re.fullmatch(r'(\d+):([A-G]#?)(\d)(?:-(\d+))?', word)
            if not m or int(m[1]) > 15:
                raise SystemExit('tunes/%s.txt, line %d: cannot read "%s"' % (song, i, word))
            bars[int(b)].append((int(m[1]), ST.NAMES.index(m[2]) + 12 * (int(m[3]) + 1), int(m[4] or 1)))
    w, who, long_ = np.zeros(n), [None] * n, [0] * n
    for b, notes in bars.items():
        for s, p, l in notes:
            if 16 * b + s < n:
                w[16 * b + s], who[16 * b + s], long_[16 * b + s] = .6, p, l
    return weigh(w, who, list(np.flatnonzero(w))), who, long_


def write(song, w, who, long_):
    file = ST.OUT / (song + '.json')
    data = json.loads(file.read_text())
    nb = len(data['parts']['kick'])
    cut = lambda v, b: v[16 * b:16 * b + 16]
    data['parts']['tune'] = [''.join('.' if x < .1 else str(min(9, int(x * 10))) for x in cut(w, b)).ljust(16, '.') for b in range(nb)]
    for key, v in (('tune', who), ('tune length', long_)):
        name = (lambda p: ST.NAMES[p % 12] + str(p // 12 - 1)) if key == 'tune' else str
        data['pitch'][key] = [{str(i): name(p) for i, (p, x) in enumerate(zip(cut(v, b), cut(w, b))) if p and x >= .1} for b in range(nb)]
    file.write_text(json.dumps(data, indent=1, ensure_ascii=False) + '\n')
    return data


def read(song, folder, model):
    P = ST.bars_of(song)
    game = ST.load(ST.ROOT / 'assets' / 'audio' / (song + '.mp3'))
    raw = {}
    for f in sorted(Path(folder).iterdir()):
        m = ST.re.search(r'(?:^|\d[_ ]|[-(] ?)([A-Za-z_ ]+)\)?\.(mp3|wav|flac|m4a)$', f.name)
        if m:
            raw[m[1].replace('_', ' ').strip().lower()] = ST.load(f)
    n = max(map(len, raw.values()))
    pieces, alike = ST.lay_out(game, sum(np.pad(x, (0, n - len(x))) for x in raw.values()))
    T = {k: ST.lay(x, pieces, len(game)) for k, x in raw.items() if k not in ('drums', 'percussion', 'bass')}
    loud = {k: float(np.sqrt((x ** 2).mean())) for k, x in T.items()}
    mel = sum(x for k, x in T.items() if loud[k] > .03 * max(loud.values()))
    w, who, long_ = tune_of(mel, P, model)
    data = write(song, w, who, long_)
    print('%s: tracks %s, fit %.2f, %d notes in the tune, %d strong' % (song, ' '.join(T), alike, (w >= .1).sum(), (w >= .5).sum()))
    return data


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('song')
    ap.add_argument('folder', nargs='?')
    ap.add_argument('--bars', default='0-999')
    ap.add_argument('--sheet', action='store_true', help='the tune written by hand in tools/tunes/<song>.txt')
    ap.add_argument('--model', default=os.environ.get('BASIC_PITCH', 'nmp.onnx'))
    o = ap.parse_args()
    if o.sheet:
        n = 16 * len(json.loads((ST.OUT / (o.song + '.json')).read_text())['parts']['kick'])
        write(o.song, *sheet(o.song, n))
    data = read(o.song, o.folder, o.model) if o.folder else json.loads((ST.OUT / (o.song + '.json')).read_text())
    if o.folder:
        return
    a, _, b = o.bars.partition('-')
    keys = ('kick', 'drums-mid', 'tune')
    print('bar  ' + ' '.join('%-16s' % k for k in keys) + ' notes (step:note, long ones with their length)')
    for i in range(int(a), min(int(b or a) + 1, len(data['parts']['kick']))):
        L = data['pitch']['tune length'][i]
        print('%3d  ' % i + ' '.join(data['parts'][k][i] for k in keys) + ' '
              + ' '.join('%s:%s%s' % (s, p, '-' + L[s] if int(L.get(s, 1)) > 2 else '') for s, p in data['pitch']['tune'][i].items()))


if __name__ == '__main__':
    sys.exit(main())
