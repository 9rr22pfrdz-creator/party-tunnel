#!/usr/bin/env python3
"""Party Tunnel - beatmap generator.

Regenerates maps/track{1,2}.{easy,hard}.json from the audio analysis written
by tools/analyze.py (analysis/track*.json), and fills the derived fields of
songs.json (bpm, duration, musicEnd, preview.start, noteCount).

Deterministic: every random choice comes from an RNG seeded per map, so the
same analysis always produces byte-identical maps.

Pipeline per map
  1. Rhythm    - per bar, pick grid pulses (16ths on Difficile, 8ths on
                 Facile) that carry a real onset, scored by the section's
                 groove template (so repeated bars get the same rhythm), the
                 bar's own onsets (fills) and the metric position. The density
                 quota follows the section kind and energy (intro/break sparse,
                 builds ramping, drops densest).
  2. Accents   - doubles on the big hits (drop downbeats, impacts, final hit),
                 chains on bursts/rolls/fills/stutters, stacks on climax snares.
  3. Hands     - alternate thumbs, respecting per-hand rest times.
  4. Doubles   - choose mirrored/parallel direction pairs that both hands can
                 reach with good flow (reachability on the parity graph).
  5. Placement - per hand, a Viterbi search over (direction, lane, row) for
                 every swing: forehand/backhand flow (consecutive swings of a
                 hand always reverse, i.e. dot < 0), thumb travel, swing
                 placed toward where it goes, bass low / hats high, no fast
                 2-lane/2-row jumps, no slot occlusion, phrase repetition.
  6. Dots      - some pure reversals become ANY (dot) notes in calm parts.
  7. Validate  - tools/validate_maps.py rules; the build fails on any error.

Usage: python3 tools/generate_maps.py [--png DIR] [--quiet]
"""
import bisect
import json
import math
import os
import random
import sys

import numpy as np

sys.dont_write_bytecode = True      # keep tools/ free of __pycache__ litter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import validate_maps as V  # noqa: E402  (shared rules + validator)

ROOT = V.ROOT
SEED = 940_2026
TRACKS = ('track1', 'track2', 'track3', 'track4')
DIFFS = ('easy', 'hard')
# BPM shown in the menu (the analysis grid of track3 runs at half time, so it reads 88).
DISPLAY_BPM = {'track1': 94, 'track2': 94, 'track3': 176, 'track4': 143}
INF = 1e9

# ---------------------------------------------------------------------------
# Tunables per difficulty
# ---------------------------------------------------------------------------
PARAMS = {
    'easy': dict(
        res=2,                    # pulse resolution (2 = 8th notes)
        onsetThr=0.30,            # min pulse accent to place a note
        handGapPref=0.60,         # preferred rest per hand (s)
        chainN=2, chainDt=0.06, chainTarget=6, chainMinSep=10.0,
        doublesTarget=10, doubleMinSep=5.0,
        stacksTarget=0,
        anyTarget=0.10,
        dirCost={'U': 0.0, 'D': 0.0, 'L': 0.0, 'R': 0.0, 'UL': 2.2, 'UR': 2.2, 'DL': 2.2, 'DR': 2.2},
        resetCost=6.0, noise=0.45, wPos=0.55, wBand=0.30, wTravel=0.30, wSame=0.55, echo=1.5,
    ),
    'hard': dict(
        res=1,
        onsetThr=0.25,
        handGapPref=0.30,
        chainN=3, chainDt=0.06, chainTarget=28, chainMinSep=0.6,
        doublesTarget=None,       # derived from note count (~12 % of notes)
        doubleMinSep=1.2,
        stacksTarget=10,
        anyTarget=0.035,
        dirCost={'U': 0.0, 'D': 0.0, 'L': 0.30, 'R': 0.30, 'UL': 0.12, 'UR': 0.12, 'DL': 0.12, 'DR': 0.12},
        resetCost=6.0, noise=0.55, wPos=0.50, wBand=0.30, wTravel=0.30, wSame=0.70, echo=1.6,
    ),
}

# Metric weights of the 16 steps of a 4/4 bar (downbeat, backbeats, 8ths, 16ths).
W_HARD = [1.00, 0.42, 0.68, 0.50, 0.92, 0.42, 0.68, 0.55, 0.80, 0.42, 0.70, 0.50, 0.92, 0.45, 0.68, 0.48]
W_EASY = [1.00, 0.00, 0.50, 0.00, 0.92, 0.00, 0.55, 0.00, 0.78, 0.00, 0.66, 0.00, 0.92, 0.00, 0.50, 0.00]


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


# ---------------------------------------------------------------------------
# Song model built from the analysis JSON
# ---------------------------------------------------------------------------
class Song:
    def __init__(self, track):
        self.track = track
        a = V.load_analysis(track)
        self.a = a
        self.P = np.array(a['grid']['pulses'])
        self.NP = len(self.P)
        self.p0 = int(np.argmin(np.abs(self.P - a['downbeats'][0])))
        self.duration = a['duration']
        self.musicStart = a['musicStart']
        self.musicEnd = a['musicEnd']
        self.sections = a['sections']
        self.events = a['events']
        self.bursts = a['bursts']
        self.onsets = V.onset_times(a)
        band = {}
        for b in ('low', 'mid', 'high', 'full'):
            arr = np.zeros(self.NP)
            for o in a['onsets'][b]:
                if o['p'] >= 0:
                    arr[o['p']] = max(arr[o['p']], o['s'])
            band[b] = arr
        self.band = band
        lowc = np.where(band['low'] >= 0.4, band['low'], 0.5 * band['low'])
        self.acc = np.maximum.reduce([band['full'], band['mid'], 0.8 * band['high'], lowc])
        # a pulse only counts when a detected onset (validator definition) is within 30 ms
        self.real = np.array([V.near(self.onsets, t, V.ONSET_TOL) for t in self.P])
        self.acc = np.where(self.real, self.acc, 0.0)
        wl = np.where(band['low'] >= 0.4, band['low'], 0.0)
        wm, wh = band['mid'], band['high']
        tot = wl + wm + wh
        self.rowPref = np.where(tot > 0.1, (wm * 1.0 + wh * 2.0) / np.maximum(tot, 1e-9), 1.0)
        self.rms = np.array([V.env_at(a, 'rms', t) for t in self.P])
        self.nbars = int(math.ceil((self.NP - self.p0) / 16.0))
        self.barStart = [self.p0 + 16 * b for b in range(self.nbars)]
        # section of every bar (by the bar's downbeat time)
        self.barSec = []
        for b in range(self.nbars):
            t = self.P[min(self.barStart[b], self.NP - 1)]
            si = 0
            for i, s in enumerate(self.sections):
                if s['t0'] - 0.05 <= t:
                    si = i
            self.barSec.append(si)
        self.fillBars = {self.bar_of_time(e['t']) for e in self.events if e['type'] == 'fill'}
        self.impacts = [e['t'] for e in self.events if e['type'] == 'impact']

    def bar_of_time(self, t):
        p = self.pulse_of_time(t)
        return (p - self.p0) // 16

    def pulse_of_time(self, t):
        return int(np.argmin(np.abs(self.P - t)))

    def step(self, p):
        return (p - self.p0) % 16

    def bar(self, p):
        return (p - self.p0) // 16

    def sec(self, p):
        b = self.bar(p)
        return self.sections[self.barSec[max(0, min(b, self.nbars - 1))]]

    def sec_bars(self, si):
        return [b for b in range(self.nbars) if self.barSec[b] == si]


