#!/usr/bin/env python3
"""Party Tunnel - beatmap validator.

Checks every map in maps/ (or the files given on the command line) against
the SPEC "Map file" format and against the playability rules the generator
is designed around (flow/parity, per-hand gaps, readability, chains, density,
musical alignment). Prints a report per map and exits with status 1 if any
map has errors. Optionally renders a PNG timeline per map (notes over the
energy envelope) with Pillow.

Usage:
  python3 tools/validate_maps.py                     # all maps in maps/
  python3 tools/validate_maps.py maps/track1.hard.json
  python3 tools/validate_maps.py --png /some/dir     # also write timelines
  python3 tools/validate_maps.py --json              # machine-readable stats
"""
import bisect
import json
import math
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ---------------------------------------------------------------------------
# Shared rules (the generator imports these, so both always agree)
# ---------------------------------------------------------------------------
LANES, ROWS = 4, 3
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
DIAGONALS = {'UL', 'UR', 'DL', 'DR'}

RULES = {
    'easy': {
        'ownLanes': {'L': (0, 1), 'R': (2, 3)},
        'extLanes': {'L': (0, 1), 'R': (2, 3)},   # no cross-over on Facile
        'minHandGap': 0.45,      # s between swings of one hand
        'slotGap': 0.60,         # s between two notes in the same slot
        'resetGap': 1.20,        # same-direction swing allowed only after this rest
        'jumpTime': 0.35,        # no 2-lane / 2-row jump of one hand faster than this
        'chainCount': (2, 2),
        'maxPeakNps': 2.4,       # 4 s window (target <= ~2.2)
        'maxDiagonalPct': 15.0,
        'noteRange': (170, 260),
        'chainRange': (5, 8),
        'maxDoubles': 12,
        'doublePctRange': (0.0, 12.0),
        'npsRange': (0.9, 1.9),
        'gridRes': 2,            # pulses (16ths): notes on 8ths
    },
    'hard': {
        'ownLanes': {'L': (0, 1), 'R': (2, 3)},
        'extLanes': {'L': (0, 1, 2), 'R': (1, 2, 3)},  # occasional cross-over
        'minHandGap': 0.22,
        'slotGap': 0.45,
        'resetGap': 0.90,
        'jumpTime': 0.35,
        'chainCount': (3, 4),
        'maxPeakNps': 5.5,
        'maxDiagonalPct': 100.0,
        'noteRange': (450, 700),
        'chainRange': (20, 35),
        'maxDoubles': 999,
        'doublePctRange': (10.0, 15.0),
        'npsRange': (2.6, 3.6),
        'gridRes': 1,            # notes on 16ths
    },
}
CHAIN_DT = (0.03, 0.07)
ONSET_TOL = 0.030          # a note "is on an onset" when one is within 30 ms
FIRST_NOTE_MIN = 2.0
SILENCE_RMS = 0.08         # envelope level (0..1) below which we call it silence
SIMUL = 0.004              # notes closer than this are simultaneous


def read_config_leadtimes():
    """leadTime per difficulty, parsed from js/config.js (single source)."""
    src = open(os.path.join(ROOT, 'js', 'config.js'), encoding='utf-8').read()
    out = {}
    for diff in ('easy', 'hard'):
        m = re.search(diff + r'\s*:\s*\{[^}]*?leadTime\s*:\s*([0-9.]+)', src, re.S)
        if not m:
            raise SystemExit('cannot read %s.leadTime from js/config.js' % diff)
        out[diff] = float(m.group(1))
    return out


def dot(a, b):
    va, vb = GV[a], GV[b]
    return va[0] * vb[0] + va[1] * vb[1]


# ---------------------------------------------------------------------------
# Analysis helpers
# ---------------------------------------------------------------------------
_ANA = {}


def load_analysis(track):
    if track not in _ANA:
        with open(os.path.join(ROOT, 'analysis', track + '.json'), encoding='utf-8') as f:
            _ANA[track] = json.load(f)
    return _ANA[track]


def onset_times(ana):
    """Sorted times of 'real' detected onsets: any full/mid/high onset, and
    low-band onsets only when strong (weak low ones are bass wobble)."""
    ts = []
    for band, smin in (('full', 0.0), ('mid', 0.0), ('high', 0.0), ('low', 0.4)):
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


