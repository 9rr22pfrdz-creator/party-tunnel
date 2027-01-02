#!/usr/bin/env python3
"""Party Tunnel - beatmap validator.

Checks charts against docs/MAPPING.md (the house rules) and the SPEC map format.
Written from the document, not from the generator: it is the independent check.

  ERROR   format, music, §2 limits, runs of §3.3, §4 readability, start/end of §5,
          rising levels, copied second passes (§8). A chart with an ERROR is not shipped.
  warning everything the document marks W, and the aims of §3 and §5 without a hard limit.

Every message starts with [rule] and says when: time, bar:step (both from 0, 16 steps per
bar) and thumb. validate() also returns them as data in res['issues'].

Usage:
  python3 tools/validate_maps.py                      # every chart in maps/
  python3 tools/validate_maps.py maps/phonk1.*.json   # some charts; charts of one song are also compared
  python3 tools/validate_maps.py --stats [files]      # one line per chart, all songs x difficulties
  python3 tools/validate_maps.py --brief [files]      # one line per chart: errors and warnings per rule
  python3 tools/validate_maps.py --png DIR [files]    # also draw timelines
  python3 tools/validate_maps.py --json [files]       # machine readable
Exit status 1 if any chart (or song set) has errors.

Reads: js/config.js (lead times), js/render/layout.js and js/render/notes.js (camera, so that
"can the arrow be seen" always matches the renderer), analysis/<song>.json, docs numbers in RULES.
"""
import bisect
import json
import math
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ---------------------------------------------------------------------------
# Grid, directions
# ---------------------------------------------------------------------------
LANES, ROWS = 4, 3
DIFFS = ['easy', 'normal', 'hard', 'expert', 'expertplus', 'insane']
TOP = ('expertplus', 'insane')             # the levels that exist only as scores, with long runs of 16ths
DIR8 = ['U', 'D', 'L', 'R', 'UL', 'UR', 'DL', 'DR']
DIR_KEYS = DIR8 + ['ANY']
SECTION_KINDS = {'intro', 'build', 'drop', 'break', 'outro', 'verse'}
_S = math.sqrt(0.5)
# Unit vectors in GRID space: x = toward higher lanes (right), y = toward
# higher rows (up). (config.js DIRS are in screen space with y down.)
GV = {
    'U': (0.0, 1.0), 'D': (0.0, -1.0), 'L': (-1.0, 0.0), 'R': (1.0, 0.0),
    'UL': (-_S, _S), 'UR': (_S, _S), 'DL': (-_S, -_S), 'DR': (_S, -_S),
}
# Integer slot step along each direction (lane delta, row delta).
GSTEP = {d: (int(round(math.copysign(1, v[0]))) if abs(v[0]) > 0.1 else 0,
             int(round(math.copysign(1, v[1]))) if abs(v[1]) > 0.1 else 0)
         for d, v in GV.items()}
MIRROR_X = {'U': 'U', 'D': 'D', 'L': 'R', 'R': 'L', 'UL': 'UR', 'UR': 'UL',
            'DL': 'DR', 'DR': 'DL', 'ANY': 'ANY'}
MIRROR_Y = {'U': 'D', 'D': 'U', 'L': 'L', 'R': 'R', 'UL': 'DL', 'DL': 'UL',
            'UR': 'DR', 'DR': 'UR', 'ANY': 'ANY'}
OPPOSITE = {d: MIRROR_X[MIRROR_Y[d]] for d in DIR_KEYS}
DIAGONALS = {'UL', 'UR', 'DL', 'DR'}
OWN_LANES = {'L': (0, 1), 'R': (2, 3)}
OTHER = {'L': 'R', 'R': 'L'}

# ---------------------------------------------------------------------------
# The numbers of docs/MAPPING.md, one block per difficulty
# ---------------------------------------------------------------------------
_OUT = [('L', 'R')]
_DIAG_OUT = [('UL', 'UR'), ('DL', 'DR')]
RULES = {
    'easy': {
        'grid': 2, 'handGap': 0.55, 'travel': (0.29, 0.0011), 'move2': 0.55, 'hitGap': 0.25,
        'slotGap': 0.60, 'turnGap': 1.20, 'resetGap': 1.20, 'turnPct': None, 'resetPct': None,
        'sps': 1.4, 'peak': 2.3, 'peakThumb': 1.5, 'streak': 1, 'breather': (1.0, 8),
        'chainLinks': (2, 2), 'chains90': (2, 6), 'chainGap': 0.60, 'chainFirst': 16, 'stacks90': 0,
        'doublePct': (5, 11), 'doubleFree': 0.42,
        'doubleDirs': [('D', 'D'), ('U', 'U')] + _OUT, 'innerPair': False,
        'diag': (0, 8), 'lr': (12, 25), 'dots': (8, 11), 'dotGap': 0.37,
        'view': 0.80, 'queue': 4, 'eatGap': 0.37, 'topGap': 0.80, 'innerTop': 6, 'midRow': (48, 65),
        'alternate': None, 'twoSlot': None,
    },
    'normal': {
        'grid': 2, 'handGap': 0.38, 'travel': (0.24, 0.0011), 'move2': 0.45, 'hitGap': 0.18,
        'slotGap': 0.50, 'turnGap': 0.90, 'resetGap': 0.90, 'turnPct': None, 'resetPct': None,
        'sps': 2.0, 'peak': 3.3, 'peakThumb': 2.0, 'streak': 1, 'breather': (0.75, 8),
        'chainLinks': (2, 2), 'chains90': (4, 10), 'chainGap': 0.45, 'chainFirst': 16, 'stacks90': 3,
        'doublePct': (7, 12), 'doubleFree': 0.38,
        'doubleDirs': [('D', 'D'), ('U', 'U')] + _OUT + _DIAG_OUT, 'innerPair': False,
        'diag': (12, 22), 'lr': (10, 20), 'dots': (5, 8), 'dotGap': 0.35,
        'view': 0.60, 'queue': 6, 'eatGap': 0.35, 'topGap': 0.60, 'innerTop': 6, 'midRow': (48, 65),
        'alternate': None, 'twoSlot': None,
    },
    'hard': {
        'grid': 1, 'handGap': 0.27, 'travel': (0.18, 0.0008), 'move2': 0.35, 'hitGap': 0.10,
        'slotGap': 0.45, 'turnGap': 0.90, 'resetGap': 0.90, 'turnPct': None, 'resetPct': None,
        'sps': 2.7, 'peak': 4.5, 'peakThumb': 2.5, 'streak': 3, 'breather': (0.55, 8),
        'chainLinks': (2, 3), 'chains90': (10, 16), 'chainGap': 0.30, 'chainFirst': 8, 'stacks90': 6,
        'doublePct': (10, 15), 'doubleFree': 0.21,
        'doubleDirs': [('D', 'D'), ('U', 'U')] + _OUT + _DIAG_OUT, 'innerPair': True,
        'diag': (33, 42), 'lr': (7, 15), 'dots': (3, 4), 'dotGap': 0.33,
        'view': 0.45, 'queue': 7, 'eatGap': 0.33, 'topGap': 0.60, 'innerTop': 8, 'midRow': (48, 70),
        'alternate': (90, 100), 'twoSlot': (5, 10),
    },
    'expert': {
        'grid': 1, 'handGap': 0.18, 'travel': (0.15, 0.0007), 'move2': None, 'hitGap': 0.10,
        'slotGap': None, 'turnGap': 0.34, 'resetGap': 0.40, 'turnPct': 6, 'resetPct': 2,
        'sps': 3.7, 'peak': 6.0, 'peakThumb': 3.5, 'streak': 4, 'breather': (0.42, 4),
        'chainLinks': (2, 3), 'chains90': (14, 24), 'chainGap': 0.21, 'chainFirst': 8, 'stacks90': 12,
        'doublePct': (12, 18), 'doubleFree': 0.21,
        'doubleDirs': [('D', 'D'), ('U', 'U')] + _OUT + _DIAG_OUT + [('U', 'D'), ('D', 'U')], 'innerPair': True,
        'diag': (42, 55), 'lr': (7, 15), 'dots': (1, 3), 'dotGap': 0.30,
        'view': 0.35, 'queue': 8, 'eatGap': 0.30, 'topGap': 0.45, 'innerTop': 8, 'midRow': (48, 65),
        'alternate': (80, 92), 'twoSlot': (8, 15),
    },
    # Esperto+ (§3.11): scores only. Its limits are what the simulated GOOD and EXPERT players can do, not the average one.
    'expertplus': {
        'grid': 1, 'handGap': 0.165, 'travel': (0.13, 0.00045), 'move2': None, 'hitGap': 0.085,
        'slotGap': None, 'turnGap': 0.24, 'resetGap': 0.40, 'turnPct': 12, 'resetPct': 1,
        'sps': 5.6, 'peak': 9.0, 'peakThumb': 4.75, 'streak': 8, 'breather': (0.34, 8),
        'chainLinks': (2, 2), 'chains90': (0, 0), 'chainGap': 0.21, 'chainFirst': 8, 'stacks90': 0,
        'doublePct': (12, 60), 'doubleFree': 0.165,
        'doubleDirs': [('D', 'D'), ('U', 'U')] + _OUT + _DIAG_OUT + [('U', 'D'), ('D', 'U')], 'innerPair': True,
        'diag': (18, 65), 'lr': (0, 20), 'dots': (0, 0), 'dotGap': 0.30,
        'view': 0.28, 'queue': 11, 'eatGap': 0.265, 'topGap': 0.36, 'innerTop': 12, 'midRow': (30, 75),
        'alternate': (55, 100), 'twoSlot': (0, 30),
    },
}
for _d, _r in RULES.items():       # older names, still read by some scripts
    _r.update(ownLanes=OWN_LANES, extLanes=OWN_LANES, minHandGap=_r['handGap'], jumpTime=_r['move2'] or 0.25,
              chainCount=_r['chainLinks'], maxPeakNps=_r['peak'], gridRes=_r['grid'],
              maxDiagonalPct=15.0 if _d == 'easy' else 100.0)
RULES['expert']['slotGap_'] = {'outer': 0.21, (1, 0): 0.23}      # inner (1,1) and (1,2): the visibility sum
RULES['expertplus']['slotGap_'] = {'outer': 0.165, (1, 0): 0.20}
# The level above all (§3.14), since 1.14.0: what two very quick thumbs can do, and no more.
RULES['insane'] = dict(RULES['expertplus'], turnGap=0.18, turnPct=20, sps=7.7, peak=10.4, peakThumb=5.25, fatigue=16.0, run=64,
                       view=0.24, queue=13, eatGap=0.24, topGap=0.18, innerTop=16, alternate=(45, 100))

# §3.8, §3.9: charts written as a score ("made": "score" in the map) play the instruments, so the aims tuned on the
# generated charts give way to the ranges seen in well-loved Beat Saber maps. Only what is listed here differs.
SCORE = {
    'easy': {'doublePct': (4, 20), 'diag': (0, 15), 'lr': (0, 25), 'dots': (0, 0), 'chains90': (0, 0), 'midRow': (30, 80), 'splitFree': 0.80,
             'grid': 1, 'offGrid': 12},
    'normal': {'doublePct': (6, 25), 'diag': (5, 40), 'lr': (0, 20), 'dots': (0, 0), 'chains90': (0, 0), 'midRow': (30, 75), 'splitFree': 0.38,
               'grid': 1, 'offGrid': 25},
    'hard': {'doublePct': (8, 25), 'diag': (15, 50), 'lr': (0, 20), 'dots': (0, 0), 'chains90': (0, 0), 'midRow': (30, 75), 'splitFree': 0.33,
             'alternate': (72, 100), 'twoSlot': (0, 20)},
    'expert': {'doublePct': (10, 32), 'diag': (18, 58), 'lr': (0, 20), 'dots': (0, 0), 'chains90': (0, 0), 'midRow': (30, 75), 'splitFree': 0.21,
               'alternate': (65, 100), 'twoSlot': (0, 25)},
    'expertplus': {'splitFree': 0.165},
}
for _d, _r in SCORE.items():
    _r.update(rows=((8, 38), (8, 36)), outer=(40, 88), balance=0.75, beatOwner=8, vertical=24, riff=35, density=0.22,
              repeats=2, repeatRest=2.0)
SCORE['expertplus'].update(vertical=32, beatOwner=12)
SCORE['insane'] = dict(SCORE['expertplus'], vertical=48, beatOwner=16)

# The ladder of six levels (§3.14): a score with the line "# ladder: 2" has one more level above, and the ones below move up to fill the room.
# Only what differs from the tables above. Songs without the line keep the old ladder until they are written again.
LADDER = {
    'normal': dict(sps=2.3, peak=3.6),
    'hard': dict(sps=3.6, peak=5.25, peakThumb=3.0, breather=(0.38, 8), queue=9),
    'expert': dict(sps=4.8, doubleFree=0.18, splitFree=0.18, peak=7.5, peakThumb=4.0, handGap=0.18, travel=(0.14, 0.0006), slotGap_={'outer': 0.18, (1, 0): 0.21}, breather=(0.36, 8), queue=11),
    'expertplus': dict(sps=6.3, peak=9.5, queue=13, peakThumb=5.0, fatigue=12.0),
}


# The ladder since 2 January 2027 (§3.15, "# ladder: 3"): as many cuts as the maps that people love, and a hand that goes from place to place like theirs.
LADDER3 = {
    'easy': dict(sps=1.3, lr=(0, 35), midRow=(8, 60)),
    'normal': dict(sps=1.95, peak=3.6, lr=(0, 30), midRow=(8, 60)),
    'hard': dict(sps=2.8, peak=5.25, peakThumb=3.3, breather=(0.55, 8), queue=8, midRow=(8, 55)),
    'expert': dict(sps=3.8, peak=6.75, peakThumb=4.0, doubleFree=0.18, splitFree=0.18, breather=(0.42, 8), queue=9, midRow=(8, 50)),
    'expertplus': dict(sps=4.8, travel=(0.145, 0.00047), peak=9.0, peakThumb=5.0, queue=12, midRow=(8, 50)),
    'insane': dict(sps=6.1, travel=(0.145, 0.00047), peak=10.5, peakThumb=5.6, queue=13, midRow=(8, 50)),
}
for _d, _r in LADDER3.items():
    _r.update(doublePct=(6, 46 if _d in TOP else 36), diag=(0 if _d in ('easy', 'normal') else 15, 60), rows=((28, 75), (5, 45)), outer=(20, 70), innerTop=16, twoSlot=(0, 45), vertical=30, density=0.25, beatOwner=4, saw=22)


def rules_for(m):
    return rules_of(m['difficulty'], m.get('ladder', 1)) if m.get('made') == 'score' else RULES[m['difficulty']]


def rules_of(level, ladder=1):
    """The limits of a chart written as a score."""
    return {**RULES[level], **SCORE[level], **(LADDER.get(level, {}) if ladder > 1 else {}), **(LADDER3[level] if ladder > 2 else {})}


def pair_shape(l, r):
    """Shape of a double from its two arrows: down, up, split (one up, one down), open, closed; None = both thumbs
    to the same side, which is never used (§3.9)."""
    (lx, ly), (rx, ry) = GV[l], GV[r]
    if lx * rx > 0.01:
        return None
    if ly * ry < -0.01:
        return 'split'
    if abs(lx) < 0.1 and abs(rx) < 0.1:
        return 'up' if ly > 0 else 'down'
    return 'open' if lx < -0.1 or rx > 0.1 else 'closed'


# §4.1 table (slots as seen by the left thumb): A -> B, forbidden gaps [lo, hi) per difficulty
HIDDEN = {
    'easy': {((1, 1), (1, 1)): (0, .63), ((1, 1), (1, 0)): (0, .83), ((1, 1), (0, 0)): (0, 1.0),
             ((1, 2), (1, 2)): (0, .83), ((1, 2), (0, 2)): (0, 1.0), ((1, 2), (0, 1)): (.62, 1.0),
             ((1, 1), (0, 1)): (.55, .61)},
    'normal': {((1, 1), (1, 1)): (0, .51), ((1, 1), (1, 0)): (0, .67), ((1, 1), (0, 0)): (.40, .81),
               ((1, 2), (1, 2)): (0, .67), ((1, 2), (0, 2)): (.40, .81), ((1, 2), (0, 1)): (.54, .81)},
    'hard': {((1, 1), (1, 1)): (0, .45), ((1, 1), (1, 0)): (0, .56), ((1, 1), (0, 0)): (.35, .61),
             ((1, 2), (1, 2)): (0, .56), ((1, 2), (0, 2)): (.35, .66), ((1, 2), (0, 1)): (.50, .66)},
    'expert': {((1, 1), (1, 1)): (0, .35), ((1, 1), (1, 0)): (0, .47), ((1, 1), (0, 0)): (.28, .51),
               ((1, 2), (1, 2)): (0, .47), ((1, 2), (0, 2)): (.28, .56), ((1, 2), (0, 1)): (.39, .56)},
}
HIDDEN['expertplus'] = {k: (round(0.8 * a, 3), round(0.8 * b, 3)) for k, (a, b) in HIDDEN['expert'].items()}     # 0.8 = its leadTime / that of expert
HIDDEN['insane'] = {k: (round(0.7 * a, 3), round(0.7 * b, 3)) for k, (a, b) in HIDDEN['expert'].items()}
HIDDEN_LEAD = {'easy': 2.0, 'normal': 1.75, 'hard': 1.55, 'expert': 1.25, 'expertplus': 1.0, 'insane': 0.875}      # the speed the table was made for