# ---------------------------------------------------------------------------
# 1. Rhythm
# ---------------------------------------------------------------------------
def bar_quota(diff, kind, energy, i, n, song, bar):
    """Number of note events wanted in a bar."""
    last = (i == n - 1)
    nxt = song.sections[song.barSec[bar + 1]]['kind'] if bar + 1 < song.nbars else 'end'
    if diff == 'hard':
        if kind == 'intro':
            q = 3 if energy < 0.4 else 4
            if last:
                q += 1
        elif kind == 'outro':
            q = 6 if i == 0 else 0
        elif kind == 'break':
            q = 3 + (i % 2)
        elif kind == 'verse':
            q = 4.0 + 2.6 * clamp((energy - 0.65) / 0.25)
            if last and nxt == 'drop':
                q += 1
        elif kind == 'build':
            frac = i / max(1, n - 1)
            q = 4.0 + 3.6 * frac          # ramps, but stays below the drop it leads to
        else:  # drop
            q = 6.8 + 2.4 * clamp((energy - 0.82) / 0.18)
            if i % 4 == 3:
                q += 0.6  # phrase ends carry a little extra
        return int(round(q))
    # easy
    if kind == 'intro':
        q = 1 if not last else 2
    elif kind == 'outro':
        q = 3 if i == 0 else 0
    elif kind == 'break':
        q = 2
    elif kind == 'verse':
        q = 2 if energy < 0.75 else 3
    elif kind == 'build':
        frac = i / max(1, n - 1)
        q = 2 + 1.6 * frac
    else:
        q = 4
    return int(round(q))


def select_rhythm(song, diff, P):
    """Returns the sorted list of chosen pulse indices."""
    W = W_HARD if diff == 'hard' else W_EASY
    res = P['res']
    thr = P['onsetThr']
    chosen = set()
    sixteenth_pairs = {}

    def ok_spacing(p, bar, kind, allow16, allow8, max16):
        for q in (p - 3, p - 2, p - 1, p + 1, p + 2, p + 3):
            if q not in chosen:
                continue
            g = abs(q - p)
            if diff == 'easy':
                if g == 1 or g == 3:
                    return False
                if g == 2:
                    if not allow8 or song.acc[p] < 0.6 or song.acc[q] < 0.6:
                        return False
                    if sixteenth_pairs.get(bar, 0) >= 1:
                        return False
                    # never two 8th pairs back to back
                    if (q - 2 in chosen and q < p) or (q + 2 in chosen and q > p):
                        return False
            else:
                if g == 1:
                    if not allow16:
                        return False
                    if song.acc[p] < 0.45 or song.acc[q] < 0.40:
                        return False
                    if sixteenth_pairs.get(bar, 0) >= max16:
                        return False
                    # no three 16ths in a row (those spots become chains)
                    if (q < p and q - 1 in chosen) or (q > p and q + 1 in chosen):
                        return False
                    if (q < p and p + 1 in chosen) or (q > p and p - 1 in chosen):
                        return False
        return True

    # structural hits are reserved first so a neighbouring pickup never blocks them
    reserved = set()
    for si, s in enumerate(song.sections):
        bars = song.sec_bars(si)
        for j, b in enumerate(bars):
            p = song.barStart[b]
            if p >= song.NP or song.P[p] < V.FIRST_NOTE_MIN or song.P[p] > song.musicEnd - 0.25:
                continue
            if (j == 0 and song.acc[p] >= 0.4) or (s['kind'] == 'drop' and song.acc[p] >= 0.5):
                reserved.add(p)
    for t in song.impacts:
        p = song.pulse_of_time(t)
        if abs(song.P[p] - t) < 0.05 and song.acc[p] >= 0.35 and V.FIRST_NOTE_MIN <= song.P[p] <= song.musicEnd - 0.25 \
                and song.step(p) % res == 0:
            reserved.add(p)
    chosen |= reserved
    for si, s in enumerate(song.sections):
        bars = song.sec_bars(si)
        if not bars:
            continue
        L = 32 if len(bars) >= 4 else 16
        G = np.zeros(L)
        cnt = np.zeros(L)
        for j, b in enumerate(bars):
            for k in range(16):
                p = song.barStart[b] + k
                if p >= song.NP:
                    continue
                pos = (j * 16 + k) % L
                G[pos] += song.acc[p]
                cnt[pos] += 1
        G = G / np.maximum(cnt, 1)
        if G.max() > 0:
            G = G / G.max()
        for j, b in enumerate(bars):
            q = bar_quota(diff, s['kind'], s['energy'], j, len(bars), song, b)
            if q <= 0:
                continue
            fill = b in song.fillBars
            pre_drop = (b + 1 < song.nbars and song.sections[song.barSec[b + 1]]['kind'] == 'drop'
                        and song.barSec[b + 1] != si)
            lam = 0.25 if (fill or pre_drop) else 0.6
            allow16 = s['kind'] in ('drop', 'verse', 'build') or pre_drop
            max16 = {'drop': 2, 'verse': 1, 'build': 2}.get(s['kind'], 1) + (1 if pre_drop else 0)
            allow8 = s['kind'] in ('drop',) and s['energy'] >= 0.85
            cands = []
            for k in range(0, 16, res):
                p = song.barStart[b] + k
                if p >= song.NP:
                    continue
                t = song.P[p]
                if t < V.FIRST_NOTE_MIN or t > song.musicEnd - 0.25 or t < song.musicStart:
                    continue
                if song.acc[p] < thr or song.rms[p] < V.SILENCE_RMS + 0.04:
                    continue
                if k % 2 and song.acc[p] < 0.45:
                    continue
                if p in reserved:
                    continue
                pos = (j * 16 + k) % L
                sc = (lam * G[pos] + (1 - lam) * song.acc[p]) * W[k]
                if diff == 'hard' and song.band['low'][p] >= 0.5:
                    sc += 0.22 * song.band['low'][p]   # kick/bass syncopation
                cands.append((sc, p))
            cands.sort(key=lambda x: (-x[0], x[1]))
            placed = sum(1 for k in range(16) if song.barStart[b] + k in reserved)
            for sc, p in cands:
                if placed >= q:
                    break
                if not ok_spacing(p, b, s['kind'], allow16, allow8, max16):
                    continue
                for qq in (p - 1, p + 1, p - 2, p + 2):
                    if qq in chosen and abs(qq - p) == (1 if diff == 'hard' else 2):
                        sixteenth_pairs[b] = sixteenth_pairs.get(b, 0) + 1
                        break
                chosen.add(p)
                placed += 1
    return sorted(chosen)