# ---------------------------------------------------------------------------
# Swing grouping
# ---------------------------------------------------------------------------
def group_swings(notes):
    """Group notes into swings per hand: one chain = one swing, notes of one
    hand at the same time (stack) = one swing. Returns {hand: [swing]} where a
    swing = {'notes': [...], 't0', 't1', 'dir', 'kind'} sorted by time."""
    by_hand = {'L': [], 'R': []}
    chains = {}
    for n in notes:
        if n.get('chain'):
            chains.setdefault(n['chain']['id'], []).append(n)
    used = set()
    for n in notes:
        if n['id'] in used:
            continue
        h = n['hand']
        if n.get('chain'):
            els = sorted(chains[n['chain']['id']], key=lambda e: e['chain']['index'])
            for e in els:
                used.add(e['id'])
            by_hand[h].append({'notes': els, 't0': els[0]['t'], 't1': els[-1]['t'],
                               'dir': els[0]['dir'], 'kind': 'chain'})
            continue
        group = [m for m in notes if m['hand'] == h and not m.get('chain')
                 and m['id'] not in used and abs(m['t'] - n['t']) < SIMUL]
        for m in group:
            used.add(m['id'])
        by_hand[h].append({'notes': group, 't0': n['t'], 't1': n['t'], 'dir': n['dir'],
                           'kind': 'stack' if len(group) > 1 else 'single'})
    for h in by_hand:
        by_hand[h].sort(key=lambda s: s['t0'])
    return by_hand


def head_slot(sw):
    n = sw['notes'][0]
    return (n['lane'], n['row'])


def tail_slot(sw):
    n = sw['notes'][-1]
    return (n['lane'], n['row'])


def stack_order(sw):
    """Order the notes of a stack along its direction (first touched first)."""
    d = sw['dir']
    if d not in GV:
        return sw['notes']
    v = GV[d]
    return sorted(sw['notes'], key=lambda n: n['lane'] * v[0] + n['row'] * v[1])


