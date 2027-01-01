#!/usr/bin/env python3
"""Charts written as a score: which instrument each thumb plays, bar by bar.

    python3 tools/arrange.py phonk1.hard            writes maps/phonk1.hard.json and checks it
    python3 tools/arrange.py phonk1.hard --dry      only checks
    python3 tools/arrange.py phonk1.hard --show     also prints the chart bar by bar under the instruments it plays
                                                    (needs analysis/parts/<song>.json, made by tools/stems.py)
    python3 tools/arrange.py phonk1 --dry --set     all the levels of a song that have a score, and how they rise
    python3 tools/arrange.py phonk1.hard --out FILE only writes the map there, to try it: node tests/playable.mjs FILE

Rules and method: docs/MAPPING.md §3.8-3.10. A score (tools/scores/<song>.<level>.txt) has two kinds of lines; `#` starts a comment.

    riff = 3 U01, 6 D11, 10 U02, 14 D00             a named figure
    12 | kick2 | riff                               bar 12: left thumb | right thumb (figures or strokes; - = rests)

Bars count from 0, as in tools/stems.py. A stroke is: 16th of the bar (0-15), arrow, lane, row.
One stroke = one cube: no chains, no stacks (docs/MAPPING.md §3.8).
    arrow  U D, I = inward, O = outward (to the edge of the screen), UI UO DI DO. The same text works for both
           thumbs: for the right one it is mirrored.
           Or only the line of the cut, and the tool picks the way that continues from the last cut of that thumb:
           V up or down, W up-out or down-in, M up-in or down-out, H in or out. After H: W and M go back from there.
    lane   0 = outer, 1 = inner        row   0 = low, 1 = middle, 2 = high
    28 = 24        bar 28 is bar 24 again; 28 = x24 with the thumbs exchanged (mirrored). With V W M H the ways of the cuts
                   are found anew, so a bar with an odd number of strokes turns over by itself.
           The row may be left out too: the tool takes the middle one for a cut down or sideways and the high one for a cut
           up; with b in its place (8 V0b) low and middle. Thus the cube is always where the thumb comes from.
Two strokes on the same 16th are a double. generate_maps.py leaves the levels that have a score to this tool.
"""
import argparse
import fcntl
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
STROKE = re.compile(r'^(\d+)\s+(UI|UO|DI|DO|U|D|I|O|V|W|M|H)([01])([012b]?)$')


def score_path(song, level):
    return os.path.join(SCORES, '%s.%s.txt' % (song, level))


def onward(line, last):
    """The way of a cut on that line (V W M H) after the cut `last` of the same thumb."""
    up, out = 'U' in last, 'O' in last
    if line == 'V':
        return 'D' if up else 'U' if last else 'D'
    if line == 'H':
        return 'I' if out else 'O'
    if last in ('I', 'O'):
        return {'W': ('UO', 'DI'), 'M': ('DO', 'UI')}[line][last == 'O']
    return {'W': ('UO', 'DI'), 'M': ('UI', 'DO')}[line][up or not last]


def parse(text):
    """{bar: {'L': [strokes], 'R': [strokes]}}, a stroke = (step, arrow, lane, row)."""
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
            out.append((int(m[1]), m[2], int(m[3]), m[4]))
        return sorted(out)
    for i, line in enumerate(text.splitlines(), 1):
        line = line.split('#')[0].strip()
        if not line:
            continue
        if '=' in line:
            name, txt = (w.strip() for w in line.split('=', 1))
            if name.isdigit():                                       # a bar again, or with the thumbs exchanged
                b = bars[int(txt.lstrip('x'))]
                bars[int(name)] = {'L': b['R'], 'R': b['L']} if txt[0] == 'x' else dict(b)
                continue
            figures[name] = strokes(txt, i)
        else:
            b, left, right = line.split('|')
            bars[int(b)] = {'L': strokes(left, i), 'R': strokes(right, i)}
    for x in 'LR':
        last = ''
        for b in sorted(bars):
            out = []
            for step, arrow, lane, row in bars[b][x]:
                last = onward(arrow, last) if arrow in 'VWMH' else arrow
                out.append((step, last, lane, int(row) if row.isdigit() else ('U' in last) + (row != 'b')))
            bars[b][x] = out
    return bars


def ladder_of(text):
    """2 when the score has the line "# ladder: 2": the song has six levels (docs/MAPPING.md §3.14)."""
    m = re.search(r'(?m)^# ladder: (\d)', text)
    return int(m[1]) if m else 1


def chart(song, level, text):
    """The map (same shape as those of generate_maps.py)."""
    a = V.load_analysis(song)
    P = np.array(a['grid']['pulses'])
    P = P[int(np.argmin(np.abs(P - a['downbeats'][0]))):]
    notes = []
    swings = sorted((16 * b + s[0], x, s) for b, thumbs in parse(text).items() for x in 'LR' for s in thumbs[x])
    for p, x, (_, arrow, lane, row) in swings:
        notes.append({'t': round(float(P[p]), 4), 'lane': lane if x == 'L' else 3 - lane, 'row': row, 'hand': x,
                      'dir': ARROW[x][arrow], 'chain': None})
    notes.sort(key=lambda n: (n['t'], n['lane'], n['row']))
    r4 = lambda v: round(v, 4)
    ladder = ladder_of(text)
    return {
        'version': 1, 'made': 'score', **({'ladder': ladder} if ladder > 1 else {}), 'song': song, 'difficulty': level, 'bpm': round(a['tempo']['bpm'], 2),
        'leadTime': V.lead_of(level, round(a['tempo']['bpm'], 2), [n['t'] for n in notes], ladder=ladder), 'duration': r4(a['duration']), 'musicEnd': r4(a['musicEnd']),
        'beats': [r4(x) for x in a['beats']], 'downbeats': [r4(x) for x in a['downbeats']],
        'sections': [{'t0': r4(s['t0']), 't1': r4(s['t1']), 'energy': s['energy'], 'kind': s['kind']} for s in a['sections']],
        'events': [{'t': r4(e['t']), 'type': e['type']} for e in a['events']],
        'notes': [dict(id=i, **n) for i, n in enumerate(notes)],
    }


