#!/usr/bin/env python3
"""Self test of tools/validate_maps.py:   python3 tests/validator_selftest.py [-v]

A small made-up song (120 BPM, 48 bars, bars 28-35 = copy of 12-19) gets one clean chart per
difficulty. Then every rule is broken once, on purpose, and exactly that error must appear and no
other. Scenes sit in two emptied bars, so nothing around them interferes; where it makes sense the
legal neighbour of the scene (the same figure, a little slower) must pass. Also compared: the
camera with js/render/layout.js, and travel / level / clear view with the code printed in
docs/MAPPING.md. Exit status 1 on failure."""
import copy
import json
import math
import os
import random
import re
import subprocess
import sys

ROOT = os.environ.get('PT_ROOT') or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import validate_maps as V  # noqa: E402

VERBOSE = '-v' in sys.argv
LEAD = V.read_config_leadtimes()
U16, BARS, DUR, END = 0.125, 48, 96.0, 95.5
failures, count, tested = [], 0, set()


def check(name, ok, info=''):
    global count
    count += 1
    if not ok:
        failures.append(name)
    if VERBOSE or not ok:
        print('%s %s%s' % ('ok  ' if ok else 'FAIL', name, '  ' + info if info else ''))


# ---- the made-up song ---------------------------------------------------------
def make_song():
    rnd = random.Random(5)
    n = BARS * 16
    s = [round(rnd.uniform(0.3, 1.0), 3) for _ in range(n)]
    s[28 * 16:36 * 16] = s[12 * 16:20 * 16]
    pulses = [round(i * U16, 4) for i in range(n + 1)]
    on = [{'t': pulses[i], 's': s[i], 'p': i} for i in range(n) if pulses[i] < END - 0.3]
    kinds = [('intro', 0, 4), ('verse', 4, 24), ('drop', 24, 44), ('outro', 44, 48)]
    return {
        'grid': {'pulses': pulses}, 'beats': pulses[::4], 'downbeats': pulses[::16],
        'musicStart': 0.0, 'musicEnd': END, 'duration': DUR,
        'onsets': {'full': on, 'mid': [], 'high': [], 'low': []},
        'envelope': {'rate': 20, 'rms': [0.8] * int(DUR * 20 + 1), 'low': [0.5] * int(DUR * 20 + 1), 'high': [0.5] * int(DUR * 20 + 1)},
        'sections': [{'t0': a * 2.0, 't1': b * 2.0, 'kind': k, 'energy': 0.8} for k, a, b in kinds],
        'events': [{'t': 24.0, 'type': 'impact'}, {'t': 48.0, 'type': 'drop'}],
    }


ANA = make_song()
STEPS = {'easy': (0, 4, 8), 'normal': (0, 4, 8, 12), 'hard': (0, 2, 4, 8, 10, 12), 'expert': (0, 2, 4, 6, 8, 10, 12, 14)}
LAST = 46 * 16 + 8


def raw(p, hand, lane, row, d, chain=None):
    return {'t': round(p * U16, 4), 'lane': lane, 'row': row, 'hand': hand, 'dir': d, 'chain': chain}


def pack(diff, notes, **over):
    notes = sorted((dict(n) for n in notes), key=lambda n: (n['t'], n['hand'], n['lane'], n['row']))
    for i, n in enumerate(notes):
        n['id'] = i
    m = {'version': 1, 'song': 'made-up', 'difficulty': diff, 'bpm': 120.0, 'leadTime': LEAD[diff], 'duration': DUR,
         'musicEnd': END, 'beats': ANA['beats'], 'downbeats': ANA['downbeats'], 'sections': ANA['sections'],
         'events': ANA['events'], 'notes': notes}
    m.update(over)
    if m.get('made') == 'score':
        m['leadTime'] = V.lead_of(diff, m['bpm'], [n['t'] for n in notes])
    return m


def base_notes(diff):
    """Ladder D(outer, top) - U(outer, middle), thumbs alternating, a double every 4 bars, a rest every
    4 bars; the copied bars 28-35 start with the other thumb."""
    R = V.RULES[diff]
    plan, hand = [], 'L'
    for bar in range(1, 47):
        if bar in (12, 28):
            hand = 'L' if bar == 12 else 'R'
        steps = STEPS[diff] if bar > 1 else [x for x in STEPS[diff] if x % 4 == 0]
        if bar % 4 == 3:
            steps = steps[:-2] if diff == 'expert' else steps[:-1] if len(steps) > 3 else steps
        double = bar % 4 == 0 and bar >= 4
        for s in steps:
            p = bar * 16 + s
            if p > LAST or (double and s and s * U16 < max(R['handGap'], R['doubleFree'])):
                continue
            both = (double and s == 0) or p == LAST
            plan.append((p, 'LR' if both else hand))
            if not both:
                hand = V.OTHER[hand]
    seq = {'L': [], 'R': []}
    for p, hands in plan:
        for h in hands:
            q = seq[h]
            if len(hands) == 2:                                          # the double wants D: make room for it
                while q and ((p - q[-1][0]) * U16 < R['handGap'] or q[-1][1] == 'D' and (p - q[-1][0]) * U16 < 1.2):
                    q.pop()
            q.append((p, 'D' if len(hands) == 2 or not q or q[-1][1] == 'U' else 'U'))
    return [raw(p, h, 0 if h == 'L' else 3, 2 if d == 'D' else 1, d) for h in 'LR' for p, d in seq[h]]


FOUR = V.DIFFS[:4]                     # Esperto+ exists only as a score: test_streams
BASE = {d: base_notes(d) for d in FOUR}
S0 = 20 * 16 + 8                       # scenes start here; bars 20 and 21 are emptied


def scene(diff, *items):
    """items: (step, hand, lane, row, dir[, links]); steps in 16ths from bar 20:08."""
    notes = [n for n in BASE[diff] if not 20 * 2.0 <= n['t'] < 22 * 2.0]
    for k, it in enumerate(items):
        step, hand, lane, row, d = it[:5]
        links = it[5] if len(it) > 5 else 1
        dt = 0.06 if d in 'UD' else 0.07
        for i in range(links):
            dl, dr = V.GSTEP.get(d, (0, 0))
            n = raw(S0 + step, hand, lane + dl * i, row + dr * i, d, {'id': 900 + k, 'index': i, 'count': links} if links > 1 else None)
            n['t'] = round(n['t'] + dt * i, 4)
            notes.append(n)
    return pack(diff, notes)


def rules(res, sev='error'):
    return sorted({i['rule'] for i in res['issues'] if i['sev'] == sev})


def expect(name, m, want, ana=None, also=()):
    """The errors must be exactly `want` (rules in `also` may come along: they cannot be separated)."""
    got = rules(V.validate(m, ana or ANA, LEAD, portrait=False))
    want = [want] if isinstance(want, str) else list(want)
    tested.update(want)
    check(name, set(want) <= set(got) <= set(want) | set(also), 'errors: %s' % (', '.join(got) or 'none'))