# ---------------------------------------------------------------------------
# Validation
# ---------------------------------------------------------------------------
def validate(m, ana=None, leadtimes=None):
    errors, warnings = [], []
    E = errors.append
    W = warnings.append
    stats = {}

    # ---- schema ----------------------------------------------------------
    need = {'version': int, 'song': str, 'difficulty': str, 'bpm': (int, float),
            'leadTime': (int, float), 'duration': (int, float), 'musicEnd': (int, float),
            'beats': list, 'downbeats': list, 'sections': list, 'events': list, 'notes': list}
    for k, typ in need.items():
        if k not in m:
            E('schema: missing key %r' % k)
        elif not isinstance(m[k], typ) or isinstance(m[k], bool):
            E('schema: %r has wrong type %s' % (k, type(m[k]).__name__))
    if errors:
        return {'errors': errors, 'warnings': warnings, 'stats': stats}
    if m['version'] != 1:
        E('schema: version must be 1')
    diff = m['difficulty']
    if diff not in RULES:
        E('schema: unknown difficulty %r' % diff)
        return {'errors': errors, 'warnings': warnings, 'stats': stats}
    R = RULES[diff]
    if leadtimes is None:
        leadtimes = read_config_leadtimes()
    if abs(m['leadTime'] - leadtimes[diff]) > 1e-9:
        E('schema: leadTime %.3f != config %.3f' % (m['leadTime'], leadtimes[diff]))
    if ana is None:
        ana = load_analysis(m['song'])
    for key in ('beats', 'downbeats'):
        arr = m[key]
        if not arr or any(not isinstance(x, (int, float)) for x in arr):
            E('schema: %s must be a non-empty number array' % key)
        elif any(b <= a for a, b in zip(arr, arr[1:])):
            E('schema: %s not strictly increasing' % key)
    if not set(round(x, 4) for x in m['downbeats']) <= set(round(x, 4) for x in m['beats']):
        E('schema: downbeats are not a subset of beats')
    for i, s in enumerate(m['sections']):
        if not all(k in s for k in ('t0', 't1', 'energy', 'kind')):
            E('schema: section %d missing keys' % i)
        elif s['kind'] not in SECTION_KINDS:
            E('schema: section %d kind %r' % (i, s['kind']))
        elif not (s['t1'] > s['t0'] and 0 <= s['energy'] <= 1):
            E('schema: section %d bad t0/t1/energy' % i)
    for i, ev in enumerate(m['events']):
        if not (isinstance(ev, dict) and isinstance(ev.get('t'), (int, float)) and isinstance(ev.get('type'), str)):
            E('schema: event %d malformed' % i)
    if not (0 < m['musicEnd'] <= m['duration']):
        E('schema: musicEnd outside (0, duration]')

    notes = m['notes']
    if not notes:
        E('notes: empty')
        return {'errors': errors, 'warnings': warnings, 'stats': stats}
    note_keys = {'id', 't', 'lane', 'row', 'hand', 'dir', 'chain'}
    for i, n in enumerate(notes):
        if set(n.keys()) != note_keys:
            E('note %d: keys %s' % (i, sorted(n.keys())))
            continue
        if n['id'] != i:
            E('note %d: id %r != index' % (i, n['id']))
        if not isinstance(n['t'], (int, float)):
            E('note %d: t not a number' % i)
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
        if i and n['t'] < notes[i - 1]['t']:
            E('note %d: not sorted by t' % i)
    if errors:
        return {'errors': errors, 'warnings': warnings, 'stats': stats}

    N = len(notes)
    ts = [n['t'] for n in notes]
    music_start = ana.get('musicStart', 0.0)
    if ts[0] < FIRST_NOTE_MIN:
        E('timing: first note at %.3f < %.1f s' % (ts[0], FIRST_NOTE_MIN))
    for n in notes:
        if not (music_start <= n['t'] <= m['musicEnd']):
            E('timing: note %d at %.3f outside music %.2f..%.2f' % (n['id'], n['t'], music_start, m['musicEnd']))
    silent = [n['id'] for n in notes if env_at(ana, 'rms', n['t']) < SILENCE_RMS]
    if silent:
        E('timing: %d notes in silence (ids %s)' % (len(silent), silent[:8]))

    # ---- hands / lanes -----------------------------------------------------
    cross = 0
    for n in notes:
        if n['lane'] not in R['extLanes'][n['hand']]:
            E('lanes: note %d hand %s in lane %d' % (n['id'], n['hand'], n['lane']))
        elif n['lane'] not in R['ownLanes'][n['hand']]:
            cross += 1
    stats['crossLaneNotes'] = cross
    # a thumb reaching into the other half must not meet the other thumb there
    for n in notes:
        if n['lane'] in R['ownLanes'][n['hand']]:
            continue
        for o in notes:
            if o['hand'] != n['hand'] and abs(o['t'] - n['t']) < 0.25:
                if (n['hand'] == 'L' and o['lane'] <= n['lane']) or (n['hand'] == 'R' and o['lane'] >= n['lane']):
                    E('crossing: note %d (%s lane %d) meets note %d (%s lane %d) within 0.25 s'
                      % (n['id'], n['hand'], n['lane'], o['id'], o['hand'], o['lane']))
    if cross > 0.05 * N:
        E('lanes: %d cross-over notes (> 5%%)' % cross)

    # ---- simultaneous groups: crossings, doubles ---------------------------
    groups, cur = [], [notes[0]]
    for n in notes[1:]:
        if n['t'] - cur[0]['t'] < SIMUL:
            cur.append(n)
        else:
            groups.append(cur)
            cur = [n]
    groups.append(cur)
    doubles = 0
    double_notes = 0
    for g in groups:
        Ls = [n for n in g if n['hand'] == 'L']
        Rs = [n for n in g if n['hand'] == 'R']
        if Ls and Rs:
            doubles += 1
            double_notes += len(g)
            if max(n['lane'] for n in Ls) >= min(n['lane'] for n in Rs):
                E('crossing: t=%.3f left note at/right of right note' % g[0]['t'])
            dl, dr = Ls[0]['dir'], Rs[0]['dir']
            if 'ANY' not in (dl, dr):
                if not (dr == dl or dr == MIRROR_X[dl]):
                    E('double: t=%.3f dirs %s/%s neither parallel nor mirrored' % (g[0]['t'], dl, dr))
                elif GV[dl][0] > 0.1 and GV[dr][0] < -0.1:
                    E('double: t=%.3f dirs %s/%s converge (thumbs collide)' % (g[0]['t'], dl, dr))
        slots = [(n['lane'], n['row']) for n in g]
        if len(set(slots)) != len(slots):
            E('overlap: t=%.3f two notes in one slot' % g[0]['t'])
    stats['doubles'] = doubles
    stats['doubleNotePct'] = round(100.0 * double_notes / N, 1)
    if doubles > R['maxDoubles']:
        E('doubles: %d > %d' % (doubles, R['maxDoubles']))
    lo, hi = R['doublePctRange']
    if not (lo <= stats['doubleNotePct'] <= hi):
        W('doubles: %.1f%% of notes in doubles (target %g-%g%%)' % (stats['doubleNotePct'], lo, hi))

    # ---- chains ---------------------------------------------------------------
    onsets = onset_times(ana)
    chains = {}
    for n in notes:
        if n['chain']:
            chains.setdefault(n['chain']['id'], []).append(n)
    cmin, cmax = R['chainCount']
    for cid, els in chains.items():
        els.sort(key=lambda e: e['chain']['index'])
        cnt = els[0]['chain']['count']
        if len(els) != cnt or [e['chain']['index'] for e in els] != list(range(cnt)):
            E('chain %d: indexes %s vs count %d' % (cid, [e['chain']['index'] for e in els], cnt))
            continue
        if not (cmin <= cnt <= cmax):
            E('chain %d: %d elements (allowed %d-%d)' % (cid, cnt, cmin, cmax))
        if len({e['hand'] for e in els}) != 1 or len({e['dir'] for e in els}) != 1:
            E('chain %d: mixed hand/dir' % cid)
            continue
        d = els[0]['dir']
        if d == 'ANY':
            E('chain %d: ANY direction' % cid)
            continue
        step = GSTEP[d]
        for a, b in zip(els, els[1:]):
            dt = b['t'] - a['t']
            if not (CHAIN_DT[0] - 1e-6 <= dt <= CHAIN_DT[1] + 1e-6):
                E('chain %d: element gap %.3f s' % (cid, dt))
            if (b['lane'] - a['lane'], b['row'] - a['row']) != step:
                E('chain %d: elements not adjacent along %s' % (cid, d))
        if not near(onsets, els[0]['t'], ONSET_TOL):
            E('chain %d: head at %.3f not on an onset' % (cid, els[0]['t']))
    stats['chains'] = len(chains)
    lo, hi = R['chainRange']
    if not (lo <= len(chains) <= hi):
        W('chains: %d (target %d-%d)' % (len(chains), lo, hi))

    # ---- per-hand swings: gaps, parity, jumps, stacks, repeats ---------------
    sw = group_swings(notes)
    parity_viol = resets = jumps = gap_viol = stacks = repeats = 0
    min_gap = {}
    for h, swings in sw.items():
        prev_eff = None
        mg = 99.0
        for i, s in enumerate(swings):
            if s['kind'] == 'stack':
                stacks += 1
                if len(s['notes']) != 2 or len({n['dir'] for n in s['notes']}) != 1 or s['dir'] == 'ANY':
                    E('stack t=%.3f hand %s: must be 2 notes, same real dir' % (s['t0'], h))
                else:
                    a, b = stack_order(s)
                    if (b['lane'] - a['lane'], b['row'] - a['row']) != GSTEP[s['dir']]:
                        E('stack t=%.3f hand %s: not adjacent along %s' % (s['t0'], h, s['dir']))
            if i == 0:
                prev_eff = s['dir'] if s['dir'] != 'ANY' else None
                continue
            p = swings[i - 1]
            gap = s['t0'] - p['t1']
            mg = min(mg, gap)
            if gap < R['minHandGap'] - 1e-6:
                gap_viol += 1
                E('gap: hand %s %.3f s between swings at %.3f and %.3f' % (h, gap, p['t0'], s['t0']))
            d = s['dir']
            if d == 'ANY':
                eff = MIRROR_X[MIRROR_Y[prev_eff]] if prev_eff else None
            else:
                eff = d
                if prev_eff and dot(prev_eff, d) > -0.1:
                    if gap >= R['resetGap']:
                        resets += 1
                    else:
                        parity_viol += 1
                        E('parity: hand %s %s -> %s at %.3f (gap %.2f s)' % (h, prev_eff, d, s['t0'], gap))
            prev_eff = eff
            if gap < R['jumpTime']:
                (l0, r0), (l1, r1) = tail_slot(p), head_slot(s)
                if abs(l1 - l0) >= 2 or abs(r1 - r0) >= 2:
                    jumps += 1
                    E('jump: hand %s (%d,%d)->(%d,%d) in %.2f s at %.3f' % (h, l0, r0, l1, r1, gap, s['t0']))
            if i >= 2 and head_slot(s) == head_slot(p) == head_slot(swings[i - 2]) \
                    and s['kind'] == p['kind'] == 'single':
                repeats += 1
                E('repeat: hand %s three swings in slot %s ending %.3f' % (h, head_slot(s), s['t0']))
        min_gap[h] = round(mg, 3)
    stats.update({'parityViolations': parity_viol, 'resets': resets, 'jumps': jumps,
                  'stacks': stacks, 'minHandGap': min_gap})

    # ---- slot occlusion -------------------------------------------------------
    by_slot = {}
    for n in notes:
        by_slot.setdefault((n['lane'], n['row']), []).append(n['t'])
    occl = 0
    min_slot = 99.0
    for slot, tl in by_slot.items():
        tl.sort()
        for a, b in zip(tl, tl[1:]):
            min_slot = min(min_slot, b - a)
            if b - a < R['slotGap'] - 1e-6:
                occl += 1
                E('occlusion: slot %s notes %.3f and %.3f (%.2f s)' % (slot, a, b, b - a))
    stats['minSlotGap'] = round(min_slot, 3)

    # ---- density ----------------------------------------------------------------
    span = max(1e-6, ts[-1] - ts[0])
    stats['notes'] = N
    stats['npsAvg'] = round(N / span, 2)
    peak, j = 0, 0
    for i in range(N):
        while ts[i] - ts[j] >= 4.0:
            j += 1
        peak = max(peak, i - j + 1)
    stats['npsPeak4s'] = round(peak / 4.0, 2)
    if stats['npsPeak4s'] > R['maxPeakNps'] + 1e-9:
        E('density: peak %.2f NPS > %.2f' % (stats['npsPeak4s'], R['maxPeakNps']))
    lo, hi = R['npsRange']
    if not (lo <= stats['npsAvg'] <= hi):
        W('density: average %.2f NPS (target %g-%g)' % (stats['npsAvg'], lo, hi))
    lo, hi = R['noteRange']
    if not (lo <= N <= hi):
        W('count: %d notes (target %d-%d)' % (N, lo, hi))

    # ---- directions ---------------------------------------------------------------
    hist = {d: 0 for d in DIR_KEYS}
    for n in notes:
        hist[n['dir']] += 1
    stats['dirs'] = hist
    diag = sum(hist[d] for d in DIAGONALS)
    stats['diagonalPct'] = round(100.0 * diag / N, 1)
    stats['dotPct'] = round(100.0 * hist['ANY'] / N, 1)
    if stats['diagonalPct'] > R['maxDiagonalPct'] + 1e-9:
        E('dirs: %.1f%% diagonals > %g%%' % (stats['diagonalPct'], R['maxDiagonalPct']))

    # ---- musical alignment ----------------------------------------------------------
    rhythmic = [n for n in notes if not n['chain'] or n['chain']['index'] == 0]
    # grid snapping: Difficile on 16ths (1/4 beat), Facile on 8ths (1/2 beat)
    pulses = ana['grid']['pulses']
    p0 = min(range(len(pulses)), key=lambda i: abs(pulses[i] - ana['downbeats'][0]))
    res = R['gridRes']
    off = 0
    steps = [0] * 16
    for n in rhythmic:
        i = bisect.bisect_left(pulses, n['t'])
        j = min((k for k in (i - 1, i) if 0 <= k < len(pulses)), key=lambda k: abs(pulses[k] - n['t']))
        if abs(pulses[j] - n['t']) > 0.002 or (j - p0) % res:
            off += 1
        else:
            steps[(j - p0) % 16] += 1
    if off:
        E('grid: %d notes off the %s grid' % (off, '1/4-beat' if res == 1 else '1/2-beat'))
    stats['stepHistogram'] = steps
    stats['offbeat16Pct'] = round(100.0 * sum(steps[1::2]) / max(1, len(rhythmic)), 1)
    on = sum(1 for n in rhythmic if near(onsets, n['t'], ONSET_TOL))
    stats['onOnsetPct'] = round(100.0 * on / len(rhythmic), 1)
    stats['onOnsetPctAll'] = round(100.0 * sum(1 for n in notes if near(onsets, n['t'], ONSET_TOL)) / N, 1)
    if stats['onOnsetPct'] < 90.0:
        E('music: only %.1f%% of notes within 30 ms of an onset' % stats['onOnsetPct'])
    stats['firstNote'] = round(ts[0], 3)
    stats['lastNote'] = round(ts[-1], 3)
    return {'errors': errors, 'warnings': warnings, 'stats': stats}


