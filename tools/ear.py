#!/usr/bin/env python3
"""Party Tunnel - does a chart sound like its song? What the validator cannot see: the pace of the cuts, the tune, the last stroke.

    python3 tools/ear.py                    all songs, one line per chart
    python3 tools/ear.py nudisco            the five charts of a song, and where they miss the aims
    python3 tools/ear.py nudisco.easy --bars       phrase by phrase: the tune, the drums, the cuts (x = a cut that stands on neither)
    python3 tools/ear.py nudisco.easy --sound F.mp3      the song with a tick on every cut (--alone, --half)
    python3 tools/ear.py nudisco --check    exit status 1 if an aim is missed without a line `# ear: <word> - <reason>` in the score

The words and the aims are explained in docs/CHARTING.md; a word explained in the score (`last` in the one of expertplus) is no longer held against the chart. They come from 50 well-loved maps of Beat Saber measured with the same ear.
Needs analysis/parts/<song>.json with the row `tune` (tools/stems.py, then tools/tune.py). Everything here is an estimate: a reason beats a number.
"""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
LEVELS = ['easy', 'normal', 'hard', 'expert', 'expertplus', 'insane']
AIMS = {  # word: (aim per level, +1 = at least / -1 = at most, what it is)
    'pace': ((.50, .50, .45, .45, .45, .40), 1, 'cuts that wait as long as the one before them'),
    'beat': ((.75, .60, .45, .35, .30, .25), 1, 'cuts on the beat'),
    'tune': ((.60, .60, .55, .50, .50, .45), 1, 'cuts on a strong note of the tune, where there is one'),
    'hook': ((.25, .40, .55, .65, .75, .85), 1, 'strongest notes of the tune that are cut'),
    'lost': ((.05, .08, .10, .12, .20, .30), -1, 'cuts on neither the tune nor a clear drum'),
    # since version 3 of the guide, from 110 well-loved maps against 138 disliked ones: the rhythm of BOTH thumbs together
    'again': ((.60, .55, .50, .45, .45, .45), 1, 'bars whose rhythm, both thumbs together, is that of the bar 1, 2, 4 or 8 before'),
    'swell': ((.17, .18, .18, .19, .19, .19), 1, 'swing of the density from calm to full (spread of the cuts per four bars over their mean)'),
    'runs': ((0, 0, .40, .45, .60, .60), 1, 'runs of 16ths that start on an 8th'),
}
SINCE3 = ('again', 'swell', 'runs')      # asked only of a score that says `# charting: 3`

LATE = .4        # a later stroke this sharp against the last cut one is heard as the real end of the song


def steps_of(song):
    a = json.loads((ROOT / 'analysis' / (song + '.json')).read_text())
    P = np.array(a['grid']['pulses'])
    return P[int(np.argmin(np.abs(P - a['downbeats'][0]))):]


def rows_of(song):
    p = json.loads((ROOT / 'analysis' / 'parts' / (song + '.json')).read_text())['parts']
    if 'tune' not in p:
        raise SystemExit('%s: no row `tune`, run tools/tune.py' % song)
    return {k: np.array([0 if c == '.' else int(c) for x in v for c in x.ljust(16, '.')]) for k, v in p.items()}


def read(song, level, file=None):
    m = json.loads(Path(file or ROOT / 'maps' / ('%s.%s.json' % (song, level))).read_text())
    P, R = steps_of(song), rows_of(song)
    t = np.array(sorted({n['t'] for n in m['notes']}))
    at = np.array(sorted({int(np.abs(P - x).argmin()) for x in t}))
    n = len(R['tune'])
    at = at[at < n]
    strong, top = R['tune'] >= 5, R['tune'] >= 7
    drum = np.maximum(R['kick'], np.maximum(R['clap'], R['drums-mid'])) >= 5
    hit = np.zeros(n, bool)
    hit[at] = True
    sings = np.repeat([strong[b:b + 16].sum() >= 2 for b in range(0, n, 16)], 16)[:n]        # bars where there is a tune to follow
    first = np.arange(n) < at[0]
    lost = ~strong[at] & ~(drum[at] & (at % 2 == 0))
    gap = np.diff(at)
    v = dict(pace=np.mean(gap[1:] == gap[:-1]), beat=np.mean(at % 4 == 0), tune=np.mean(strong[at][sings[at]]) if sings[at].any() else 1.,
             hook=hit[top & ~first].mean() if (top & ~first).any() else 1., lost=np.mean(lost), **together(at))
    return dict(v, perS=len(t) / (t[-1] - t[0]), at=at, lost_at=at[lost], R=R, last=t[-1], map=m)