def expect_warning(name, m, want, ana=None):
    base = rules(V.validate(pack(m['difficulty'], BASE[m['difficulty']]), ANA, LEAD, portrait=False), 'warning')
    res = V.validate(m, ana or ANA, LEAD, portrait=False)
    tested.add(want)
    check(name, want in rules(res, 'warning') and want not in base and not res['errors'],
          'errors: %s; warnings: %s' % (', '.join(rules(res)) or 'none', ', '.join(rules(res, 'warning')) or 'none'))


# ---- charts written as a score (§3.9, §3.10) ------------------------------------------
def test_score():
    """The same scenes, on a chart that says it is a score."""
    pair = lambda a, b, la=0, lb=3: scene('hard', (0, 'L', la, 1, a), (0, 'R', lb, 1, b))
    both = lambda m: dict(m, made='score', leadTime=V.lead_of(m['difficulty'], m['bpm'], [n['t'] for n in m['notes']]))
    for name, m, want in (
            ('one up, one down', pair('U', 'D'), False), ('opening', pair('L', 'R', 1, 2), False), ('closing', pair('R', 'L'), False),
            ('closing, diagonal', pair('DR', 'DL'), False), ('both to the left', pair('L', 'L', 1), True), ('both to the right', pair('DR', 'R'), True)):
        got = rules(V.validate(both(m), ANA, LEAD, portrait=False))
        check('score, double: ' + name, ('double-dirs' in got) == want, 'errors: %s' % ', '.join(got))
    got = rules(V.validate(pair('U', 'D'), ANA, LEAD, portrait=False))
    check('not a score: one up, one down on hard is still an error', 'double-dirs' in got, ', '.join(got))
    twice = scene('hard', (0, 'L', 0, 1, 'U'), (4, 'R', 3, 1, 'U'), (8, 'L', 0, 2, 'U'))
    tested.add('repeat-dir')
    tested.add('one-swipe')
    for name, items in (('chain', [(0, 'L', 0, 2, 'D', 3)]), ('stack', [(0, 'L', 0, 2, 'D'), (0, 'L', 0, 1, 'D')])):
        m = scene('hard', *items)
        check('score: a %s is an error' % name, 'one-swipe' in rules(V.validate(both(m), ANA, LEAD, portrait=False)))
        check('not a score: a %s is not' % name, 'one-swipe' not in rules(V.validate(m, ANA, LEAD, portrait=False)))
    check('score: the same way twice is an error', 'repeat-dir' in rules(V.validate(both(twice), ANA, LEAD, portrait=False)))
    check('not a score: the same way twice after 1 s is not', 'repeat-dir' not in rules(V.validate(twice, ANA, LEAD, portrait=False)))
    for a, b, want in (('D', 'D', 'down'), ('U', 'U', 'up'), ('U', 'D', 'split'), ('UL', 'DR', 'split'), ('L', 'R', 'open'), ('DL', 'DR', 'open'),
                       ('R', 'L', 'closed'), ('UR', 'UL', 'closed'), ('L', 'L', None), ('DR', 'UR', None)):
        check('shape of %s+%s' % (a, b), V.pair_shape(a, b) == want, str(V.pair_shape(a, b)))


# ---- 0. the clean charts ----------------------------------------------------------
def test_base():
    maps = {d: pack(d, BASE[d]) for d in FOUR}
    res = {}
    for d in FOUR:
        res[d] = V.validate(maps[d], ANA, LEAD)
        s = res[d]['stats']
        check('clean %s chart has no errors' % d, not res[d]['errors'], 'level %s, %.2f swings/s; %s' % (s.get('level'), s.get('sps', 0), '; '.join(res[d]['errors'][:4])))
        expect('clean %s chart with two empty bars' % d, scene(d), [])
    r = V.validate_set(maps, ANA, res)
    check('clean set of four has no errors', not r['errors'], '; '.join(r['errors']) + str(r['stats']['levels']))
    rep = V.find_repeats(ANA)
    check('the copied bars are found', any(x['lag'] == 16 and x['b0'] == 28 and x['b1'] == 35 and x['copied'] for x in rep), str(rep))


# ---- 0. the speed of the blocks ---------------------------------------------------------
def test_speed():
    line = lambda nps: [i / nps for i in range(200)]
    for d in V.DIFFS:
        mid = V.lead_of(d, 135, line(V.LEAD_NPS[d]))
        check(d + ': a middling chart runs at the speed of the level', abs(mid - LEAD[d]) < 0.026, str(mid))
        check(d + ': more notes, faster', V.lead_of(d, 135, line(1.3 * V.LEAD_NPS[d])) < mid)
        check(d + ': slower song, slower blocks', V.lead_of(d, 100, line(V.LEAD_NPS[d])) > mid)
        ends = V.lead_of(d, 250, line(3 * V.LEAD_NPS[d])), V.lead_of(d, 60, line(V.LEAD_NPS[d] / 3))
        check(d + ': it stays near the level', 0.85 * LEAD[d] < ends[0] and ends[1] < 1.25 * LEAD[d], str(ends))


# ---- 1. format -----------------------------------------------------------------------
def test_schema():
    m = pack('hard', BASE['hard'])
    for name, edit in {
        'missing key': lambda m: m.pop('beats'), 'wrong lead time': lambda m: m.update(leadTime=2.0),
        'unknown difficulty': lambda m: m.update(difficulty='insane'), 'version': lambda m: m.update(version=2),
        'bad arrow': lambda m: m['notes'][5].update(dir='X'), 'bad lane': lambda m: m['notes'][5].update(lane=4),
        'bad row': lambda m: m['notes'][5].update(row=-1), 'bad thumb': lambda m: m['notes'][5].update(hand='l'),
        'id is not the index': lambda m: m['notes'][5].update(id=7), 'extra key': lambda m: m['notes'][5].update(x=1),
        'not sorted': lambda m: m['notes'][5].update(t=1.0), 'empty': lambda m: m.update(notes=[]),
        'bad chain': lambda m: m['notes'][5].update(chain={'id': 1}), 'section kind': lambda m: m['sections'][0].update(kind='chorus'),
        'beats not increasing': lambda m: m['beats'].insert(3, 0.0),
    }.items():
        c = copy.deepcopy(m)
        edit(c)
        expect('format: ' + name, c, 'schema')