# ---------------------------------------------------------------------------
# 2. Accents: doubles, chains, stacks
# ---------------------------------------------------------------------------
def nearest_chosen(chosen_sorted, p, maxd):
    i = bisect.bisect_left(chosen_sorted, p)
    best = None
    for j in (i - 1, i):
        if 0 <= j < len(chosen_sorted) and abs(chosen_sorted[j] - p) <= maxd:
            if best is None or abs(chosen_sorted[j] - p) < abs(best - p):
                best = chosen_sorted[j]
    return best


def pick_doubles(song, diff, P, pulses, n_est, rng):
    cands = []
    for p in pulses:
        s = song.sec(p)
        k = song.step(p)
        b = song.bar(p)
        si = song.barSec[b]
        first_bar = song.sec_bars(si)[0] == b
        strong_low = song.band['low'][p] >= 0.4 or song.band['full'][p] >= 0.5
        a = song.acc[p]
        if k == 0 and s['kind'] == 'drop' and a >= 0.5 and strong_low:
            pr = 2.0 + a + (1.2 if first_bar else 0.0) + (0.4 if (b - song.sec_bars(si)[0]) % 2 == 0 else 0.0)
            if diff == 'easy' and not first_bar and (b - song.sec_bars(si)[0]) % 4 != 0:
                continue
            cands.append((pr, p))
        elif k == 0 and first_bar and s['kind'] in ('verse', 'build', 'outro') and a >= 0.55:
            cands.append((1.5 + a, p))
        elif diff == 'hard' and k in (4, 12) and s['kind'] == 'drop' and s['energy'] >= 0.97 \
                and song.band['mid'][p] >= 0.75 and (b - song.sec_bars(si)[0]) % 2 == 1:
            cands.append((1.0 + a, p))
    pset = set(pulses)
    for t in song.impacts:
        p = song.pulse_of_time(t)
        if abs(song.P[p] - t) < 0.05 and p in pset and song.P[p] >= V.FIRST_NOTE_MIN + 0.5:
            cands.append((3.5 + song.acc[p], p))
    if diff == 'easy':
        target = P['doublesTarget']
    else:
        target = int(round(0.065 * n_est))
    best = {}
    for pr, p in cands:
        best[p] = max(best.get(p, 0), pr)
    order = sorted(best.items(), key=lambda kv: (-kv[1], kv[0]))
    out = []
    for p, pr in order:
        if len(out) >= target:
            break
        t = song.P[p]
        if any(abs(t - song.P[o]) < P['doubleMinSep'] for o in out):
            continue
        out.append(p)
    return sorted(out)


def chain_candidates(song, diff, P):
    """(priority, head pulse, kind) candidates on bursts, rolls, fills, stutters."""
    thr = P['onsetThr']
    cands = []

    def head_in(t0, t1):
        best = None
        for p in range(max(0, song.pulse_of_time(t0) - 1), min(song.NP, song.pulse_of_time(t1) + 2)):
            if t0 - 0.035 <= song.P[p] <= t1 and song.acc[p] >= thr:
                best = p
                break
        return best

    for bu in song.bursts:
        if bu['band'] in ('mid', 'high'):
            pr = 3.0 + bu['strength']
        elif bu['grid'] in ('32nd', '16t') and bu['strength'] >= 0.40:
            pr = 2.0 + bu['strength']
        elif bu['strength'] >= 0.5:
            pr = 1.3 + bu['strength']
        else:
            continue
        dur = bu['t1'] - bu['t0']
        if dur >= 0.6:
            # long roll: a chain every beat, alternating thumbs (hands assigned later)
            t = bu['t0']
            while t < bu['t1'] - 0.1:
                p = head_in(t, t + 0.12)
                if p is not None:
                    cands.append((pr + 0.5, p, 'roll'))
                t += 0.64 if diff == 'hard' else 1.28
        else:
            p = head_in(bu['t0'], bu['t1'])
            if p is not None:
                cands.append((pr, p, 'burst'))
    for b in sorted(song.fillBars):
        if not (0 <= b < song.nbars):
            continue
        best = None
        for k in (12, 14, 13, 10):
            p = song.barStart[b] + k
            if p < song.NP and song.acc[p] >= max(thr, 0.35):
                if best is None or song.acc[p] > song.acc[best] + 0.15:
                    best = p
        if best is not None:
            cands.append((2.2 + song.acc[best], best, 'fill'))
    # build ends: the bar before a drop
    for b in range(song.nbars - 1):
        s = song.sections[song.barSec[b]]
        if s['kind'] in ('build', 'verse') and song.sections[song.barSec[b + 1]]['kind'] == 'drop' \
                and song.barSec[b + 1] != song.barSec[b]:
            for k in ((8, 12) if diff == 'hard' else (12,)):
                p = song.barStart[b] + k
                if song.acc[p] >= thr:
                    cands.append((2.4 + song.acc[p], p, 'build'))
    if diff == 'hard':
        # stutters: three strong 16ths in a row inside drops/verses
        for p in range(song.p0, song.NP - 2):
            s = song.sec(p)
            if s['kind'] not in ('drop', 'verse', 'build'):
                continue
            if min(song.acc[p], song.acc[p + 1], song.acc[p + 2]) >= 0.45:
                k = song.step(p)
                pr = 1.0 + float(np.mean(song.acc[p:p + 3])) + (0.5 if song.bar(p) % 4 == 3 else 0.0) \
                    + (0.3 if k >= 8 else 0.0)
                cands.append((pr, p, 'stutter'))
    return cands