# ---------------------------------------------------------------------------
# PNG timeline (Pillow)
# ---------------------------------------------------------------------------
SECTION_COLORS = {'intro': (40, 40, 70), 'verse': (30, 60, 70), 'build': (70, 60, 25),
                  'drop': (80, 25, 60), 'break': (35, 35, 35), 'outro': (40, 40, 70)}


def render_png(m, ana, path, strip_s=60.0, px_per_s=30):
    from PIL import Image, ImageDraw
    dur = m['duration']
    nstrip = int(math.ceil(dur / strip_s))
    W_, H_strip, top = int(strip_s * px_per_s) + 60, 300, 30
    img = Image.new('RGB', (W_, H_strip * nstrip + top), (6, 2, 14))
    dr = ImageDraw.Draw(img)
    st = validate(m, ana)['stats']
    dr.text((8, 8), '%s %s  notes %d  nps %.2f/peak %.2f  doubles %d  chains %d  onsets %.1f%%' % (
        m['song'], m['difficulty'], st.get('notes', 0), st.get('npsAvg', 0), st.get('npsPeak4s', 0),
        st.get('doubles', 0), st.get('chains', 0), st.get('onOnsetPct', 0)), fill=(230, 230, 230))
    env = ana['envelope']
    rate = env['rate']
    ts = [n['t'] for n in m['notes']]
    for k in range(nstrip):
        t0 = k * strip_s
        y0 = top + k * H_strip
        X = lambda t: 50 + int((t - t0) * px_per_s)
        for s in m['sections']:
            a, b = max(s['t0'], t0), min(s['t1'], t0 + strip_s)
            if b > a:
                dr.rectangle([X(a), y0, X(b), y0 + H_strip - 12], fill=SECTION_COLORS.get(s['kind'], (30, 30, 30)))
                dr.text((X(a) + 3, y0 + 2), '%s %.2f' % (s['kind'], s['energy']), fill=(200, 200, 200))
        for t in m['downbeats']:
            if t0 <= t < t0 + strip_s:
                dr.line([X(t), y0 + 14, X(t), y0 + H_strip - 12], fill=(70, 70, 90))
        # envelopes (bottom band): rms grey, low red, high blue
        base = y0 + H_strip - 14
        for key, col, hgt in (('rms', (110, 110, 110), 70), ('low', (200, 60, 60), 50), ('high', (80, 140, 255), 50)):
            pts = []
            for i in range(int(t0 * rate), min(len(env[key]), int((t0 + strip_s) * rate))):
                pts.append((X(i / rate), base - int(env[key][i] * hgt)))
            if len(pts) > 1:
                dr.line(pts, fill=col, width=1)
        # nps curve (4 s window)
        pts = []
        for i in range(int(t0 * 4), int((t0 + strip_s) * 4)):
            t = i / 4.0
            c = bisect.bisect_left(ts, t + 2) - bisect.bisect_left(ts, t - 2)
            pts.append((X(t), base - 80 - int(c / 4.0 * 18)))
        if len(pts) > 1:
            dr.line(pts, fill=(255, 220, 40), width=1)
        for v in (2, 4):
            yy = base - 80 - v * 18
            dr.line([50, yy, W_ - 10, yy], fill=(90, 80, 20))
            dr.text((8, yy - 6), '%d/s' % v, fill=(160, 150, 60))
        # notes: slot index 0..11 (lane*3+row) from the top band downward
        for n in m['notes']:
            if not (t0 <= n['t'] < t0 + strip_s):
                continue
            yy = y0 + 20 + (11 - (n['lane'] * 3 + n['row'])) * 9
            x = X(n['t'])
            col = (255, 40, 190) if n['hand'] == 'L' else (30, 200, 255)
            r = 3 if (n['chain'] and n['chain']['index'] > 0) else 4
            dr.rectangle([x - r, yy - r, x + r, yy + r], fill=col)
            if n['dir'] == 'ANY':
                dr.rectangle([x - 1, yy - 1, x + 1, yy + 1], fill=(255, 255, 255))
        dr.text((8, y0 + 20), 'R', fill=(30, 200, 255))
        dr.text((8, y0 + 20 + 6 * 9), 'L', fill=(255, 40, 190))
        dr.text((8, y0 + H_strip - 30), '%ds' % t0, fill=(160, 160, 160))
    img.save(path)