# ---- 2. scenes: one local rule each ---------------------------------------------------------
def test_scenes():
    bad = [   # (rule, difficulty, items, rules that come along by nature)
        ('gap', 'hard', [(0, 'L', 0, 1, 'D'), (2, 'L', 0, 1, 'U')], ('slot',)),
        ('gap', 'normal', [(0, 'L', 0, 2, 'D'), (2, 'L', 0, 1, 'U')], ('streak',)),
        ('gap', 'easy', [(0, 'L', 0, 2, 'D'), (4, 'L', 0, 1, 'U')], ()),
        ('gap', 'expert', [(0, 'L', 0, 2, 'D'), (1, 'L', 0, 1, 'U')], ('run-hands', 'travel')),
        ('travel', 'expert', [(0, 'L', 0, 2, 'D'), (2, 'L', 0, 0, 'U')], ()),
        ('travel', 'hard', [(0, 'R', 3, 2, 'D'), (2.2, 'R', 2, 1, 'U')], ('grid',)),
        ('move2', 'hard', [(0, 'L', 0, 2, 'U'), (2.65, 'L', 0, 0, 'D')], ('grid', 'travel')),
        ('turn', 'hard', [(0, 'L', 0, 1, 'D'), (6, 'L', 0, 2, 'L')], ()),
        ('turn', 'expert', [(0, 'L', 0, 1, 'D'), (2, 'L', 0, 1, 'L')], ()),
        ('reset', 'normal', [(0, 'L', 0, 1, 'D'), (6, 'L', 0, 2, 'D')], ()),
        ('reset', 'expert', [(0, 'L', 0, 2, 'D'), (3, 'L', 0, 1, 'DL')], ()),
        ('slot', 'hard', [(0, 'L', 0, 1, 'D'), (3, 'L', 0, 1, 'U')], ()),
        ('slot', 'easy', [(0, 'L', 0, 1, 'D'), (4.6, 'L', 0, 1, 'U')], ('grid',)),
        ('dot-gap', 'normal', [(0, 'L', 0, 2, 'D'), (2.6, 'L', 0, 1, 'ANY')], ('gap', 'grid', 'streak', 'eaten')),
        ('dot-gap', 'expert', [(0, 'L', 0, 1, 'D'), (2, 'L', 1, 1, 'ANY')], ()),
        ('top-gap', 'expert', [(0, 'L', 1, 2, 'D'), (3, 'L', 0, 1, 'U')], ()),
        ('top-gap', 'hard', [(0, 'R', 2, 2, 'D'), (4, 'R', 3, 1, 'U')], ()),
        ('top-twice', 'hard', [(0, 'L', 1, 2, 'D'), (8, 'L', 1, 2, 'U')], ()),
        ('lanes', 'hard', [(0, 'L', 2, 1, 'D')], ()),
        ('lanes', 'expert', [(0, 'R', 1, 1, 'U')], ()),
        ('hands', 'normal', [(0, 'L', 0, 1, 'D'), (1, 'R', 3, 1, 'D')], ('grid',)),
        ('hands', 'expert', [(0, 'L', 0, 1, 'D'), (0.6, 'R', 3, 1, 'D')], ('grid',)),
        ('thumbs', 'hard', [(0, 'L', 1, 1, 'R'), (1, 'R', 2, 0, 'D')], ()),
        ('thumbs', 'expert', [(0, 'L', 1, 0, 'U'), (1, 'R', 2, 1, 'DL')], ()),
        ('eaten', 'expert', [(0, 'L', 1, 1, 'R'), (2, 'R', 2, 1, 'UR')], ()),
        ('eaten', 'hard', [(0, 'L', 1, 1, 'R'), (2, 'R', 2, 1, 'ANY')], ()),
        ('streak', 'hard', [(0, 'L', 0, 2, 'D'), (2.35, 'L', 0, 1, 'U'), (4.7, 'L', 0, 2, 'D'), (7.05, 'L', 0, 1, 'U')], ('grid',)),
        ('streak', 'expert', [(0, 'L', 0, 2, 'D'), (2, 'L', 0, 1, 'U'), (4, 'L', 0, 2, 'D'), (6, 'L', 0, 1, 'U'), (8, 'L', 0, 2, 'D')], ()),
        ('double-free', 'hard', [(0, 'L', 0, 1, 'D'), (0, 'R', 3, 1, 'D'), (1, 'L', 0, 2, 'U')], ('gap', 'travel')),
        ('double-free', 'normal', [(0, 'L', 0, 1, 'D'), (2, 'R', 3, 1, 'D'), (2, 'L', 0, 2, 'D')], ('gap', 'reset')),
        ('double-dirs', 'easy', [(0, 'L', 0, 1, 'UL'), (0, 'R', 3, 1, 'UR')], ()),
        ('double-dirs', 'normal', [(0, 'L', 0, 1, 'R'), (0, 'R', 3, 1, 'L')], ()),
        ('double-dirs', 'hard', [(0, 'L', 0, 1, 'U'), (0, 'R', 3, 1, 'D')], ()),
        ('double-dirs', 'expert', [(0, 'L', 1, 1, 'U'), (0, 'R', 3, 1, 'D')], ()),
        ('double-dirs', 'expert', [(0, 'L', 0, 1, 'DR'), (0, 'R', 3, 1, 'DR')], ()),
        ('double-inner', 'normal', [(0, 'L', 1, 1, 'D'), (0, 'R', 2, 1, 'D')], ()),
        ('dot-place', 'hard', [(0, 'L', 0, 1, 'ANY'), (0, 'R', 3, 1, 'D')], ()),
        ('dot-place', 'hard', [(0, 'L', 0, 1, 'ANY'), (0, 'L', 0, 2, 'ANY')], ()),
        ('overlap', 'hard', [(0, 'L', 0, 1, 'D'), (0, 'L', 0, 1, 'D')], ('stack-shape',)),
        ('stack-shape', 'hard', [(0, 'L', 0, 1, 'D'), (0, 'L', 1, 1, 'D')], ()),
        ('stack-shape', 'expert', [(0, 'L', 0, 2, 'D'), (0, 'L', 0, 1, 'D'), (0, 'L', 0, 0, 'D')], ()),
        ('stacks', 'easy', [(0, 'L', 0, 2, 'D'), (0, 'L', 0, 1, 'D')], ()),
        ('chain-links', 'normal', [(0, 'L', 0, 2, 'D', 3)], ()),
        ('chain-links', 'hard', [(0, 'L', 0, 1, 'R', 3)], ('lanes',)),
        ('chain-gap', 'hard', [(0, 'L', 0, 2, 'D', 3), (3.2, 'L', 1, 0, 'U')], ('grid',)),
        ('chain-gap', 'normal', [(0, 'L', 0, 2, 'D', 2), (3.8, 'L', 1, 1, 'U')], ('grid',)),
        ('pairs', 'hard', [(0, 'L', 0, 1, 'D'), (1, 'R', 3, 1, 'D'), (2, 'L', 0, 2, 'U')], ('gap', 'travel')),
        ('pairs', 'hard', [(8, 'L', 0, 1, 'D'), (9, 'R', 3, 1, 'D'), (12, 'L', 0, 2, 'U'), (13, 'R', 3, 2, 'U'), (16, 'L', 0, 1, 'D'), (17, 'R', 3, 1, 'D')], ()),
        ('pairs', 'easy', [(8, 'L', 0, 2, 'U'), (10, 'R', 3, 2, 'U'), (16, 'L', 0, 1, 'D'), (18, 'R', 3, 1, 'D')], ()),
        ('run-hands', 'expert', [(0, 'L', 0, 1, 'D'), (1, 'R', 3, 1, 'D'), (2, 'R', 3, 2, 'U')], ('gap', 'travel')),
        ('run-turn', 'expert', [(0, 'L', 0, 1, 'D'), (1, 'R', 3, 1, 'D'), (2, 'L', 0, 1, 'L'), (3, 'R', 3, 1, 'U')], ('turn',)),
    ]
    for i, (rule, diff, items, also) in enumerate(bad):
        expect('%s: %s %s' % (rule, diff, items[-1][:5]), scene(diff, *items), rule, also=also)
    good = [  # the legal neighbours
        ('hard', [(0, 'L', 0, 2, 'D'), (3, 'L', 0, 1, 'U')]), ('normal', [(0, 'L', 0, 2, 'D'), (4, 'L', 0, 1, 'U')]),
        ('easy', [(0, 'L', 0, 2, 'D'), (6, 'L', 0, 1, 'U')]), ('expert', [(0, 'L', 0, 1, 'D'), (2, 'L', 0, 1, 'U')]),
        ('expert', [(0, 'L', 0, 2, 'D'), (2, 'L', 0, 1, 'U'), (4, 'L', 0, 2, 'D'), (6, 'L', 0, 1, 'U')]),
        ('hard', [(0, 'L', 0, 2, 'D'), (4, 'L', 0, 0, 'U')]), ('hard', [(0, 'L', 0, 1, 'D'), (8, 'L', 0, 2, 'L')]),
        ('expert', [(0, 'L', 0, 1, 'D'), (3, 'L', 0, 1, 'L')]), ('normal', [(0, 'L', 0, 1, 'D'), (8, 'L', 0, 2, 'D')]),
        ('hard', [(0, 'L', 0, 1, 'D'), (4, 'L', 0, 1, 'U')]), ('normal', [(0, 'L', 0, 2, 'D'), (4, 'L', 0, 1, 'ANY')]),
        ('expert', [(0, 'L', 1, 2, 'D'), (4, 'L', 0, 1, 'U')]), ('hard', [(0, 'L', 1, 1, 'R'), (2, 'R', 2, 0, 'D')]),
        ('expert', [(0, 'L', 1, 1, 'R'), (3, 'R', 2, 1, 'UR')]), ('easy', [(0, 'L', 0, 1, 'L'), (0, 'R', 3, 1, 'R')]),
        ('normal', [(0, 'L', 0, 1, 'UL'), (0, 'R', 3, 1, 'UR')]), ('hard', [(0, 'L', 1, 1, 'U'), (0, 'R', 2, 1, 'U')]),
        ('expert', [(0, 'L', 0, 1, 'U'), (0, 'R', 3, 1, 'D')]), ('hard', [(0, 'L', 0, 2, 'D'), (0, 'L', 0, 1, 'D')]),
        ('hard', [(0, 'L', 0, 2, 'D', 3), (4, 'L', 0, 1, 'U')]), ('hard', [(0, 'L', 0, 1, 'UR', 2)]),
        ('normal', [(0, 'R', 2, 1, 'R', 2)]),
        ('hard', [(8, 'L', 0, 1, 'D'), (9, 'R', 3, 1, 'D'), (12, 'L', 0, 2, 'U'), (13, 'R', 3, 2, 'U')]),
        ('easy', [(8, 'L', 0, 1, 'D'), (10, 'R', 3, 1, 'D')]),
        ('expert', [(i, 'LR'[i % 2], 0 if i % 2 == 0 else 3, 1, 'DU'[i // 2 % 2]) for i in range(8)]),
        ('expert', [(i, 'LR'[i % 2], (i // 2) % 2 if i % 2 == 0 else 3, 1, 'DU'[i // 2 % 2]) for i in range(1)]),
    ]
    for diff, items in good:
        expect('legal: %s %s' % (diff, [x[:5] for x in items[:2]]), scene(diff, *items), [])
    # chains with a wrong shape or spacing, chain too early, elements missing
    c = scene('hard', (0, 'L', 0, 2, 'D', 3))
    for name, rule, f in (('zig-zag', 'chain-shape', lambda n: n[2].update(lane=1)), ('mixed arrows', 'chain-shape', lambda n: n[1].update(dir='U')),
                          ('spacing', 'chain-step', lambda n: n[2].update(t=round(n[2]['t'] + 0.01, 4))), ('missing link', 'chain-shape', lambda n: n[1].update(chain=None))):
        x = copy.deepcopy(c)
        f([n for n in x['notes'] if n['chain']])
        expect('chain: ' + name, x, rule, also=('gap', 'grid', 'chain-gap', 'reset') if name == 'missing link' else ())
    early = [dict(n) for n in BASE['normal']]
    k = next(i for i, n in enumerate(early) if i > 5 and n['dir'] == 'D')
    n = early[k]
    n['chain'] = {'id': 1, 'index': 0, 'count': 2}
    early.append(dict(n, t=round(n['t'] + 0.06, 4), row=1, chain={'id': 1, 'index': 1, 'count': 2}))
    expect('chain-early', pack('normal', early), 'chain-early', also=('slot',))


# ---- 3. runs on expert --------------------------------------------------------------------------
def run_items(n, step=0, f=lambda h, k: (0, 1)):
    out = []
    for i in range(n):
        h, k = 'LR'[i % 2], i // 2
        lane, row = f(h, k)
        out.append((step + i, h, lane if h == 'L' else 3 - lane, row, 'DU'[k % 2]))
    return out


def test_runs():
    """Runs are placed from bar 20:00, with bars 20-21 and the first beat after them empty."""
    def at(bar, items):
        d = (bar - 20) * 16
        notes = [n for n in BASE['expert'] if not bar * 2.0 <= n['t'] < bar * 2.0 + 4.0]
        for step, h, l, r, a in items:
            notes.append(raw(bar * 16 + 8 + step, h, l, r, a))
        return pack('expert', notes)
    lane_walk = lambda h, k: (k % 2, 1)
    row_walk = lambda h, k: (0, 1 + k % 2)
    expect('legal run of 4, one row', at(20, run_items(4, f=row_walk)), [])
    expect('legal run of 8, one row', at(20, run_items(8, f=row_walk)), [])
    expect('legal run of 12 in a drop, in place', at(36, run_items(12)), [])
    expect('run-shape: 6 hits with lane changes', at(20, run_items(6, f=lane_walk)), 'run-shape', also=('travel',))
    expect('run-shape: 12 hits, one row', at(36, run_items(12, f=row_walk)), 'run-shape')
    expect('run-shape: 12 hits on inner lanes', at(36, run_items(12, f=lambda h, k: (1, 0))), 'run-shape', also=('slot', 'view'))
    expect('run-length: 12 hits outside a drop', at(20, run_items(12)), 'run-length')
    expect('run-length: 18 hits', at(36, run_items(18)), 'run-length')
    expect('run-rest: 6 hits, then half a beat', at(20, run_items(6) + [(7, 'R', 3, 2, 'U')]), 'run-rest', also=('reset',))
    m = at(36, run_items(12))['notes']
    for bar in (24, 40):
        m = [n for n in m if not bar * 2.0 <= n['t'] < bar * 2.0 + 4.0] + [raw(bar * 16 + 8 + s, h, l, r, a) for s, h, l, r, a in run_items(12)]
    m.append(raw(24 * 16, 'L', 0, 2, 'D'))
    m.append(raw(24 * 16, 'R', 3, 2, 'D'))
    expect('run-length: three runs of 12', pack('expert', m), 'run-length')


def test_streams():
    """Esperto+ (§3.11): only the rules on runs, gaps and turns, on a bare passage."""
    def has(name, bar, items, want, absent=()):
        notes = [n for n in BASE['expert'] if not bar * 2.0 <= n['t'] < bar * 2.0 + 6.0]
        notes += [raw(bar * 16 + 4 + step, h, l, r, a) for step, h, l, r, a in items]
        got = rules(V.validate(pack('expertplus', notes, made='score'), ANA))
        tested.update(want)
        check('esperto+: ' + name, set(want) <= set(got) and not set(absent) & set(got), str(got))
    runs = ('run-length', 'run-shape', 'run-hands', 'run-turn', 'run-rest', 'gap', 'travel', 'hands', 'streak')
    row_walk, lane_walk = lambda h, k: (0, 1 + k % 2), lambda h, k: (k % 2, 1)
    has('a run of 32 in a drop, one row', 36, run_items(32, f=row_walk), [], runs)
    has('a run of 16 anywhere, one lane', 20, run_items(16, f=lane_walk), [], runs)
    has('a run of 34', 36, run_items(34), ['run-length'])
    has('a run of 20 outside a drop', 20, run_items(20), ['run-length'])
    has('a run of 20 with lane changes', 36, run_items(20, f=lane_walk), ['run-shape'])
    has('one thumb on two 16ths', 20, [(0, 'L', 0, 1, 'D'), (1, 'L', 0, 1, 'U')], ['gap'])
    has('eight 8ths with one thumb, then a rest', 20, [(2 * i, 'L', 0, 1, 'DU'[i % 2]) for i in range(8)], [], runs)
    has('ten 8ths with one thumb', 20, [(2 * i, 'L', 0, 1, 'DU'[i % 2]) for i in range(10)], ['streak'])
    has('doubles in 8ths, also one up one down', 20, [(2 * i, h, 0 if h == 'L' else 3, 1, 'DU'[(i + (h == 'R')) % 2]) for i in range(6) for h in 'LR'], [], runs + ('double-gap',))
    has('a double to one side', 20, [(0, 'L', 0, 1, 'L'), (0, 'R', 3, 1, 'L')], ['double-dirs'])


# ---- 4. rules about the whole chart ----------------------------------------------------------------
def test_global():
    hard, expert = BASE['hard'], BASE['expert']
    m = pack('hard', hard)
    m['notes'][30]['t'] = round(m['notes'][30]['t'] + 0.02, 4)
    expect('grid', m, 'grid')
    m = pack('normal', [n for n in BASE['normal'] if not 40 <= n['t'] < 44] + [raw(S0 + 1, 'L', 0, 1, 'D')])
    expect('grid: a 16th on normal', m, 'grid')
    a = copy.deepcopy(ANA)
    gone = {n['t'] for n in hard[20:28]}
    a['onsets']['full'] = [o for o in a['onsets']['full'] if o['t'] not in gone]
    expect('onset', pack('hard', hard), 'onset', ana=a)
    a = copy.deepcopy(ANA)
    a['envelope']['rms'][800:840] = [0.0] * 40
    expect('silence', pack('hard', hard), 'silence', ana=a)

    expect('density: too thin', pack('hard', [n for i, n in enumerate(hard) if not (i % 4 == 1 and 10 < n['t'] < 90)]), 'density', also=('reset', 'breather'))
    fours = lambda bar: [n for n in expert if not bar * 2.0 <= n['t'] < bar * 2.0 + 4.7] + [
        raw(bar * 16 + i // 4 * 5 + i % 4, 'LR'[i % 2], 0 if i % 2 == 0 else 3, 1, 'DU'[i // 2 % 2]) for i in range(26)]
    expect('peak: 6.5 swings/s in a verse', pack('expert', fours(20)), 'peak')
    expect('peak: the same in the last drop is legal', pack('expert', fours(36)), [])
    solo = [n for n in expert if not 72 <= n['t'] < 76]
    for k in range(15):
        solo.append(raw(36 * 16 + 2 * k, 'L', 0, 1, 'DU'[k % 2]))
        if k % 3 == 1:
            solo.append(raw(36 * 16 + 2 * k + 1, 'R', 3, 1, 'DU'[k // 3 % 2]))
    expect('peak-thumb', pack('expert', solo), 'peak-thumb', also=('run-hands', 'reset', 'streak'))
    dense = [n for n in hard if not 56 <= n['t'] < 80]
    k = 0
    for bar in range(28, 40):
        for s in (0, 2, 4, 6, 8, 10, 12, 14):
            h = 'LR'[k % 2]
            dense.append(raw(bar * 16 + s, h, 0 if h == 'L' else 3, 2 - (k // 2 % 2), 'DU'[k // 2 % 2]))
            k += 1
    expect('fatigue', pack('hard', dense), 'fatigue', also=('density', 'breather', 'reset', 'gap'))
    full = [n for n in BASE['normal']]
    for bar in range(3, 24, 4):
        full.append(raw(bar * 16 + 12, 'L', 0, 1, 'U'))
    got = V.validate(pack('normal', full), ANA, LEAD, portrait=False)
    check('breather', 'breather' in rules(got), str(rules(got)))
    tested.add('breather')

    diag = [dict(n) for n in BASE['easy']]
    for n in diag[20:60]:
        n['dir'] = {'D': 'DL', 'U': 'UR'}[n['dir']] if n['hand'] == 'L' else {'D': 'DR', 'U': 'UL'}[n['dir']]
    expect('diagonals', pack('easy', diag), 'diagonals', also=('double-dirs',))
    n0 = [n for n in hard]
    expect('start: first hit too early', pack('hard', [raw(4, 'R', 3, 2, 'D')] + n0), 'start', also=('reset',))
    expect('start: opening on an inner lane', pack('hard', [dict(n, lane=1) if i == 0 else n for i, n in enumerate(sorted(n0, key=lambda n: n['t']))]), 'start')
    expect('start: opening stroke not vertical', pack('hard', [dict(n, dir='L') if i == 0 else n for i, n in enumerate(sorted(n0, key=lambda n: n['t']))]), 'start', also=('turn', 'reset'))
    expect('end: not a double', pack('hard', [n for n in hard if not (n['hand'] == 'R' and n['t'] > 92.9)]), 'end')
    expect('end: too early', pack('hard', [n for n in hard if n['t'] < 91.0]), 'end', also=())
    expect('end: no time to see the last cube split', pack('hard', hard + [raw(48 * 16 - 3, 'L', 0, 1, 'D'), raw(48 * 16 - 3, 'R', 3, 1, 'D')]), 'end')
    expect('end: easy wants D+D', pack('easy', [dict(n, dir='U') if n['t'] > 92.9 else n for n in BASE['easy']]), 'end', also=('reset',))

    st = scene('hard', *[(0, 'L', 0, 2, 'D'), (0, 'L', 0, 1, 'D')])['notes']
    k = 0
    for i, n in enumerate(BASE['hard']):
        if n['dir'] == 'D' and n['hand'] == 'L' and 10 < n['t'] < 40 and k < 8:
            st.append(dict(n, row=1))
            k += 1
    expect('stacks', pack('hard', st), 'stacks', also=('slot', 'view'))
    ud = [dict(n) for n in expert]
    k = 0
    for n in ud:
        if n['hand'] == 'R' and n['t'] in {x['t'] for x in expert if x['hand'] == 'L'} and n['t'] < 90 and k < 4:
            n['dir'], n['row'] = 'U', 1
            k += 1
    expect('double-share: U+D', pack('expert', ud), 'double-share', also=('double-dirs', 'reset', 'slot', 'eaten'))
    inn = [dict(n) for n in hard]
    both = {x['t'] for x in hard if x['hand'] == 'L'} & {x['t'] for x in hard if x['hand'] == 'R'}
    for n in inn:
        if n['t'] in both and 10 < n['t'] < 45:
            n['lane'], n['row'] = (1, 1) if n['hand'] == 'L' else (2, 1)
    expect('double-share: inner lanes', pack('hard', inn), 'double-share', also=('travel', 'view'))
    tl = [dict(n) for n in expert]
    k = 0
    for n in tl:
        if n['dir'] == 'U' and n['row'] == 1 and k < 24 and 8 < n['t'] < 90 and n['t'] not in both:
            n['dir'] = 'L' if n['hand'] == 'L' else 'R'
            k += 1
    expect('turn-share', pack('expert', tl), 'turn-share', also=('turn',))
    rs = [dict(n) for n in expert]
    k = 0
    for n in rs:
        if n['dir'] == 'U' and n['row'] == 1 and k < 6 and 8 < n['t'] < 90:
            n['dir'] = 'D'
            k += 1
    expect('reset-share', pack('expert', rs), 'reset-share', also=('reset', 'eaten'))
    cp = [n for n in hard if not 56 <= n['t'] < 72] + [dict(n, t=round(n['t'] + 32.0, 4)) for n in hard if 24 <= n['t'] < 40]
    expect('repeat: the second pass is the first', pack('hard', cp), 'repeat', also=('reset',))


# ---- 5. visibility -------------------------------------------------------------------------------------
def with_camera(cam, boost, f, vanish=-0.34):     # -0.34: the lower view of landscape up to 1.2.3
    keep, now = dict(V._LAYOUT), V.VANISH
    V._LAYOUT.clear()
    V.VANISH = vanish
    V.camera_constants().update(CAM_DIST=cam, BOOST=boost)
    try:
        return f()
    finally:
        V.VANISH = now
        V._LAYOUT.clear()
        V._LAYOUT.update(keep)


def pair_view(diff, a, b, gap):
    notes = [dict(id=0, t=5.0, lane=a[0], row=a[1], hand='L', dir='D', chain=None), dict(id=1, t=5.0 + gap, lane=b[0], row=b[1], hand='L', dir='D', chain=None)]
    return V.clear_views(notes, V.HIDDEN_LEAD[diff])[1]


def test_view():
    old = lambda f: with_camera(5.6, 1.15, f)
    s = scene('hard', (0, 'L', 1, 1, 'D'), (3, 'L', 1, 0, 'U'))
    old(lambda: expect('view: (1,1) hides (1,0) with the close camera', s, 'view'))
    s2 = scene('hard', (0, 'L', 1, 1, 'D'), (5, 'L', 1, 0, 'U'))
    old(lambda: expect('view: a 16th later it is visible', s2, []))
    # the 4.1 table must be the union of what the two cameras of §9 hide, no more and no less; the raised view of 1.2.4 hides less
    wrong = []
    for d in FOUR:
        for (a, b), (lo, hi) in V.HIDDEN[d].items():
            hid = lambda: {g for g in range(int(100 * V.RULES[d]['handGap']), 130, 2) if pair_view(d, a, b, g / 100.0) < V.RULES[d]['view'] - 0.011}
            both, new = old(hid) | with_camera(9.5, 0.5, hid), with_camera(9.5, 0.5, hid, V.VANISH)
            if not both or min(both) < 100 * lo - 1 or not 100 * hi - 5 <= max(both) <= 100 * hi + 0.5 or not new <= both:
                wrong.append((d, a, b, (lo, hi), min(both or [0]), max(both or [0])))
    check('the table of 4.1 agrees with the full sum', not wrong, str(wrong))
    # projection against the real layout module
    js = """import('%s').then(async (L) => { const C = await import('%s'); const out = [];
      for (const [w, h] of [[844, 390], [390, 844], [667, 375]]) { const lay = L.computeLayout(w, h, { top: 58, bottom: 0 });
        for (let l = 0; l < 4; l++) for (let r = 0; r < 3; r++) for (const tu of [-0.02, 0, 0.1, 0.5, 1.0, 1.5]) {
          const o = L.projectNote(lay, l, r, C.noteZ(tu, 1.55), { x: 0, y: 0, scale: 1 }); out.push([w, h, l, r, tu, o.x, o.y, o.scale * lay.boxPx]); } }
      console.log(JSON.stringify(out)); });""" % (os.path.join(ROOT, 'js/render/layout.js'), os.path.join(ROOT, 'js/config.js'))
    try:
        out = json.loads(subprocess.run(['node', '--input-type=module', '-e', js], capture_output=True, text=True, timeout=20).stdout)
    except (OSError, ValueError, subprocess.TimeoutExpired) as e:
        check('camera equals js/render/layout.js', False, 'node: %s' % e)
        return
    worst = 0.0
    for w, h, l, r, tu, x, y, box in out:
        lay = V.screen_layout(w, h)
        px, py, sc = V.project_notes(lay, l, r, tu, 1.55)
        worst = max(worst, abs(px - x), abs(py - y), abs(sc * lay['box'] - box))
    check('camera equals js/render/layout.js', worst < 0.01, 'largest difference %.4f px over %d points' % (worst, len(out)))


# ---- 6. the code printed in the document ------------------------------------------------------------------
def test_document():
    src = open(os.path.join(ROOT, 'docs', 'MAPPING.md'), encoding='utf-8').read()
    ns = {'math': math}
    exec('\n'.join(re.findall(r'```python\n(.*?)```', src, re.S)), ns)
    scr = lambda d: (V.GV[d][0], -V.GV[d][1])
    rnd = random.Random(3)
    worst = 0
    for _ in range(300):
        a = (rnd.randrange(4), rnd.randrange(3), rnd.choice(V.DIR8))
        b = (rnd.randrange(4), rnd.randrange(3), rnd.choice(V.DIR8))
        worst = max(worst, abs(V.travel(a, b) - ns['travel']((a[0], a[1], scr(a[2])), (b[0], b[1], scr(b[2])))))
    check('travel() as in the document', worst < 1e-6, '%.6f' % worst)
    for d in FOUR:
        by = V.group_swings(pack(d, BASE[d])['notes'])
        sw = by['L'] + by['R']
        doc = ns['level']([{'t': s['t0'], 'tEnd': s['t1'], 'hand': s['hand'], 'first': V.head_slot(s), 'last': V.tail_slot(s), 'u': scr(s['eff'])} for s in sw])
        mine = V.level(sw)
        check('level() as in the document, %s' % d, abs(doc[0] - mine[0]) < 1e-9 and doc[1] == mine[1], '%.3f %d' % mine)
    notes, t = [], 3.0
    for i in range(90):
        t += rnd.choice((0.11, 0.21, 0.23, 0.27, 0.34, 0.46))
        h = rnd.choice('LR')
        notes.append({'id': i, 't': t, 'lane': rnd.randrange(2) + 2 * (h == 'R'), 'row': rnd.randrange(3), 'hand': h, 'dir': 'D', 'chain': None})
    cam, boost = (float(re.search(x, src).group(1)) for x in (r'd = ([0-9.]+) \+ max', r'\(1 \+ ([0-9.]+)\*u\*u'))
    mine = with_camera(cam, boost, lambda: V.clear_views(notes, 1.55), V.VANISH)
    diff = max(abs(mine[i] - ns['clear_view'](notes, i, 1.55)) for i in range(0, 90, 2))
    check('clear_view() as in the document', diff < 0.041, 'largest difference %.2f s' % diff)


# ---- 7. warnings and the four charts together ---------------------------------------------------------------
def test_warnings():
    hard = BASE['hard']
    ch = [dict(n) for n in BASE['hard']]
    add, k = [], 0
    for n in ch:
        if n['dir'] == 'D' and n['t'] > 12 and k < 26 and n['t'] < 90 and not any(x['hand'] != n['hand'] and x['t'] == n['t'] for x in hard):
            n['chain'] = {'id': k, 'index': 0, 'count': 2}
            add.append(dict(n, t=round(n['t'] + 0.06, 4), row=1, chain={'id': k, 'index': 1, 'count': 2}))
            k += 1
    m = pack('hard', ch + add)
    r = V.validate(m, ANA, LEAD, portrait=False)
    check('warning chains: 26 chains on hard', 'chains' in rules(r, 'warning') and r['stats']['chains'] == 26, str(rules(r)))
    left = [n for n in hard if not 40 <= n['t'] < 48] + [raw(20 * 16 + 4 * k, 'L', 0, 1 + k % 2, 'DU'[k % 2]) for k in range(16)]
    expect_warning('warning balance: 8 s for one thumb', pack('hard', left), 'balance')
    b = V.validate(pack('hard', hard), ANA, LEAD)
    for rule in ('diagonals', 'left-right', 'dots', 'position', 'vertical-run', 'chains', 'two-slot'):
        check('warning %s: the clean chart is too plain' % rule, rule in rules(b, 'warning'))
        tested.add(rule)
    # the song that goes on, the thumb that owns the beat, the same two bars for ever: the plain charts have them all
    warns = lambda m, rule, ana=None: rule in rules(V.validate(m, ana or ANA, LEAD), 'warning')
    quiet = copy.deepcopy(ANA)
    for k in range(int((LAST * U16 + 0.3) * 20), len(quiet['envelope']['low'])):
        quiet['envelope']['low'][k] = 0.0
    check('warning end-early: strong sounds after the last hit', warns(pack('hard', hard), 'end-early') and not warns(pack('hard', hard), 'end-early', quiet))
    check('warning beat-owner: one thumb has every beat on expert, not on hard', warns(pack('expert', BASE['expert']), 'beat-owner') and not warns(pack('hard', hard), 'beat-owner'))
    check('warning loop: two bars that never change', warns(pack('hard', hard), 'loop') and not warns(pack('easy', BASE['easy']), 'loop'))
    expect_warning('warning eaten-early: a swipe up and in, the other thumb one row up', scene('normal', (0, 'L', 1, 1, 'UR'), (2, 'R', 2, 1, 'U')), 'eaten-early')
    check('warning eaten-early: not when the arrows disagree', not warns(scene('normal', (0, 'L', 1, 1, 'UR'), (2, 'R', 2, 1, 'D')), 'eaten-early'))
    check('warning view-small: visible on 844 x 390, late on 667 x 375', warns(scene('hard', (0, 'L', 1, 2, 'D'), (5, 'L', 1, 1, 'U')), 'view-small')
          and not warns(scene('hard', (0, 'L', 1, 2, 'D'), (6, 'L', 1, 1, 'U')), 'view-small'))
    up = [dict(n, dir='U', row=1) if abs(n['t'] - 48.0) < 0.01 else n for n in hard]
    check('warning drop: its double goes up', warns(pack('hard', up), 'drop') and not warns(pack('hard', hard), 'drop'))
    tested.update(('end-early', 'beat-owner', 'loop', 'view-small', 'drop'))
    check('data and text agree', len(b['issues']) == len(b['errors']) + len(b['warnings']) and all(i['msg'] in b['warnings'][k] for k, i in enumerate(b['issues']) if not b['errors']))


def test_set():
    full = {d: pack(d, BASE[d]) for d in FOUR}

    def run(name, want, edit):
        maps = dict(full)
        edit(maps)
        r = V.validate_set(maps, ANA)
        tested.add(want)
        check('set: ' + name, want in rules(r) or want in rules(r, 'warning'), 'errors %s, warnings %s' % (rules(r), rules(r, 'warning')))
    run('normal is as dense as hard', 'set-step', lambda m: m.update(normal=pack('normal', BASE['hard'])))
    run('two charts of the same level', 'set-level', lambda m: m.update(expert=pack('expert', BASE['hard'])))
    run('no hit on the drop', 'set-accents', lambda m: m.update(easy=pack('easy', [n for n in BASE['easy'] if abs(n['t'] - 48.0) > 0.01])))
    run('another ending', 'set-accents', lambda m: m.update(easy=pack('easy', [n for n in BASE['easy'] if n['t'] < 92.0])))
    run('a chart that cannot be read', 'set', lambda m: m.update(easy=pack('easy', [])))
    part = lambda a, b: pack('expert', [n for n in BASE['expert'] if not a <= n['t'] < b] + [n for n in BASE['hard'] if a <= n['t'] < b])
    r = V.validate_set(full, ANA)
    check('set: the clean set is a step up everywhere', not {'set-flat', 'set-drop'} & set(rules(r, 'warning')), str(r['warnings']))
    run('expert is as thin as hard for 6 bars', 'set-flat', lambda m: m.update(expert=part(16.0, 28.0)))
    run('the drop of expert is the one of hard', 'set-drop', lambda m: m.update(expert=part(48.0, 88.0)))
    run('hits that hard does not have', 'set-shared', lambda m: m.update(normal=pack('normal', [dict(n, t=round(n['t'] + (0.25 if 20 < n['t'] < 60 else 0), 4)) for n in BASE['normal']])))


def test_fuzz():
    """Nonsense charts must be refused, not crash the validator."""
    rnd, crashed = random.Random(11), []
    for k in range(40):
        d, notes, cid = FOUR[k % 4], [], 0
        for p in range(16, 16 + rnd.choice((24, 64)), rnd.choice((1, 2, 3, 8))):
            for h in rnd.choice(('L', 'R', 'LR', 'LL', 'LRR')):
                lane, row, a = rnd.randrange(4), rnd.randrange(3), rnd.choice(V.DIR_KEYS)
                links = rnd.choice((1, 1, 1, 2, 3, 4))
                for i in range(links):
                    notes.append(dict(raw(p, h, min(3, lane + i), row, a, {'id': cid, 'index': i, 'count': links} if links > 1 else None), t=round(p * U16 + 0.05 * i, 4)))
                cid += 1
        if k % 10 == 9:
            notes = notes[:rnd.randrange(1, 5)]
        try:
            r = V.validate(pack(d, notes), ANA, LEAD)
            V.print_stats([('x', d, r)]) if k == 0 and VERBOSE else None
            if not r['errors']:
                crashed.append('chart %d accepted' % k)
        except Exception as e:                       # noqa: BLE001
            crashed.append('chart %d: %r' % (k, e))
    check('40 nonsense charts are refused without a crash', not crashed, '; '.join(crashed[:5]))


def test_plans():
    """tools/thumbs.py: what the plan decides is in the score, and the movement it finds is one the validator accepts."""
    import arrange as A
    import thumbs as T
    small = '# charting: 3\n@ L V 01-02 | R M 11-02\n 1 | 0 8 | 4 12\n 2 = x1\n 3 | 0:D0 4? 8 | 0:D0 12:W\n'
    plan = T.read(small)
    found, _ = T.solve('chiptune', 'normal', plan)
    steps = lambda h, b: [k % 16 for k in sorted(found) if k // 16 == b and h in found[k]]
    check('plan: the steps of each thumb are kept', steps('L', 1) == [0, 8] and steps('R', 1) == [4, 12])
    check('plan: = x1 exchanges the thumbs', steps('L', 2) == [4, 12] and steps('R', 2) == [0, 8])
    check('plan: only a stroke with ? may go', set(steps('L', 3)) | {4} == {0, 4, 8} and steps('R', 3) == [0, 12])
    check('plan: a fixed gesture is obeyed', found[48]['L'][0] == 'D' and found[48]['R'][0] == 'D' and T.LINE[found[60]['R'][0]] == 'W')
    for h in 'LR':
        ways = [found[k][h][0][0] for k in sorted(found) if h in found[k]]
        check('plan: thumb %s goes up and down in turn' % h, all(a != b for a, b in zip(ways, ways[1:])), ' '.join(ways))
    import table as B
    for f in sorted(os.listdir(B.TABLES)):
        song, table = f[:-4], B.read(f[:-4])
        for lv, d in table.items():
            plan = {b[1]: tuple([(s, x[3]) for s, x in b[2][h]] for h in 'LR') for b in T.read(open(os.path.join(T.PLANS, '%s.%s.txt' % (song, lv)), encoding='utf-8').read()) if b[0] == 'bar'}
            want = {n: tuple(sorted((B.STEP(w), w.endswith('?')) for w in side) for side in b) for n, b in d['bars'].items()}
            check('table and plan of %s.%s have the same rhythm' % (song, lv), plan == want, 'bars %s' % [n for n in want if plan.get(n) != want[n]][:8])
    for f in sorted(os.listdir(T.PLANS)):
        name = f[:-4]
        want = {(b[1], h): b[2][h] for b in T.read(open(os.path.join(T.PLANS, f), encoding='utf-8').read()) if b[0] == 'bar' for h in 'LR'}
        score = A.parse(open(A.score_path(*name.split('.')), encoding='utf-8').read())
        bad = [b for (b, h), w in want.items() if not {s for s, x in w if not x[3]} <= {n[0] for n in score.get(b, {}).get(h, [])} <= {s for s, _ in w}]
        check('plan and score of %s have the same rhythm' % name, not bad, 'bars %s' % bad)


if __name__ == '__main__':
    for f in (test_base, test_speed, test_score, test_schema, test_scenes, test_runs, test_streams, test_global, test_view, test_document, test_warnings, test_set, test_fuzz, test_plans):
        try:
            f()
        except Exception as e:                       # noqa: BLE001  a crash is a failure of that block, not of the run
            import traceback
            traceback.print_exc()
            check(f.__name__ + ' runs', False, repr(e))
    src = open(V.__file__, encoding='utf-8').read()
    # every rule that validate() can report as an ERROR must have been provoked above
    codes = set(re.findall(r"""\bE\('([a-z0-9-]+)'""", src))
    check('every ERROR rule was provoked', codes <= tested, 'not provoked: %s' % ', '.join(sorted(codes - tested)))
    print('%d checks, %d failed%s' % (count, len(failures), ': ' + '; '.join(failures) if failures else ''))
    sys.exit(1 if failures else 0)
