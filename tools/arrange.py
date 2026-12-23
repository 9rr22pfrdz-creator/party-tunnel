#!/usr/bin/env python3
"""Charts written as a score: which instrument each thumb plays, bar by bar.

    python3 tools/arrange.py phonk1.hard            writes maps/phonk1.hard.json and checks it
    python3 tools/arrange.py phonk1.hard --dry      only checks
    python3 tools/arrange.py phonk1.hard --show     also prints the chart bar by bar under the instruments it plays
                                                    (needs analysis/parts/<song>.json, made by tools/stems.py)

Rules and method: docs/MAPPING.md §3.8-3.10. A score (tools/scores/<song>.<level>.txt) has two kinds of lines; `#` starts a comment.

    riff = 3 U01, 6 D11, 10 U02, 14 D00             a named figure
    12 | kick2 | riff                               bar 12: left thumb | right thumb (figures or strokes; - = rests)

A stroke is: 16th of the bar (0-15), arrow, lane, row, extra.
    arrow  U D, I = inward, O = outward (to the edge of the screen), UI UO DI DO. The same text works for both
           thumbs: for the right one it is mirrored.
    lane   0 = outer, 1 = inner        row   0 = low, 1 = middle, 2 = high
    extra  *2 *3 = chain of that many links, + = stack of two cubes
Two strokes on the same 16th are a double. generate_maps.py leaves the levels that have a score to this tool.
"""
import json
import os
import re
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import validate_maps as V                                                                       # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCORES = os.path.join(ROOT, 'tools', 'scores')
LEFT = dict(U='U', UI='UR', I='R', DI='DR', D='D', DO='DL', O='L', UO='UL')
ARROW = {'L': LEFT, 'R': {k: V.MIRROR_X[v] for k, v in LEFT.items()}}
STROKE = re.compile(r'^(\d+)\s+(UI|UO|DI|DO|U|D|I|O)([01])([012])(\*2|\*3|\+)?$')


def score_path(song, level):
    return os.path.join(SCORES, '%s.%s.txt' % (song, level))


def parse(text):
    """{bar: {'L': [strokes], 'R': [strokes]}}, a stroke = (step, arrow, lane, row, extra)."""
    figures, bars = {}, {}

    def strokes(txt, where):
        out = []
        for word in filter(None, (w.strip() for w in txt.split(','))):
            if word == '-':
                continue
            if word in figures:
                out += figures[word]
                continue
            m = STROKE.match(word)
            if not m or int(m[1]) > 15:
                raise SystemExit('score, line %d: cannot read "%s"' % (where, word))
            out.append((int(m[1]), m[2], int(m[3]), int(m[4]), m[5] or ''))
        return sorted(out)
    for i, line in enumerate(text.splitlines(), 1):
        line = line.split('#')[0].strip()
        if not line:
            continue
        if '=' in line:
            name, txt = line.split('=', 1)
            figures[name.strip()] = strokes(txt, i)
        else:
            b, left, right = line.split('|')
            bars[int(b)] = {'L': strokes(left, i), 'R': strokes(right, i)}
    return bars