def together(at):
    """The rhythm of the two thumbs as one line, `at` = its 16ths: does it come back, does it swell, do its fast runs start where a hand expects."""
    lo = at[0] // 16
    B = [frozenset() for _ in range(at[-1] // 16 - lo + 1)]
    for x in at:
        B[x // 16 - lo] |= {x % 16}
    again = [any(i >= k and B[i - k] == b for k in (1, 2, 4, 8)) for i, b in enumerate(B) if b]
    four = np.array([sum(map(len, B[i:i + 4])) for i in range(-lo % 4, len(B) - 3, 4)], float)
    four = four[four > 0]
    step = np.diff(at) == 1
    start = at[:-1][step & ~np.r_[False, step[:-1]]]
    return dict(again=np.mean(again), swell=four.std() / four.mean() if len(four) else 1., runs=np.mean(start % 2 == 0) if len(start) >= 6 else 1.)


def after_last(song, last):
    """Strokes of the finished song after the last cut: [(seconds after it, how sharp against it)]. A stroke is a sudden rise in many bands."""
    sr, n, h = 22050, 1024, 220
    y = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-ss', '%.3f' % (last - 1), '-i', str(ROOT / 'assets' / 'audio' / (song + '.mp3')),
                                      '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32)
    X = np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(np.pad(y, n // 2), n)[::h] * np.hanning(n), axis=1))
    edges = np.unique(np.geomspace(2, n // 2, 30).astype(int))
    B = np.stack([X[:, a:b].max(1) for a, b in zip(edges, edges[1:])], 1)
    B = np.sqrt(B / B.max())
    rise = np.maximum(0, B[4:] - B[:-4]).sum(1)                       # over 40 ms
    at = lambda s: int(round((s + 1) * sr / h)) - 2
    ref = rise[at(-.06):at(.07)].max()
    return [(round((i + 2) * h / sr - 1, 2), round(float(rise[i] / ref), 2)) for i in range(at(.1), len(rise) - 1)
            if rise[i] >= rise[max(0, i - 9):i + 10].max() and rise[i] > LATE * ref]


def sound(song, r, out, alone, half):
    """The song with a tick on every cut, to be judged by ear."""
    sr = 44100
    y = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', str(ROOT / 'assets' / 'audio' / (song + '.mp3')), '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'],
                                     capture_output=True, check=True).stdout, np.float32)
    y = np.zeros_like(y) if alone else y * .55
    n = int(.045 * sr)
    for t in sorted({n_['t'] for n_ in r['map']['notes']}):
        i = int(t * sr)
        k = min(n, len(y) - i)
        u = np.arange(k) / sr
        y[i:i + k] += .5 * np.sin(2 * np.pi * 1800 * u) * np.exp(-u * 90)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '1', '-ar', str(sr), '-i', '-'] + (['-af', 'atempo=0.5'] if half else []) + ['-b:a', '160k', out],
                   input=np.clip(y, -1, 1).astype(np.float32).tobytes(), check=True)


def misses(r, level):
    i = LEVELS.index(level)
    return [(k, r[k], aim[i], what) for k, (aim, sign, what) in AIMS.items() if sign * (r[k] - aim[i]) < -.005]


def bars(song, level, r):
    R, at, lost = r['R'], set(r['at'].tolist()), set(r['lost_at'].tolist())
    row = lambda k, b: ''.join('.' if x == 0 else str(x) for x in R[k][b:b + 16])
    print('bar  tune              kick              snare/mid         cuts (o on the tune, d on a drum, x on neither)')
    for b in range(0, len(R['tune']), 16):
        cuts = ''.join('.' if i not in at else 'x' if i in lost else 'o' if R['tune'][i] >= 5 else 'd' for i in range(b, min(b + 16, len(R['tune']))))
        print('%3d  %s  %s  %s  %s' % (b // 16, row('tune', b), row('kick', b), row('drums-mid', b), cuts) + ('' if (b // 16) % 4 < 3 else '\n'))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('names', nargs='*')
    ap.add_argument('--bars', action='store_true')
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--file', help='a map written elsewhere (one chart)')
    ap.add_argument('--sound', metavar='OUT.mp3', help='writes the song with a tick on every cut (one chart)')
    ap.add_argument('--alone', action='store_true', help='with --sound: the ticks without the song')
    ap.add_argument('--half', action='store_true', help='with --sound: at half speed')
    o = ap.parse_args()
    songs = [s['id'] for s in json.loads((ROOT / 'songs.json').read_text())['songs']]
    todo = [(n.split('.')[0], n.split('.')[1:] or LEVELS) for n in o.names] or [(s, LEVELS) for s in songs]
    bad = 0
    print('%-26s cuts/s  ' % 'chart' + '  '.join(AIMS))
    for song, levels in todo:
        for level in levels:
            if len(levels) > 1 and not (ROOT / 'maps' / ('%s.%s.json' % (song, level))).exists():      # the sixth level, only some songs have it
                continue
            r = read(song, level, o.file)
            miss = misses(r, level)
            score = ROOT / 'tools' / 'scores' / ('%s.%s.txt' % (song, level))
            text = score.read_text() if score.exists() else ''
            said = set(re.findall(r'(?m)^# ear: (\w+) - .{15,}', text)) | (set() if re.search(r'(?m)^# charting: [3-9]', text) else set(SINCE3))
            print('%-26s %5.2f   ' % (song + '.' + level, r['perS']) + '  '.join(('%' + str(max(3, len(k) - 1)) + '.0f%s') % (100 * r[k], '*' if any(k == m[0] for m in miss) else ' ') for k in AIMS))
            if o.names:
                for k, v, aim, what in miss:
                    print('      %s: %.0f %% of the %s (aim %.0f)%s' % (k, 100 * v, what, 100 * aim, '' if k not in said else ', explained' if '# ear: %s ' % k in text else ', asked since version 3'))
            bad += sum(k not in said for k, *_ in miss)
            if o.bars:
                bars(song, level, r)
            if o.sound:
                sound(song, r, o.sound, o.alone, o.half)
        late = after_last(song, r['last']) if not o.file else []
        if late and '# ear: last - ' in (ROOT / 'tools' / 'scores' / (song + '.expertplus.txt')).read_text():
            print('      last: explained in the score')
        elif late:
            print('      last: the song strikes again after the last cut: ' + ', '.join('+%.2f s (%.0f %%)' % (t, 100 * v) for t, v in late))
            bad += 1
    if o.check:
        sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
