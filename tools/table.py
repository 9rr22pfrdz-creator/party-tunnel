#!/usr/bin/env python3
"""One song, one table: the rhythm of all six levels side by side, decided before a single arrow (docs/CHARTING.md, step 3).

    python3 tools/table.py bigbeat                       checks the whole table: thumbs, doubles, totals, every level inside the one above
    python3 tools/table.py bigbeat --sound 8-15          what strikes in those bars, 16th by 16th, and what each level cuts there
    python3 tools/table.py bigbeat --sums 8-15           only the sums: the rhythm of both thumbs together, all levels
    python3 tools/table.py bigbeat --flow insane         down or up of every cut (d u left, D U right, V both down, A both up, # one up and
                                                         one down): where a double comes out wrong, and the last stroke
    python3 tools/table.py bigbeat --missed              the loud strokes that a level leaves out
    python3 tools/table.py bigbeat --try insane expert   writes the plans, looks for the movement, checks, plays them with simulated
                                                         players (nothing goes into maps/); without names: all levels
    python3 tools/table.py bigbeat --view insane 8-15    the movement found: arrow, lane, row of each thumb, bar by bar
    python3 tools/table.py bigbeat --start               makes the table of a song from the charts it has now (to begin from)
Then, when everything is right: python3 tools/arrange.py bigbeat --set   (writes maps/ and songs.json)

The table, tools/tables/<song>.txt. Write [insane] first, with every stroke the song really has, then each level below by taking away.

    # text                          the song sheet, kept
    [all]
    @ 1-77 | V 01-02 | V 01-02      bars | style of the left thumb | of the right one (see tools/thumbs.py), for all levels
    # ear: swell - why              the reason of a missed aim, for all levels; inside a level only for that one
    [insane]
    @ 8-13 | V 00-01 | M 11-01      a level may have styles of its own: they win over those of [all]
    8,x10,12 | 0 2 4:UO 6? | 0 8    bars | 16ths of the left thumb | of the right one; x = that bar with the thumbs exchanged (styles
                                    too); 8-11 = the same in four bars; `4:UO02` and `6?` as in a plan; - = nothing
    [expertplus]
    ...
With `# ladder: 3` (since 2 January 2027, docs/MAPPING.md §3.15) a level is one line of strokes, and the tool shares it between the thumbs:
    16 | 0+ 2 4 8+ 14               bars | 16ths; + = both thumbs; 4L = the left one; 8+:D = going down
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import arrange as A                                                                             # noqa: E402
from hands import share                                                                         # noqa: E402
import thumbs as T                                                                              # noqa: E402
import validate_maps as V                                                                       # noqa: E402

TABLES = os.path.join(V.ROOT, 'tools', 'tables')
TMP = os.path.join(tempfile.gettempdir(), 'pt-table')
STEP = lambda w: int(re.match(r'\d+', w)[0])
TOP_DOWN = V.DIFFS[::-1]
LOUD = {'easy': .97, 'normal': .88, 'hard': .8, 'expert': .66, 'expertplus': .56, 'insane': .5}


def ladder_in(song, path=None):
    with open(path or os.path.join(TABLES, song + '.txt'), encoding='utf-8') as f:
        return max(2, A.ladder_of(f.read()))


def span(text):
    """'8,x10,12-14' -> [(8, False), (10, True), (12, False), (13, False), (14, False)]"""
    out = []
    for w in text.replace(' ', '').split(','):
        x = w.startswith('x')
        a, _, b = w.lstrip('x').partition('-')
        if not a.isdigit() or (b and not b.isdigit()):
            raise SystemExit('table: cannot read the bars "%s"' % text)
        out += [(n, x) for n in range(int(a), int(b or a) + 1)]
    return out


def read(song, path=None):
    """{level: {'bars': {n: (left, right)}, 'style': {n: (left, right)}, 'ear': [lines]}} for the levels that are there, lowest first"""
    with open(path or os.path.join(TABLES, song + '.txt'), encoding='utf-8') as f:
        text = f.read()
    keep, real = ('# %s' % x in text.splitlines() for x in ('doubles: keep', 'clock: real'))
    levels, now, common = {}, None, {'bars': {}, 'style': {}, 'ear': [], 'x': {}}
    for i, line in enumerate(text.splitlines(), 1):
        m = re.match(r'\[(\w+)\]\s*$', line)
        if m:
            if m[1] != 'all' and m[1] not in V.DIFFS:
                raise SystemExit('table, line %d: no level "%s"' % (i, m[1]))
            now = common if m[1] == 'all' else levels.setdefault(m[1], {'bars': {}, 'style': {}, 'ear': [], 'x': {}})
            continue
        if line.startswith('#'):
            if line.startswith('# ear:') and now is not None:
                now['ear'].append(line)
            continue
        line = line.split(' #')[0].strip()
        if not line:
            continue
        if now is None:
            raise SystemExit('table, line %d: stands before the first [level]' % i)
        w = [x.strip() for x in line.lstrip('@').split('|')]
        if len(w) == 2 and line[0] != '@' and now is not common:                   # a line of strokes: who cuts them is found below
            for n, _ in span(w[0]):
                if n in now['bars'] or n in now.setdefault('line', {}):
                    raise SystemExit('table, line %d: bar %d is written twice in this level' % (i, n))
                now['line'][n] = [re.match(r'(\d+)(\+?)([LR]?)(?::([UD]))?$', k) for k in w[1].split() if k != '-']
                if None in now['line'][n]:
                    raise SystemExit('table, line %d: cannot read "%s"' % (i, w[1]))
            continue
        if len(w) != 3:
            raise SystemExit('table, line %d: bars | left | right, not "%s"' % (i, line))
        for n, x in span(w[0]):
            if line[0] == '@':
                now['style'][n] = (w[1], w[2])
                continue
            if now is common:
                raise SystemExit('table, line %d: strokes belong to a level, not to [all]' % i)
            if n in now['bars']:
                raise SystemExit('table, line %d: bar %d is written twice in this level' % (i, n))
            l, r = ([k for k in s.split() if k != '-'] for s in w[1:])
            now['bars'][n], now['x'][n] = ((r, l) if x else (l, r)), x
    for lv, d in levels.items():
        if d.get('line'):
            R = V.rules_of(lv, 3)
            if d['bars']:
                raise SystemExit('table: a level is written all in lines of strokes or all in two columns')
            _, P = pulses(song)
            line = [(16 * n + int(m[1]), 'two' if m[2] else 'one', m[3] or None, m[4]) for n in sorted(d['line']) for m in d['line'][n]]
            d['bars'], d['x'] = {n: ([], []) for n in d['line']}, {n: False for n in d['line']}
            for k, who, reset in share(line, float(np.median(np.diff(P))), R['doubleFree'] - .003, R['handGap'] - .003,
                                         ({'easy': 4.0, 'normal': .8, 'hard': .3}.get(lv, 0), R['splitFree'] - .003), keep, (lambda k: float(P[k])) if real else None):
                for h in who:
                    d['bars'][k // 16]['LR'.index(h)].append('%d%s' % (k % 16, ':D' if reset else ''))
        style = {**common['style'], **d['style']}
        d['style'] = {n: (style.get(n, ('VWM 01-02',) * 2)[::-1] if d['x'][n] else style.get(n, ('VWM 01-02',) * 2)) for n in d['bars']}
        said = {e.split()[2] for e in d['ear']}
        d['ear'] += [e for e in common['ear'] if e.split()[2] not in said]
        d['bars'] = dict(sorted(d['bars'].items()))
    return {lv: levels[lv] for lv in V.DIFFS if lv in levels}


def pulses(song):
    a = V.load_analysis(song)
    P = np.array(a['grid']['pulses'])
    return a, P[int(np.argmin(np.abs(P - a['downbeats'][0]))):]


def at(bars):
    """All strokes of a level: [(16th from the start, thumb 0/1)] in order."""
    return sorted((16 * n + STEP(w), h) for n, b in bars.items() for h in (0, 1) for w in b[h])


def check(song, table):
    a, P = pulses(song)
    bad, ladder = 0, ladder_in(song)
    for lv, d in table.items():
        R, hits = V.rules_of(lv, ladder), at(d['bars'])
        name = lambda k: '%d:%02d' % divmod(k, 16)
        say = []
        for h in (0, 1):
            s = [k for k, x in hits if x == h]
            say += ['thumb %s twice in one 16th %s' % ('LR'[h], name(p)) for p, q in zip(s, s[1:]) if p == q]
            say += ['thumb %s %s -> %s %.2f s (at least %.2f)' % ('LR'[h], name(p), name(q), P[q] - P[p], R['handGap']) for p, q in zip(s, s[1:]) if p != q and P[q] - P[p] < R['handGap'] - V.GAP_TOL]
        u = sorted({k for k, _ in hits})
        two = {k for k in u if sum(1 for x, _ in hits if x == k) == 2}
        for p, q in zip(u, u[1:]):
            need = R['doubleFree'] if p in two or q in two else R['hitGap']
            if P[q] - P[p] < need - V.GAP_TOL:
                say.append('%s %s -> %s %.2f s (at least %.2f)' % ('double' if p in two or q in two else 'hits', name(p), name(q), P[q] - P[p], need))
        t = P[[k for k, _ in hits]]
        peak = max(int(np.searchsorted(t, x + 4 - 1e-6)) - i for i, x in enumerate(t)) / 4
        side = max(max(int(np.searchsorted(s, x + 4 - 1e-6)) - i for i, x in enumerate(s)) for s in (P[[k for k, x in hits if x == h]] for h in (0, 1))) / 4
        rate, aim = len(hits) / (t[-1] - t[0]), V.aim_sps(lv, a['tempo']['bpm'], ladder)
        print('%-10s %4d cuts  %.2f/s (aim %.1f)  densest 4 s %.2f (at most %.1f), one thumb %.2f (%.1f)  doubles %d %%' % (
            lv, len(hits), rate, aim, peak, R['peak'], side, R['peakThumb'], 200 * len(two) / len(hits)))
        print('           cuts per bar: ' + ' '.join('%d' % (len(b[0]) + len(b[1])) for b in d['bars'].values()))
        for x in say[:14]:
            print('   no    ' + x)
        if len(say) > 14:
            print('   no    ... and %d more' % (len(say) - 14))
        bad += len(say)
    L = list(table)
    for lo, hi in zip(L, L[1:]):
        x, y = ({n: {STEP(w) for h in (0, 1) for w in b[h]} for n, b in table[v]['bars'].items()} for v in (lo, hi))
        lost = ['%d: %s' % (n, ' '.join(map(str, sorted(s - y.get(n, set()))))) for n, s in x.items() if s - y.get(n, set())]
        print('%s inside %s: %s' % (lo, hi, 'yes' if not lost else 'NOT at ' + ' | '.join(lost)))
    return bad


def sums(table, n):
    """One line per level: which 16ths of that bar are cut; 2 = by both thumbs."""
    out = {}
    for lv in TOP_DOWN:
        if lv in table and n in table[lv]['bars']:
            k = [STEP(w) for h in (0, 1) for w in table[lv]['bars'][n][h]]
            out[lv] = ''.join('.x2'[min(2, k.count(i))] + (' ' if i % 4 == 3 else '') for i in range(16))
    return out


def strikes(song):
    """(whole, middle, high): how hard the finished song strikes on every 16th, 1 = among the strongest (SR 22 kHz, rise of the spectrum)."""
    path = os.path.join(TMP, song + '.strikes.npy')
    mp3 = os.path.join(V.ROOT, 'assets', 'audio', song + '.mp3')
    if os.path.exists(path) and os.path.getmtime(path) > os.path.getmtime(mp3):
        return np.load(path)
    SR, (_, P) = 22050, pulses(song)
    y = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', mp3, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32)
    X = np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(np.pad(y, 512), 1024)[::110] * np.hanning(1024), axis=1))
    e = np.unique(np.geomspace(2, 512, 30).astype(int))
    B = np.sqrt(np.stack([X[:, a:b].max(1) for a, b in zip(e, e[1:])], 1))
    D, f = np.maximum(0, B[4:] - B[:-4]), e[:-1] * SR / 1024
    out = []
    for band in (f > 0, (f > 250) & (f < 4000), f > 4000):
        r = D[:, band].sum(1)
        i = [int(round(t * SR / 110)) - 2 for t in P]
        v = np.array([r[max(0, k - 5):k + 6].max() if 0 < k + 6 < len(r) else 0 for k in i])
        out.append(v / np.quantile(v, .97))
    os.makedirs(TMP, exist_ok=True)
    np.save(path, np.array(out))
    return np.array(out)


def sound(song, table, r):
    S = strikes(song)
    with open(os.path.join(V.ROOT, 'analysis', 'parts', song + '.json'), encoding='utf-8') as f:
        parts = json.load(f)['parts']
    _, P = pulses(song)
    group = lambda s: ' '.join(s[i:i + 4] for i in range(0, 16, 4))
    for n in r:
        if 16 * n + 16 > S.shape[1]:
            break
        print('bar %d   %.2f s' % (n, P[16 * n]))
        print('   %-12s %s' % ('step', group('0123456789abcdef').replace('a', 'A').replace('b', 'B').replace('c', 'C').replace('d', 'D').replace('e', 'E').replace('f', 'F')))
        for name, v in zip(('whole song', '  middle', '  high'), S):
            print('   %-12s %s' % (name, group(''.join(str(min(9, int(10 * x))) if x >= .15 else '.' for x in v[16 * n:16 * n + 16]))))
        for k in ('tune', 'kick', 'clap', 'drums-mid', 'hat', 'bass'):
            if k in parts and n < len(parts[k]):
                print('   %-12s %s' % (k, group(parts[k][n].ljust(16, '.'))))
        for lv, s in sums(table, n).items():
            print('   %-12s %s' % (lv, s))


def missed(song, table):
    S = strikes(song)
    v = np.maximum(S[1], .8 * S[0])
    for lv, d in table.items():
        cut = {k for k, _ in at(d['bars'])}
        out = []
        for n in range(min(d['bars']), max(d['bars']) + 1):
            k = [16 * n + i for i in range(16) if 16 * n + i < len(v)]
            m = ['%d(%d)' % (x % 16, 100 * v[x]) for x in k if x not in cut and v[x] > LOUD[lv] and v[x] >= max(v[max(0, x - 1)], v[min(len(v) - 1, x + 1)]) - .05]
            out += ['%d: %s' % (n, ' '.join(m))] if m else []
        print('%s, loud and not cut, step(strength): %s' % (lv, ' | '.join(out) or 'nothing'))


def flow(song, table, lv):
    """each thumb goes down, up, down... (a stroke marked ? may be taken twice: not counted here)"""
    n, out, split = [0, 0], [], []
    for b, sides in sorted(table[lv]['bars'].items()):
        row = ['.'] * 16
        for s in range(16):
            d = []
            for h in (0, 1):
                w = next((w for w in sides[h] if STEP(w) == s), None)
                if w:
                    want = re.search(r':([DU])', w)
                    n[h] = (0 if want[1] == 'D' else 1) if want else n[h]
                    d.append((h, n[h] % 2))
                    n[h] += 1
            if len(d) == 2:
                row[s] = {(0, 0): 'V', (1, 1): 'A'}.get((d[0][1], d[1][1]), '#')
                if row[s] == '#':
                    split.append('%d:%d' % (b, s))
            elif d:
                row[s] = ('du', 'DU')[d[0][0]][d[0][1]]
        out.append('%3d %s' % (b, ' '.join(''.join(row[i:i + 4]) for i in (0, 4, 8, 12))))
    for i in range(0, len(out), 4):
        print('    '.join(out[i:i + 4]))
    print('doubles one up and one down: %s' % (' '.join(split) or 'none'))


def write(song, table, levels):
    for lv in levels:
        d = table[lv]
        out, now = ['# charting: 3', '# ladder: %d' % ladder_in(song), '# the rhythm comes from tools/tables/%s.txt (and the song sheet stands there): change it there, not here' % song] + d['ear'], None
        for n, (l, r) in d['bars'].items():
            if d['style'][n] != now:
                now = d['style'][n]
                out.append('@ L %s | R %s' % now)
            out.append('%2d | %s | %s' % (n, ' '.join(l) or '-', ' '.join(r) or '-'))
        with open(os.path.join(T.PLANS, '%s.%s.txt' % (song, lv)), 'w', encoding='utf-8') as f:
            f.write('\n'.join(out) + '\n')


def attempt(song, lv):
    """thumbs, validator, ear and simulated players on one level, without touching maps/."""
    run = lambda *c: subprocess.run(c, cwd=V.ROOT, capture_output=True, text=True)
    d = os.path.join(TMP, song)
    os.makedirs(d, exist_ok=True)
    out = os.path.join(d, '%s.%s.json' % (song, lv))
    a = run(sys.executable, 'tools/thumbs.py', '%s.%s' % (song, lv))
    if a.returncode or 'no movement' in a.stdout + a.stderr:
        return '== %s.%s\n   STOP  %s' % (song, lv, (a.stdout + a.stderr).strip()[-600:])
    b = run(sys.executable, 'tools/arrange.py', '%s.%s' % (song, lv), '--out', out)
    c = run(sys.executable, 'tools/ear.py', '%s.%s' % (song, lv), '--file', out)
    e = run('node', 'tests/playable.mjs', out)
    return '\n'.join([x[:230] for x in (b.stdout + b.stderr).strip().splitlines()] + [x[:210] for x in (c.stdout + c.stderr).strip().splitlines()]
                     + ['simulated players, %% of the cubes cut, phone on its side / upright: %s' % x.strip()[12:] if i == 0 else '   ' + x.strip() for i, x in enumerate((e.stdout + e.stderr).strip().splitlines()[2:-1])])


def view(song, lv, r):
    """The score, one line per bar: both thumbs with arrow, lane, row; - before a 16th that is no note of the tune."""
    left = dict(U='↑', D='↓', I='→', O='←', UI='↗', UO='↖', DI='↘', DO='↙')
    right = dict(left, I='←', O='→', UI='↖', UO='↗', DI='↙', DO='↘')
    with open(A.score_path(song, lv), encoding='utf-8') as f:
        bars = A.parse(f.read())
    with open(os.path.join(V.ROOT, 'analysis', 'parts', song + '.json'), encoding='utf-8') as f:
        tune = json.load(f)['parts'].get('tune', [])
    odd = total = 0
    for n in sorted(bars):
        for h in 'LR':
            total += len(bars[n][h])
            odd += sum((a[0] == 'U' and row == 0) or (a[0] == 'D' and row == 2) for _, a, _, row in bars[n][h])
        if n not in r:
            continue
        side = lambda h, way: ''.join(next((way[a] + str(lane) + str(row) for s, a, lane, row in bars[n][h] if s == i), ' · ') + (' ' if i % 4 == 3 else '') for i in range(16))
        steps = sorted({s for h in 'LR' for s, *_ in bars[n][h]})
        print('%2d L %s | R %s | %s' % (n, side('L', left), side('R', right), ' '.join(('' if n < len(tune) and tune[n].ljust(16, '.')[s] != '.' else '-') + str(s) for s in steps)))
    print('cuts down on the high row or up on the low one: %d of %d' % (odd, total))


def start(song):
    """A first table from the scores there are now: the old song sheet, and every level as it stands."""
    path = os.path.join(TABLES, song + '.txt')
    if os.path.exists(path):
        raise SystemExit('%s exists already' % path)
    with open(A.score_path(song, 'hard'), encoding='utf-8') as f:
        sheet = [x for x in f.read().split('\n') if x.startswith('#')]
    out = ['# THE SHEET BELOW IS THE ONE OF THE OLD CHARTS: its facts about the music were measured, its choices of cuts are old. Write your own on top.'] + sheet + ['', '[all]', '@ 0-99 | V 01-02 | V 01-02']
    for lv in TOP_DOWN:
        if os.path.exists(A.score_path(song, lv)):
            with open(A.score_path(song, lv), encoding='utf-8') as f:
                bars = A.parse(f.read())
            out += ['', '[%s]' % lv] + ['%d | %s | %s' % (n, *(' '.join(str(s[0]) for s in b[h]) or '-' for h in 'LR')) for n, b in sorted(bars.items())]
    os.makedirs(TABLES, exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(out) + '\n')
    print('written', os.path.relpath(path, V.ROOT))


def main():
    ap = argparse.ArgumentParser(description='The rhythm of all levels of a song in one table (docs/CHARTING.md).')
    ap.add_argument('song')
    ap.add_argument('--sound', metavar='BARS')
    ap.add_argument('--sums', metavar='BARS')
    ap.add_argument('--missed', action='store_true')
    ap.add_argument('--flow', choices=V.DIFFS)
    ap.add_argument('--try', dest='attempt', nargs='*', metavar='LEVEL')
    ap.add_argument('--view', nargs=2, metavar=('LEVEL', 'BARS'))
    ap.add_argument('--start', action='store_true')
    o = ap.parse_args()
    if o.start:
        return start(o.song)
    some = lambda t: [n for n, _ in span(t)]
    if o.view:
        return view(o.song, o.view[0], some(o.view[1]))
    have = os.path.exists(os.path.join(TABLES, o.song + '.txt'))
    table = read(o.song) if have else {}
    if o.sound:
        return sound(o.song, table, some(o.sound))
    if o.sums:
        for n in some(o.sums):
            for i, (lv, s) in enumerate(sums(table, n).items()):
                print('%3s %-10s %s' % (n if i == 0 else '', lv, s))
        return None
    if o.missed:
        return missed(o.song, table)
    if o.flow:
        return flow(o.song, table, o.flow)
    if o.attempt is not None:
        levels = o.attempt or list(table)
        write(o.song, table, levels)
        with ThreadPoolExecutor(2) as ex:
            for text in ex.map(lambda lv: attempt(o.song, lv), levels):
                print(text, flush=True)
        return None
    return 1 if check(o.song, table) else 0


if __name__ == '__main__':
    sys.exit(main())