def chart(song, level, text):
    """The map (same shape as those of generate_maps.py)."""
    a = V.load_analysis(song)
    P = np.array(a['grid']['pulses'])
    P = P[int(np.argmin(np.abs(P - a['downbeats'][0]))):]
    notes, chain = [], 0
    swings = sorted((16 * b + s[0], x, s) for b, thumbs in parse(text).items() for x in 'LR' for s in thumbs[x])
    for p, x, (_, arrow, lane, row, extra) in swings:
        d = ARROW[x][arrow]
        dx, dy = V.GSTEP[LEFT[arrow]]
        n = int(extra[1]) if extra.startswith('*') else 2 if extra else 1
        dt = 0.0 if not extra.startswith('*') else 0.06 if dx == 0 else 0.07
        for i in range(n):
            l, r = lane + i * dx, row + i * dy
            if not (0 <= l <= 1 and 0 <= r <= 2):
                raise SystemExit('bar %d: a chain or a stack leaves the half of its thumb' % (p // 16))
            notes.append({'t': round(float(P[p]) + i * dt, 4), 'lane': l if x == 'L' else 3 - l, 'row': r, 'hand': x, 'dir': d,
                          'chain': {'id': chain, 'index': i, 'count': n} if dt else None})
        chain += bool(dt)
    notes.sort(key=lambda n: (n['t'], n['lane'], n['row']))
    ids = {}
    for n in notes:                                         # chains numbered in the order they are met
        if n['chain']:
            n['chain']['id'] = ids.setdefault(n['chain']['id'], len(ids))
    r4 = lambda v: round(v, 4)
    return {
        'version': 1, 'made': 'score', 'song': song, 'difficulty': level, 'bpm': round(a['tempo']['bpm'], 2),
        'leadTime': V.read_config_leadtimes()[level], 'duration': r4(a['duration']), 'musicEnd': r4(a['musicEnd']),
        'beats': [r4(x) for x in a['beats']], 'downbeats': [r4(x) for x in a['downbeats']],
        'sections': [{'t0': r4(s['t0']), 't1': r4(s['t1']), 'energy': s['energy'], 'kind': s['kind']} for s in a['sections']],
        'events': [{'t': r4(e['t']), 'type': e['type']} for e in a['events']],
        'notes': [dict(id=i, **n) for i, n in enumerate(notes)],
    }


SHOWN = ('kick', 'clap', 'hat', 'bass', 'melody')
SIGN = dict(U='↑', D='↓', L='←', R='→', UL='↖', UR='↗', DL='↙', DR='↘', ANY='•')


def show(m):
    """One block per bar: what each thumb does on every 16th, over what each instrument does there."""
    path = os.path.join(ROOT, 'analysis', 'parts', m['song'] + '.json')
    parts = {}
    if os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            parts = json.load(f)['parts']
    a = V.load_analysis(m['song'])
    P = np.array(a['grid']['pulses'])
    P = P[int(np.argmin(np.abs(P - a['downbeats'][0]))):]
    grid = {}
    by = V.group_swings(m['notes'])
    tally = {}
    for x in 'LR':
        for s in by[x]:
            p = int(np.argmin(np.abs(P - s['t0'])))
            grid[p, x] = SIGN[s['dir']] + {'chain': str(len(s['notes'])), 'stack': '+'}.get(s['kind'], ' ')
            c = next((c for c in m['sections'] if c['t0'] - .05 <= s['t0'] < c['t1'] - .05), m['sections'][-1])
            for k in SHOWN:
                rows = parts.get(k, [])
                hit = rows[p // 16][p % 16] if p // 16 < len(rows) else '.'
                t = tally.setdefault((round(c['t0'], 1), c['kind'], x), {}).setdefault(k, [0, 0])
                t[0] += hit in '56789'
                t[1] += 1
    for b in range(min(p for p, _ in grid) // 16, max(p for p, _ in grid) // 16 + 1):
        print('bar %d  %.1f s' % (b, P[16 * b]))
        print('   %-10s %s' % ('step', ''.join('%-2d' % i for i in range(16))))
        for x, name in (('L', 'LEFT'), ('R', 'RIGHT')):
            print('   %-10s %s' % (name, ''.join(grid.get((16 * b + i, x), '· ') for i in range(16))))
        for k in SHOWN:
            if k in parts:
                print('   %-10s %s' % (k, ' '.join(parts[k][b]) if b < len(parts[k]) else ''))
    if parts:
        print('share of the strokes of each thumb that fall on a strong sound (5-9) of each instrument:')
        for (t0, kind, x), t in sorted(tally.items()):
            print('   %5.1f s %-6s %-5s %s' % (t0, kind, 'LEFT' if x == 'L' else 'RIGHT', '  '.join('%s %3.0f %%' % (k, 100 * v[0] / v[1]) for k, v in t.items())))


def update_catalog(m, res):
    path = os.path.join(ROOT, 'songs.json')
    with open(path, encoding='utf-8') as f:
        cat = json.load(f)
    for d in next(s for s in cat['songs'] if s['id'] == m['song'])['difficulties']:
        if d['id'] == m['difficulty']:
            d['noteCount'], d['level'] = len(m['notes']), res['stats']['level']
    with open(path, 'w', encoding='utf-8') as f:
        f.write(json.dumps(cat, indent=2, ensure_ascii=False) + '\n')


def main(argv):
    names = [x for x in argv if not x.startswith('-')] or sorted(f[:-4] for f in os.listdir(SCORES) if f.endswith('.txt'))
    bad = 0
    for name in names:
        song, level = name.split('.')
        with open(score_path(song, level), encoding='utf-8') as f:
            m = chart(song, level, f.read())
        res = V.validate(m, V.load_analysis(song))
        if '--show' in argv:
            show(m)
        V.report(name, res)
        bad += bool(res['errors'])
        if '--dry' not in argv and not res['errors']:
            import generate_maps as G
            print('written', os.path.relpath(G.write_map(m), ROOT))
            update_catalog(m, res)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