def report(path, res):
    s = res['stats']
    print('== %s' % os.path.relpath(path, ROOT))
    if s:
        print('   notes %d  nps avg %.2f peak4s %.2f  doubles %d (%.1f%% notes)  chains %d  stacks %d' % (
            s.get('notes', 0), s.get('npsAvg', 0), s.get('npsPeak4s', 0), s.get('doubles', 0),
            s.get('doubleNotePct', 0), s.get('chains', 0), s.get('stacks', 0)))
        print('   on-onset %.1f%% (all %.1f%%)  diag %.1f%%  dots %.1f%%  resets %d  cross %d  minHandGap %s  minSlotGap %.2f' % (
            s.get('onOnsetPct', 0), s.get('onOnsetPctAll', 0), s.get('diagonalPct', 0), s.get('dotPct', 0),
            s.get('resets', 0), s.get('crossLaneNotes', 0), s.get('minHandGap'), s.get('minSlotGap', 0)))
        print('   dirs %s  first %.2f last %.2f' % (' '.join('%s:%d' % kv for kv in s.get('dirs', {}).items()),
                                                    s.get('firstNote', 0), s.get('lastNote', 0)))
    for w in res['warnings']:
        print('   warning: ' + w)
    for e in res['errors'][:40]:
        print('   ERROR: ' + e)
    if len(res['errors']) > 40:
        print('   ... %d more errors' % (len(res['errors']) - 40))
    print('   -> %s (%d errors, %d warnings)' % ('OK' if not res['errors'] else 'FAIL',
                                               len(res['errors']), len(res['warnings'])))


def main(argv):
    png_dir = None
    as_json = False
    files = []
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == '--png':
            png_dir = argv[i + 1]
            i += 2
            continue
        if a == '--json':
            as_json = True
        else:
            files.append(a)
        i += 1
    if not files:
        mdir = os.path.join(ROOT, 'maps')
        files = sorted(os.path.join(mdir, f) for f in os.listdir(mdir) if f.endswith('.json'))
    leadtimes = read_config_leadtimes()
    bad = 0
    out = {}
    for f in files:
        with open(f, encoding='utf-8') as fh:
            m = json.load(fh)
        ana = load_analysis(m.get('song', ''))
        res = validate(m, ana, leadtimes)
        out[os.path.basename(f)] = res
        if not as_json:
            report(f, res)
        bad += bool(res['errors'])
        if png_dir:
            os.makedirs(png_dir, exist_ok=True)
            render_png(m, ana, os.path.join(png_dir, os.path.basename(f).replace('.json', '.png')))
    if as_json:
        print(json.dumps(out, indent=1))
    else:
        print('%d map(s), %d with errors' % (len(files), bad))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