def pick_chains(song, diff, P, pulses, doubles, rng):
    cands = chain_candidates(song, diff, P)
    best = {}
    for pr, p, kind in cands:
        if p not in best or best[p][0] < pr:
            best[p] = (pr, kind)
    order = sorted(best.items(), key=lambda kv: (-kv[1][0], kv[0]))
    dset = [song.P[d] for d in doubles]
    out = []
    for p, (pr, kind) in order:
        if len(out) >= P['chainTarget']:
            break
        if song.step(p) % P['res']:
            continue
        t = song.P[p]
        if t < 4.0 or t > song.musicEnd - 1.0:
            continue
        if any(abs(t - d) < (0.5 if diff == 'hard' else 1.0) for d in dset):
            continue
        sep = P['chainMinSep']
        if any(abs(t - song.P[o]) < sep for o, _ in out):
            continue
        if diff == 'easy' and pr < 2.0:
            continue
        out.append((p, kind))
    return sorted(out)


def limit_density(evs, diff, keep):
    """Drop the weakest plain singles wherever a 4 s window holds too many notes."""
    cap = int(math.floor(V.RULES[diff]['maxPeakNps'] * 4 - (0.6 if diff == 'easy' else 0.5)))
    weight = {'single': 1, 'double': 2, 'stack': 2}
    while True:
        evs.sort(key=lambda e: e.t)
        cnt = [weight.get(e.kind, e.n) for e in evs]
        worst = None
        j = 0
        acc = 0
        for i, e in enumerate(evs):
            acc += cnt[i]
            while e.t - evs[j].t >= 4.0 - 1e-6:
                acc -= cnt[j]
                j += 1
            if acc > cap:
                worst = (j, i)
                break
        if worst is None:
            return evs
        j, i = worst
        cands = [e for e in evs[j:i + 1] if e.kind == 'single' and e.p not in keep]
        if not cands:
            cands = [e for e in evs[j:i + 1] if e.kind == 'single']
        if not cands:
            return evs
        victim = min(cands, key=lambda e: (e.acc + (0.3 if song_step(e) % 4 == 0 else 0.0), -e.t))
        evs.remove(victim)


def song_step(e):
    return e.step


def pick_stacks(song, diff, P, pulses, doubles, chains):
    if not P['stacksTarget']:
        return []
    taken = set(doubles) | {p for p, _ in chains}
    cands = []
    for p in pulses:
        if p in taken:
            continue
        s = song.sec(p)
        k = song.step(p)
        if s['kind'] == 'drop' and s['energy'] >= 0.9 and k in (4, 12) and song.band['mid'][p] >= 0.8:
            pr = song.band['mid'][p] + (0.3 if song.bar(p) % 4 == 3 else 0.0) + 0.2 * s['energy']
            cands.append((pr, p))
    cands.sort(key=lambda x: (-x[0], x[1]))
    out = []
    for pr, p in cands:
        if len(out) >= P['stacksTarget']:
            break
        if any(abs(song.P[p] - song.P[o]) < 4.0 for o in out):
            continue
        out.append(p)
    return sorted(out)


# ---------------------------------------------------------------------------
# 3. Events + hands
# ---------------------------------------------------------------------------
class Ev:
    __slots__ = ('p', 't', 'kind', 'n', 'dt', 'hand', 'hands', 'tEnd', 'acc', 'rowPref', 'sec', 'anchor',
                 'tag', 'step')

    def __init__(self, song, p, kind, n=1, dt=0.0):
        self.p = p
        self.t = float(song.P[p])
        self.kind = kind            # single | double | chain | stack
        self.n = n                  # elements per hand-swing
        self.dt = dt                # chain element spacing
        self.tEnd = self.t + (n - 1) * dt if kind == 'chain' else self.t
        self.hand = None
        self.acc = float(song.acc[p])
        self.rowPref = float(song.rowPref[p])
        self.sec = song.sec(p)
        self.anchor = None          # for doubles: (dirL, dirR)
        self.tag = None             # chains: roll | burst | fill | build | stutter
        self.step = song.step(p)


def build_events(song, diff, P, rng):
    pulses = select_rhythm(song, diff, P)
    n_est = len(pulses) + (P['chainN'] - 1) * P['chainTarget']
    doubles = pick_doubles(song, diff, P, pulses, n_est, rng)
    chains = pick_chains(song, diff, P, pulses, doubles, rng)
    stacks = pick_stacks(song, diff, P, pulses, doubles, chains)
    kinds = {p: 'single' for p in pulses}
    for p in doubles:
        kinds[p] = 'double'
    for p, _ in chains:
        kinds[p] = 'chain'
    for p in stacks:
        kinds[p] = 'stack'
    # clear the neighbourhood of doubles and chains so both hands get their rest
    clear_d = 1 if diff == 'hard' else 2
    for p in doubles:
        for q in range(p - clear_d, p + clear_d + 1):
            if q != p and kinds.get(q) == 'single':
                del kinds[q]
    for p, _ in chains:
        for q in (p - 1, p + 1):
            if kinds.get(q) in ('single', 'stack'):
                del kinds[q]
    tags = dict(chains)
    evs = []
    for p in sorted(kinds):
        k = kinds[p]
        if k == 'chain':
            e = Ev(song, p, 'chain', P['chainN'], P['chainDt'])
            e.tag = tags.get(p)
            evs.append(e)
        elif k == 'stack':
            evs.append(Ev(song, p, 'stack', 2))
        else:
            evs.append(Ev(song, p, k))
    keep = set(doubles) | set(tags) | set(stacks)
    evs = limit_density(evs, diff, keep)
    return assign_hands(evs, diff, P, rng)