GAP_TOL = 0.015            # §2: tolerance on every gap (the tempo of the songs drifts)
TRAVEL_TOL = 0.003         # the distance formula is the physical limit: only rounding (table of §3.2)
CHAIN_DT = (0.03, 0.07)    # SPEC range; the house spacing is CHAIN_STEP
CHAIN_STEP = {'v': 0.060, 'o': 0.070}      # vertical / horizontal and diagonal
CHAIN_STEP_TOL = 0.004
ONSET_TOL = 0.030          # a note "is on an onset" when one is within 30 ms
ON_ONSET_PCT = 98.0
FIRST_NOTE_MIN, FIRST_NOTE_MAX = 2.0, 5.0
AFTER_LAST = 0.45          # s of sound left after the last cut
END_WITHIN = 3.5           # s, last hit to musicEnd
SILENCE_RMS = 0.08         # envelope level (0..1) below which we call it silence
SIMUL = 0.004              # notes closer than this are simultaneous
REPEAT_COS, REPEAT_COPY_COS = 0.97, 0.99
PCT_TOL = 0.5              # percentages are compared after this slack


# ---------------------------------------------------------------------------
# Numbers read from the game code
# ---------------------------------------------------------------------------
def _js(*path):
    with open(os.path.join(ROOT, 'js', *path), encoding='utf-8') as f:
        return f.read()


def read_config(name):
    """A number of DIFFICULTY per difficulty, parsed from js/config.js (single source)."""
    src = _js('config.js')
    out = {}
    for diff in DIFFS:
        m = re.search(r'\b' + diff + r'\s*:\s*\{[^}]*?\b' + name + r'\s*:\s*([0-9.]+)', src, re.S)
        if not m:
            raise SystemExit('cannot read %s.%s from js/config.js' % (diff, name))
        out[diff] = float(m.group(1))
    return out


def read_config_leadtimes():
    """leadTime per difficulty."""
    return read_config('leadTime')


LEAD_NPS = {'easy': 1.4, 'normal': 2.2, 'hard': 3.1, 'expert': 4.0, 'expertplus': 5.5, 'insane': 7.7}      # notes/s of a middling chart of ours
LEAD_NPS2 = dict(LEAD_NPS, normal=2.5, hard=3.8, expert=4.9, expertplus=6.3)      # ...on the ladder of six levels
LEAD_NPS3 = dict(easy=1.3, normal=1.85, hard=2.7, expert=3.6, expertplus=4.5, insane=5.6)        # ...on the ladder of 2027, as many as in the loved maps
LEAD_BASE2 = {'expertplus': 1.3}          # there Esperto+ is fuller and comes a little slower; the quickest blocks belong to the level above
LEAD_BPM = 135.0


def lead_of(level, bpm, times, base=None, ladder=1):
    """How long the blocks of this chart stay in sight (s), from the habits of 1400 maps of Beat Saber (MAPPING.md §4.4): denser and quicker
    songs come faster. Their averages are log(time) ~ -0.25 log(notes/s) - 0.15 log(BPM); here twice as much, which is how far single maps go."""
    base = LEAD_BASE2.get(level) if ladder > 1 and level in LEAD_BASE2 else (base or read_config_leadtimes())[level]
    nps = len(times) / max(1.0, max(times) - min(times))
    usual = LEAD_NPS3[level] if ladder > 2 else LEAD_NPS2[level] * aim_sps(level, bpm) / rules_of(level, 2)['sps'] if ladder > 1 else LEAD_NPS[level]      # a slow song has fewer, by tempo
    k = (usual / nps) ** 0.5 * (LEAD_BPM / bpm) ** 0.3
    return round(base * min(1.22, max(0.88, k)) / 0.05) * 5 / 100


SHARE = {'expert': 0.60, 'expertplus': 0.72, 'insane': 0.85}


def aim_sps(level, bpm, ladder=2):
    """Swings/s to aim at. On the ladder of six the upper levels of a slow song stay below the table: both thumbs in 8ths, without a
    stop, are bpm / 15 cuts a second and a thumb cannot go faster than that there (MAPPING.md §3.14)."""
    sps = rules_of(level, ladder)['sps']
    if ladder > 2:                                       # fast songs carry more cuts in loved maps too: drum and bass 1.1-1.2 x the middle one, slow songs less
        return sps * (1 if level == 'easy' else min(1.15, max(.92, 1 + .004 * (bpm - 140))))
    return min(sps, SHARE[level] * bpm / 15) if ladder == 2 and level in SHARE else sps


def _num(src, name, where):
    m = re.search(r'\b' + name + r'\s*[=:]\s*(-?[0-9.]+)', src)
    if not m:
        raise SystemExit('cannot read %s from %s' % (name, where))
    return float(m.group(1))


_LAYOUT = {}


def camera_constants():
    """Camera and size constants of the renderer (parsed once)."""
    if 'const' not in _LAYOUT:
        lay, cfg = _js('render', 'layout.js'), _js('config.js')
        c = {k: _num(lay, k, 'layout.js') for k in
             ('CAM_DIST', 'NOTE_SIZE', 'GRID_FLOOR_GAP', 'PAST_COMPRESS', 'RISE', 'BOOST', 'BOOST_U0', 'BOOST_U1')}
        c['SPAWN_DIST'] = _num(cfg, 'SPAWN_DIST', 'config.js')
        c['HIT_Z'] = _num(cfg, 'HIT_Z', 'config.js')
        try:
            c['LINK_SCALE'] = _num(_js('render', 'notes.js'), 'LINK_SCALE', 'notes.js')
        except (OSError, SystemExit):
            c['LINK_SCALE'] = 0.64
        _LAYOUT['const'] = c
    return _LAYOUT['const']


VANISH = -0.60         # landscape: vanishing point, in grid heights from the middle of the grid (up to 1.2.3: -0.34, on the top row)


def screen_layout(w=844, h=390, top=58, bottom=0):
    """computeLayout() of js/render/layout.js. tests/validator_selftest.py compares the two."""
    key = (w, h, top, bottom)
    if key in _LAYOUT:
        return _LAYOUT[key]
    c = camera_constants()
    clamp = lambda v, a, b: a if v < a else b if v > b else v
    top_safe, bot_safe = top + 6, h - bottom - 6
    avail = max(80, bot_safe - top_safe)
    if w / h >= 1.0:
        Hpx, Wpx = min(0.61 * h, avail * 0.96), 0.53 * w
        rs = Hpx / 2.8
        b = 0.8 * rs
        ls = (Wpx - b) / 3
        if ls < rs:
            ls = Wpx / 3.8
            b = 0.8 * ls
            rs = (Hpx - b) / 2
        ls = min(ls, 1.7 * rs)
        Hpx = 2 * rs + b
        gc = clamp(0.548 * h, top_safe + Hpx / 2, bot_safe - Hpx / 2)
        cy = max(top + 8, gc + VANISH * Hpx)
    else:
        ls = 0.9 * w / 3.8
        rs = ls * 0.96
        b = 0.8 * min(ls, rs)
        Hpx = 2 * rs + b
        if Hpx > avail * 0.9:
            k = avail * 0.9 / Hpx
            ls, rs, b, Hpx = ls * k, rs * k, b * k, Hpx * k
        gc = clamp(0.665 * h, max(top_safe, h * 0.5) + Hpx / 2, bot_safe - Hpx / 2)
        cy = max(top_safe + 0.05 * h, gc - Hpx / 2 - c['RISE'] * h)
    f = b * c['CAM_DIST'] / c['NOTE_SIZE']
    ls_w, rs_w = ls * c['NOTE_SIZE'] / b, rs * c['NOTE_SIZE'] / b
    row0 = c['GRID_FLOOR_GAP'] + c['NOTE_SIZE'] / 2
    out = dict(c, w=w, h=h, f=f, cx=w / 2.0, cy=cy, box=b, laneStep=ls, rowStep=rs,
               laneX=[(i - (LANES - 1) / 2.0) * ls_w for i in range(LANES)],
               rowY=[row0 + j * rs_w for j in range(ROWS)],
               eyeY=row0 + (ROWS - 1) / 2.0 * rs_w + (gc - cy) * c['CAM_DIST'] / f)
    _LAYOUT[key] = out
    return out


def project_notes(lay, lane, row, tu, lead, hit=None):
    """Screen x, y and scale (1 on the glass) of notes `tu` seconds before their hit (None: on the glass, where their circles are).
    numpy arrays that broadcast against each other. `hit`: where they are on their beat (default: HIT_Z of js/config.js)."""
    import numpy as np
    z = np.asarray(0.0) if tu is None else (lay['HIT_Z'] if hit is None else hit) - np.asarray(tu, float) * lay['SPAWN_DIST'] / lead
    zd = np.where(z <= 0, z, lay['PAST_COMPRESS'] * (1 - np.exp(-np.maximum(z, 0) / lay['PAST_COMPRESS'])))
    d = lay['CAM_DIST'] - zd
    u = np.clip((-z / lay['SPAWN_DIST'] - lay['BOOST_U0']) / (lay['BOOST_U1'] - lay['BOOST_U0']), 0, 1)
    x = lay['cx'] + lay['f'] * np.asarray(lay['laneX'])[lane] / d
    y = lay['cy'] - lay['f'] * (np.asarray(lay['rowY'])[row] - lay['eyeY']) / d
    return x, y, lay['CAM_DIST'] / d * (1 + lay['BOOST'] * u * u * (3 - 2 * u))


VIEWS = {'landscape': (844, 390), 'portrait': (390, 844), 'small': (667, 375)}
VIEW_DT = 0.02
QUEUE_MAX = 1.5        # §4: % of the time in which a coming cube is more than a quarter covered by the ones before it


_HIT = {}
STROKE = (-75.0, 95.0, 1300.0)      # a clean swipe: px before and after the slot, px/s


def hit_constants():
    """The hit test of js/config.js: circle radius factors, tolerated angle."""
    if not _HIT:
        src = _js('config.js')
        _HIT.update({k: _num(src, k, 'js/config.js') for k in ('RADIUS_FACTOR', 'MIN_RADIUS_PX', 'DIR_TOLERANCE_DEG')})
        _HIT['early'] = read_config('windowEarly')
    return _HIT


def cut_too_early(swings, diff, lead):
    """§4.3 on the glass: a clean swipe crosses the circle of a note the other thumb should cut next, more than 0.1 s
    before its time and inside its window, with an arrow that counts. The game would give it away as an early cut.
    Returns [(swing, note, seconds between the two)]."""
    import numpy as np
    c, out = hit_constants(), []
    early = c['early'][diff]
    d = np.arange(STROKE[0], STROKE[1] + 1, 10.0)
    for i, s in enumerate(swings):
        if s['eff'] not in GV:
            continue
        ux, uy = GV[s['eff']][0], -GV[s['eff']][1]
        k = math.hypot(ux, uy)
        for o in swings[i + 1:]:
            gap = o['t0'] - s['t1']
            if gap > early + 0.10:
                break
            if o['hand'] == s['hand'] or gap < SIMUL:
                continue
            n = o['notes'][0]
            if n['dir'] != 'ANY' and turn_angle(n['dir'], s['eff']) > c['DIR_TOLERANCE_DEG']:
                continue
            for size in VIEWS.values():
                lay = screen_layout(*size)
                r = max(c['MIN_RADIUS_PX'], c['RADIUS_FACTOR'] * min(lay['laneStep'], lay['rowStep']))
                (sx, nx), (sy, ny), _ = project_notes(lay, np.array([tail_slot(s)[0], n['lane']]), np.array([tail_slot(s)[1], n['row']]), None, lead)
                left = gap - d / STROKE[2]                      # seconds the note still has, along the swipe
                x, y = sx + d * ux / k, sy + d * uy / k
                px, py, _ = project_notes(lay, n['lane'], n['row'], left, lead)
                near_ = np.minimum(np.hypot(x - nx, y - ny), np.hypot(x - px, y - py)) <= r
                if (near_ & (left <= early) & (left > 0.10)).any():
                    out.append((s, n, gap))
                    break
    return out


def clear_views(notes, lead, view='landscape', only=None):
    """§4.1: for every note that starts or is a swing (not chain links) the seconds during which
    >= 65 % of its arrow is uncovered by earlier cubes, from spawn to 0.2 s before the hit.
    The limits of 4.1 were set when the beat fell on the glass: they are still counted up to there (HIT_Z = 0).
    Returns {index: seconds}. `only`: iterable of indexes to compute."""
    import numpy as np
    lay = screen_layout(*VIEWS[view])
    n = len(notes)
    t = np.array([x['t'] for x in notes], float)
    lane = np.array([x['lane'] for x in notes], int)
    row = np.array([x['row'] for x in notes], int)
    link = np.array([bool(x.get('chain') and x['chain']['index']) for x in notes])
    steps = int((lead - 0.2) / VIEW_DT + 1e-6) + 1
    tu = lead - VIEW_DT * np.arange(steps)
    half = lay['box'] / 2.0
    want = np.array([i for i in (range(n) if only is None else only) if not link[i]], int)
    if not len(want):
        return {}
    lo = np.searchsorted(t, t[want] - lead - 0.02)
    hi = np.searchsorted(t, t[want] - 0.02)
    J = int((hi - lo).max())
    if J <= 0:
        return {int(i): steps * VIEW_DT for i in want}
    o = np.minimum(lo[:, None] + np.arange(J), n - 1)                              # (W, J) the earlier notes
    x, y, s = project_notes(lay, lane[want][:, None], row[want][:, None], tu[None, :], lead, 0.0)   # (W, T)
    otu = t[o][:, None, :] - t[want][:, None, None] + tu[None, :, None]            # (W, T, J) time to THEIR hit
    ox, oy, os_ = project_notes(lay, lane[o][:, None, :], row[o][:, None, :], otu, lead, 0.0)
    size = half * os_ * np.where(link[o], lay['LINK_SCALE'], 1.0)[:, None, :]
    there = (otu > -0.02 + 1e-9) & (otu <= lead) & (np.arange(J) < (hi - lo)[:, None])[:, None, :]
    dx, dy, r = x[:, :, None] - ox, y[:, :, None] - oy, (0.62 * half / 4.0 * s)[:, :, None]
    # 9 x 9 sample points on the arrow: rows covered by each earlier cube as a 9-bit mask, OR-ed per column
    rows = np.zeros(otu.shape, np.int16)
    for b in range(9):
        rows |= (np.abs(dy + (b - 4) * r) < size).astype(np.int16) << b
    rows[~there] = 0
    bits = np.array([bin(k).count('1') for k in range(512)])
    covered = np.zeros(x.shape, int)
    for a in range(9):
        covered += bits[np.bitwise_or.reduce(np.where(np.abs(dx + (a - 4) * r) < size, rows, 0), axis=2)]
    clear = (covered < 0.35 * 81).sum(axis=1) * VIEW_DT
    return {int(i): float(c) for i, c in zip(want, clear)}


def covered_share(notes, lead, view='portrait', dt=0.02):
    """§4: how far the cubes of the queue stand behind each other. For every note, while it comes (from 62 % of its way to 0.15 s before
    its time), the share of that time in which more than a quarter of the cube is covered by earlier cubes. numpy array, in time order."""
    import numpy as np
    lay, n = screen_layout(*VIEWS[view]), len(notes)
    notes = sorted(notes, key=lambda x: x['t'])
    t = np.array([x['t'] for x in notes], float)
    lane, row = np.array([x['lane'] for x in notes], int), np.array([x['row'] for x in notes], int)
    tu, half = np.arange(0.15, 0.62 * lead, dt), lay['box'] / 2.0
    lo, hi = np.searchsorted(t, t - lead - 0.02), np.searchsorted(t, t - 0.02)
    J = max(1, int((hi - lo).max()))
    o = np.minimum(lo[:, None] + np.arange(J), n - 1)
    x, y, s = project_notes(lay, lane[:, None], row[:, None], tu[None, :], lead)
    otu = t[o][:, None, :] - t[:, None, None] + tu[None, :, None]
    ox, oy, os_ = project_notes(lay, lane[o][:, None, :], row[o][:, None, :], otu, lead)
    there = (otu > -0.02) & (otu <= lead) & (np.arange(J) < (hi - lo)[:, None])[:, None, :]
    size, r = half * os_, (half / 4.5 * s)[:, :, None]
    dx, dy, rows = x[:, :, None] - ox, y[:, :, None] - oy, np.zeros(otu.shape, np.int16)
    for b in range(9):
        rows |= (np.abs(dy + (b - 4) * r) < size).astype(np.int16) << b
    rows[~there] = 0
    bits, c = np.array([bin(k).count('1') for k in range(512)]), np.zeros(x.shape, int)
    for a in range(9):
        c += bits[np.bitwise_or.reduce(np.where(np.abs(dx + (a - 4) * r) < size, rows, 0), axis=2)]
    return (c > 0.25 * 81).mean(axis=1)


