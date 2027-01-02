#!/usr/bin/env python3
"""Finds the movement of the thumbs for a chart whose rhythm is decided: from a plan to a score.

    python3 tools/thumbs.py chiptune.hard              reads tools/plans/chiptune.hard.txt, writes tools/scores/chiptune.hard.txt
    python3 tools/thumbs.py chiptune.hard --out FILE   writes the score elsewhere
Then: python3 tools/arrange.py chiptune.hard --dry --show, and go over the score by hand where the music asks for a gesture.

The musical choices stay with whoever writes the plan: which sounds are cut, by which thumb, what comes back. The tool only
looks for arrows and places that the thumb can follow without a jolt (docs/MAPPING.md §3-4), that make the same rhythm feel the
same each time it returns, and that go up and down with the tune. Lines of a plan:

    8 | 0 4 8 | 2 6             bar | 16ths of the left thumb | 16ths of the right thumb
    8 | 0 4:UO02 8:W | 2 6      after a colon what is fixed: an arrow (UO), a line (V up/down, W up-out/down-in, M up-in/down-out,
                                H sideways), a lane (0 1), a row (0 1 2); any of the three may miss (:V, :1, :D0)
    8 | 0 4 8 | 2 6 8?          8? = the tool may leave it out when the two thumbs would meet one going up and one going down
                                (the second thumb of a double, or a weak stroke before the last double)
    9 = 8    9 = x8             the same sixteenths again, or with the thumbs exchanged
    @ L V 00-01 | R MW 11-02    from here on: the lines each thumb prefers and where its cuts down and its cuts up have their home
                                (lane and row; the tool leaves home only when the movement or the tune asks for it)
    # text                      kept in the score
"""
import argparse
import json
import math
import os
import re
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import arrange as A                                                                             # noqa: E402
import validate_maps as V                                                                       # noqa: E402

PLANS = os.path.join(V.ROOT, 'tools', 'plans')
MOVES = os.path.join(V.ROOT, 'tools', 'moves.json')
LINES = {'V': ('U', 'D'), 'W': ('UO', 'DI'), 'M': ('UI', 'DO'), 'H': ('I', 'O')}
LINE = {a: k for k, v in LINES.items() for a in v}
FIX = re.compile(r'^(UI|UO|DI|DO|U|D|I|O|V|W|M|H)?([01])?([012])?$')
G = {a: V.GV[A.LEFT[a]] for a in LINE}                 # everything is thought for the left thumb, the right one is mirrored
WIDTH = 90
QUEUE = 10.0                                            # cost of a cube that is more than a quarter covered all the way (`V.queue_cover`)


def read(text):
    """[('#', text) | ('bar', n, {L: [(step, fix)], R: [...]}, style)]"""
    out, bars, style = [], {}, {'L': ('VWM', (0, 1, 0, 2)), 'R': ('VWM', (0, 1, 0, 2))}
    def side(t):
        r = []
        for w in t.replace('-', ' ').split():
            maybe = w.endswith('?')
            s, _, f = w.rstrip('?').partition(':')
            m = FIX.match(f)
            if not s.isdigit() or int(s) > 15 or not m:
                raise SystemExit('plan: cannot read "%s"' % w)
            r.append((int(s), m.groups() + (maybe,)))
        return sorted(r)
    for line in text.splitlines():
        if line.startswith('#'):
            out.append(('#', line))
            continue
        line = line.split('#')[0].strip()
        if not line:
            continue
        if line[0] == '@':
            style = dict(style)
            for part in line[1:].split('|'):
                w = part.split()
                style[w[0]] = (next((x for x in w[1:] if x.isupper()), 'VWM'), next((tuple(int(c) for c in x if c != '-') for x in w[1:] if x[0].isdigit()), (0, 1, 0, 2)))
            continue
        if '=' in line:
            n, src = (w.strip() for w in line.split('='))
            b = bars[int(src.lstrip('x'))]
            bars[int(n)] = {'L': b['R'], 'R': b['L']} if src[0] == 'x' else b
        else:
            n, left, right = (w.strip() for w in line.split('|'))
            bars[int(n)] = {'L': side(left), 'R': side(right)}
        out.append(('bar', int(n), bars[int(n)], style))
    return out