def assign_hands(evs, diff, P, rng):
    R = V.RULES[diff]
    gmin = R['minHandGap'] + 0.005
    gpref = P['handGapPref']
    last_end = {'L': -99.0, 'R': -99.0}
    last_hand = 'R'
    last_chain = (None, -99.0)
    out = []
    for e in evs:
        if e.kind == 'double':
            if all(e.t - last_end[h] >= gmin for h in 'LR'):
                e.hands = ('L', 'R')
                last_end['L'] = last_end['R'] = e.t
                out.append(e)
                continue
            e.kind = 'single'
        pref = 'L' if last_hand == 'R' else 'R'
        if e.kind == 'chain' and last_chain[0] and e.t - last_chain[1] < 1.6:
            pref = 'L' if last_chain[0] == 'R' else 'R'   # rolls: chains alternate thumbs
        other = 'R' if pref == 'L' else 'L'
        h = None
        for need in (gpref, gmin):
            for c in (pref, other):
                if e.t - last_end[c] >= need:
                    h = c
                    break
            if h:
                break
        if h is None:
            continue          # no thumb is free: the hit is skipped
        e.hand = h
        e.hands = (h,)
        last_end[h] = e.tEnd
        last_hand = h
        if e.kind == 'chain':
            last_chain = (h, e.t)
        out.append(e)
    return out


# ---------------------------------------------------------------------------
# 4. Direction anchors for doubles (reachability on the parity graph)
# ---------------------------------------------------------------------------
SUCC = {a: {b for b in V.DIR8 if V.dot(a, b) < -0.1} for a in V.DIR8}
CARD = {'U', 'D', 'L', 'R'}
DOUBLE_OPTS = {
    'hard': [(('D', 'D'), 0.0), (('DL', 'DR'), 0.15), (('U', 'U'), 0.55), (('UL', 'UR'), 0.6), (('L', 'R'), 0.8)],
    'easy': [(('D', 'D'), 0.0), (('U', 'U'), 0.45), (('L', 'R'), 0.7)],
}


def allowed_dirs(e, diff):
    if diff == 'easy' and e.kind == 'chain':
        return CARD
    return set(V.DIR8)


def reach_set(seq, i_from, d_from, i_to, R, diff, strict=False):
    """Directions swing seq[i_to] can take with unbroken flow, given that
    seq[i_from] swings d_from (d_from None: free start at index 0)."""
    if d_from is None:
        S, start = set(allowed_dirs(seq[0], diff)), 0
    else:
        S, start = {d_from}, i_from
    for j in range(start + 1, i_to + 1):
        S = step_reach(S, seq[j - 1], seq[j], R, strict)
        if j < i_to:
            S &= allowed_dirs(seq[j], diff)
    return S


def plan_doubles(evs, diff, rng):
    R = V.RULES[diff]
    seqs = {h: [e for e in evs if h in e.hands] for h in 'LR'}
    last_anchor = {'L': (0, None), 'R': (0, None)}
    prev_opt = None
    for e in evs:
        if e.kind != 'double':
            continue
        reach = {}
        strict = {}
        pos = {}
        for h in 'LR':
            i = next(k for k, x in enumerate(seqs[h]) if x is e)
            pos[h] = i
            j0, d0 = last_anchor[h]
            reach[h] = reach_set(seqs[h], j0, d0, i, R, diff)
            strict[h] = reach_set(seqs[h], j0, d0, i, R, diff, strict=True)
        best = None
        for (dl, dr), base in DOUBLE_OPTS[diff]:
            if dl in reach['L'] and dr in reach['R']:
                c = base + (0.5 if prev_opt == (dl, dr) else 0.0) + rng.random() * 0.3
                if dl not in strict['L'] or dr not in strict['R']:
                    c += 2.5      # would need a same-direction reset
                if best is None or c < best[0]:
                    best = (c, (dl, dr))
        if best is None:
            # no comfortable pair: keep the hit as a left-hand single
            e.kind, e.hand, e.hands = 'single', 'L', ('L',)
            seqs['R'].remove(e)
            continue
        e.anchor = best[1]
        prev_opt = best[1]
        last_anchor['L'] = (pos['L'], best[1][0])
        last_anchor['R'] = (pos['R'], best[1][1])
    return evs


def step_reach(S, prev_e, cur_e, R, strict=False):
    gap = cur_e.t - prev_e.tEnd
    if gap >= R['resetGap'] and not strict:
        return set(V.DIR8)
    out = set()
    for d in S:
        out |= SUCC[d]
    return out


# ---------------------------------------------------------------------------
# 5. Placement: per-hand Viterbi over (dir, lane, row)
# ---------------------------------------------------------------------------
STATES = [(d, ln, rw) for d in range(8) for ln in range(4) for rw in range(3)]
NS = len(STATES)
ST_D = np.array([s[0] for s in STATES])
ST_L = np.array([s[1] for s in STATES])
ST_R = np.array([s[2] for s in STATES])
DIRV = np.array([V.GV[d] for d in V.DIR8])            # grid unit vectors
DSTEP = np.array([V.GSTEP[d] for d in V.DIR8])
DOT8 = DIRV @ DIRV.T