SHOWN = ('kick', 'clap', 'drums-mid', 'hat', 'bass', 'melody', 'lead')
LABELS = dict(easy='Facile', normal='Medio', hard='Difficile', expert='Esperto', expertplus='Esperto+', insane='Insane')
SIGN = dict(U='↑', D='↓', L='←', R='→', UL='↖', UR='↗', DL='↙', DR='↘', ANY='•')


def below(m):
    """Hits per bar of the level below, if it has a score: {bar: hits}."""
    i = V.DIFFS.index(m['difficulty'])
    path = score_path(m['song'], V.DIFFS[i - 1]) if i else ''
    if not os.path.exists(path):
        return '', {}
    with open(path, encoding='utf-8') as f:
        return V.DIFFS[i - 1], {b: len({s[0] for x in 'LR' for s in thumbs[x]}) for b, thumbs in parse(f.read()).items()}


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
    last, (lower, few) = {'L': '-', 'R': '-'}, below(m)
    for b in range(min(p for p, _ in grid) // 16, max(p for p, _ in grid) // 16 + 1):
        n = {x: [p for p in range(16 * b, 16 * b + 16) if (p, x) in grid] for x in 'LR'}
        print('bar %d  %.1f s   %d hits%s, strokes: left %d, right %d   (last cut before this bar: left %s right %s)' % (
            b, P[16 * b], len(set(n['L'] + n['R'])), ' (%s %d)' % (lower, few.get(b, 0)) if lower else '', len(n['L']), len(n['R']), last['L'], last['R']))
        last = {x: grid[n[x][-1], x][0] if n[x] else last[x] for x in 'LR'}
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
    with open(path, 'r+', encoding='utf-8') as f:
        fcntl.flock(f, fcntl.LOCK_EX)                       # several songs may be written at the same time, each by its own author
        cat = json.load(f)
        levels = next(s for s in cat['songs'] if s['id'] == m['song'])['difficulties']
        if not any(d['id'] == m['difficulty'] for d in levels):
            levels.append({'id': m['difficulty'], 'label': LABELS[m['difficulty']], 'map': 'maps/%s.%s.json' % (m['song'], m['difficulty'])})
            levels.sort(key=lambda d: V.DIFFS.index(d['id']))
        for d in levels:
            if d['id'] == m['difficulty']:
                d['noteCount'], d['level'] = len(m['notes']), res['stats']['level']
        f.seek(0)
        f.write(json.dumps(cat, indent=2, ensure_ascii=False) + '\n')
        f.truncate()


def main():
    ap = argparse.ArgumentParser(description='Charts written as a score (tools/scores): checks them, writes the maps.')
    ap.add_argument('names', nargs='+', help='<song>.<level>, or <song> for all its levels that have a score, or "all"')
    ap.add_argument('--dry', action='store_true', help='only checks, writes nothing')
    ap.add_argument('--show', action='store_true', help='prints the chart bar by bar under the instruments')
    ap.add_argument('--set', action='store_true', help='also checks how the levels of the song rise')
    ap.add_argument('--out', metavar='FILE', help='writes the map only there (one chart)')
    o = ap.parse_args()
    have = [f[:-4] for f in os.listdir(SCORES) if f.endswith('.txt')]
    have.sort(key=lambda n: (n.split('.')[0], V.DIFFS.index(n.split('.')[1])))
    names = [n for x in o.names for n in ([x] if '.' in x else [h for h in have if x == 'all' or h.startswith(x + '.')])]
    if not names or (o.out and len(names) > 1):
        raise SystemExit('no score with that name' if not names else '--out takes one chart')
    bad, sets = 0, {}
    for name in names:
        song, level = name.split('.')
        with open(score_path(song, level), encoding='utf-8') as f:
            m = chart(song, level, f.read())
        res = V.validate(m, V.load_analysis(song))
        sets.setdefault(song, {})[level] = (m, res)
        if o.show:
            show(m)
        V.report(name, res)
        bad += bool(res['errors'])
        if o.out:
            with open(o.out, 'w', encoding='utf-8') as f:
                json.dump(m, f)
        elif not o.dry and not res['errors']:
            import generate_maps as G
            print('written', os.path.relpath(G.write_map(m), ROOT))
            update_catalog(m, res)
    for song, d in sets.items() if o.set else ():
        if len(d) > 1:
            res = V.validate_set({k: v[0] for k, v in d.items()}, V.load_analysis(song), {k: v[1] for k, v in d.items()})
            print('%s, the levels together: %s' % (song, json.dumps(res['stats'])))
            V.print_issues(res)
            bad += bool(res['errors'])
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