def tune_of(song):
    """{16th: pitch, 0 = the lowest .. 1 = the highest of the four bars around} from tools/tunes, when the tune was written by hand."""
    path = os.path.join(V.ROOT, 'tools', 'tunes', song + '.txt')
    if not os.path.exists(path):
        return {}
    names, bars, p = ('C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'), {}, {}
    with open(path, encoding='utf-8') as f:
        for line in f:
            m = re.match(r'\s*(\d+)\s*([|=])(.*)', line)
            if m:
                bars[int(m[1])] = bars[int(m[3])] if m[2] == '=' else re.findall(r'(\d+):([A-G]#?)(\d)', m[3])
    for b, notes in bars.items():
        for st, name, octave in notes:
            p[16 * b + int(st)] = names.index(name) + 12 * int(octave)
    out = {}
    for s, v in p.items():
        near = [x for t, x in p.items() if abs(t - s) <= 32]
        out[s] = (v - min(near)) / (max(near) - min(near)) if max(near) > min(near) else .5
    return out


def habits(level):
    """{(cube before, or None; cube): cost}: 0 for the commonest move, more for the rare ones (tools/moves.json)."""
    with open(MOVES, encoding='utf-8') as f:
        m = json.load(f)
    own, out = m['expertplus' if level == 'insane' else level], {}
    near = m['normal' if level == 'easy' else 'expert' if level in V.TOP else 'hard']
    cubes = ['%s%d%d' % (x, l, r) for x in LINE for l in (0, 1) for r in (0, 1, 2)]
    for x in [None] + cubes:
        p = {}
        for y in cubes:
            a, b, c = own['cube'].get(y, 0), near['cube'].get(y, 0), own['move'].get('%s %s' % (x, y), 0) + .4 * near['move'].get('%s %s' % (x, y), 0)
            p[y] = (a + .4 * b) / 1400 if x is None else c + .02 * (a + .4 * b) / 1.4 + 1e-3
        top = max(p.values())
        for y in cubes:
            out[x, y] = -math.log(max(p[y], 1e-6) / top) if top else 9
    return out


SAW = (1.7, .25, .6)                                     # cost of the same cube as 2 cuts before, as 4 before, of the same place as 2 before

FAMILY = {'easy': .9, 'normal': 1.5, 'hard': 1.5, 'expert': 1.0, 'expertplus': .5, 'insane': .5}                     # cost of an arrow outside the family of the section
SLANT = {'expert': -.25, 'expertplus': -.45, 'insane': -.2}                # slanted cuts grow with the level: 17-20 % Hard, 23-27 Expert, 34-38 Expert+
STAY = {'hard': 1.2, 'expert': 1.6, 'expertplus': 2.6, 'insane': 2.2}        # cost of cutting twice in the same place (3-8 % of the cuts in loved maps)
REACH = {'hard': .25, 'expert': .4, 'expertplus': .9, 'insane': .8}         # cost of each cell less than a full move