def elem_table(n):
    """For n elements laid along the state's direction from its head slot:
    first/last slot, occupancy bitmask, in-bounds flag."""
    fl, fr, ll, lr, mask, ok, lanes = [], [], [], [], [], [], []
    for d, ln, rw in STATES:
        sl, sr = DSTEP[d]
        els = [(ln + i * sl, rw + i * sr) for i in range(n)]
        good = all(0 <= a < 4 and 0 <= b < 3 for a, b in els)
        fl.append(els[0][0]); fr.append(els[0][1]); ll.append(els[-1][0]); lr.append(els[-1][1])
        m = 0
        if good:
            for a, b in els:
                m |= 1 << (a * 3 + b)
        mask.append(m)
        ok.append(good)
        lanes.append([a for a, b in els])
    return dict(fl=np.array(fl), fr=np.array(fr), ll=np.array(ll), lr=np.array(lr),
                mask=np.array(mask, dtype=np.int64), ok=np.array(ok), lanes=lanes)


ELEM = {n: elem_table(n) for n in (1, 2, 3, 4)}
CROSS_T = 0.25                       # validator: thumbs must not meet within this time
LANE_MASK = [sum(1 << (ln * 3 + rw) for ln in range(k + 1) for rw in range(3)) for k in range(4)]
MIRROR_STATE = np.array([STATES.index((V.DIR8.index(V.MIRROR_Y[V.DIR8[d]]), ln, 2 - rw)) for d, ln, rw in STATES])


class Swing:
    __slots__ = ('ev', 'hand', 'n', 't', 'tEnd', 'echo', 'partner', 'forbid', 'extra', 'state', 'noise')

    def __init__(self, ev, hand):
        self.ev = ev
        self.hand = hand
        self.n = ev.n if ev.kind in ('chain', 'stack') else 1
        self.t = ev.t
        self.tEnd = ev.tEnd
        self.echo = None
        self.partner = None     # (dir, lane, row) of the other hand at a double
        self.forbid = []        # (slotmask, reason) occupied by other notes nearby
        self.state = None


def node_costs(sw, diff, P, R):
    e = sw.ev
    h = sw.hand
    tab = ELEM[sw.n]
    valid = tab['ok'].copy()
    own = set(R['ownLanes'][h])
    ext = set(R['extLanes'][h])
    cost = np.zeros(NS)
    for s in range(NS):
        if not valid[s]:
            continue
        lanes = tab['lanes'][s]
        if e.kind == 'chain' and diff == 'hard':
            outside = sum(1 for x in lanes if x not in own)
            if any(x not in ext for x in lanes) or outside > 1 or lanes[0] not in own and lanes[-1] not in own:
                valid[s] = False
                continue
            cost[s] += 0.45 * outside
        elif any(x not in own for x in lanes):
            valid[s] = False
            continue
    dnames = V.DIR8
    allowed = allowed_dirs(e, diff)
    for d in range(8):
        if dnames[d] not in allowed:
            valid[ST_D == d] = False
    if e.kind == 'double' and e.anchor:
        want = e.anchor[0] if h == 'L' else e.anchor[1]
        valid &= (ST_D == dnames.index(want))
    for m in sw.forbid:
        valid &= (tab['mask'] & m) == 0
    dc = np.array([P['dirCost'][dnames[d]] for d in range(8)])
    cost += dc[ST_D]
    gx, gy = DIRV[ST_D, 0], DIRV[ST_D, 1]
    cx = 0.5 if h == 'L' else 2.5
    if sw.n == 1 or e.kind == 'stack':
        pl = cx + 0.5 * gx
        pr = 1.0 + 0.8 * gy
        cost += P['wPos'] * ((ST_L - pl) ** 2 + 0.5 * (ST_R - pr) ** 2)
        band_w = P['wBand'] * (0.5 + e.acc)
        cost += band_w * 0.5 * (ST_R - e.rowPref) ** 2
    else:
        # chains: keep the gesture centred in the thumb's half
        mid_l = (tab['fl'] + tab['ll']) / 2.0
        mid_r = (tab['fr'] + tab['lr']) / 2.0
        cost += 0.35 * ((mid_l - cx) ** 2 + 0.5 * (mid_r - 1.0) ** 2)
    if sw.partner is not None:
        pd, pl_, pr_ = sw.partner
        cost += 0.9 * np.abs(ST_R - pr_)
        mirror_lane = 3 - pl_
        cost += np.where(ST_L == mirror_lane, 0.0, 0.3)
    cost += sw.noise
    if sw.echo is not None and sw.echo.state is not None:
        es = sw.echo.state
        cost[es] -= P['echo']
        cost[MIRROR_STATE[es]] -= P['echo'] * 0.5
    cost[~valid] = INF
    return cost


def trans_costs(a, b, diff, P, R, soft=False):
    """Cost matrix [state of swing a, state of swing b]."""
    gap = b.t - a.tEnd
    ta, tb = ELEM[a.n], ELEM[b.n]
    T = np.zeros((NS, NS))
    dots = DOT8[ST_D[:, None], ST_D[None, :]]
    bad_par = dots > -0.1
    if gap >= R['resetGap']:
        # a same-direction swing after a real rest is natural; shortly after, it breaks flow
        T += np.where(bad_par, 0.8 if gap >= 2.0 else P['resetCost'], 0.0)
    else:
        T += np.where(bad_par, 300.0 if soft else INF, 0.0)
    # travel: end of swing a -> start of swing b
    ex = ta['ll'][:, None] + 0.5 * DIRV[ST_D, 0][:, None]
    ey = ta['lr'][:, None] + 0.5 * DIRV[ST_D, 1][:, None]
    sx = tb['fl'][None, :] - 0.5 * DIRV[ST_D, 0][None, :]
    sy = tb['fr'][None, :] - 0.5 * DIRV[ST_D, 1][None, :]
    dist2 = (ex - sx) ** 2 + (ey - sy) ** 2
    T += P['wTravel'] * dist2 * clamp(0.45 / max(gap, 0.05), 0.35, 1.6)
    same = (ta['ll'][:, None] == tb['fl'][None, :]) & (ta['lr'][:, None] == tb['fr'][None, :])
    T += np.where(same, P['wSame'], 0.0)
    if gap < R['jumpTime']:
        jump = (np.abs(ta['ll'][:, None] - tb['fl'][None, :]) >= 2) | (np.abs(ta['lr'][:, None] - tb['fr'][None, :]) >= 2)
        T += np.where(jump, 300.0 if soft else INF, 0.0)
    if b.t - a.t < R['slotGap'] + (a.tEnd - a.t):
        occ = (ta['mask'][:, None] & tb['mask'][None, :]) != 0
        T += np.where(occ, 300.0 if soft else INF, 0.0)
    return T