def queue_cover(gap, lead):
    """{(slot of the cube before, slot of the cube `gap` s later): covered_share of the second}, slots 3 * lane + row."""
    out = {}
    for s1 in range(12):
        for x in range(12):
            c = covered_share([dict(t=0.0, lane=s1 // 3, row=s1 % 3), dict(t=gap, lane=x // 3, row=x % 3)], lead)[1]
            if c > 0.02:
                out[s1, x] = float(c)
    return out


# ---------------------------------------------------------------------------
# Analysis helpers
# ---------------------------------------------------------------------------
_ANA = {}
ONSET_BANDS = (('full', 0.0), ('mid', 0.0), ('high', 0.0), ('low', 0.4))


def load_analysis(track):
    if track not in _ANA:
        with open(os.path.join(ROOT, 'analysis', track + '.json'), encoding='utf-8') as f:
            _ANA[track] = json.load(f)
    return _ANA[track]


def onset_times(ana):
    """Sorted times of 'real' detected onsets: any full/mid/high onset, and
    low-band onsets only when strong (weak low ones are bass wobble)."""
    ts = []
    for band, smin in ONSET_BANDS:
        ts += [o['t'] for o in ana['onsets'][band] if o['s'] >= smin]
    return sorted(ts)


def near(sorted_ts, t, tol):
    i = bisect.bisect_left(sorted_ts, t)
    for j in (i - 1, i):
        if 0 <= j < len(sorted_ts) and abs(sorted_ts[j] - t) <= tol:
            return True
    return False


def env_at(ana, key, t):
    env = ana['envelope']
    arr = env[key]
    i = int(round(t * env['rate']))
    i = max(0, min(len(arr) - 1, i))
    # small neighbourhood max: a hit is often right at a frame boundary
    return max(arr[max(0, i - 1):i + 2])


class Grid:
    """The 16th-note grid of a song: pulse numbers (0 = first downbeat), bar:step labels."""

    def __init__(self, ana):
        self.P = ana['grid']['pulses']
        d0 = ana['downbeats'][0]
        self.p0 = min(range(len(self.P)), key=lambda i: abs(self.P[i] - d0))
        self.nbars = (len(self.P) - self.p0) // 16
        self.three = [tuple(x) for x in ana['grid'].get('triplets', ())]        # bars [from, to) with the beat in three

    def in_three(self, p):
        """This pulse is in a bar whose beat is in three: its steps 0 1 3 are the thirds of the beat (tools/analyze.py)."""
        return any(a <= p // 16 < b for a, b in self.three)

    def eighth(self, p):
        """On the 8ths: the even steps; where the beat is in three, the beat and its last third (the swinging 8th)."""
        return p % 4 in (0, 3) if self.in_three(p) else p % 2 == 0

    def neighbours(self, p, q, step):
        """q is the next grid place after p; where the beat is in three, the next third."""
        if self.in_three(p) and self.in_three(q):
            third = {0: 0, 1: 1, 2: 1.5, 3: 2}
            return q // 4 * 3 + third[q % 4] - p // 4 * 3 - third[p % 4] <= 1
        return q - p == step

    def _i(self, t):
        P, i = self.P, bisect.bisect_left(self.P, t)
        if i <= 0:
            return 0
        return i - 1 if i >= len(P) or t - P[i - 1] <= P[i] - t else i

    def pulse(self, t):
        return self._i(t) - self.p0

    def off(self, t):
        return abs(self.P[self._i(t)] - t)

    def time(self, pulse):
        i = pulse + self.p0
        n = len(self.P)
        if 0 <= i < n:
            return self.P[i]
        return self.P[0] + i * (self.P[1] - self.P[0]) if i < 0 else self.P[-1] + (i - n + 1) * (self.P[-1] - self.P[-2])

    def bars(self, t):
        """Position in bars (float)."""
        i = max(1, min(len(self.P) - 1, bisect.bisect_right(self.P, t)))
        a, b = self.P[i - 1], self.P[i]
        return (i - 1 - self.p0 + (t - a) / (b - a)) / 16.0

    def beat(self, t):
        i = max(0, min(len(self.P) - 5, self._i(t)))
        return self.P[i + 4] - self.P[i]

    def label(self, t):
        j = self.pulse(t)
        return '%d:%02d' % (j // 16, j % 16)


_CACHE = {}         # (function name, id of the analysis) -> (analysis, value)


def cached(f):
    """Remember f(ana) per analysis object (they are read once and never changed)."""
    def g(ana, *a):
        k = (f.__name__, id(ana))
        if k not in _CACHE or _CACHE[k][0] is not ana:
            _CACHE[k] = (ana, f(ana, *a))
        return _CACHE[k][1]
    g.__name__, g.__doc__ = f.__name__, f.__doc__
    return g


@cached
def pulse_strength(ana, grid=None):
    """Strongest onset (0..1) on each pulse from the first downbeat on (0 = none)."""
    g = grid or Grid(ana)
    acc = [0.0] * (len(g.P) - g.p0)
    for band, smin in ONSET_BANDS:
        for o in ana['onsets'][band]:
            if o['s'] >= smin and g.off(o['t']) <= ONSET_TOL:
                j = g.pulse(o['t'])
                if 0 <= j < len(acc):
                    acc[j] = max(acc[j], o['s'])
    return acc


@cached
def find_repeats(ana):
    """§8: passages that sound like an earlier one: runs of >= 4 bars whose 16-step onset vectors
    have cosine >= 0.97 with the bars `lag` >= 4 earlier. Returns [{lag, b0, b1, sim, copied}], bars
    from 0, inclusive, each bar at most once (the most similar source wins). copied = the audio is a
    copy (>= 4 bars in a row at cosine >= 0.99): these are the second passes made by extend_songs.py.
    The others are kept only for lag >= 16: closer ones are the loop of the same passage, where
    §3.6 wants the figure to come back."""
    import numpy as np
    g = Grid(ana)
    acc = pulse_strength(ana, g)
    nb = g.nbars
    B = np.array(acc[:nb * 16]).reshape(nb, 16)
    norm = np.linalg.norm(B, axis=1) + 1e-9
    C = (B @ B.T) / norm[:, None] / norm[None, :]
    runs = []
    for lag in range(4, nb):
        start = None
        for i in range(lag, nb + 1):
            ok = i < nb and C[i, i - lag] >= REPEAT_COS
            if ok and start is None:
                start = i
            if not ok and start is not None:
                if i - start >= 4:
                    v = [C[j, j - lag] for j in range(start, i)]
                    best = cur = 0
                    for x in v:
                        cur = cur + 1 if x >= REPEAT_COPY_COS else 0
                        best = max(best, cur)
                    runs.append((float(np.mean(v)), lag, start, i - 1, best >= 4))
                start = None
    runs.sort(key=lambda r: (not r[4], -r[0]))
    taken, out = set(), []
    for sim, lag, a, b, copied in runs:
        if not copied and lag < 16:
            continue
        free = [i for i in range(a, b + 1) if i not in taken]
        if len(free) < 4 or free[-1] - free[0] + 1 != len(free):
            continue
        taken.update(free)
        out.append({'lag': lag, 'b0': free[0], 'b1': free[-1], 'sim': round(sim, 4), 'copied': copied})
    out.sort(key=lambda r: r['b0'])
    return out


# ---------------------------------------------------------------------------
# Swing grouping
# ---------------------------------------------------------------------------
def stack_order(sw):
    """Order the notes of a stack along its direction (first touched first)."""
    d = sw['dir']
    if d not in GV:
        return sw['notes']
    v = GV[d]
    return sorted(sw['notes'], key=lambda n: n['lane'] * v[0] + n['row'] * v[1])


def group_swings(notes):
    """Group notes into swings per hand: one chain = one swing, notes of one hand at the same time
    (stack) = one swing. Returns {hand: [swing]} sorted by time, swing = {'notes' (in the order the
    thumb meets them), 't0', 't1', 'dir', 'kind' single|stack|chain, 'hand', 'eff'}. eff = the real
    direction: a dot is the exact reverse of that thumb's previous stroke."""
    by_hand = {'L': [], 'R': []}
    chains = {}
    for n in notes:
        if n.get('chain'):
            chains.setdefault(n['chain']['id'], []).append(n)
    done_chain = set()
    open_stack = {}
    for n in notes:
        h = n['hand']
        if n.get('chain'):
            cid = n['chain']['id']
            if cid in done_chain:
                continue
            done_chain.add(cid)
            els = sorted(chains[cid], key=lambda e: e['chain']['index'])
            by_hand[h].append({'notes': els, 't0': els[0]['t'], 't1': els[-1]['t'],
                               'dir': els[0]['dir'], 'kind': 'chain', 'hand': h})
            continue
        s = open_stack.get(h)
        if s and abs(n['t'] - s['t0']) < SIMUL:
            s['notes'].append(n)
            s['kind'] = 'stack'
            continue
        s = {'notes': [n], 't0': n['t'], 't1': n['t'], 'dir': n['dir'], 'kind': 'single', 'hand': h}
        open_stack[h] = s
        by_hand[h].append(s)
    for h in by_hand:
        by_hand[h].sort(key=lambda s: s['t0'])
        prev = None
        for s in by_hand[h]:
            if s['kind'] == 'stack':
                s['notes'] = stack_order(s)
            s['eff'] = s['dir'] if s['dir'] in GV else OPPOSITE[prev] if prev else 'U'
            prev = s['eff']
    return by_hand


def head_slot(sw):
    n = sw['notes'][0]
    return (n['lane'], n['row'])


def tail_slot(sw):
    n = sw['notes'][-1]
    return (n['lane'], n['row'])


def left_view(hand, slot):
    """Slot as the left thumb would see it (mirror the lane for the right thumb)."""
    return slot if hand == 'L' else (LANES - 1 - slot[0], slot[1])


def dot(a, b):
    va, vb = GV[a], GV[b]
    return va[0] * vb[0] + va[1] * vb[1]


def turn_angle(a, b):
    """Angle between two directions in degrees: 180 = exact reverse, 0 = same way again."""
    return round(math.degrees(math.acos(max(-1.0, min(1.0, dot(a, b))))))


def travel(a, b):
    """§3.2: px from where stroke a = (lane, row, dir) ends to where stroke b must start."""
    ua, ub = GV[a[2]], GV[b[2]]
    ax, ay = 126.4 * a[0] + 50 * ua[0], 85.0 * a[1] + 50 * ua[1]
    bx, by = 126.4 * b[0] - 50 * ub[0], 85.0 * b[1] - 50 * ub[1]
    return math.hypot(bx - ax, by - ay)


def level(swings):
    """§6. swings: from group_swings, both hands in one list. Returns (load, level: 1..10, above 10 only on expertplus)."""
    last, w = {}, []
    for s in sorted(swings, key=lambda s: s['t0']):
        p, c = last.get(s['hand']), 0.65
        if p:
            g = max(0.05, s['t0'] - p['t1'])
            a = turn_angle(p['eff'], s['eff'])
            c = 0.8 if g > 1.2 else 0.5 if a > 170 else 0.65 if a > 130 else 1.0 if a > 80 else 1.3
            (l0, r0), (l1, r1) = tail_slot(p), head_slot(s)
            c += (0, 0.1, 0.25, 0.25)[max(abs(l1 - l0), abs(r1 - r0))]
            c += min(1.5, ((0.18 + 0.0008 * travel((l0, r0, p['eff']), (l1, r1, s['eff']))) / g) ** 2)
        w.append((s['t0'], c))
        last[s['hand']] = s
    if not w:
        return 0.0, 1
    t, W = w[0][0], []
    while t <= w[-1][0]:
        W.append(sum(c for x, c in w if t - 2 <= x < t + 2) / 4)
        t += 0.5
    D = (sum(W) / len(W) + sorted(W)[int(0.9 * (len(W) - 1))]) / 2
    return D, max(1, min(15, round(3.8 * math.log2(D)))) if D > 0 else 1


# ---------------------------------------------------------------------------
# Validation of one chart
# ---------------------------------------------------------------------------
class Report:
    def __init__(self, grid=None):
        self.grid, self.issues = grid, []

    def add(self, sev, rule, msg, t=None, hand=None, notes=None):
        it = {'sev': sev, 'rule': rule, 'msg': msg}
        if t is not None:
            it['t'] = round(t, 4)
            if self.grid:
                j = self.grid.pulse(t)
                it['bar'], it['step'] = j // 16, j % 16
        if hand:
            it['hand'] = hand
        if notes:
            it['notes'] = [n['id'] for n in notes]
        self.issues.append(it)

    def E(self, rule, msg, **k):
        self.add('error', rule, msg, **k)

    def W(self, rule, msg, **k):
        self.add('warning', rule, msg, **k)

    def result(self, stats):
        return {'errors': [fmt(i) for i in self.issues if i['sev'] == 'error'],
                'warnings': [fmt(i) for i in self.issues if i['sev'] == 'warning'],
                'issues': self.issues, 'stats': stats}


def fmt(i):
    where = ''
    if 't' in i:
        where = 't=%.3f ' % i['t'] + ('bar %d:%02d ' % (i['bar'], i['step']) if 'bar' in i else '')
    return '[%s] %s%s%s' % (i['rule'], where, i['hand'] + ' ' if 'hand' in i else '', i['msg'])


def check_schema(m, R_, leadtimes):
    """Format of the file. Returns False when the rest cannot be checked."""
    E = lambda msg, **k: R_.E('schema', msg, **k)
    need = {'version': int, 'song': str, 'difficulty': str, 'bpm': (int, float),
            'leadTime': (int, float), 'duration': (int, float), 'musicEnd': (int, float),
            'beats': list, 'downbeats': list, 'sections': list, 'events': list, 'notes': list}
    for k, typ in need.items():
        if k not in m:
            E('missing key %r' % k)
        elif not isinstance(m[k], typ) or isinstance(m[k], bool):
            E('%r has wrong type %s' % (k, type(m[k]).__name__))
    if R_.issues:
        return False
    if m['version'] != 1:
        E('version must be 1')
    if m['difficulty'] not in RULES:
        E('unknown difficulty %r' % m['difficulty'])
        return False
    if m.get('made') == 'score' and m['notes'] and all(isinstance(n.get('t'), (int, float)) for n in m['notes']):
        want = lead_of(m['difficulty'], m['bpm'], [n['t'] for n in m['notes']], leadtimes, m.get('ladder', 1))
    else:
        want = leadtimes[m['difficulty']]
    if abs(m['leadTime'] - want) > 1e-9:
        E('leadTime %.3f, this chart wants %.3f (lead_of; python3 tools/arrange.py writes it)' % (m['leadTime'], want))
    for key in ('beats', 'downbeats'):
        arr = m[key]
        if not arr or any(not isinstance(x, (int, float)) for x in arr):
            E('%s must be a non-empty number array' % key)
        elif any(b <= a for a, b in zip(arr, arr[1:])):
            E('%s not strictly increasing' % key)
    if not set(round(x, 4) for x in m['downbeats']) <= set(round(x, 4) for x in m['beats']):
        E('downbeats are not a subset of beats')
    for i, s in enumerate(m['sections']):
        if not all(k in s for k in ('t0', 't1', 'energy', 'kind')):
            E('section %d missing keys' % i)
        elif s['kind'] not in SECTION_KINDS:
            E('section %d kind %r' % (i, s['kind']))
        elif not (s['t1'] > s['t0'] and 0 <= s['energy'] <= 1):
            E('section %d bad t0/t1/energy' % i)
    for i, ev in enumerate(m['events']):
        if not (isinstance(ev, dict) and isinstance(ev.get('t'), (int, float)) and isinstance(ev.get('type'), str)):
            E('event %d malformed' % i)
    if not (0 < m['musicEnd'] <= m['duration']):
        E('musicEnd outside (0, duration]')
    notes = m['notes']
    if not notes:
        E('no notes')
        return False
    keys = {'id', 't', 'lane', 'row', 'hand', 'dir', 'chain'}
    for i, n in enumerate(notes):
        if set(n.keys()) != keys:
            E('note %d: keys %s' % (i, sorted(n.keys())))
            continue
        if n['id'] != i:
            E('note %d: id %r != index' % (i, n['id']))
        if not isinstance(n['t'], (int, float)):
            E('note %d: t not a number' % i)
            continue
        if n['lane'] not in range(LANES) or isinstance(n['lane'], bool):
            E('note %d: lane %r' % (i, n['lane']))
        if n['row'] not in range(ROWS) or isinstance(n['row'], bool):
            E('note %d: row %r' % (i, n['row']))
        if n['hand'] not in ('L', 'R'):
            E('note %d: hand %r' % (i, n['hand']))
        if n['dir'] not in DIR_KEYS:
            E('note %d: dir %r' % (i, n['dir']))
        c = n['chain']
        if c is not None and not (isinstance(c, dict) and set(c.keys()) == {'id', 'index', 'count'}
                                  and all(isinstance(c[k], int) for k in c)):
            E('note %d: chain %r' % (i, c))
        if i and isinstance(notes[i - 1].get('t'), (int, float)) and n['t'] < notes[i - 1]['t']:
            E('note %d: not sorted by t' % i)
    return not R_.issues


def check_chains(notes, R, R_, g):
    chains = {}
    for n in notes:
        if n['chain']:
            chains.setdefault(n['chain']['id'], []).append(n)
    lo, hi = R['chainLinks']
    for cid, els in chains.items():
        els.sort(key=lambda e: e['chain']['index'])
        at = dict(t=els[0]['t'], hand=els[0]['hand'], notes=els)
        cnt = els[0]['chain']['count']
        if len(els) != cnt or [e['chain']['index'] for e in els] != list(range(cnt)):
            R_.E('chain-shape', 'chain %d: indexes %s, count %d' % (cid, [e['chain']['index'] for e in els], cnt), **at)
            continue
        if len({e['hand'] for e in els}) != 1 or len({e['dir'] for e in els}) != 1:
            R_.E('chain-shape', 'chain %d: mixed thumbs or arrows (no zig-zag)' % cid, **at)
            continue
        d = els[0]['dir']
        if d == 'ANY':
            R_.E('dot-place', 'chain %d of dots' % cid, **at)
            continue
        vertical = d in ('U', 'D')
        if not lo <= cnt <= hi or (cnt > 2 and not vertical):
            R_.E('chain-links', 'chain of %d links going %s (allowed %d-%d, 3 only vertical)' % (cnt, d, lo, hi), **at)
        want = CHAIN_STEP['v' if vertical else 'o']
        for a, b in zip(els, els[1:]):
            dt = b['t'] - a['t']
            if (b['lane'] - a['lane'], b['row'] - a['row']) != GSTEP[d]:
                R_.E('chain-shape', 'links (%d,%d) -> (%d,%d) are not one slot along %s' % (a['lane'], a['row'], b['lane'], b['row'], d), **at)
                break
            if abs(dt - want) > CHAIN_STEP_TOL:
                R_.E('chain-step', 'links %.3f s apart (must be %.2f)' % (dt, want), **at)
                break
    return chains


def hits_of(swings):
    """Moments with something to hit: [{'t', 'end', 'L': swing|None, 'R': swing|None}]."""
    out = []
    for s in swings:
        h = out[-1] if out and s['t0'] - out[-1]['t'] < SIMUL else None
        if h is None or h[s['hand']] is not None:
            h = {'t': s['t0'], 'end': s['t1'], 'L': None, 'R': None}
            out.append(h)
        h[s['hand']] = s
        h['end'] = max(h['end'], s['t1'])
    return out


def window_max(ts, w):
    """Most entries of sorted ts inside any [t, t + w). Returns (count, start time)."""
    best, at, j = 0, ts[0] if ts else 0, 0
    for i, t in enumerate(ts):
        while t - ts[j] >= w - 1e-6:
            j += 1
        if i - j + 1 > best:
            best, at = i - j + 1, ts[j]
    return best, at


def last_drop(sections, last_t):
    """The drop that carries the peak of the song: the last one that starts >= 14 s before the final
    hit (a shorter one has no room for 8 dense seconds and the 6 s of wind-down of §5)."""
    drops = [s for s in sections if s['kind'] == 'drop']
    good = [s for s in drops if last_t - s['t0'] >= 14.0]
    return good[-1] if good else drops[-1] if drops else None


def validate(m, ana=None, leadtimes=None, portrait=True):
    """All the rules that concern one chart. Returns {'errors', 'warnings': [str], 'issues': [dict],
    'stats': dict}. issues: {sev, rule, msg, t, bar, step, hand, notes (ids)}, the same content as data."""
    R_ = Report()
    if leadtimes is None:
        leadtimes = read_config_leadtimes()
    if not check_schema(m, R_, leadtimes):
        return R_.result({})
    if ana is None:
        ana = load_analysis(m['song'])
    g = R_.grid = Grid(ana)
    E, W = R_.E, R_.W
    diff, notes = m['difficulty'], m['notes']
    R, score = rules_for(m), m.get('made') == 'score'
    N, end = len(notes), m['musicEnd']
    p90 = end / 90.0
    pct = lambda a, b: 100.0 * a / b if b else 0.0
    st = {'notes': N, 'difficulty': diff, 'song': m['song']}

    by = group_swings(notes)
    swings = sorted(by['L'] + by['R'], key=lambda s: (s['t0'], s['hand']))
    hits = hits_of(swings)
    ts = [s['t0'] for s in swings]
    ht = [h['t'] for h in hits]
    S = len(swings)
    onsets = onset_times(ana)
    strength = pulse_strength(ana, g)
    acc = lambda t: strength[g.pulse(t)] if 0 <= g.pulse(t) < len(strength) else 0.0
    for h in hits:
        h['p'] = g.pulse(h['t'])

    # ---- the music (§2 last row, §3.1) --------------------------------------
    off = [h for h in hits if g.off(h['t']) > 0.002 or (R['grid'] == 2 and not g.eighth(h['p']))]
    for h in off[:12]:
        E('grid', 'hit off the %s grid' % ('16th' if R['grid'] == 1 else '8th'), t=h['t'])
    if len(off) > 12:
        E('grid', '%d more hits off the grid' % (len(off) - 12))
    st['off8Pct'] = round(pct(sum(not g.eighth(h['p']) for h in hits), len(hits)), 1)
    if st['off8Pct'] > R.get('offGrid', 100) + PCT_TOL:
        E('grid', '%.0f %% of the hits are off the 8ths (max %d, and only to follow the riff)' % (st['off8Pct'], R['offGrid']))
    miss = [s for s in swings if not near(onsets, s['t0'], ONSET_TOL)]
    if miss and diff in TOP:
        R_.W('off-sound', '%d cuts stand on no sound, look at each one: %s' % (len(miss), ' '.join('%d:%02d' % divmod(g.pulse(s['t0']), 16) for s in miss[:24])), t=miss[0]['t0'], notes=miss[0]['notes'])
    st['onOnsetPct'] = round(pct(S - len(miss), S), 1)
    if st['onOnsetPct'] < ON_ONSET_PCT:
        E('onset', 'only %.1f %% of the hits stand on a sound (>= %g %%); first without: %s' % (
            st['onOnsetPct'], ON_ONSET_PCT, ', '.join('%.2f' % s['t0'] for s in miss[:6])))
    silent = [n for n in notes if env_at(ana, 'rms', n['t']) < SILENCE_RMS]
    if silent:
        E('silence', '%d notes where the music is silent' % len(silent), t=silent[0]['t'], notes=silent[:12])

    # ---- slots, thumbs, chains, stacks ---------------------------------------
    for n in notes:
        if n['lane'] not in OWN_LANES[n['hand']]:
            E('lanes', "note in lane %d, the other thumb's half" % n['lane'], t=n['t'], hand=n['hand'], notes=[n])
    chains = check_chains(notes, R, R_, g)
    for h in hits:
        slots = [(n['lane'], n['row']) for s in (h['L'], h['R']) if s for n in s['notes']]
        if len(set(slots)) != len(slots):
            E('overlap', 'two notes in one slot', t=h['t'])
    chain_sw = [s for s in swings if s['kind'] == 'chain']
    stacks = [s for s in swings if s['kind'] == 'stack']
    if score:                                              # client: pairs cut with one swipe only confuse
        for s in chain_sw + stacks:
            E('one-swipe', '%d cubes for one swipe (one swipe = one cube)' % len(s['notes']), t=s['t0'], hand=s['hand'], notes=s['notes'])
    for i, h in enumerate(hits[:R['chainFirst']]):
        for s in (h['L'], h['R']):
            if s and s['kind'] == 'chain':
                E('chain-early', 'chain on hit %d (none in the first %d)' % (i + 1, R['chainFirst']), t=h['t'], hand=s['hand'], notes=s['notes'])
    for s in stacks:
        at = dict(t=s['t0'], hand=s['hand'], notes=s['notes'])
        dirs = {n['dir'] for n in s['notes']}
        if 'ANY' in dirs:
            E('dot-place', 'dot in a stack', **at)
        elif len(s['notes']) != 2 or len(dirs) != 1:
            E('stack-shape', '%d cubes, arrows %s (must be 2 cubes, one arrow)' % (len(s['notes']), '/'.join(sorted(dirs))), **at)
        else:
            a, b = s['notes']
            if (b['lane'] - a['lane'], b['row'] - a['row']) != GSTEP[s['dir']]:
                E('stack-shape', 'cubes (%d,%d) (%d,%d) do not lie along %s' % (a['lane'], a['row'], b['lane'], b['row'], s['dir']), **at)
    st['chains'], st['stacks'] = len(chain_sw), len(stacks)
    st['chains90'], st['stacks90'] = round(len(chain_sw) / p90, 1), round(len(stacks) / p90, 1)
    if len(stacks) > math.ceil(R['stacks90'] * p90 - 1e-9):
        E('stacks', '%d stacks = %.1f per 90 s (max %d)' % (len(stacks), st['stacks90'], R['stacks90']))
    lo, hi = R['chains90']
    if not lo - 0.5 <= st['chains90'] <= hi + 0.5:
        W('chains', '%d chains = %.1f per 90 s (aim %d-%d)' % (len(chain_sw), st['chains90'], lo, hi))

    # ---- one thumb: gaps, distance, turns (§2, §3.2) --------------------------
    angles = {180: 0, 135: 0, 90: 0, 45: 0, 0: 0}
    turns = resets = 0
    min_gap, moves = {'L': 99.0, 'R': 99.0}, [0, 0, 0]
    gaps, reset_list = [], []
    slack = 9.9
    for h, sw in by.items():
        for p, s in zip(sw, sw[1:]):
            gap = s['t0'] - p['t1']
            gaps.append(gap)
            min_gap[h] = min(min_gap[h], gap)
            at = dict(t=s['t0'], hand=h, notes=s['notes'])
            a, b = tail_slot(p), head_slot(s)
            what = '(%d,%d)%s -> (%d,%d)%s' % (a + (p['dir'],) + b + (s['dir'],))
            far = max(abs(b[0] - a[0]), abs(b[1] - a[1]))
            moves[min(2, far)] += 1
            if gap < R['handGap'] - GAP_TOL:
                E('gap', '%s after %.3f s (min %.2f)' % (what, gap, R['handGap']), **at)
            d = travel(a + (p['eff'],), b + (s['eff'],))
            need = R['travel'][0] + R['travel'][1] * d
            slack = min(slack, gap - need)
            if gap < need - TRAVEL_TOL and gap >= R['handGap'] - GAP_TOL:
                E('travel', '%s is %.0f px in %.3f s (needs %.3f)' % (what, d, gap, need), **at)
            if far >= 2 and R['move2'] and gap < R['move2'] - GAP_TOL:
                E('move2', '%s: two slots in %.3f s (min %.2f)' % (what, gap, R['move2']), **at)
            if p['kind'] == 'chain' and gap < R['chainGap'] - GAP_TOL:
                E('chain-gap', '%s %.3f s after the last link (min %.2f)' % (what, gap, R['chainGap']), **at)
            if s['dir'] == 'ANY':
                if gap < R['dotGap'] - GAP_TOL:
                    E('dot-gap', 'dot %.3f s after the last swing (min %.2f)' % (gap, R['dotGap']), **at)
                angles[180] += 1
                continue
            ang = turn_angle(p['eff'], s['dir'])
            angles[min(angles, key=lambda x: abs(x - ang))] += 1
            if 80 < ang < 100:
                turns += gap < 1.20
                if gap < R['turnGap'] - GAP_TOL:
                    E('turn', '%s: 90 degree turn after %.3f s (min %.2f)' % (what, gap, R['turnGap']), **at)
            elif ang <= 50:
                resets += gap < 1.20
                reset_list.append((gap, s))
                if score:
                    alone = s['t0'] - max(x['t1'] for x in swings if x['t0'] < s['t0'] - SIMUL)
                    beat = g.beat(p['t0'])
                    if alone < R['repeatRest'] * beat - GAP_TOL:
                        E('repeat-dir', '%s: same direction twice, and no break in the music (both thumbs silent for %.1f beats, min %g)' % (what, alone / beat, R['repeatRest']), **at)
                if gap < R['resetGap'] - GAP_TOL:
                    E('reset', '%s: same way again after %.3f s (min %.2f)' % (what, gap, R['resetGap']), **at)
                elif R['resetPct'] and gap < 0.90 and acc(s['t0']) < 0.5:
                    W('reset-accent', '%s: same way again on a weak sound (%.2f)' % (what, acc(s['t0'])), **at)
        for p, s in zip(sw, sw[1:]):                                   # §4.2 the thumb hides its own half
            if left_view(h, tail_slot(p)) == (1, 2):
                at = dict(t=s['t0'], hand=h, notes=s['notes'])
                if left_view(h, tail_slot(s)) == (1, 2):
                    E('top-twice', 'two cuts in a row on the inner top slot', **at)
                elif s['t0'] - p['t1'] < R['topGap'] - GAP_TOL:
                    E('top-gap', 'next note %.3f s after a cut on (%d,2) (min %.2f)' % (s['t0'] - p['t1'], tail_slot(p)[0], R['topGap']), **at)
    if score and len(reset_list) > R['repeats']:
        E('repeat-dir', 'the same direction twice in a row %d times (max %d per song)' % (len(reset_list), R['repeats']), t=min(s['t0'] for _, s in reset_list))
    npair = max(1, sum(angles.values()))
    st['angles'] = {str(k): round(pct(v, npair), 1) for k, v in angles.items()}
    st['resets'], st['turns'] = resets, turns
    st['minHandGap'] = {k: round(v, 3) for k, v in min_gap.items()}
    st['minGap'] = round(min(min_gap.values()), 3)
    gaps.sort()
    st['medianGap'] = round(gaps[len(gaps) // 2], 3) if gaps else 0
    st['travelSlack'] = round(slack, 3)
    st['twoSlotPct'] = round(pct(moves[2], sum(moves)), 1)
    if R['turnPct'] and pct(turns, S) > R['turnPct'] + PCT_TOL:
        E('turn-share', '%d turns of 90 degrees = %.1f %% of the swings (max %g)' % (turns, pct(turns, S), R['turnPct']))
    if R['resetPct'] and pct(resets, S) > R['resetPct'] + PCT_TOL:
        E('reset-share', '%d resets = %.1f %% of the swings (max %g)' % (resets, pct(resets, S), R['resetPct']))

    # same slot again (any swing of the chart, not only consecutive)
    by_slot, min_slot = {}, 99.0
    for n in notes:
        by_slot.setdefault((n['lane'], n['row']), []).append(n)
    for slot, l in sorted(by_slot.items()):
        lv = left_view('L' if slot[0] < 2 else 'R', slot)
        lim = R['slotGap'] if R['slotGap'] else R['slotGap_']['outer'] if lv[0] == 0 else R['slotGap_'].get(lv, 0)
        for a, b in zip(l, l[1:]):
            d = b['t'] - a['t']
            min_slot = min(min_slot, d)
            if d < lim - GAP_TOL and d >= SIMUL:
                E('slot', 'slot (%d,%d) again after %.3f s (min %.2f)' % (slot + (d, lim)), t=b['t'], hand=b['hand'], notes=[a, b])
    st['minSlotGap'] = round(min_slot, 3)

    # ---- two thumbs ------------------------------------------------------------
    for a, b in zip(hits, hits[1:]):
        d = b['t'] - a['t']
        ha, hb = {h for h in 'LR' if a[h]}, {h for h in 'LR' if b[h]}
        if len(ha | hb) == 2 and d < R['hitGap'] - GAP_TOL:
            E('hands', 'the two thumbs hit %.3f s apart (together, or >= %.2f)' % (d, R['hitGap']), t=b['t'])
    streak, worst, prev = {'L': 0, 'R': 0}, (0, 0, 'L'), {'L': None, 'R': None}
    streaks = []
    for h in hits:
        for x in 'LR':
            s = h[x]
            if s is None:
                continue
            p = prev[x]
            alone = p is not None and not any(o[OTHER[x]] for o in hits_between(hits, ht, p['t0'], s['t0']))
            streak[x] = streak[x] + 1 if alone and h[OTHER[x]] is None and s['t0'] - p['t1'] < 0.35 - GAP_TOL else 1
            prev[x] = s
            streaks.append((streak[x], s))
            if streak[x] > worst[0]:
                worst = (streak[x], s['t0'], x)
            if streak[x] > R['streak']:
                E('streak', '%d swings in a row under 0.35 s with the other thumb silent (max %d)' % (streak[x], R['streak']), t=s['t0'], hand=x, notes=s['notes'])
    st['streak'] = worst[0]

    doubles = [(i, h) for i, h in enumerate(hits) if h['L'] and h['R']]
    ud = inner = up_out = dn = 0
    shapes = {}
    for i, h in doubles:
        a, b, at = h['L'], h['R'], dict(t=h['t'])
        dn += sum(1 for s in (a, b) for n in s['notes'] if abs(n['t'] - h['t']) < SIMUL)
        before = h['t'] - hits[i - 1]['end'] if i else 9.0
        after = hits[i + 1]['t'] - h['end'] if i + 1 < len(hits) else 9.0
        free = min(before, after)
        if free < R['doubleFree'] - GAP_TOL:
            E('double-free', 'only %.3f s free %s the double (min %.2f)' % (free, 'before' if before < after else 'after', R['doubleFree']), **at)
        pair = (a['dir'], b['dir'])
        if 'ANY' in pair:
            E('dot-place', 'dot in a double', **at)
            continue
        if score:
            shape = pair_shape(*pair)
            shapes[shape] = shapes.get(shape, 0) + 1
            if shape is None:
                E('double-dirs', 'arrows %s+%s: both thumbs to the same side' % pair, **at)
            elif shape == 'split' and free < R['splitFree'] - GAP_TOL:
                E('double-dirs', 'one up, one down with only %.3f s free (min %.2f)' % (free, R['splitFree']), **at)
            elif shape == 'closed' and (head_slot(a)[0] != 0 or head_slot(b)[0] != 3):
                E('double-dirs', 'a closing double needs the outer lanes', **at)
            elif diff in ('easy', 'normal') and sorted(map(abs, GV[pair[0]])) != sorted(map(abs, GV[pair[1]])):
                E('double-dirs', 'arrows %s+%s together are hard to read on %s' % (pair + (diff,)), **at)
        elif pair not in R['doubleDirs']:
            E('double-dirs', 'arrows %s+%s are not allowed together on %s' % (pair + (diff,)), **at)
        elif pair in (('U', 'D'), ('D', 'U')):
            ud += 1
            if head_slot(a)[0] != 0 or head_slot(b)[0] != 3 or free < 0.45 - GAP_TOL:
                E('double-dirs', 'U+D needs lanes 0 and 3 and 0.45 s free (lanes %d,%d, %.3f s)' % (head_slot(a)[0], head_slot(b)[0], free), **at)
        up_out += pair in (('U', 'U'), ('UL', 'UR'), ('L', 'R'))
        if any(x['lane'] == 1 and y['lane'] == 2 and x['row'] == y['row'] for x in a['notes'] for y in b['notes']):
            inner += 1
            outward = GV[pair[0]][0] < -0.1 and GV[pair[1]][0] > 0.1
            if not R['innerPair'] and not score:
                E('double-inner', 'lanes 1 and 2 of one row together', **at)
            elif not (pair in (('U', 'U'), ('D', 'D')) or outward):
                E('double-inner', 'lanes 1 and 2 of one row together with arrows %s+%s' % pair, **at)
    st['doubles'], st['doubleNotePct'] = len(doubles), round(pct(dn, N), 1)
    st['doubleUpOutPct'] = round(pct(up_out, len(doubles)), 0)
    if score:
        st['doubleShapes'] = shapes
        if len(doubles) >= 6 and max(shapes.values()) > 0.7 * len(doubles):
            W('double-shape', '%d of %d doubles have the same shape (%s): vary them' % (max(shapes.values()), len(doubles), max(shapes, key=lambda k: shapes[k])))
    if ud > 0.10 * len(doubles) + 1e-9 and ud > 1:
        E('double-share', '%d of %d doubles are U+D (max 10 %%)' % (ud, len(doubles)))
    if inner > 0.20 * len(doubles) + 1e-9 and R['innerPair'] and inner > 1:
        E('double-share', '%d of %d doubles sit on lanes 1 and 2 of one row (max 20 %%)' % (inner, len(doubles)))
    lo, hi = R['doublePct']
    if not lo - PCT_TOL <= st['doubleNotePct'] <= hi + PCT_TOL:
        W('doubles', '%.1f %% of the notes are in doubles (aim %d-%d)' % (st['doubleNotePct'], lo, hi))

    # §4.2 strokes that run into the other thumb, §4.3 follow-through that eats the next note
    close = outer = 0
    j0 = 0
    for i, s in enumerate(swings):
        while swings[j0]['t1'] < s['t0'] - 1.0:
            j0 += 1
        for o in swings[j0:]:
            if o is s:
                continue
            if o['t0'] > s['t1'] + 0.5:
                break
            dt = max(o['t0'] - s['t1'], s['t0'] - o['t1'], 0.0)
            if o['hand'] != s['hand']:
                if o['t0'] >= s['t0'] and abs(o['t0'] - s['t0']) < 0.25 and not (o['t0'] - s['t0'] < SIMUL and s['hand'] == 'R'):
                    close += 1
                    outer += any(n['lane'] in (0, 3) for x in (s, o) for n in x['notes'])
                inward = GV[s['eff']][0] > 0.1 if s['hand'] == 'L' else GV[s['eff']][0] < -0.1
                mine, theirs = (1, 2) if s['hand'] == 'L' else (2, 1)
                if diff in TOP and s['hand'] == 'L' and dt < 0.15 and tail_slot(s) == (1, tail_slot(s)[1]) and head_slot(o) == (2, tail_slot(s)[1]) \
                        and not (s['dir'] == o['dir'] and s['dir'] in 'UD' and dt < SIMUL):
                    W('thumbs-meet', 'both thumbs on the inner lanes of row %d, %.3f s apart' % (tail_slot(s)[1], dt), t=o['t0'], notes=s['notes'] + o['notes'])
                if s['dir'] != 'ANY' and inward and tail_slot(s)[0] == mine and dt < 0.20 - 1e-6 \
                        and any(n['lane'] == theirs for n in o['notes']):
                    E('thumbs', '%s from lane %d while the other thumb is in lane %d (%.3f s apart, min 0.20)' % (s['dir'], mine, theirs, dt), t=s['t0'], hand=s['hand'], notes=s['notes'])
            gap = o['t0'] - s['t1']
            if SIMUL <= gap < R['eatGap'] - GAP_TOL:
                l, r = tail_slot(s)
                dl, dr = GSTEP[s['eff']]
                for n in (o['notes'][:1] if o['kind'] == 'chain' else o['notes']):
                    if (n['lane'], n['row']) in ((l, r), (l + dl, r + dr)) and (n['dir'] == 'ANY' or turn_angle(n['dir'], s['eff']) <= 67.5):
                        E('eaten', 'the %s stroke at %.3f runs into this %s note %.3f s later (min %.2f or a chain)' % (s['eff'], s['t0'], 'dot' if n['dir'] == 'ANY' else n['dir'], gap, R['eatGap']), t=o['t0'], hand=o['hand'], notes=[n])
                        break
    for s, n, gap in cut_too_early(swings, diff, m['leadTime']):
        W('eaten-early', 'a clean %s swipe at %.2f also cuts this %s note, %.2f s too early' % (s['eff'], s['t0'], 'dot' if n['dir'] == 'ANY' else n['dir'], gap),
          t=n['t'], hand=n['hand'], notes=[n])
    st['closeOuterPct'] = round(pct(outer, close), 0) if close else 100
    if close and st['closeOuterPct'] < 90 - PCT_TOL:
        W('glance', 'only %.0f %% of the close pairs of both thumbs have a note on an outer lane (aim 90)' % st['closeOuterPct'])

    # ---- 8th / 16th pairs and runs (§2 first row, §3.3) --------------------------
    check_runs(hits, diff, R, R_, g, m, st)

    # ---- density (§2) ---------------------------------------------------------------
    span = max(1e-6, ts[-1] - ts[0])
    avg = S / span
    st.update(swings=S, hits=len(hits), sps=round(avg, 2), npsAvg=round(N / span, 2))
    dens45 = sum(1 for x in strength if x >= 0.45) / end
    target = aim_sps(diff, m['bpm'], m['ladder']) if m.get('ladder', 1) > 1 else R['sps'] if diff in TOP else min(R['sps'], 0.85 * dens45)      # at the top the step up may come from doubles
    st['target'] = round(target, 2)
    room = R.get('density', 0.15)
    if not (1 - room) * target - 0.005 <= avg <= (1 + room) * target + 0.005:
        E('density', '%.2f swings/s over the song (%.2f-%.2f)' % (avg, (1 - room) * target, (1 + room) * target))
    drop = last_drop(m['sections'], ts[-1])
    peak, at = window_max(ts, 4.0)
    st['peak4'], st['npsPeak4s'] = peak / 4.0, window_max([n['t'] for n in notes], 4.0)[0] / 4.0
    over = [i for i in range(S) if bisect.bisect_left(ts, ts[i] + 4.0 - 1e-6) - i > R['peak'] * 4 + 1e-6]
    if over:
        t0, t1 = ts[over[0]], ts[over[-1]] + 4.0
        ok = diff == 'expert' and drop and peak / 4.0 <= 6.5 and t1 - t0 <= 8.0 + 1e-6 and drop['t0'] - 0.1 <= t0 and t1 <= drop['t1'] + 0.1
        if not ok:
            E('peak', '%.2f swings/s in 4 s (max %.1f%s)' % (peak / 4.0, R['peak'], '; 6.5 once, 8 s, in the last drop' if diff == 'expert' else ''), t=at)
    st['peakThumb'] = 0
    for h in 'LR':
        c, at = window_max([s['t0'] for s in by[h]], 4.0) if by[h] else (0, 0)
        st['peakThumb'] = max(st['peakThumb'], c / 4.0)
        if c / 4.0 > R['peakThumb'] + 1e-6:
            E('peak-thumb', '%.2f swings/s of one thumb in 4 s (max %.1f)' % (c / 4.0, R['peakThumb']), t=at, hand=h)
    tired = longest_true(ts, lambda c: c / 4.0 >= 0.85 * R['peak'] - 1e-6)
    st['fatigue'] = round(tired[0], 1)
    if tired[0] > R.get('fatigue', 8.0) + 1e-6:
        (E if diff in ('hard', 'expert') + TOP else W)('fatigue', '%.1f s without a break at >= 85 %% of the 4 s limit (max %g)' % (tired[0], R.get('fatigue', 8.0)), t=tired[1])
    breath, bars = R['breather']
    t0, stretch, count = hits[0]['t'], (0.0, hits[0]['t']), 0
    for a, b in zip(hits, hits[1:] + [None]):
        if b is None or b['t'] - a['end'] >= breath - GAP_TOL:
            n = g.bars(a['t']) - g.bars(t0)
            stretch = max(stretch, (n, t0))
            if n > bars + 0.02:
                E('breather', '%.1f bars (to %.2f s) without %.2f s of rest (max %d)' % (n, a['t'], breath, bars), t=t0)
            if b:
                t0, count = b['t'], count + 1
    st['breathers'], st['noRestBars'] = count, round(stretch[0], 1)
    q, at = window_max(ht, m['leadTime'])
    st['queue'] = q
    if q > R['queue']:
        W('queue', '%d hits on screen at once (aim <= %d)' % (q, R['queue']), t=at)

    # ---- arrows (§2) -------------------------------------------------------------------
    hist = {d: 0 for d in DIR_KEYS}
    for n in notes:
        hist[n['dir']] += 1
    st['dirs'] = hist
    st['diagonalPct'] = round(pct(sum(hist[d] for d in DIAGONALS), N), 1)
    st['lrPct'], st['dotPct'] = round(pct(hist['L'] + hist['R'], N), 1), round(pct(hist['ANY'], N), 1)
    if diff == 'easy' and st['diagonalPct'] > (15 if m.get('ladder', 1) < 3 else 20):
        E('diagonals', '%.1f %% diagonal arrows (max 15)' % st['diagonalPct'])
    for key, name, rng in (('diagonalPct', 'diagonals', R['diag']), ('lrPct', 'left-right', R['lr']), ('dotPct', 'dots', R['dots'])):
        if not rng[0] - PCT_TOL <= st[key] <= rng[1] + PCT_TOL and not (diff == 'easy' and st[key] > 15 and name == 'diagonals'):
            W(name, '%.1f %% of the notes (aim %d-%d)' % (st[key], rng[0], rng[1]))

    # ---- can the arrow be seen? (§4.1) ----------------------------------------------------
    clear = clear_views(notes, m['leadTime'])
    st['clearView'] = round(min(clear.values()), 2)
    for i, c in clear.items():
        if c < R['view'] - 0.011:
            n = notes[i]
            E('view', 'the arrow (%d,%d)%s is in clear view for %.2f s only (min %.2f)' % (n['lane'], n['row'], n['dir'], c, R['view']), t=n['t'], hand=n['hand'], notes=[n])
    if portrait:
        for view, what in (('portrait', 'with the phone upright'), ('small', 'on a small screen (667 x 375)')):
            low = [i for i, c in clear_views(notes, m['leadTime'], view).items() if c < R['view'] - 0.011]
            if low:
                W('view-' + view, '%d arrows hidden too long %s' % (len(low), what), t=notes[low[0]]['t'], notes=[notes[i] for i in low])
        st['queueCovered'] = round(100 * float(covered_share(notes, m['leadTime']).mean()), 1)
        if st['queueCovered'] > QUEUE_MAX:
            W('queue-cover', 'the cubes stand half behind each other: %.1f %% of the time they come, phone upright (at most %.1f)' % (st['queueCovered'], QUEUE_MAX))
    hid = []
    for h, sw in by.items():
        for p, s in zip(sw, sw[1:]):
            for n in (s['notes'] if s['kind'] == 'stack' else s['notes'][:1]):
                r = HIDDEN[diff].get((left_view(h, tail_slot(p)), left_view(h, (n['lane'], n['row']))))
                k = m['leadTime'] / HIDDEN_LEAD[diff]
                if r and r[0] * k + (GAP_TOL if r[0] else 0) <= n['t'] - p['t1'] < r[1] * k - GAP_TOL:
                    hid.append(n)
                    break
    st['hiddenPairs'] = len(hid)
    if hid:
        W('hidden-table', '%d steps of the 4.1 table (hidden with the older camera)' % len(hid), t=hid[0]['t'], notes=hid)

    # ---- start and end (§5) ------------------------------------------------------------------
    if not FIRST_NOTE_MIN - GAP_TOL <= ht[0] <= FIRST_NOTE_MAX + GAP_TOL:
        E('start', 'first hit at %.2f s (must be 2-5)' % ht[0], t=ht[0])
    for i, h in enumerate(hits[:4]):
        s = h['L'] or h['R']
        why = None
        if (h['L'] and h['R']) or s['kind'] != 'single':
            why = 'not a single note'
        elif s['dir'] not in ('U', 'D') and (m.get('ladder', 1) < 3 or diff in ('easy', 'normal')):
            why = 'not vertical'
        elif head_slot(s)[0] not in (0, 3) and m.get('ladder', 1) < 3:
            why = 'not on an outer lane'
        elif i and hits[i - 1][s['hand']] is not None:
            why = 'same thumb twice'
        elif i and h['t'] - hits[i - 1]['t'] < g.beat(hits[i - 1]['t']) - GAP_TOL:
            why = 'less than a beat after the one before'
        if why:
            E('start', 'hit %d of the opening is %s' % (i + 1, why), t=h['t'])
    t8 = g.time(hits[0]['p'] + 32)
    first8 = bisect.bisect_left(ts, t8 - 0.01)
    if first8 > 0.60 * avg * (t8 - ts[0]) + 1:
        W('start-density', '%d swings in the first 8 beats (aim <= %.0f)' % (first8, 0.60 * avg * (t8 - ts[0]) + 1), t=ts[0])
    last = hits[-1]
    if not (last['L'] and last['R']):
        E('end', 'the last hit is not a double', t=last['t'])
    elif diff == 'easy' and not score and (last['L']['dir'], last['R']['dir']) != ('D', 'D'):
        E('end', 'the last double must be D+D on easy', t=last['t'])
    if last['t'] < end - END_WITHIN - GAP_TOL:
        E('end', 'last hit %.2f s before the end of the music (max %.0f)' % (end - last['t'], END_WITHIN), t=last['t'])
    # the last cut falls on the last stroke of the song (client, 1 January 2027), even inside the fade if it is still clearly heard
    # ("fade" in tools/song_edits.json makes the fade shorter); what remains must be long enough to see the cube split
    if notes[-1]['t'] > m['duration'] - AFTER_LAST:
        E('end', 'the last cut is less than %.2f s before the end of the file' % AFTER_LAST, t=notes[-1]['t'])
    after = [p for p in range(last['p'] + 5, len(strength)) if g.eighth(p) and strength[p] >= 0.7
             and min(env_at(ana, k, g.time(p)) / max(0.1, env_at(ana, k, last['t'])) for k in ('rms', 'low')) >= 0.5]
    if len(after) >= 2:
        W('end-early', '%d strong sounds after the last hit, up to %.2f s, drums and bass still on: the song goes on without the player' % (len(after), g.time(after[-1])), t=last['t'])
    k = bisect.bisect_right(ts, last['t'] - 10.0 + 1e-6)
    early = max([bisect.bisect_left(ts, ts[i] + 4.0 - 1e-6) - i for i in range(k)] or [0])
    if early < peak:
        W('wind-down', 'the densest 4 s end less than 6 s before the last hit', t=window_max(ts, 4.0)[1])

    # ---- aims of §3 ----------------------------------------------------------------------------
    check_aims(m, ana, g, R, R_, st, by, swings, hits, streaks, moves, reset_list, doubles, avg, drop, acc)
    check_repeats(ana, g, R_, st, swings, hits)
    st['load'], st['level'] = level(swings)
    st['load'] = round(st['load'], 3)
    st['firstNote'], st['lastNote'] = round(notes[0]['t'], 3), round(notes[-1]['t'], 3)
    R_.issues.sort(key=lambda i: (i['sev'] != 'error', i.get('t', -1)))
    return R_.result(st)


def hits_between(hits, ht, a, b):
    """Hits strictly between two times."""
    return hits[bisect.bisect_right(ht, a + SIMUL):bisect.bisect_left(ht, b - SIMUL)]


def longest_true(ts, cond):
    """Longest time (s, start) during which cond(number of ts within [t - 2, t + 2)) holds."""
    best, start = (0.0, 0.0), None
    edges = sorted({x - 2 for x in ts} | {x + 2 for x in ts})
    for a, b in zip(edges, edges[1:]):
        mid = (a + b) / 2
        c = bisect.bisect_left(ts, mid + 2) - bisect.bisect_left(ts, mid - 2)
        if cond(c):
            start = a if start is None else start
            best = max(best, (b - start, start))
        else:
            start = None
    return best


def check_runs(hits, diff, R, R_, g, m, st):
    """Hits one grid step apart: pairs on easy (8ths) and hard (16ths), runs on expert."""
    E = R_.E
    step = R['grid'] if diff != 'normal' else None
    st['runs'], st['longestRun'] = 0, 1
    if step is None:
        return
    runs, cur = [], [hits[0]]
    for h in hits[1:]:
        # ladder 3: on Expert and above thirds of a beat are no run of 16ths (each thumb has two of them, .30 s, as with the 8ths of a fast song)
        if g.neighbours(cur[-1]['p'], h['p'], step) and not (m.get('ladder', 1) > 2 and diff in ('expert',) + TOP and g.in_three(h['p'])):
            cur.append(h)
        else:
            runs.append(cur)
            cur = [h]
    runs.append(cur)
    runs = [r for r in runs if len(r) > 1]
    st['runs'], st['longestRun'] = sum(1 for r in runs if len(r) > 2), max([len(r) for r in runs] or [1])
    drops = {g.pulse(e['t']) // 16 for e in m['events'] if e['type'] == 'drop'}
    name = '8th' if step == 2 else '16th'
    if diff not in ('expert',) + TOP:
        pairs = {}
        for r in runs:
            if len(r) > 2:
                E('pairs', '%d hits in a row an %s apart (only pairs)' % (len(r), name), t=r[0]['t'])
            for a, b in zip(r, r[1:]):
                pairs.setdefault(a['p'] // 16, []).append(a)
                if diff == 'easy' and b['t'] - a['t'] < 0.25 - GAP_TOL:
                    E('pairs', 'two hits %.3f s apart (min 0.25)' % (b['t'] - a['t']), t=b['t'])
        for bar, l in sorted(pairs.items()):
            most = 1 if diff == 'easy' else 4 if g.in_three(16 * bar) else 3 if bar + 1 in drops else 2       # in three: the gallop, one a beat
            if len(l) > most:
                E('pairs', '%d pairs of %ss in one bar (max %d)' % (len(l), name, most), t=l[0]['t'])
        return
    if diff in TOP:
        check_streams(runs, hits, R_, g, m)
        return
    long_runs = 0
    for r in runs:
        n, t = len(r), r[0]['t']
        if n < 3:
            continue
        if n > 16:
            E('run-length', '%d hits in a run of 16ths (max 16)' % n, t=t)
        seq = [h['L'] or h['R'] for h in r]
        bad = next((h for a, h in zip(r, r[1:]) if (a['L'] and h['L']) or (a['R'] and h['R'])), None)
        if bad:
            E('run-hands', 'run of %d: the thumbs do not alternate' % n, t=bad['t'])
        for a, b in zip(seq, seq[2:]):
            if a['hand'] != b['hand']:
                continue
            (l0, r0), (l1, r1) = tail_slot(a), head_slot(b)
            dl, dr = abs(l1 - l0), abs(r1 - r0)
            at = dict(t=b['t0'], hand=b['hand'], notes=b['notes'])
            if n <= 4 and dl + dr > 1:
                E('run-shape', 'run of %d: a thumb moves %d lane + %d row (max one of them)' % (n, dl, dr), **at)
            elif 5 <= n <= 8 and (dl or dr > 1):
                E('run-shape', 'run of %d: a thumb moves %d lane + %d rows (in place or one row)' % (n, dl, dr), **at)
            elif n >= 9 and (dl or dr or l1 not in (0, 3)):
                E('run-shape', 'run of %d: only in place, on the outer lanes' % n, **at)
            if turn_angle(a['eff'], b['eff']) < 130:
                E('run-turn', 'run of %d: turn of %d degrees inside it' % (n, turn_angle(a['eff'], b['eff'])), **at)
        if n >= 9:
            long_runs += 1
            if not any(s['kind'] == 'drop' and s['t0'] - 0.1 <= t < s['t1'] for s in m['sections']):
                E('run-length', 'run of %d outside a drop' % n, t=t)
        if n >= 5:
            i = hits.index(r[-1])
            if i + 1 < len(hits) and hits[i + 1]['t'] - r[-1]['t'] < g.beat(r[-1]['t']) - GAP_TOL:
                E('run-rest', 'only %.3f s of rest after a run of %d (one beat)' % (hits[i + 1]['t'] - r[-1]['t'], n), t=hits[i + 1]['t'])
        for d in drops:
            if n >= 5 and 0 <= r[0]['p'] - d * 16 < 32:
                R_.W('drop', 'run of %d in the first two bars of a drop (keep it plain)' % n, t=t)
    if long_runs > 2:
        E('run-length', '%d runs of 9 or more (max 2 per song)' % long_runs)


def check_streams(runs, hits, R_, g, m):
    """Runs of 16ths on expertplus (§3.11) and insane (§3.14): longer than on expert, and the thumbs may move, but less the longer they are."""
    E, long_runs, most = R_.E, 0, RULES[m['difficulty']].get('run', 32)
    for r in runs:
        n, t = len(r), r[0]['t']
        if n < 3:
            continue
        if n > most:
            E('run-length', '%d hits in a run of 16ths (max %d)' % (n, most), t=t)
        bad = next((h for a, h in zip(r, r[1:]) if (a['L'] and h['L']) or (a['R'] and h['R'])), None)
        if bad:
            E('run-hands', 'run of %d: the thumbs do not alternate' % n, t=bad['t'])
        seq = [h['L'] or h['R'] for h in r]
        for a, b in zip(seq, seq[2:]):
            if a['hand'] != b['hand']:
                continue
            (l0, r0), (l1, r1) = tail_slot(a), head_slot(b)
            dl, dr = abs(l1 - l0), abs(r1 - r0)
            at = dict(t=b['t0'], hand=b['hand'], notes=b['notes'])
            if n > most // 2 and (dl or dr > 1):
                E('run-shape', 'run of %d: a thumb moves %d lane + %d rows (in place or one row)' % (n, dl, dr), **at)
            elif n > 8 and dl + dr > 1:
                E('run-shape', 'run of %d: a thumb moves %d lane + %d rows (max one of them)' % (n, dl, dr), **at)
            if turn_angle(a['eff'], b['eff']) < 130:
                E('run-turn', 'run of %d: turn of %d degrees inside it' % (n, turn_angle(a['eff'], b['eff'])), **at)
        if n > most // 2:
            long_runs += 1
            if not any(s['kind'] in ('drop', 'build') and s['t0'] - 0.1 <= t < s['t1'] for s in m['sections']):
                E('run-length', 'run of %d outside a drop or a build' % n, t=t)
            i = hits.index(r[-1])
            if i + 1 < len(hits) and hits[i + 1]['t'] - r[-1]['t'] < 0.5 * g.beat(r[-1]['t']) - GAP_TOL:
                E('run-rest', 'only %.3f s of rest after a run of %d (half a beat)' % (hits[i + 1]['t'] - r[-1]['t'], n), t=hits[i + 1]['t'])
    if long_runs > 6:
        E('run-length', '%d runs of more than %d (max 6 per song)' % (long_runs, most // 2))


def same_or_mirror(a, b):
    """Is swing a the same figure as b (thumb, arrow, slot, kind), or its mirror image?"""
    if a['kind'] != b['kind']:
        return None
    if a['hand'] == b['hand']:
        return 'same' if a['dir'] == b['dir'] and head_slot(a) == head_slot(b) else None
    (l, r) = head_slot(b)
    return 'mirror' if a['dir'] == MIRROR_X[b['dir']] and head_slot(a) == (LANES - 1 - l, r) else None


def check_aims(m, ana, g, R, R_, st, by, swings, hits, streaks, moves, reset_list, doubles, avg, drop, acc):
    """The wishes of §3 (all warnings): rhythm that repeats, hands, positions, emphasis, drops."""
    W, score = R_.W, m.get('made') == 'score'
    diff, notes = m['difficulty'], m['notes']
    N, S, ts = len(notes), len(swings), [s['t0'] for s in swings]
    pct = lambda a, b: 100.0 * a / b if b else 0.0
    sections = m['sections']
    sec = lambda t: next((i for i, s in enumerate(sections) if s['t0'] - 0.05 <= t < s['t1'] - 0.05), -1)
    grid_ps = {h['p'] for h in hits}
    at_p = {}
    for s in swings:
        s['p'] = g.pulse(s['t0'])
        at_p.setdefault(s['p'], []).append(s)

    # §3.1 rhythm mask of 2 bars; §3.6 figures that come back (2 bars earlier, or 4: A A' A B)
    p0, p1 = hits[0]['p'], hits[-1]['p']
    now = {p for p in grid_ps if p - 32 >= p0 and sec(g.time(p)) == sec(g.time(p - 32)) != -1}
    then = {p + 32 for p in grid_ps if p + 32 <= p1 and sec(g.time(p)) == sec(g.time(p + 32)) != -1}
    st['maskPct'] = round(pct(len(now & then), len(now | then)), 0)
    if len(now) >= 8 and st['maskPct'] < 70 - PCT_TOL and not score:
        W('mask', '%.0f %% of the steps used are shared with 2 bars earlier in the section (aim 70)' % st['maskPct'])
    bars = {}
    for p in grid_ps:
        bars.setdefault(p // 16, set()).add(p % 16)
    known = [b for b in bars if len(bars[b]) >= 3 and any(b - k in bars for k in (1, 2, 4, 8))]
    st['riffPct'] = round(pct(sum(any(bars.get(b - k) == bars[b] for k in (1, 2, 4, 8)) for b in known), len(known)), 0)
    if score and len(known) >= 8 and st['riffPct'] < R['riff'] - PCT_TOL:
        W('riff', '%.0f %% of the bars have exactly the rhythm of the bar 1, 2, 4 or 8 before (aim %d)' % (st['riffPct'], R['riff']))
    later = [s for s in swings if s['p'] - 32 >= hits[0]['p']]
    for key, lags in (('echoPct', (32,)), ('echo4Pct', (32, 64))):          # of the swings that have one at the same step
        old = [(s, [o for lag in lags for o in at_p.get(s['p'] - lag, [])]) for s in later]
        old = [x for x in old if x[1]]
        st[key] = round(pct(sum(any(same_or_mirror(s, o) for o in l) for s, l in old), len(old)), 0)
    if st['echo4Pct'] < 50 - PCT_TOL and not score:                         # a score is judged by its rhythm (riff)
        W('echo', '%.0f %% of the swings repeat or mirror the one at the same step 2 or 4 bars earlier (aim 50)' % st['echo4Pct'])

    # density over the song
    if drop:
        cnt = lambda t0, w: bisect.bisect_left(ts, t0 + w - 1e-6) - bisect.bisect_left(ts, t0 - 1e-6)
        best8 = max(cnt(t, 8.0) for t in ts)
        in8 = max([cnt(t, 8.0) for t in ts if drop['t0'] - 4.0 <= t <= drop['t1'] - 4.0] or [0])
        if in8 < best8 - 1:
            W('last-drop', 'the densest 8 s (%.1f/s) are not in the last drop (%.1f/s, from %.1f s)' % (best8 / 8.0, in8 / 8.0, drop['t0']), t=window_max(ts, 8.0)[1])
        lines = [s['t0'] for p, s in zip([None] + sections, sections) if s['kind'] == 'drop' or p and s['energy'] >= p['energy'] + 0.15]
        t8 = g.time(hits[0]['p'] + 32)                                  # the opening is thin on purpose
        jump = (0, 0)
        for t in ts:
            a, b = cnt(t - 4.0, 4.0), cnt(t, 4.0)
            if t - 4.0 >= t8 and b > 1.5 * max(a, 3) + 1 and not any(t - 4.0 <= x <= t + 4.0 for x in lines):
                jump = max(jump, (b / max(a, 1), t))
        if jump[0]:
            W('density-jump', 'density x %.1f from one 4 s window to the next, inside a section (aim <= 1.5)' % jump[0], t=jump[1])
        hot = [t for t in ts if cnt(t, 4.0) / 4.0 > 1.35 * avg]
        for a, b in zip(hot, hot[1:] + [1e9]):
            if b - a > 4.0 and a + 8.0 < ts[-1] and cnt(a + 4.0, 4.0) / 4.0 > avg * 1.2:
                W('after-peak', '%.1f swings/s in the 4 s after a peak (aim below 1.2 x the average, %.1f)' % (cnt(a + 4.0, 4.0) / 4.0, 1.2 * avg), t=a + 4.0)
        dens = {}
        for s in sections:
            a, b = max(s['t0'], ts[0]), min(s['t1'], ts[-1])
            if b - a > 1.0:
                k = 'calm' if s['kind'] in ('intro', 'break', 'outro') else s['kind']
                d = dens.setdefault(k, [0, 0.0])
                d[0] += bisect.bisect_left(ts, b) - bisect.bisect_left(ts, a)
                d[1] += b - a
        rel = {k: v[0] / v[1] / avg for k, v in dens.items() if v[1] >= 4.0}
        st['sectionDensity'] = {k: round(v, 2) for k, v in rel.items()}
        for k, (lo, hi) in {'drop': (1.02, 1.45), 'calm': (0.25, 0.85), 'verse': (0.6, 1.1), 'build': (0.5, 1.1)}.items():
            if k in rel and not lo <= rel[k] <= hi:
                W('sections', '%s sections have %.2f x the average density (aim %.2f-%.2f)' % (
                    'intro, break and outro' if k == 'calm' else k, rel[k], lo, hi))

    # §3.3 hands
    st['alternatePct'] = round(pct(sum(a['hand'] != b['hand'] for a, b in zip(swings, swings[1:])), S - 1), 0)
    if R['alternate'] and not R['alternate'][0] - 1 <= st['alternatePct'] <= R['alternate'][1] + 1:
        W('alternate', '%.0f %% of the swings change thumb (aim %d-%d)' % (st['alternatePct'], R['alternate'][0], R['alternate'][1]))
    st['leftPct'] = round(pct(len(by['L']), S), 0)
    if not 45 - PCT_TOL <= pct(len(by['L']), S) <= 55 + PCT_TOL:
        W('balance', 'the left thumb has %.0f %% of the swings (aim 45-55)' % st['leftPct'])
    lt = [s['t0'] for s in by['L']]
    bad = None
    for t in ts:
        n = bisect.bisect_left(ts, t + 8.0) - bisect.bisect_left(ts, t)
        l = bisect.bisect_left(lt, t + 8.0) - bisect.bisect_left(lt, t)
        if n >= 10 and max(l, n - l) > R.get('balance', 0.65) * n + 0.5:
            bad = max(bad or (0, 0), (max(l, n - l) / n, t))
    if bad:
        W('balance', 'one thumb has %.0f %% of the swings of 8 s (max %.0f)' % (100 * bad[0], 100 * R.get('balance', 0.65)), t=bad[1])

    beats, own = {}, (0, 0, 'L')
    for h in hits:
        if h['p'] % 4 == 0 and not (h['L'] and h['R']):
            beats.setdefault(h['p'] // 16, []).append('L' if h['L'] else 'R')
    for x in 'LR':
        b0 = hits[0]['p'] // 16
        for b in range(b0, hits[-1]['p'] // 16 + 2):
            if OTHER[x] in beats.get(b, ()) or b > hits[-1]['p'] // 16:
                n = b - b0
                if n > R.get('beatOwner', 4) and sum(len(beats.get(q, ())) for q in range(b0, b)) >= 2 * n:
                    own = max(own, (n, g.time(16 * b0), x))
                b0 = b + 1
    if own[0]:
        W('beat-owner', 'one thumb plays every beat for %d bars (aim <= %d)' % (own[0], R.get('beatOwner', 4)), t=own[1], hand=own[2])
    loop, run = (0, 0), 0
    for b in range(hits[0]['p'] // 16 + 2, hits[-1]['p'] // 16, 2):         # two bars like the two before
        a = [s for s in swings if 16 * b <= s['p'] < 16 * b + 32]
        same = sum(any(same_or_mirror(s, o) for o in at_p.get(s['p'] - 32, [])) for s in a)
        n0 = sum(1 for s in swings if 16 * b - 32 <= s['p'] < 16 * b)
        run = run + 1 if len(a) >= 4 and same >= 0.7 * max(len(a), n0) else 0
        loop = max(loop, (run + 1, g.time(16 * (b - 2 * run))))
    if loop[0] > 4:
        W('loop', 'the same two bars %d times in a row, mirrored or not (aim <= 4)' % loop[0], t=loop[1])

    # §3.5 positions
    rows, outer = [0, 0, 0], 0
    for n in notes:
        rows[n['row']] += 1
        outer += n['lane'] in (0, 3)
    st['rowPct'], st['outerPct'] = [round(pct(x, N)) for x in rows], round(pct(outer, N), 0)
    top = sum(n['row'] == 2 and n['lane'] in (1, 2) for n in notes)
    st['innerTopPct'] = round(pct(top, N), 1)
    low, high = R.get('rows', ((12, 22), (18, 28)))
    aims = [('bottom row', pct(rows[0], N)) + low, ('middle row', pct(rows[1], N)) + R['midRow'],
            ('top row', pct(rows[2], N)) + high, ('outer lanes', pct(outer, N)) + R.get('outer', (48, 60))]
    for name, v, lo, hi in aims:
        if not lo - 1 <= v <= hi + 1:
            W('position', '%s: %.0f %% of the notes (aim %d-%d)' % (name, v, lo, hi))
    if st['innerTopPct'] > R['innerTop'] + PCT_TOL:
        W('inner-top', '%.1f %% of the notes on the inner top slots (max %d)' % (st['innerTopPct'], R['innerTop']))
    # the same cube again and again (§3.15): same arrow and same place as two cuts before, one thumb
    same = [(a['t0'], h) for h, sw in by.items() for a, b in zip(sw, sw[2:])
            if (a['dir'], head_slot(a)) == (b['dir'], head_slot(b)) and b['t0'] - a['t0'] < 1.6]
    st['sawPct'] = round(pct(len(same), max(1, S - 4)), 1)
    if st['sawPct'] > R.get('saw', 100):
        (E if st['sawPct'] > 1.5 * R['saw'] else W)('saw', '%.0f %% of the cuts are the same cube as two cuts before (at most %d; loved maps 5-20)' % (st['sawPct'], R['saw']), t=same[0][0], hand=same[0][1])
    corner, vert = [], (0, 0, 'L')
    for h, sw in by.items():
        run = 0
        for i, s in enumerate(sw):
            run = run + 1 if s['dir'] in ('U', 'D') else 0
            vert = max(vert, (run, s['t0'], h))
            if i and left_view(h, tail_slot(sw[i - 1])) == left_view(h, head_slot(s)) == (0, 0) \
                    and bisect.bisect_left(ts, s['t0'] + 2) - bisect.bisect_left(ts, s['t0'] - 2) > 12:
                corner.append(s)
    st['verticalRun'] = vert[0]
    if corner:
        W('corner', '%d times two notes in a row in the bottom corner above 3 swings/s' % len(corner), t=corner[0]['t0'], hand=corner[0]['hand'])
    if vert[0] > R.get('vertical', 10):
        W('vertical-run', '%d pure up/down strokes in a row (aim <= %d)' % (vert[0], R.get('vertical', 10)), t=vert[1], hand=vert[2])

    # §3.6 something new first comes alone and early
    first = {}
    for n, s in streaks:
        if n == 3:
            first.setdefault('one-thumb triple', s)
    for s in swings:
        if s['kind'] == 'chain' and len(s['notes']) == 3:
            first.setdefault('3-link chain', s)
    for i, h in doubles:
        if (h['L']['dir'], h['R']['dir']) in (('U', 'D'), ('D', 'U')) and not score:
            first.setdefault('U+D double', h['L'])
    if diff == 'expert':
        fast = [s for gap, s in reset_list if gap < 0.90]
        if fast:
            first['reset'] = min(fast, key=lambda s: s['t0'])
    ht = [h['t'] for h in hits]
    for name, s in first.items():
        i0 = bisect.bisect_left(ht, s['t0'] - SIMUL)
        start = i0 - 2 if name == 'one-thumb triple' and i0 >= 2 else i0
        before = hits[start]['t'] - hits[start - 1]['end'] if start > 0 else 9.0
        after = hits[i0 + 1]['t'] - hits[i0]['end'] if i0 + 1 < len(hits) else 9.0
        late = s['t0'] > 0.35 * m['musicEnd']
        if late or min(before, after) < 0.6 - GAP_TOL:
            W('new-figure', 'first %s %s' % (name, 'comes after 35 % of the song' if late else 'has only %.2f s free around it (aim 0.6)' % min(before, after)), t=s['t0'], hand=s['hand'])

    # §3.7 emphasis
    if R['twoSlot'] and not R['twoSlot'][0] - PCT_TOL <= st['twoSlotPct'] <= R['twoSlot'][1] + PCT_TOL:
        W('two-slot', '%.1f %% of the moves are two slots long (aim %d-%d)' % (st['twoSlotPct'], R['twoSlot'][0], R['twoSlot'][1]))
    if R['twoSlot'] and len(doubles) >= 6 and not score and not 13 <= st['doubleUpOutPct'] <= 32:
        W('double-shape', '%.0f %% of the doubles go up or out (aim 15-30)' % st['doubleUpOutPct'])
    ranks = sorted(acc(h['t']) for h in hits)
    rank = [50.0 * (bisect.bisect_left(ranks, v) + bisect.bisect_right(ranks, v)) / len(ranks) for v in [acc(h['t']) for i, h in doubles]]
    st['doubleRank'] = round(sum(rank) / len(rank)) if rank else 0
    if len(rank) >= 6 and st['doubleRank'] < 58:
        W('accents', 'the doubles do not sit on the strongest sounds (mean rank %d of 100, 50 = by chance; old charts 59-85)' % st['doubleRank'])
    for e in m['events']:
        if e['type'] != 'drop' or not ht[0] < e['t'] <= ht[-1] + 0.05:
            continue
        i = bisect.bisect_left(ht, e['t'] - 0.03)
        if i >= len(hits) or hits[i]['t'] > e['t'] + 0.03:
            continue                                                    # §5 checks that the hit exists
        if not (hits[i]['L'] and hits[i]['R']):
            W('drop', 'the first hit of the drop is not a double', t=hits[i]['t'])
        elif not score and any(GV[hits[i][x]['eff']][1] > -0.1 for x in 'LR'):
            W('drop', 'the double on the drop does not go down', t=hits[i]['t'])
        if i and hits[i]['t'] - hits[i - 1]['end'] < g.beat(hits[i - 1]['t']) - GAP_TOL:
            W('drop', '%.2f s of silence before the drop (aim one empty beat)' % (hits[i]['t'] - hits[i - 1]['end']), t=hits[i]['t'])


def check_repeats(ana, g, R_, st, swings, hits):
    """§8: a passage that comes back must not be the same chart again."""
    at_p, hp = {}, {h['p'] for h in hits}
    for s in swings:
        at_p.setdefault(s['p'], []).append(s)
    st['repeats'] = []
    for r in find_repeats(ana):
        a, b, lag = r['b0'] * 16, (r['b1'] + 1) * 16, r['lag'] * 16
        later = [s for s in swings if a <= s['p'] < b]
        earlier = [s for s in swings if a - lag <= s['p'] < b - lag]
        if len(later) < 8 or len(earlier) < 8:
            continue
        same = 100.0 * sum(any(same_or_mirror(s, o) == 'same' for o in at_p.get(s['p'] - lag, [])) for s in later) / len(later)
        mirror = 100.0 * sum(any(same_or_mirror(s, o) == 'mirror' for o in at_p.get(s['p'] - lag, [])) for s in later) / len(later)
        h2 = [p for p in hp if a <= p < b]
        mask = 100.0 * sum(p - lag in hp for p in h2) / len(h2)
        st['repeats'].append(dict(r, samePct=round(same), mirrorPct=round(mirror), maskPct=round(mask), swings=[len(earlier), len(later)]))
        what = 'bars %d-%d repeat bars %d-%d: ' % (r['b0'], r['b1'], r['b0'] - r['lag'], r['b1'] - r['lag'])
        t = g.time(a)
        if same > 50 and r['copied']:
            R_.E('repeat', what + '%.0f %% of the swings are identical (max 50, aim 35)' % same, t=t)
        elif same > 35:
            R_.W('repeat', what + '%.0f %% of the swings are identical (aim <= 35)' % same, t=t)
        if r['copied'] and mask < 75 - PCT_TOL:
            R_.W('repeat-mask', what + 'only %.0f %% of the hits on the same steps (aim 75)' % mask, t=t)
        if r['copied'] and len(later) < 0.97 * len(earlier) - 1:
            R_.W('repeat-easier', what + '%d swings, %d the first time (never easier)' % (len(later), len(earlier)), t=t)


# ---------------------------------------------------------------------------
# The charts of one song together (§5, §6)
# ---------------------------------------------------------------------------
def validate_set(maps, ana=None, results=None):
    """maps: {difficulty: map} of ONE song (2 to 4 of them); results: {difficulty: validate() result} if
    already computed. Checks the progression. Same return shape as validate()."""
    order = [d for d in DIFFS if d in maps]
    song = maps[order[0]]['song']
    ana = ana or load_analysis(song)
    g = Grid(ana)
    R_ = Report(g)
    results = results or {d: validate(maps[d], ana) for d in order}
    st = {d: results[d]['stats'] for d in order}
    if any('level' not in st[d] for d in order):
        R_.E('set', 'a chart of this song has format errors: progression not checked')
        return R_.result({})
    hit_ts = {}
    for d in order:
        by = group_swings(maps[d]['notes'])
        hit_ts[d] = [h['t'] for h in hits_of(sorted(by['L'] + by['R'], key=lambda s: (s['t0'], s['hand'])))]
    out = {'song': song, 'shared': {}, 'ratio': {}, 'peakRatio': {}, 'levels': {d: st[d]['level'] for d in order}}
    for lo, hi in zip(order, order[1:]):
        if DIFFS.index(hi) - DIFFS.index(lo) != 1:
            continue
        name = '%s -> %s' % (lo, hi)
        share = 100.0 * sum(near(hit_ts[hi], t, 0.005) for t in hit_ts[lo]) / len(hit_ts[lo])
        out['shared'][name] = round(share, 1)
        lost = [t for t in hit_ts[lo] if not near(hit_ts[hi], t, 0.005)]
        out.setdefault('missing', {})[name] = ' '.join('%d:%02d' % divmod(g.pulse(t), 16) for t in lost) or 'none'
        if share < 92 - PCT_TOL:
            R_.W('set-shared', '%s: only %.0f %% of the hits exist one level up (aim 92)' % (name, share), t=lost[0])
        for key, what, dest in (('sps', 'swings/s', 'ratio'), ('peak4', 'densest 4 s', 'peakRatio')):
            q = 100.0 * st[lo][key] / st[hi][key]
            out[dest][name] = round(q)
            if q >= 97:
                R_.E('set-step', '%s: %s %.2f vs %.2f, not a step up' % (name, what, st[lo][key], st[hi][key]))
            elif not 60 - 1 <= q <= 90 + 1:
                R_.W('set-step', '%s: %s %.2f vs %.2f = %.0f %% (aim 60-90)' % (name, what, st[lo][key], st[hi][key], q))
        if st[hi]['level'] < st[lo]['level'] + 1:
            R_.E('set-level', '%s: level %d -> %d (loads %.2f, %.2f), must rise by 1 or more' % (
                name, st[lo]['level'], st[hi]['level'], st[lo]['load'], st[hi]['load']))
    # a step up in every part of the song, and most of all in the drops
    strength = pulse_strength(ana, g)
    ps = {d: {g.pulse(t) for t in hit_ts[d]} for d in order}
    inside = lambda d, a, b: sum(1 for p in ps[d] if a <= p < b)
    for lo, hi in zip(order, order[1:]):
        run, worst = 0, (0, 0)
        for b in range(min(ps[lo]) // 16, max(ps[lo]) // 16 + 1):
            a = 16 * b
            run = run + 1 if 0 < inside(hi, a, a + 16) <= inside(lo, a, a + 16) else 0
            free = sum(1 for p in range(a + 16 - 16 * run, min(a + 16, len(strength)), 2) if strength[p] >= 0.45 and p not in ps[hi])
            if run >= 4 and free >= run:
                worst = max(worst, (run, a + 16 - 16 * run))
        if worst[0]:
            R_.W('set-flat', '%s: no more hits than the level below for %d bars, with sounds left to play' % (hi, worst[0]), t=g.time(worst[1]))
    for lo, hi in (('hard', 'expert'), ('expert', 'expertplus'), ('expertplus', 'insane')):
        if lo not in ps or hi not in ps:
            continue
        sw = {d: sorted(s['t0'] for v in group_swings(maps[d]['notes']).values() for s in v) for d in (lo, hi)}
        for s in maps[lo]['sections']:
            a, b = g.pulse(s['t0']), g.pulse(s['t1'])
            if s['kind'] != 'drop' or not inside(lo, a, b):
                continue
            q = inside(hi, a, b) / inside(lo, a, b)
            n = {d: bisect.bisect_left(sw[d], s['t1'] - 0.03) - bisect.bisect_left(sw[d], s['t0'] - 0.03) for d in sw}
            if q < 1.15 and n[hi] < 1.25 * n[lo]:
                R_.W('set-drop', '%s has %.2f x the hits and %.2f x the swings of %s in this drop (aim 1.15 or 1.25)' % (hi, q, n[hi] / n[lo], lo), t=s['t0'])
    # drop downbeats, impacts and the final hit are in all charts
    for e in maps[order[0]]['events']:
        if e['type'] in ('drop', 'impact') and g.off(e['t']) < 0.03 and g.eighth(g.pulse(e['t'])):
            # a blow off the beat that stands an 8th from a cut beat: Easy has no room for both and keeps the beat
            p = g.pulse(e['t'])
            beat = e['type'] == 'impact' and p % 4 and any(near(hit_ts.get('easy', []), g.time(q), 0.03) for q in range(p - 2, p + 3) if q % 4 == 0)
            miss = [d for d in order if not near(hit_ts[d], e['t'], 0.03) and not (d == 'easy' and beat)]
            if miss and hit_ts[order[0]][0] < e['t'] < hit_ts[order[0]][-1]:
                R_.E('set-accents', 'no hit on the %s in: %s' % (e['type'], ', '.join(miss)), t=e['t'])
    ends = {d: hit_ts[d][-1] for d in order}
    if max(ends.values()) - min(ends.values()) > 0.03:
        R_.E('set-accents', 'the final hit differs: ' + ', '.join('%s %.2f' % kv for kv in ends.items()), t=max(ends.values()))
    return R_.result(out)


# ---------------------------------------------------------------------------
# PNG timeline (Pillow)
# ---------------------------------------------------------------------------
SECTION_COLORS = {'intro': (40, 40, 70), 'verse': (30, 60, 70), 'build': (70, 60, 25),
                  'drop': (80, 25, 60), 'break': (35, 35, 35), 'outro': (40, 40, 70)}


def render_png(m, ana, path, strip_s=30.0, px_per_s=60, res=None):
    """Timeline: envelope, 4 s density, notes with their arrows; red marks = errors."""
    from PIL import Image, ImageDraw
    res = res or validate(m, ana)
    st = res['stats']
    dur = m['duration']
    nstrip = int(math.ceil(dur / strip_s))
    W_, H_strip, top = int(strip_s * px_per_s) + 60, 340, 30
    img = Image.new('RGB', (W_, H_strip * nstrip + top), (6, 2, 14))
    dr = ImageDraw.Draw(img)
    dr.text((8, 8), '%s %s  level %s  swings %s  %.2f/s  peak %.2f  doubles %s  chains %s  errors %d  warnings %d' % (
        m['song'], m['difficulty'], st.get('level', '-'), st.get('swings', '-'), st.get('sps', 0), st.get('peak4', 0),
        st.get('doubles', '-'), st.get('chains', '-'), len(res['errors']), len(res['warnings'])), fill=(230, 230, 230))
    env = ana['envelope']
    rate = env['rate']
    by = group_swings(m['notes'])
    ts = sorted(s['t0'] for h in by.values() for s in h)
    for k in range(nstrip):
        t0 = k * strip_s
        y0 = top + k * H_strip
        X = lambda t: 50 + int((t - t0) * px_per_s)
        for s in m['sections']:
            a, b = max(s['t0'], t0), min(s['t1'], t0 + strip_s)
            if b > a:
                dr.rectangle([X(a), y0, X(b), y0 + H_strip - 12], fill=SECTION_COLORS.get(s['kind'], (30, 30, 30)))
                dr.text((X(a) + 3, y0 + 2), '%s %.2f' % (s['kind'], s['energy']), fill=(200, 200, 200))
        for i, t in enumerate(m['downbeats']):
            if t0 <= t < t0 + strip_s:
                dr.line([X(t), y0 + 14, X(t), y0 + H_strip - 12], fill=(70, 70, 90))
                dr.text((X(t) + 2, y0 + H_strip - 24), str(i), fill=(140, 140, 170))
        base = y0 + H_strip - 14
        for key, col, hgt in (('rms', (110, 110, 110), 60), ('low', (200, 60, 60), 40), ('high', (80, 140, 255), 40)):
            pts = [(X(i / rate), base - int(env[key][i] * hgt)) for i in range(int(t0 * rate), min(len(env[key]), int((t0 + strip_s) * rate)))]
            if len(pts) > 1:
                dr.line(pts, fill=col, width=1)
        pts = []
        for i in range(int(t0 * 4), int((t0 + strip_s) * 4)):
            t = i / 4.0
            c = bisect.bisect_left(ts, t + 2) - bisect.bisect_left(ts, t - 2)
            pts.append((X(t), base - 62 - int(c / 4.0 * 12)))
        if len(pts) > 1:
            dr.line(pts, fill=(255, 220, 40), width=1)
        for v in (2, 4, 6):
            yy = base - 62 - v * 12
            dr.line([50, yy, W_ - 10, yy], fill=(90, 80, 20))
            dr.text((8, yy - 6), '%d/s' % v, fill=(160, 150, 60))
        for h in 'LR':
            for s in by[h]:
                if not t0 <= s['t0'] < t0 + strip_s:
                    continue
                col = (255, 40, 190) if h == 'L' else (30, 200, 255)
                P = [(X(n['t']), y0 + 24 + (11 - (n['lane'] * 3 + n['row'])) * 14) for n in s['notes']]
                if len(P) > 1:
                    dr.line(P, fill=col, width=2)
                for i, (x, y) in enumerate(P):
                    r = 3 if s['kind'] == 'chain' and i else 5
                    dr.rectangle([x - r, y - r, x + r, y + r], outline=col, width=2)
                    if s['dir'] in GV:
                        u = GV[s['dir']]
                        dr.line([x - 4 * u[0], y + 4 * u[1], x + 4 * u[0], y - 4 * u[1]], fill=(255, 255, 255))
                        dr.rectangle([x + 4 * u[0] - 1, y - 4 * u[1] - 1, x + 4 * u[0] + 1, y - 4 * u[1] + 1], fill=(255, 255, 255))
                    else:
                        dr.ellipse([x - 2, y - 2, x + 2, y + 2], fill=(255, 255, 255))
        for i in res['issues']:
            if i['sev'] == 'error' and 't' in i and t0 <= i['t'] < t0 + strip_s:
                dr.line([X(i['t']), y0 + 16, X(i['t']), y0 + 200], fill=(255, 60, 60))
                dr.text((X(i['t']) + 2, y0 + 190), i['rule'], fill=(255, 90, 90))
        dr.text((8, y0 + 24), 'R', fill=(30, 200, 255))
        dr.text((8, y0 + 24 + 6 * 14), 'L', fill=(255, 40, 190))
        dr.text((8, y0 + H_strip - 30), '%ds' % t0, fill=(160, 160, 160))
    img.save(path)


# ---------------------------------------------------------------------------
# Output
# ---------------------------------------------------------------------------
def report(path, res, limit=40):
    s = res['stats']
    print('== %s' % os.path.relpath(path, ROOT))
    if 'level' in s:
        print('   level %d (load %.2f)  %d notes, %d swings, %.2f/s (target %.2f), densest 4 s %.2f, one thumb %.2f, %.1f s near the limit' % (
            s['level'], s['load'], s['notes'], s['swings'], s['sps'], s['target'], s['peak4'], s['peakThumb'], s['fatigue']))
        print('   thumb gaps: min %.3f median %.3f, distance slack %+.3f  turns 180/135/90/45/0: %s %%  one-thumb streak %d, runs %d (longest %d)' % (
            s['minGap'], s['medianGap'], s['travelSlack'], '/'.join('%.0f' % s['angles'][k] for k in ('180', '135', '90', '45', '0')), s['streak'], s['runs'], s['longestRun']))
        print('   doubles %d (%.1f %%), chains %d, stacks %d  diagonals %.0f %%, L/R %.0f %%, dots %.1f %%  rows %s, outer %.0f %%  clear view min %.2f s' % (
            s['doubles'], s['doubleNotePct'], s['chains'], s['stacks'], s['diagonalPct'], s['lrPct'], s['dotPct'],
            '/'.join(map(str, s['rowPct'])), s['outerPct'], s['clearView']))
        print('   on a sound %.1f %%  same rhythm 2 bars before %.0f %%, same figure %.0f %% (2 or 4 bars: %.0f)  rests %d, longest without %.1f bars  %.2f-%.2f s' % (
            s['onOnsetPct'], s['maskPct'], s['echoPct'], s['echo4Pct'], s['breathers'], s['noRestBars'], s['firstNote'], s['lastNote']))
        for r in s['repeats']:
            print('   bars %d-%d repeat %d-%d%s: identical %d %%, mirrored %d %%, same steps %d %%, swings %d -> %d' % (
                r['b0'], r['b1'], r['b0'] - r['lag'], r['b1'] - r['lag'], '' if r['copied'] else ' (similar)', r['samePct'], r['mirrorPct'], r['maskPct'], r['swings'][0], r['swings'][1]))
    print_issues(res, limit)


def print_issues(res, limit=40):
    for e in res['errors'][:limit]:
        print('   ERROR ' + e)
    if len(res['errors']) > limit:
        print('   ... %d more errors: %s' % (len(res['errors']) - limit, rule_counts(res, 'error')))
    for w in res['warnings']:
        print('   warn  ' + w)
    print('   -> %s (%d errors, %d warnings)' % ('OK' if not res['errors'] else 'FAIL', len(res['errors']), len(res['warnings'])))


def rule_counts(res, sev):
    c = {}
    for i in res['issues']:
        if i['sev'] == sev:
            c[i['rule']] = c.get(i['rule'], 0) + 1
    return ' '.join('%s%s' % (k, 'x%d' % v if v > 1 else '') for k, v in sorted(c.items(), key=lambda kv: -kv[1]))


COLS = [  # (title, width, text of a stats dict)
    ('lv', 2, lambda s: s['level']), ('notes', 5, lambda s: s['notes']), ('sw/s', 5, lambda s: '%.2f' % s['sps']),
    ('4s', 5, lambda s: '%.2f' % s['peak4']), ('1th', 4, lambda s: '%.2f' % s['peakThumb']),
    ('gap', 5, lambda s: '%.3f' % s['minGap']), ('med', 5, lambda s: '%.3f' % s['medianGap']),
    ('slack', 6, lambda s: '%+.3f' % s['travelSlack']),
    ('dia%', 4, lambda s: '%.0f' % s['diagonalPct']), ('LR%', 3, lambda s: '%.0f' % s['lrPct']), ('dot%', 4, lambda s: '%.1f' % s['dotPct']),
    ('dbl%', 4, lambda s: '%.1f' % s['doubleNotePct']), ('ch', 3, lambda s: s['chains']), ('st', 2, lambda s: s['stacks']),
    ('rev%', 4, lambda s: '%.0f' % s['angles']['180']), ('135', 3, lambda s: '%.0f' % s['angles']['135']), ('90', 3, lambda s: '%.0f' % s['angles']['90']),
    ('45-', 3, lambda s: '%.0f' % (s['angles']['45'] + s['angles']['0'])), ('alt%', 4, lambda s: '%.0f' % s['alternatePct']),
    ('strk', 4, lambda s: s['streak']), ('run', 3, lambda s: s['longestRun']), ('2sl%', 4, lambda s: '%.0f' % s['twoSlotPct']),
    ('acc', 3, lambda s: s['doubleRank']), ('rest', 4, lambda s: s['breathers']), ('bars-', 5, lambda s: '%.1f' % s['noRestBars']), ('hot', 4, lambda s: '%.1f' % s['fatigue']),
    ('mask', 4, lambda s: '%.0f' % s['maskPct']), ('echo', 4, lambda s: '%.0f' % s['echo4Pct']),
    ('same2', 5, lambda s: '%.0f' % max([r['samePct'] for r in s['repeats'] if r['copied']] or [0])),
    ('view', 4, lambda s: '%.2f' % s['clearView']),
]


def print_stats(rows):
    print('%-11s %-6s ' % ('song', 'diff') + ' '.join(t.rjust(w) for t, w, _ in COLS) + '    E   W')
    prev = None
    for song, diff, res in rows:
        s = res['stats']
        if prev and prev != song:
            print()
        prev = song
        cells = ' '.join(str(f(s)).rjust(w) for _, w, f in COLS) if 'level' in s else 'format errors'
        print('%-11s %-6s %s %4d %3d' % (song, diff, cells, len(res['errors']), len(res['warnings'])))
    print('\nlv level; 4s / 1th densest 4 s, both thumbs / one thumb; gap, med shortest and median rest of a thumb; slack time left by the\n'
          'distance rule; ch, st chains and stacks; rev%..45- turn from the previous stroke (180, 135, 90, 45 or less); alt% thumb changes;\n'
          'strk swings in a row of one thumb; run longest run on the grid; 2sl% two-slot moves; acc loudness rank of the doubles; rest breathers, bars- longest stretch without;\n'
          'hot seconds near the 4 s limit; mask, echo rhythm / figure of 2-4 bars before; same2 identical swings in a copied passage; view s of clear arrow')


def catalog_check(files_done):
    """songs.json must tell the truth about noteCount and level (only charts named in it)."""
    out = []
    try:
        with open(os.path.join(ROOT, 'songs.json'), encoding='utf-8') as f:
            cat = json.load(f)
    except (OSError, ValueError) as e:
        return ['songs.json: %s' % e]
    for s in cat['songs']:
        for d in s.get('difficulties', []):
            res = files_done.get(os.path.join(ROOT, d['map']))
            if res and 'level' in res['stats']:
                for key, want in (('noteCount', res['stats']['notes']), ('level', res['stats']['level'])):
                    if d.get(key) != want:
                        out.append('songs.json %s %s: %s is %s, the chart has %s' % (s['id'], d['id'], key, d.get(key), want))
    return out


def main(argv):
    png_dir, mode, files, i = None, 'full', [], 0
    while i < len(argv):
        a = argv[i]
        if a == '--png':
            png_dir, i = argv[i + 1], i + 1
        elif a in ('--json', '--stats', '--brief'):
            mode = a[2:]
        elif a in ('-h', '--help'):
            print(__doc__)
            return 0
        elif a.startswith('-'):
            print('unknown option %s\n%s' % (a, __doc__))
            return 2
        else:
            files.append(a)
        i += 1
    if not files:
        mdir = os.path.join(ROOT, 'maps')
        files = [os.path.join(mdir, f) for f in os.listdir(mdir) if f.endswith('.json')] if os.path.isdir(mdir) else []
    if not files:
        print('no charts in maps/')
        return 1
    leadtimes = read_config_leadtimes()
    songs, out, done = {}, {}, {}
    for f in files:
        with open(f, encoding='utf-8') as fh:
            m = json.load(fh)
        songs.setdefault(m.get('song', '?'), []).append((m.get('difficulty'), f, m))
    order = ['synthwave', 'moombahton', 'nudisco', 'phonk1', 'phonk2', 'dubstep', 'chiptune', 'afrohouse', 'happyhardcore', 'cybermetal', 'jerseyclub', 'drumandbass', 'bigbeat', 'hardstyle', 'electrohouse', 'psytrance', 'lostcartridge', 'ambercoast', 'papercomet']
    rank = lambda s: (order.index(s) if s in order else 99, s)
    rows, bad, sets_bad = [], 0, 0
    for song in sorted(songs, key=rank):
        ana = load_analysis(song)
        group = {}
        for diff, f, m in sorted(songs[song], key=lambda x: DIFFS.index(x[0]) if x[0] in DIFFS else 9):
            res = validate(m, ana, leadtimes)
            out[os.path.basename(f)] = res
            done[os.path.abspath(f)] = res
            rows.append((song, diff, res))
            bad += bool(res['errors'])
            if mode == 'full':
                report(f, res)
            elif mode == 'brief':
                print('%-11s %-6s %-4s %2d E: %-60s | %2d W: %s' % (song, diff, 'FAIL' if res['errors'] else 'ok', len(res['errors']),
                                                                   rule_counts(res, 'error'), len(res['warnings']), rule_counts(res, 'warning')))
            if png_dir:
                os.makedirs(png_dir, exist_ok=True)
                render_png(m, ana, os.path.join(png_dir, os.path.basename(f).replace('.json', '.png')), res=res)
            if diff in RULES:
                group[diff] = (m, res)
        if len(group) > 1:
            sr = validate_set({d: v[0] for d, v in group.items()}, ana, {d: v[1] for d, v in group.items()})
            out[song] = sr
            sets_bad += bool(sr['errors'])
            if mode != 'json' and (mode != 'stats' or sr['errors'] or sr['warnings']):
                if mode == 'full':
                    print('== %s, all levels: %s' % (song, json.dumps({k: v for k, v in sr['stats'].items() if k != 'song'})))
                for e in sr['errors']:
                    if mode != 'stats':
                        print('   ERROR %s: %s' % (song, e))
                for w in sr['warnings']:
                    if mode != 'stats':
                        print('   warn  %s: %s' % (song, w))
    if mode == 'json':
        print(json.dumps(out, indent=1))
        return 1 if bad or sets_bad else 0
    if mode == 'stats':
        print_stats(rows)
        for song in sorted(songs, key=rank):
            for sev in ('errors', 'warnings'):
                for e in out.get(song, {}).get(sev, []):
                    print('%s %s: %s' % ('ERROR' if sev == 'errors' else 'warn ', song, e))
    for line in catalog_check(done):
        print('   warn  ' + line)
    print('%d chart(s), %d with errors; %d song set(s) with errors' % (len(files), bad, sets_bad))
    return 1 if bad or sets_bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