def solve(song, level, plan, ladder=1):
    R = V.rules_of(level, ladder)
    # how much a thumb likes to stay where it is: the two highest levels are hard because of the moves, not only of the number of cubes
    HOME, FAR, CLOSE = {'insane': (1.6, .001, 0), 'expertplus': (1.0, .003, .4) if ladder > 1 else (.8, .004, .6)}.get(level, (.8, .004, .6))
    learnt = None
    if ladder > 2:                                       # how a hand goes from cube to cube in the maps that people love (§3.15)
        HOME, FAR, CLOSE, learnt = 0, 0, .2, habits(level)
    a = V.load_analysis(song)
    P = np.array(a['grid']['pulses'])
    P = P[int(np.argmin(np.abs(P - a['downbeats'][0]))):]
    beat = 60.0 / a['tempo']['bpm']
    pitch = tune_of(song)
    bars = {b[1]: b for b in plan if b[0] == 'bar'}
    hits = {}
    for n, (_, _, d, style) in bars.items():
        for h in 'LR':
            for s, fix in d[h]:
                hits.setdefault(16 * n + s, {})[h] = (fix, style[h])
    order = sorted(hits)
    lead = V.lead_of(level, a['tempo']['bpm'], [float(P[k]) for k in order for _ in hits[k]], ladder=ladder)
    hidden = {k: (x * lead / V.HIDDEN_LEAD[level], y * lead / V.HIDDEN_LEAD[level]) for k, (x, y) in V.HIDDEN[level].items()}
    where = {k: i for i, k in enumerate(order)}

    # the earlier bar whose movement this one should give back: same sixteenths, same thumbs or exchanged
    steps = {n: {h: tuple(s for s, _ in b[2][h]) for h in 'LR'} for n, b in bars.items()}
    like = {}
    for n in bars:
        for back in (2, 1, 4, 8, 3, 6, 16, 24, 32, 39):
            o = steps.get(n - back)
            if o and (o == steps[n] or (o['L'], o['R']) == (steps[n]['R'], steps[n]['L'])):
                like[n] = (n - back, o != steps[n])
                break

    # how long the arrow of a cube stays in sight behind ONE earlier cube, phone upright and on its side (§4.1)
    run = {}                                             # how long the run of 16ths is in which a stroke stands
    for k in order:
        run[k] = run[k - 1] + 1 if k - 1 in run else 1
    for k in reversed(order):
        run[k] = run.get(k + 1, 0) if k + 1 in run else run[k]
    step = 60.0 / a['tempo']['bpm'] / 4
    back, far = int(0.62 * lead / step), int(.9 * lead / step)
    sight, crowd = {}, {}
    for g in range(1, back + 1):
        for s1 in range(12):
            for view in ('portrait', 'landscape'):
                two = [dict(t=0.0, lane=s1 // 3, row=s1 % 3)] + [dict(t=g * step, lane=x // 3, row=x % 3) for x in range(12)]
                for x in range(12):
                    c = V.clear_views([two[0], two[x + 1]], lead, view, [1])[1]
                    if c < R['view'] - .011:
                        sight[g, s1, x] = sight.get((g, s1, x), 0) + ((3.5 if ladder > 1 else 1.3) if view == 'portrait' else 6.0)

    # ... and how long the cube itself stands half behind ONE earlier cube while it comes, phone upright (§4, the client: «mezze nascoste»)
    for g in range(1, int(.9 * lead / step) + 1):
        for (s1, x), c in V.queue_cover(g * step, lead).items():
            crowd[g, s1, x] = QUEUE * c

    def unseen(k, h, lane, row, i, path):
        """Cost of a cube whose arrow shows too late behind the cubes before it."""
        x, c, q = 3 * (lane if h == 'L' else 3 - lane) + row, 0.0, 0.0
        for j in range(i - 1, max(-1, i - 9), -1):
            g = k - order[j]
            if g > far:
                break
            for h1, o in path[j].items():
                two = (g, 3 * (o[1] if h1 == 'L' else 3 - o[1]) + o[2], x)
                c, q = max(c, sight.get(two, 0)), max(q, crowd.get(two, 0))
        return c + q

    def slot_gap(la, ro):
        return R['slotGap'] or (R['slotGap_']['outer'] if la == 0 else R['slotGap_'].get((la, ro), 0))

    def options(k, h, st):
        """[(cost, (arrow, lane, row))] for the stroke of thumb h on 16th k, after the state st."""
        (fa, fl, fr, _), (lines, home) = hits[k][h]
        t, last = P[k], st['last'][h]
        silent = (t - st['hit']) / beat if st['hit'] is not None else 99
        out, hid = [], {}
        ref = None
        b = k // 16
        if b in like:
            o, crossed = like[b]
            i = where.get(16 * o + k % 16)
            if i is not None:
                ref = st['path'][i].get(V.OTHER[h] if crossed else h)
        for arrow in G:
            ln = LINE[arrow]
            if fa and (fa != arrow if fa not in LINES else fa != ln):
                continue
            c = 0.0
            if not fa and not learnt and ln not in lines:
                if ln == 'H':
                    continue
                c += 3.0
            if learnt and last and last[1] in 'IO' and not fa:           # a cut to the side stands for the up or the down that was due: the next one is the other
                due = [x for x in st['old'][h][1:2] if x[0] in 'UD']
                if arrow in 'IO' or due and arrow[0] != due[0][0]:
                    continue
            if last:
                ang = V.turn_angle(A.LEFT[last[1]], A.LEFT[arrow])
                gap = t - last[0]
                if ang <= 50:
                    if not fa or fa in LINES or silent < 2 or gap < R['resetGap']:
                        continue
                elif last[1][0] == arrow[0] and arrow[0] in 'UD':                  # up again or down again, even if on the other slant
                    continue
                elif ang < 100:
                    if gap < max(R['turnGap'], 0.6):
                        continue
                    c += 2.5 if not learnt else .3
                elif ang < 170:
                    c += .25 if not learnt else 0
            elif not fa and arrow[0] != 'D':
                continue
            if learnt and not fa and ln not in lines and lines != 'VWM':            # every section has its own family of arrows, but not only that
                c += FAMILY[level]
            if learnt and len(arrow) == 2:
                c += SLANT.get(level, 0)
            up, down = arrow[0] == 'U', arrow[0] == 'D'
            for lane in (0, 1):
                if fl and int(fl) != lane:
                    continue
                for row in (0, 1, 2):
                    if fr and int(fr) != row:
                        continue
                    e = c
                    hl, hr = home[2:] if up else home[:2] if down else (lane, 1)
                    if learnt:
                        now = '%s%d%d' % (arrow, lane, row)
                        e += .55 * learnt['%s%d%d' % last[1:] if last else None, now] + .12 * learnt[None, now]
                        old = st['old'][h]                              # the cubes before, newest first
                        e += SAW[0] * (len(old) > 1 and old[1] == now) + SAW[1] * (len(old) > 3 and old[3] == now) + SAW[2] * (len(old) > 1 and old[1][-2:] == now[-2:] and old[1] != now)
                        if k in pitch and not fr:
                            e += .7 * abs(row / 2 - (.25 + .5 * pitch[k] + (.25 if up else -.25)))
                    elif not fr:
                        e += .8 * abs(row - hr) + (4 if up and row == 0 or down and row == 2 else 0)
                        if k in pitch:
                            e += .6 * abs(row / 2 - (.25 + .5 * pitch[k] + (.25 if up else -.25)))
                    if not fl:
                        e += HOME * (lane != hl)
                    if lane == 1 and row == 2:
                        e += 1.2 if not learnt else .3
                    if (lane, row) not in hid:
                        hid[lane, row] = unseen(k, h, lane, row, where[k], st['path'])
                    e += hid[lane, row]
                    s = (lane, row)
                    used = st['slots'][h].get(s)
                    if used is not None and t - used < slot_gap(lane, row) - V.GAP_TOL:
                        continue
                    if last:
                        gap, o = t - last[0], (last[2], last[3])
                        d = V.travel(o + (A.LEFT[last[1]],), s + (A.LEFT[arrow],))
                        room = gap - (R['travel'][0] + R['travel'][1] * d)
                        if room < 0:
                            continue
                        e += FAR * d + (CLOSE if room < .03 else 0) + (1.5 if learnt and room < .045 else 0)
                        far = max(abs(o[0] - lane), abs(o[1] - row))
                        if ladder > 2 and level == 'expert' and run[k] > 2 and k - 1 in run and run.get(k - 2) == run[k] and (abs(o[0] - lane) + abs(o[1] - row) > 1 or run[k] > 4 and o[0] != lane):
                            continue
                        if level in V.TOP and run[k] > 8 and run.get(k - 2) == run[k] and abs(o[0] - lane) + abs(o[1] - row) > 1:
                            continue
                        if far >= 2:
                            if R['move2'] and gap < R['move2'] + .02:
                                continue
                            e += 1.5 if not learnt else 0
                        if o == (1, 2) and (s == (1, 2) or gap < R['topGap']):
                            continue
                        lo, hi = hidden.get((o, s), (9, 9))
                        if lo <= gap < hi:
                            e += 5
                        if o == s:
                            e += .8 if not learnt else STAY.get(level, .8) * min(1, max(.3, (gap - .13) / .12))      # a very fast pair may stay in place
                        if learnt:                                          # big sound, big movement: loved maps go 1.4-1.85 cells from cut to cut
                            e += REACH.get(level, 0) * min(1, max(0, (gap - .13) / .12)) * max(0, 1.9 - math.hypot(o[0] - lane, o[1] - row))
                    if ref:
                        if learnt:                                          # the phrase comes back: so does its gesture
                            e += (0, 1.5)[ref[0][0] != arrow[0]] or 1.3 * (ref[0] != arrow) + .9 * (ref[1] != lane) + .9 * (ref[2] != row)
                        elif LINE[ref[0]] != ln:
                            e += 1.1
                        elif ref[0] == arrow:
                            e += .5 * (ref[1] != lane) + .5 * (ref[2] != row)
                        else:
                            e += .4 * (ref[1] != lane)
                    flat = st['flat'][h]
                    if ln == 'V' and flat > 7 and not learnt:
                        e += .12 * (flat - 7)
                    out.append((e, (arrow, lane, row)))
        out.sort(key=lambda x: x[0])
        return out

    def pair(l, r, free, st):
        """Cost of two strokes together; None = not allowed."""
        a_, b_ = A.LEFT[l[0]], V.MIRROR_X[A.LEFT[r[0]]]
        shape = V.pair_shape(a_, b_)
        if shape is None or (shape == 'split' and free < R['splitFree'] - V.GAP_TOL) or (shape == 'closed' and (l[1] or r[1])):
            return None
        if level in ('easy', 'normal') and LINE[l[0]] != LINE[r[0]] and (ladder > 2 or 'V' in (LINE[l[0]], LINE[r[0]])):
            return None
        if ladder > 2 and l[1] and r[1] and ('I' in l[0] or 'I' in r[0]):
            return None
        c = {'down': 0, 'up': 0, 'open': -.2, 'closed': .4, 'split': .8 if ladder < 3 else .2}[shape]
        if l[1] and r[1]:
            if l[2] == r[2] and (level in V.TOP or shape not in ('up', 'down', 'open')):
                return None
            c += 1.0
        if l[2] != r[2] and shape != 'split':
            c += .5
        return c + .7 * (st['shape'] == shape)

    states = [dict(cost=0.0, last={'L': None, 'R': None}, old={'L': (), 'R': ()}, slots={'L': {}, 'R': {}}, flat={'L': 0, 'R': 0}, hit=None, shape='', path=())]
    for i, k in enumerate(order):
        t, want = float(P[k]), hits[k]
        free = min(t - P[order[i - 1]] if i else 9, P[order[i + 1]] - t if i + 1 < len(order) else 9)
        def meet(o, h, st):
            """Both thumbs on the inner lanes one right after the other, one of them going inward."""
            q = st['last'][V.OTHER[h]]
            return bool(o[1] and q and q[2] and (t - q[0] < .25 and ('I' in o[0] or 'I' in q[1]) or level in V.TOP and t - q[0] < .15 and o[2] == q[3]))
        new = []
        for st in states:
            opt = {h: options(k, h, st) for h in want}
            for h in want:
                if len(want) == 2 and want[V.OTHER[h]][0][3]:                                    # without the stroke that may be left out
                    new += [(st['cost'] + c + 4, st, {h: o}) for c, o in opt[h][:12] if not meet(o, h, st)]
            if len(want) == 1 and next(iter(want.values()))[0][3]:
                new.append((st['cost'] + 4, st, {}))
            if len(want) == 2:
                for c1, l in opt['L'][:9]:
                    for c2, r in opt['R'][:9]:
                        c = pair(l, r, free, st)
                        if meet(l, 'L', st) or meet(r, 'R', st):
                            continue
                        if c is not None:
                            new.append((st['cost'] + c1 + c2 + c, st, {'L': l, 'R': r}))
            else:
                h = next(iter(want))
                for c, o in opt[h][:12]:
                    if meet(o, h, st):
                        continue
                    q = st['last'][V.OTHER[h]]
                    c += 1.5 * bool(o[1] and q and q[2] and t - q[0] < .25)
                    new.append((st['cost'] + c, st, {h: o}))
        if not new:
            ways = {' '.join('%s %s' % (h, st['last'][h][1]) for h in 'LR' if st['last'][h]) for st in states}
            raise SystemExit('bar %d step %d: no movement fits. The thumbs come from %s. Change thumb or step, or let a stroke before it go (?)' % (
                k // 16, k % 16, ' / '.join(sorted(ways)[:6])))
        new.sort(key=lambda x: x[0])
        states, seen, ways = [], {}, {}
        for cost, st, o in new:
            last = dict(st['last'], **{h: (t,) + v for h, v in o.items()})
            key = tuple(last[h][1:] if last[h] else None for h in 'LR')
            way = tuple(x and x[0][0] for x in key)            # up or down, for each thumb: a later double may need any of them
            if seen.get(key, 0) >= 3 or ways.get(way, 0) >= WIDTH // 2:
                continue
            ways[way] = ways.get(way, 0) + 1
            seen[key] = seen.get(key, 0) + 1
            slots = dict(st['slots'])
            flat = dict(st['flat'])
            old = dict(st['old'], **{h: (('%s%d%d' % v,) + st['old'][h])[:4] for h, v in o.items()})
            for h, v in o.items():
                slots[h] = dict(slots[h])
                slots[h][v[1], v[2]] = t
                flat[h] = flat[h] + 1 if LINE[v[0]] == 'V' else 0
            states.append(dict(cost=cost, last=last, old=old, slots=slots, flat=flat, hit=t if o else st['hit'], path=st['path'] + (o,),
                               shape=V.pair_shape(A.LEFT[o['L'][0]], V.MIRROR_X[A.LEFT[o['R'][0]]]) if len(o) == 2 else st['shape']))
            if len(states) >= 2 * WIDTH:
                break
    return {k: o for k, o in zip(order, states[0]['path'])}, states[0]['cost'] / len(order)


def main():
    ap = argparse.ArgumentParser(description='From a plan (rhythm and thumbs, tools/plans) to a score (tools/scores).')
    ap.add_argument('name', help='<song>.<level>')
    ap.add_argument('--out', metavar='FILE')
    o = ap.parse_args()
    song, level = o.name.split('.')
    with open(os.path.join(PLANS, o.name + '.txt'), encoding='utf-8') as f:
        text = f.read()
    plan = read(text)
    found, cost = solve(song, level, plan, A.ladder_of(text))
    lines = []
    for b in plan:
        if b[0] == '#':
            lines.append(b[1])
            continue
        side = [', '.join('%d %s%d%d' % ((k % 16,) + found[k][h]) for k in sorted(found) if k // 16 == b[1] and h in found[k]) or '-' for h in 'LR']
        lines.append('%2d | %-42s | %s' % (b[1], side[0], side[1]))
    path = o.out or A.score_path(song, level)
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')
    print('%s: %d hits, mean cost %.2f -> %s' % (o.name, len(found), cost, os.path.relpath(path, V.ROOT)))


if __name__ == '__main__':
    main()