SOFT_USED = []


def viterbi(swings, diff, P, R, rng):
    """Best (dir, lane, row) per swing. Hard constraints first; if they cannot
    all be met, retry with them as large penalties (the validator then reports
    whatever is left)."""
    if not swings:
        return False
    for soft in (False, True):
        nodes = [node_costs(sw, diff, P, R) for sw in swings]
        cost = nodes[0].copy()
        back = []
        dead = False
        for i in range(1, len(swings)):
            T = trans_costs(swings[i - 1], swings[i], diff, P, R, soft)
            tot = cost[:, None] + T
            bp = np.argmin(tot, axis=0)
            cost = tot[bp, np.arange(NS)] + nodes[i]
            back.append(bp)
            if cost.min() >= INF / 2:
                dead = True
                break
        if dead and not soft:
            continue
        s = int(np.argmin(cost))
        states = [s]
        for bp in reversed(back):
            s = int(bp[s])
            states.append(s)
        states.reverse()
        for sw, st in zip(swings, states):
            sw.state = st
        if soft:
            SOFT_USED.append(swings[0].hand)
        return soft
    return True


def set_echoes(swings, song):
    """Link each swing to the same-hand swing 2 bars (else 4, else 1 bar)
    earlier at the same step, inside the same section kind."""
    by_p = {sw.ev.p: sw for sw in swings}
    for sw in swings:
        sw.echo = None
        for back in (32, 64, 16):
            o = by_p.get(sw.ev.p - back)
            if o is not None and o.ev.kind == sw.ev.kind and o.ev.sec['kind'] == sw.ev.sec['kind'] \
                    and o.n == sw.n:
                sw.echo = o
                break


def place(evs, song, diff, P, rng):
    R = V.RULES[diff]
    sw = {h: [Swing(e, h) for e in evs if h in e.hands] for h in 'LR'}
    for h in 'LR':
        set_echoes(sw[h], song)
        for s in sw[h]:
            s.extra = []
            s.noise = rng.random(NS) * P['noise']   # fixed per swing so passes converge

    def solve():
        for s in sw['L']:
            s.forbid = list(s.extra)
        viterbi(sw['L'], diff, P, R, rng)
        # the right hand sees the left hand's notes: double partner + shared slots
        lnotes = [(s.t, s.tEnd, int(ELEM[s.n]['mask'][s.state]), max(ELEM[s.n]['lanes'][s.state])) for s in sw['L']]
        lt = [x[0] for x in lnotes]
        lmap = {id(s.ev): s for s in sw['L']}
        for s in sw['R']:
            s.forbid = list(s.extra)
            s.partner = None
            if s.ev.kind == 'double' and id(s.ev) in lmap:
                s.partner = STATES[lmap[id(s.ev)].state]
            i0 = bisect.bisect_left(lt, s.t - R['slotGap'] - 0.3)
            for j in range(i0, len(lnotes)):
                t0, t1, m, maxlane = lnotes[j]
                if t0 > s.tEnd + R['slotGap'] + 0.3:
                    break
                near = min(abs(t0 - s.t), abs(t1 - s.t), abs(t0 - s.tEnd), abs(t1 - s.tEnd))
                if near < R['slotGap'] + 0.01:
                    s.forbid.append(m)
                if near < CROSS_T + 0.01:
                    # the right thumb stays strictly right of the left thumb
                    s.forbid.append(LANE_MASK[maxlane])
        viterbi(sw['R'], diff, P, R, rng)

    for it in range(5):          # later passes pull repeated phrases together (echo)
        solve()
    for rep in range(8):         # repair rare 2-back occlusions / triple repeats
        if not fix_local(sw, diff, R):
            break
        solve()
    return sw


def swing_notes(s):
    d, ln, rw = STATES[s.state]
    sl, sr = DSTEP[d]
    out = []
    for i in range(s.n):
        t = s.t + (i * s.ev.dt if s.ev.kind == 'chain' else 0.0)
        out.append((t, ln + i * sl, rw + i * sr))
    return out


def fix_local(sw, diff, R):
    changed = False
    allnotes = []
    for h in 'LR':
        for s in sw[h]:
            for t, ln, rw in swing_notes(s):
                allnotes.append((t, ln, rw, s))
    allnotes.sort(key=lambda x: x[0])
    last = {}
    for t, ln, rw, s in allnotes:
        key = (ln, rw)
        if key in last:
            t0, s0 = last[key]
            if t - t0 < R['slotGap'] and s0 is not s:
                s.extra.append(1 << (ln * 3 + rw))
                changed = True
        last[key] = (t, s)
    for h in 'LR':
        ss = sw[h]
        for i in range(2, len(ss)):
            a, b, c = ss[i - 2], ss[i - 1], ss[i]
            if c.n == b.n == a.n == 1:
                ha = swing_notes(a)[0][1:]
                if ha == swing_notes(b)[0][1:] == swing_notes(c)[0][1:]:
                    c.extra.append(1 << (ha[0] * 3 + ha[1]))
                    changed = True
    return changed


# ---------------------------------------------------------------------------
# 6. Notes, dots, output
# ---------------------------------------------------------------------------
def to_notes(sw, diff, P, song, rng):
    raw = []
    chain_id = 0
    swings = sorted(sw['L'] + sw['R'], key=lambda s: (s.t, s.hand))
    for s in swings:
        d = V.DIR8[STATES[s.state][0]]
        els = swing_notes(s)
        cinfo = None
        if s.ev.kind == 'chain':
            cinfo = chain_id
            chain_id += 1
        for i, (t, ln, rw) in enumerate(els):
            raw.append({'t': round(t, 4), 'lane': int(ln), 'row': int(rw), 'hand': s.hand, 'dir': d,
                        'chain': None if cinfo is None else {'id': cinfo, 'index': i, 'count': len(els)},
                        '_sw': s})
    # dots: exact reversals of the same hand's previous swing, calm moments first
    target = int(round(P['anyTarget'] * len(raw)))
    cands = []
    for h in 'LR':
        ss = sw[h]
        for i in range(1, len(ss)):
            s, p = ss[i], ss[i - 1]
            if s.ev.kind != 'single' or p.ev.kind == 'double' and diff == 'hard':
                continue
            ds, dp = V.DIR8[STATES[s.state][0]], V.DIR8[STATES[p.state][0]]
            if V.MIRROR_X[V.MIRROR_Y[dp]] != ds:
                continue
            calm = s.ev.sec['energy'] + 0.4 * s.ev.acc + (0.0 if s.ev.sec['kind'] in ('intro', 'break', 'outro', 'verse') else 0.5)
            cands.append((calm + rng.random() * 0.2, id(s)))
    cands.sort()
    chosen = set()
    for c, sid in cands[:target]:
        chosen.add(sid)
    for n in raw:
        if id(n['_sw']) in chosen:
            n['dir'] = 'ANY'
    raw.sort(key=lambda n: (n['t'], n['lane'], n['row']))
    # renumber chains in time order
    remap = {}
    for n in raw:
        if n['chain'] is not None:
            remap.setdefault(n['chain']['id'], len(remap))
    notes = []
    for i, n in enumerate(raw):
        c = n['chain']
        if c is not None:
            c = {'id': remap[c['id']], 'index': c['index'], 'count': c['count']}
        notes.append({'id': i, 't': n['t'], 'lane': n['lane'], 'row': n['row'], 'hand': n['hand'],
                      'dir': n['dir'], 'chain': c})
    return notes


def build_map(track, diff, leadtimes):
    song = Song(track)
    P = dict(PARAMS[diff])
    # Accent quotas were tuned on ~3-minute songs: scale them to shorter songs.
    span = float(song.a['musicEnd']) - float(song.a['musicStart'])
    f = min(1.0, span / 170.0)
    if f < 1.0:
        P['chainTarget'] = max(2, int(round(P['chainTarget'] * f)))
        if P.get('stacksTarget'):
            P['stacksTarget'] = max(1, int(round(P['stacksTarget'] * f)))
        P['chainMinSep'] = P['chainMinSep'] * max(0.5, f)
    rng = random.Random('%s:%s:%d' % (track, diff, SEED))
    nrng = np.random.default_rng(abs(hash_str('%s/%s' % (track, diff))) % (2 ** 32) + SEED)
    evs = build_events(song, diff, P, rng)
    evs = plan_doubles(evs, diff, rng)
    sw = place(evs, song, diff, P, nrng)
    notes = to_notes(sw, diff, P, song, rng)
    a = song.a
    return {
        'version': 1,
        'song': track,
        'difficulty': diff,
        'bpm': round(a['tempo']['bpm'], 2),
        'leadTime': leadtimes[diff],
        'duration': round(a['duration'], 4),
        'musicEnd': round(a['musicEnd'], 4),
        'beats': [round(x, 4) for x in a['beats']],
        'downbeats': [round(x, 4) for x in a['downbeats']],
        'sections': [{'t0': round(s['t0'], 4), 't1': round(s['t1'], 4), 'energy': s['energy'], 'kind': s['kind']}
                     for s in a['sections']],
        'events': [{'t': round(e['t'], 4), 'type': e['type']} for e in a['events']],
        'notes': notes,
    }


def hash_str(s):
    h = 2166136261
    for ch in s.encode():
        h = ((h ^ ch) * 16777619) & 0xFFFFFFFF
    return h


def write_json(path, obj, compact_keys=('beats', 'downbeats')):
    """Readable JSON: one note per line, number arrays on one line."""
    lines = ['{']
    keys = list(obj.keys())
    for i, k in enumerate(keys):
        v = obj[k]
        comma = ',' if i < len(keys) - 1 else ''
        if k == 'notes' or k in ('sections', 'events'):
            lines.append('  %s: [' % json.dumps(k))
            for j, x in enumerate(v):
                lines.append('    %s%s' % (json.dumps(x, separators=(', ', ': ')), ',' if j < len(v) - 1 else ''))
            lines.append('  ]%s' % comma)
        else:
            lines.append('  %s: %s%s' % (json.dumps(k), json.dumps(v, separators=(',', ':')), comma))
    lines.append('}')
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')


def update_songs(counts):
    path = os.path.join(ROOT, 'songs.json')
    with open(path, encoding='utf-8') as f:
        cat = json.load(f)
    for s in cat['songs']:
        a = V.load_analysis(s['id'])
        s['bpm'] = DISPLAY_BPM.get(s['id'], round(a['tempo']['bpm']))
        s['duration'] = round(a['duration'], 2)
        s['musicEnd'] = round(a['musicEnd'], 2)
        s.setdefault('preview', {})
        s['preview']['start'] = round(a['previewStart'], 2)
        s['preview'].setdefault('duration', 12)
        for d in s['difficulties']:
            d['noteCount'] = counts.get((s['id'], d['id']))
    txt = json.dumps(cat, indent=2, ensure_ascii=False)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(txt + '\n')


def main(argv):
    png_dir = None
    quiet = '--quiet' in argv
    if '--png' in argv:
        png_dir = argv[argv.index('--png') + 1]
    leadtimes = V.read_config_leadtimes()
    os.makedirs(os.path.join(ROOT, 'maps'), exist_ok=True)
    counts = {}
    nerr = 0
    for track in TRACKS:
        for diff in DIFFS:
            del SOFT_USED[:]
            m = build_map(track, diff, leadtimes)
            if SOFT_USED and not quiet:
                print('note: %s %s needed the soft-constraint fallback' % (track, diff))
            path = os.path.join(ROOT, 'maps', '%s.%s.json' % (track, diff))
            write_json(path, m)
            counts[(track, diff)] = len(m['notes'])
            res = V.validate(m, V.load_analysis(track), leadtimes)
            nerr += len(res['errors'])
            if not quiet:
                V.report(path, res)
            if png_dir:
                os.makedirs(png_dir, exist_ok=True)
                V.render_png(m, V.load_analysis(track), os.path.join(png_dir, '%s.%s.png' % (track, diff)))
    update_songs(counts)
    print('maps written; %d validation errors' % nerr)
    return 1 if nerr else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
