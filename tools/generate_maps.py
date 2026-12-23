#!/usr/bin/env python3
"""Party Tunnel - chart generator.

Writes maps/<song>.<easy|normal|hard|expert>.json for every song of songs.json from the audio
analysis (analysis/<song>.json, tools/analyze.py) and fills the derived fields of songs.json (bpm,
duration, musicEnd, preview, noteCount, level). A new song needs an analysis file and an entry in
songs.json, nothing else. The contract is docs/MAPPING.md; its limits are read from
tools/validate_maps.py (V.RULES), which also checks the result.

Deterministic: every choice depends only on the analysis and on SEED.

How a chart is made
  1. Song     the 16th grid with the strength of every sound on it (low / mid / high / full band),
              cut into phrases of up to 8 bars; repeated passages (V.find_repeats).
  2. Rhythm   per phrase one lead layer and one 2-bar mask, scored by onset strength x metric weight;
              free only in the fill bar. `hard` first; `expert` = hard + more real sounds and 16th runs;
              `normal` = hard on 8ths, thinned; `easy` = normal, thinned. Every phrase ends with a breath.
  3. Accents  doubles on the biggest hits, chains on rolls and fills, stacks on snares: ranked once per
              song, each level takes the top of the same lists.
  4. Hands    alternate; an answer swaps the thumbs; no thumb is asked to be faster than its limit.
  5. Figures  each phrase gets a motif (TEMPLATES). The first 2 bars state it, the next 2 mirror it on
              the other thumb, then it comes back, then a fill: A A' A B. When a passage returns the
              figure is mirrored and turned; the third time it is a new one (section 8).
              The placement is a search over both thumbs at once: hard limits = forbidden,
              pleasantness = cost, bar by bar, each bar tested for hidden arrows before the next.
  6. Balance  the shares of section 2 and 3.5 (diagonals, rows, ...) are steered by small cost offsets;
              the best of a few tries is kept.

Usage: python3 tools/generate_maps.py [song ...] [--png DIR] [--quiet] [--jobs N]
"""
import json
import math
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

sys.dont_write_bytecode = True      # keep tools/ free of __pycache__ litter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import validate_maps as V  # noqa: E402  (limits + validator)

ROOT = V.ROOT
SEED = 940_2026
LEVELS = ('hard', 'expert', 'normal', 'easy')       # order of work
BASE_OF = {'expert': 'hard', 'normal': 'hard', 'easy': 'normal'}
# BPM shown in the menu where it differs from the rounded average of the analysis.
DISPLAY_BPM = {'phonk1': 130, 'phonk2': 130}
STEP_UP = 1.2                       # a level has at least this many times the hits of the level below, phrase by phrase
LEADS = V.read_config_leadtimes()    # seconds a cube is visible, from js/config.js
EARLY = V.read_config('windowEarly')  # seconds before its time from which a cube can be cut
BIG = 1e6                           # "forbidden" in the search

# ---------------------------------------------------------------------------
# Taste: everything here is a preference; the limits live in V.RULES
# ---------------------------------------------------------------------------
# Metric weights of the 16 steps of a bar. `hard` is the original; the 16ths weigh more on expert,
# and on easy the syncopated 8ths count almost as much as the beats (no kick-kick-kick).
METRIC = {
    'hard':   [1.00, 0.42, 0.68, 0.50, 0.92, 0.42, 0.68, 0.55, 0.80, 0.42, 0.70, 0.50, 0.92, 0.45, 0.68, 0.48],
    'expert': [1.00, 0.52, 0.80, 0.66, 0.92, 0.52, 0.80, 0.68, 0.90, 0.52, 0.80, 0.66, 0.92, 0.56, 0.82, 0.66],
    'normal': [1.00, 0.00, 0.62, 0.00, 0.90, 0.00, 0.72, 0.00, 0.85, 0.00, 0.70, 0.00, 0.90, 0.00, 0.72, 0.00],
    'easy':   [1.00, 0.00, 0.40, 0.00, 0.86, 0.00, 0.62, 0.00, 0.90, 0.00, 0.50, 0.00, 0.84, 0.00, 0.60, 0.00],
}
# On easy and normal the second bar of the mask leans on the syncopation, so that the two bars differ.
METRIC_ANSWER = {
    'normal': [1.00, 0.00, 0.62, 0.00, 0.76, 0.00, 0.90, 0.00, 0.85, 0.00, 0.72, 0.00, 0.82, 0.00, 0.84, 0.00],
    'easy':   [1.00, 0.00, 0.40, 0.00, 0.55, 0.00, 0.95, 0.00, 0.72, 0.00, 0.60, 0.00, 0.90, 0.00, 0.80, 0.00],
}
# Bonus of the lead layer's regular off-beat hits: they are the hook. Most of it on the 3-3-2 places.
SYNCOPATION = np.array([0, .10, .10, .32, 0, .10, .30, .16, 0, .16, .12, .30, 0, .16, .26, .16])
# Density of a section, x the average of the song.
SECTION_DENSITY = {'intro': 0.62, 'break': 0.68, 'verse': 0.88, 'outro': 0.50}
CALM_MIN = {'easy': 0.72, 'hard': 0.75}
HOLE = {'easy': 2.0, 'normal': 1.6, 'hard': 1.25, 'expert': 1.0}    # s without a hit that thinning out must not leave

TASTE = {
    'easy': dict(
        peak=2.00, onset=0.30, lead=0.30, doubles=0.085, chains=4, stacks=0, dots=0.095,
        dirCost=dict(U=0.0, D=0.0, L=0.0, R=0.0, diag=2.2), wPos=0.55, wBand=0.30, wTravel=0.30, wSame=0.55,
        turn=0.8, reset=0.8, motif=1.2, echo=2.5, twoSlot=0.6, twoSlotAccent=0.6, repeatHand=0.9),
    'normal': dict(
        peak=2.75, onset=0.28, lead=0.28, doubles=0.095, chains=7, stacks=2, dots=0.065,
        dirCost=dict(U=0.0, D=0.0, L=0.2, R=0.2, diag=0.9), wPos=0.50, wBand=0.30, wTravel=0.30, wSame=0.60,
        turn=1.5, reset=0.8, motif=1.4, echo=2.5, twoSlot=0.6, twoSlotAccent=0.2, repeatHand=1.0),
    'hard': dict(
        peak=4.00, onset=0.25, lead=0.22, doubles=0.125, chains=13, stacks=4, dots=0.035,
        dirCost=dict(U=0.0, D=0.0, L=0.30, R=0.30, diag=0.12), wPos=0.50, wBand=0.30, wTravel=0.30, wSame=0.70,
        turn=0.8, reset=0.8, motif=1.5, echo=2.5, twoSlot=0.35, twoSlotAccent=-0.9, repeatHand=1.5),
    'expert': dict(
        peak=6.00, onset=0.25, lead=0.18, push=1.11, doubles=0.160, chains=20, stacks=9, dots=0.020,
        dirCost=dict(U=0.0, D=0.0, L=0.30, R=0.30, diag=0.0), wPos=0.45, wBand=0.30, wTravel=0.30, wSame=0.40,
        turn=2.0, reset=5.0, motif=1.6, echo=2.5, twoSlot=0.5, twoSlotAccent=-1.2, repeatHand=0.55),
}


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def seeded(*key):
    """A numpy random stream for this key (FNV-1a, stable between runs and machines)."""
    h = 2166136261
    for ch in ('%s:%d' % ('/'.join(map(str, key)), SEED)).encode():
        h = ((h ^ ch) * 16777619) & 0xFFFFFFFF
    return np.random.default_rng(h)


# ---------------------------------------------------------------------------
# 1. Song: grid, strength per band, phrases, repeats
# ---------------------------------------------------------------------------
class Song:
    def __init__(self, sid):
        a = self.a = V.load_analysis(sid)
        self.id = sid
        P = np.array(a['grid']['pulses'])
        p0 = int(np.argmin(np.abs(P - a['downbeats'][0])))
        self.P = P = P[p0:]                         # pulse 0 = first downbeat
        self.N = len(P)
        self.nbars = int(math.ceil(self.N / 16.0))
        self.musicStart, self.musicEnd = a['musicStart'], a['musicEnd']
        self.sections = a['sections']
        self.eighth = 2 * float(np.mean(np.diff(P)))
        self.barDur = 8 * self.eighth
        onsets = V.onset_times(a)
        self.band = {}
        for b in ('low', 'mid', 'high', 'full'):
            arr = np.zeros(self.N)
            for o in a['onsets'][b]:
                p = o['p'] - p0
                if o['p'] >= 0 and 0 <= p < self.N:
                    arr[p] = max(arr[p], o['s'])
            self.band[b] = arr
        low = self.band['low']
        lowc = np.where(low >= 0.4, low, 0.5 * low)
        acc = np.maximum.reduce([self.band['full'], self.band['mid'], 0.8 * self.band['high'], lowc])
        # an off-beat 16th that moves only in the bass is wobble, not an attack
        attack = np.maximum.reduce([self.band[b] for b in ('full', 'mid', 'high')])
        acc = np.where((np.arange(self.N) % 2 == 1) & (attack < 0.3), np.minimum(acc, 0.2), acc)
        real = np.array([V.near(onsets, t, V.ONSET_TOL - 0.002) for t in P])
        rms = np.array([V.env_at(a, 'rms', t) for t in P])
        self.acc = np.where(real & (rms >= V.SILENCE_RMS + 0.04), acc, 0.0)      # strength of the sound on a pulse
        self.vol = np.where(self.acc > 0, sum(self.band.values()), 0.0)          # how loud next to its neighbours
        wl, wm, wh = np.where(low >= 0.4, low, 0.0), self.band['mid'], self.band['high']
        tot = wl + wm + wh
        self.pitchRow = np.where(tot > 0.1, (wm + 2.0 * wh) / np.maximum(tot, 1e-9), 1.0)   # low sounds down
        self.barSec = []
        for b in range(self.nbars):
            t = P[16 * b]
            self.barSec.append(max(i for i, s in enumerate(self.sections) if i == 0 or s['t0'] - 0.05 <= t))
        self.kind = [self.sections[i]['kind'] for i in self.barSec]
        self.fills = {self.pulse(e['t']) // 16 for e in a['events'] if e['type'] == 'fill'}
        self.drops = {self.pulse(e['t']) // 16 for e in a['events'] if e['type'] == 'drop'}
        self.impacts = [self.pulse(e['t']) for e in a['events'] if e['type'] == 'impact']
        # bar -> how many bars earlier the same music was heard
        self.lag = {}
        for r in V.find_repeats(a):
            for b in range(r['b0'], r['b1'] + 1):
                self.lag[b] = r['lag']
        self.phrases = self._phrases()
        self.feel = song_feel(self)
        for ph in self.phrases:
            ph.lead = lead_layer(self, ph)

    def pulse(self, t):
        return int(np.argmin(np.abs(self.P - t)))

    def strength(self, p):
        return float(self.acc[p]) if 0 <= p < self.N else 0.0

    def _phrases(self):
        """Sections cut into phrases of 8 bars; what is left over joins a shorter phrase."""
        out = []
        drops = [i for i, s in enumerate(self.sections) if s['kind'] == 'drop']
        late = [i for i in drops if self.sections[i]['t0'] < self.musicEnd - 16.0] or drops
        self.dropTimes = [self.sections[i]['t0'] for i in drops]
        self.lastDropT = self.sections[late[-1]]['t0'] - 0.05 if late else 1e9      # the last one of some length
        for si, s in enumerate(self.sections):
            bars = [b for b in range(self.nbars) if self.barSec[b] == si]
            k = 0
            while bars:
                n = len(bars)
                take = 8 if n == 8 or n >= 12 else 4 if n > 8 else n
                out.append(Phrase(bars[:take], s, k, last_drop=bool(late) and si == late[-1]))
                bars = bars[take:]
                k += 1
        for a, b in zip(out, out[1:]):
            a.before = b.kind if b.index == 0 else 'same'
        return out


class Phrase:
    def __init__(self, bars, sec, index, last_drop):
        self.bars, self.kind, self.energy = bars, sec['kind'], sec['energy']
        self.index = index                  # number of this phrase in its section
        self.lastDrop = last_drop
        self.before = 'end'                 # kind of the section that follows ('same' = the section goes on)
        self.lead = 'mid'

    def fill_bar(self):
        return self.bars[-1] if len(self.bars) >= 3 else None


# ---------------------------------------------------------------------------
# 2. Rhythm
# ---------------------------------------------------------------------------
def density_curve(song, level):
    """Relative density per bar (1 = the average of the song): by section, a little by how much is played."""
    f = np.zeros(song.nbars)
    strong = lambda a, b: float((song.acc[16 * a:16 * b] >= 0.45).mean())
    everywhere = strong(0, song.nbars)
    for ph in song.phrases:
        n = len(ph.bars)
        busy = clamp((strong(ph.bars[0], ph.bars[-1] + 1) / everywhere) ** 0.35, 0.82, 1.12)
        for i, b in enumerate(ph.bars):
            if ph.kind == 'build':
                f[b] = 0.70 + 0.40 * (i + 1) / n
            elif ph.kind == 'drop':
                f[b] = 1.15 + 0.10 * clamp((ph.energy - 0.85) / 0.15) + (0.18 if ph.lastDrop else 0.0)
            else:
                f[b] = SECTION_DENSITY[ph.kind] + (0.15 * clamp((ph.energy - 0.65) / 0.3) if ph.kind == 'verse' else 0)
            f[b] *= min(busy, 1.0) if ph.kind == 'build' else busy
            if level == 'hard' and ph.kind == 'drop' and ph.lastDrop and ph.index and i < 2:
                f[b] *= 0.80                                    # a long last drop takes breath in the middle
        if ph.before == 'drop' and ph.kind != 'drop':           # whatever leads into a drop rises
            for b in ph.bars[-2:]:
                f[b] = max(f[b], 0.95, 1.1 * f[max(0, ph.bars[-1] - 2)])
    return f


def lead_layer(song, ph):
    """The band whose 2-bar pattern is the most regular and the most pronounced in this phrase."""
    best = None
    for name, w in (('mid', 1.15), ('high', 1.0), ('low', 0.8)):
        rows = []
        for b in ph.bars:
            x = song.band[name][16 * b:16 * b + 16]
            rows.append(np.pad(x, (0, 16 - len(x))))
        rows = np.array(rows)
        mean = np.array([rows[i::2].mean(0) for i in range(min(2, len(rows)))])
        cos = np.mean([rows[i] @ mean[i % 2] / (np.linalg.norm(rows[i]) * np.linalg.norm(mean[i % 2]) + 1e-9)
                       for i in range(len(rows))])
        m = np.sort(mean.ravel())[::-1]
        k = max(4, len(m) * 3 // 8)
        flat = mean.ravel()
        steady = float(flat @ np.roll(flat, 4) / (flat @ flat + 1e-9))       # 1 = only a pulse, no riff
        score = w * cos * (m[:k].mean() - 0.6 * m[k:].mean()) * (1.6 - steady)
        if best is None or score > best[0]:
            best = (score, name)
    return best[1]


class Breaths:
    """Where nobody plays: at every phrase end (expert: every 4 bars), and before a drop."""

    def __init__(self, song, level):
        need, every = V.RULES[level]['breather']
        need += 0.012
        self.blocked = set()
        self.ends = set()                       # pulses that end a breath just before a downbeat
        S = song.acc * np.resize(METRIC['hard'], song.N)
        since = 0
        for i, ph in enumerate(song.phrases):
            cuts = [ph.bars[-1] + 1]
            if every == 4 and len(ph.bars) >= 5:
                cuts.insert(0, ph.bars[0] + 4)
            elif every == 8 and ph.before not in ('drop', 'end') and i + 1 < len(song.phrases) \
                    and song.phrases[i + 1].bars[-1] + 1 - since <= 8:
                continue                                  # a short phrase may run on into the next one
            since = cuts[-1]
            for b in cuts:
                p = 16 * b
                if p >= song.N:
                    continue
                t = song.P[p]
                before = [q for q in range(p - 16, p) if t - song.P[q] < need]
                after = [q for q in range(p + 1, min(song.N, p + 16)) if song.P[q] - t < need]
                last = b == ph.bars[-1] + 1
                if last and ph.before == 'drop':
                    before = [q for q in range(p - 16, p) if t - song.P[q] < need or q >= p - 4]
                # rest after the downbeat only when the pick-up into it is worth much more
                if not (last and ph.before != 'same') and S[before].sum() > 1.6 * S[after].sum() + 0.4:
                    self.blocked.update(after)
                else:
                    self.blocked.update(before)
                    self.ends.add(p)

    def run_end(self, p):
        """Last playable pulse before the breath that ends at p."""
        q = p - 1
        while q in self.blocked:
            q -= 1
        return q


def mirror_size(n, opened):
    """The number of hits of a 2-bar block nearest to n that brings both thumbs back to where they can play
    the mirror image: an even number of singles; after an opening double 2, 6, 10 ... of them (else the next
    double finds one thumb up and one down, and the thumbs cannot exchange their parts)."""
    if opened:
        return min(range(3, 40, 4), key=lambda k: abs(k - n))
    return min(range(2, 40, 2), key=lambda k: abs(k - n))


class Rhythm:
    """The hits (pulses) of one level."""

    def __init__(self, song, level, base):
        self.song, self.level, self.base = song, level, base        # base: hits of the level it derives from
        self.R, self.T = V.RULES[level], TASTE[level]
        self.W = np.array(METRIC[level])
        self.W2 = np.array([METRIC[level], METRIC_ANSWER.get(level, METRIC[level])])     # the 2 bars of a mask
        self.res = self.R['grid']
        self.breaths = Breaths(song, level)
        self.first = next(p for p in range(song.N) if song.P[p] >= V.FIRST_NOTE_MIN + 0.01)
        self.last = max(p for p in range(song.N) if song.P[p] <= song.musicEnd - V.FADE_OUT - 0.005)
        self.final = self.final_hit()
        strong = sum(1 for x in V.pulse_strength(song.a) if x >= 0.45) / song.musicEnd
        self.wanted = self.target = min(self.R['sps'], 0.85 * strong) * self.T.get('push', 1.0)
        self.curve = density_curve(song, level)
        self.ceiling = {}                                 # phrase number -> most hits per bar (builds stay under their drop)
        if level in CALM_MIN:                             # the calm parts are calm, not empty
            self.curve = np.maximum(self.curve, CALM_MIN[level])
        self.asked = {}                                   # bar -> hits it was meant to get

    def final_hit(self):
        """The LAST strong sound: the song must not go on at full volume without the player."""
        s, full = self.song, self.song.band['full']
        c = [p for p in range(s.N) if s.P[p] >= s.musicEnd - V.END_WITHIN + 0.05 and p <= self.last and p % 2 == 0]
        top = max(full[p] for p in c)
        strong = [p for p in c if s.acc[p] >= 0.6 and full[p] >= 0.5 * top]
        if not strong:
            return max(c, key=lambda p: s.acc[p] * (1.0 + 0.3 * (p % 8 == 0) + 0.2 * (p % 16 == 0)))
        p = strong[-1]
        return p - 2 if p % 4 and p - 2 in strong and full[p] <= 1.2 * full[p - 2] else p      # on the beat, if as loud

    # -- what may stand next to what ------------------------------------------------
    def usable(self, p):
        """Is there a sound to hit on pulse p, and is it not a moment of rest?"""
        s = self.song
        if p % self.res or not self.first <= p < s.N or p in self.breaths.blocked or self.final - 4 < p != self.final:
            return False                                  # (one beat of rest before the last hit)
        return s.acc[p] >= (self.T['onset'] if p % 2 == 0 else
                            0.35 if self.level == 'expert' and s.kind[p // 16] == 'drop' else 0.45)

    def fits(self, p, has, acc, ctx):
        """May p be added to the hits `has` (a predicate)? acc(p) = strength."""
        lv = self.level
        near = {d for d in (-3, -2, -1, 1, 2, 3) if has(p + d)}
        if lv == 'easy':
            if near & {-3, -1, 1, 3}:
                return False
            for d in near & {-2, 2}:
                if self.song.eighth < 0.240 or not ctx['pairs'] or min(acc(p), acc(p + d)) < 0.5:
                    return False
                if has(p + 2 * d) or has(p - d):
                    return False
                bar = p // 16
                if any(has(q) and has(q + 2) for q in range(16 * bar - 2, 16 * bar + 16)):
                    return False
            return True
        if lv == 'normal':
            if near & {-1, 1}:
                return False
            n = 1
            for d in (-2, 2):
                q = p + d
                while has(q):
                    n, q = n + 1, q + d
            return n <= ctx['eighths']
        if lv == 'hard':
            for d in near & {-1, 1}:
                if not ctx['pairs'] or acc(p) < 0.45 or acc(p + d) < 0.40 or has(p + 2 * d) or has(p - d):
                    return False
                bar = p // 16
                if sum(has(q) and has(q + 1) for q in range(16 * bar - 1, 16 * bar + 16)) >= ctx['pairs']:
                    return False
            return True
        lo, hi = p, p                       # expert: length of the 16th run around p
        while has(lo - 1):
            lo -= 1
        while has(hi + 1):
            hi += 1
        return hi - lo + 1 <= ctx['run']

    def context(self, ph, bar):
        """Local permissions: 16th pairs per bar, longest run, ..."""
        k, i = ph.kind, bar - ph.bars[0]
        busy = k in ('drop', 'verse', 'build')
        pre = bar + 1 in self.song.drops
        return {'pairs': (k == 'drop' and ph.energy >= 0.85) if self.level == 'easy' else
                ({'drop': 2, 'verse': 1, 'build': 2}.get(k, 0) + (1 if pre else 0)),
                'eighths': 6 if busy else 4,
                'run': (3 if k == 'drop' and ph.index == 0 and i < 2 else 4) if busy else 2}

    # -- scores -----------------------------------------------------------------------
    def scores(self, ph):
        """(per bar: strength x metric x lead of the 16 steps), (mean over the phrase, 2-bar mask)."""
        s = self.song
        n = len(ph.bars)
        A = np.zeros((n, 16))
        X = np.zeros((n, 16))
        lead = s.band[ph.lead]
        for j, b in enumerate(ph.bars):
            m = min(16, s.N - 16 * b)
            A[j, :m] = s.acc[16 * b:16 * b + m]
            low = s.band['low'][16 * b:16 * b + m]
            X[j, :m] = np.where(low >= 0.5, 0.22 * low, 0) * (1.0 if self.res == 1 else 0.5) \
                + self.T['lead'] * np.where(lead[16 * b:16 * b + m] >= 0.3, lead[16 * b:16 * b + m], 0)
            X[j, :m] = np.where(A[j, :m] >= self.T['onset'], X[j, :m], 0)
        body = [j for j in range(n) if ph.bars[j] != ph.fill_bar()] or list(range(n))
        G = np.zeros((2, 16))
        XG = np.zeros((2, 16))
        for k in (0, 1):
            js = [j for j in body if j % 2 == k] or [j for j in body]
            G[k], XG[k] = A[js].mean(0), X[js].mean(0)
        G = G / max(1e-9, G.max())
        S = np.zeros((n, 16))
        self.loose = set()                                # loud bars with accents of their own: they do not follow the mask
        for j in range(n):
            lam, W = 0.25 if ph.bars[j] == ph.fill_bar() or ph.bars[j] in s.fills else 0.6, self.W2[j % 2]
            like = A[[i for i in body if i % 2 == j % 2 and i != j] or [j]].mean(0)
            cos = A[j] @ like / (np.linalg.norm(A[j]) * np.linalg.norm(like) + 1e-9)
            if cos < 0.91 and A[j].mean() >= 0.9 * like.mean() and ph.kind in ('drop', 'verse', 'build'):
                lam, W = 0.25, np.where(W > 0, 0.5 + 0.5 * W, 0)
                self.loose.add(ph.bars[j])
            S[j] = (lam * G[j % 2] + (1 - lam) * A[j]) * W + X[j]
        hook = np.zeros((2, 16))                          # regular off-beat hits: of the lead layer, or loud ones
        catchy = {'drop': 1.0, 'verse': 0.7}.get(ph.kind, 0.4) * (1.6 if s.feel == 'dembow' else 1.0)
        for k in (0, 1):
            js = [j for j in body if j % 2 == k] or body
            L = np.array([np.maximum(np.pad(lead[16 * ph.bars[j]:16 * ph.bars[j] + 16], (0, 16))[:16], 0.75 * A[j]) for j in js])
            hook[k] = np.where((L >= 0.45).mean(0) >= 0.6, SYNCOPATION * catchy, 0.0)
        M = G * self.W2 + XG + hook
        S = S + hook[np.arange(n) % 2] * (A >= 0.45)
        return S, M, G

    def same_groove(self, ph, G):
        a, b = self.groove.ravel(), G.ravel()
        return ph.kind == self.song.kind[ph.bars[0] - 1] and a @ b > 0.90 * np.linalg.norm(a) * np.linalg.norm(b)

    def mask_order(self, M, G, ph, have):
        """All 32 steps of the 2-bar mask in the order in which they join it (`have` first)."""
        order = list(have)
        chosen = set(have)
        ctx = self.context(ph, ph.bars[len(ph.bars) // 2])
        flat, g = M.ravel(), G.ravel()
        cands = sorted((k for k in range(0, 32, self.res) if k not in chosen and g[k] > 0.2),
                       key=lambda k: (-flat[k], k))
        while cands:                                    # the two bars of the mask fill up side by side
            n = [sum(1 for q in chosen if q // 16 == i) for i in (0, 1)]
            uneven = 0.18 if min(n) >= 2 else 0.60
            k = max(cands, key=lambda k: (flat[k] - uneven * max(0, n[k // 16] - n[1 - k // 16]), -k))
            cands.remove(k)
            if self.fits(k, lambda q: q % 32 in chosen, lambda q: max(0.46, float(g[q % 32])), ctx):
                chosen.add(k)
                order.append(k)
        return order

    # -- selection --------------------------------------------------------------------
    def build(self):
        """Choose the hits; the quota is scaled until the song's average density is right."""
        scale, best = 1.0, None
        self.set_ceilings(self.select(scale))
        for _ in range(6):
            hits = self.select(scale)
            self.set_ceilings(hits)
            span = self.song.P[max(hits)] - self.song.P[min(hits)]
            swings = len(hits) * (1 + self.T['doubles'] * 0.62)
            got = swings / span
            err = abs(got - self.target)
            if best is None or err < best[0] - 1e-6:
                best = (err, hits)
            if err < 0.02 * self.target:
                break
            scale = clamp(scale * self.target / got, 0.7, 1.7)
        self.hits = best[1]
        return self

    def set_ceilings(self, hits):
        """What leads to a drop is never denser than the drop itself (where the music of the drop is sparse)."""
        top = None
        for i in range(len(self.song.phrases) - 1, -1, -1):
            ph = self.song.phrases[i]
            if ph.kind == 'drop':
                n = sum(1 for p in hits if ph.bars[0] <= p // 16 <= ph.bars[-1]) / len(ph.bars)
                top = n if top is None or ph.before != 'same' else max(top, n)
            self.ceiling[i] = top if ph.kind != 'drop' else None

    def wanted_hits(self, i, ph, per_bar):
        """Hits per bar for a phrase, kept between the level below and the level above."""
        w = np.array([per_bar[b] for b in ph.bars])
        w[-1] += 0.6 if ph.fill_bar() is not None and ph.kind == 'drop' else 0
        lo, hi = 0.0, 1e9
        if self.base:
            own = sum(1 for p in self.base if ph.bars[0] <= p // 16 <= ph.bars[-1])
            lo, hi = (own * (1.25 if ph.kind == 'drop' else 1.2), hi) if self.level == 'expert' else (0, own / STEP_UP)
        if self.ceiling.get(i):
            w = np.minimum(w, self.ceiling[i])
        return w * clamp(1.0, lo / w.sum(), max(lo, hi) / w.sum())

    def select(self, scale):
        s, lv = self.song, self.level
        base = self.base
        per_bar = self.target * scale * s.barDur * self.curve / (1 + self.T['doubles'] * 0.62)
        chosen = set()

        usable = self.usable

        def add(p, ctx):
            if p in chosen or not usable(p) or not self.fits(p, chosen.__contains__, s.strength, ctx):
                return False
            chosen.add(p)
            return True

        if lv == 'expert':
            chosen |= {p for p in base if usable(p)}
        # the bones: downbeats of drops and sections, impacts, the last hit
        for ph in s.phrases:
            for j, b in enumerate(ph.bars):
                p = 16 * b
                if p < s.N and usable(p) and ((j == 0 and s.acc[p] >= 0.4) or (ph.kind == 'drop' and s.acc[p] >= 0.5)):
                    chosen.add(p)
        for p in s.impacts:
            if usable(p) and s.acc[p] >= 0.35:
                add(p, {'pairs': 0, 'run': 1, 'eighths': 1})
        chosen.add(self.final)
        for i, ph in enumerate(s.phrases):
            S, M, G = self.scores(ph)
            if lv == 'easy' or lv == 'normal':          # only what the level above plays (normal: almost only)
                pen = 0.9 if lv == 'normal' else 9.0
                for j, b in enumerate(ph.bars):
                    for k in range(16):
                        if 16 * b + k not in base:
                            S[j, k] -= pen
                for h in (0, 1):
                    js = [j for j in range(len(ph.bars)) if j % 2 == h and ph.bars[j] != ph.fill_bar()] or [0]
                    share = np.mean([[16 * ph.bars[j] + k in base for k in range(16)] for j in js], axis=0)
                    M[h] -= pen * (1 - share)
                    G[h] = np.where(share > 0.3, G[h], 0 if lv == 'easy' else G[h] * 0.5)
            have = []
            if lv == 'expert':                           # the mask starts from what hard plays in this phrase
                for k in range(32):
                    js = [j for j in range(len(ph.bars)) if j % 2 == k // 16]
                    if js and np.mean([16 * ph.bars[j] + k % 16 in base for j in js]) > 0.5:
                        have.append(k)
            if ph.index and self.same_groove(ph, G):    # the section goes on: keep its mask
                order = self.order
            else:
                order = self.mask_order(M, G, ph, have)
            self.order, self.groove = order, G
            opened = lv in ('hard', 'expert') and ph.kind == 'drop'         # its blocks open with a double
            want = self.wanted_hits(i, ph, per_bar)
            self.asked.update(zip(ph.bars, want))
            carry, size = 0.0, 0
            for j, b in enumerate(ph.bars):              # what one bar could not take goes on to the next ones
                if j % 2 == 0:
                    size, got = mirror_size(2 * want[j] + carry, opened), 0
                n = self.fill_bar(ph, j, b, S, order, want[j], size, chosen, add)
                got += n
                if j % 2 and b != ph.fill_bar() and b not in s.lag:      # the mask had no sound in one of the two bars
                    n += self.top_up(ph, S, size - got, chosen, add, (j - 1, j))
                carry += want[j] - n
            self.top_up(ph, S, int(round(carry)), chosen, add)
        if lv == 'expert':
            self.add_runs(chosen, usable)
        return self.shape_start(chosen)

    def fill_bar(self, ph, j, b, S, order, want, size, chosen, add):
        """Choose the hits of one bar; returns how many it has. size: hits of the 2-bar block."""
        ctx = self.context(ph, b)
        lag = self.song.lag.get(b)
        fill = b == ph.fill_bar() or b in self.loose
        if lag:                                          # second pass: the same rhythm, denser ending
            first = sorted(q for q in chosen if (b - lag) * 16 <= q < (b - lag + 1) * 16)
            want = max(want, len(first))
            for p in first:
                add(p + 16 * lag, ctx)
            if fill:
                want += 0.7
        here = lambda: sum(1 for q in range(16 * b, 16 * b + 16) if q in chosen)
        if not fill and not lag:
            for k in order[:size]:                       # the bars of a pair share the 2-bar quota
                if k // 16 == j % 2:
                    add(16 * b + k % 16, ctx)
        cnt = here()
        quota = int(round(want)) if fill or lag else int(want - 0.9)       # the mask is the figure; few extras
        for k in sorted(range(16), key=lambda k: (-S[j, k], k)):
            if cnt >= quota or S[j, k] <= 0.12:
                break
            cnt += add(16 * b + k, ctx)
        return cnt

    def top_up(self, ph, S, need, chosen, add, bars=None):
        """Add the next strongest sounds of the phrase (or of some of its bars), a step of the 2-bar mask at a time,
        until it is full enough. Returns how many were added."""
        tried, wanted = set(), need
        while need > 0:
            best = None
            for k in range(0, 32, self.res):
                js = [j for j in bars or range(len(ph.bars)) if j % 2 == k // 16 and 16 * ph.bars[j] + k % 16 not in chosen
                      and S[j, k % 16] > 0.12]
                if js and k not in tried:
                    v = float(np.mean([S[j, k % 16] for j in js])) * (1 + 0.1 * len(js))
                    if best is None or v > best[0]:
                        best = (v, k, js)
            if best is None:
                break
            _, k, js = best
            tried.add(k)
            for j in sorted(js, key=lambda j: -S[j, k % 16]):
                if need > 0 and add(16 * ph.bars[j] + k % 16, self.context(ph, ph.bars[j])):
                    need -= 1
        return max(0, wanted - need)

    def add_runs(self, chosen, usable):
        """Expert: bars where the music plays sixteenths end in a run of 5-8 hits, then at least a beat of rest."""
        s = self.song
        strong = lambda q: usable(q) and s.acc[q] >= 0.45

        def place(e, longest):
            """A run whose last hit is pulse e, if the sounds are there."""
            n = 0
            while n < longest and strong(e - n):
                n += 1
            if n >= 5 and (e - n + 1) % 2 and n > 5:     # start on an 8th
                n -= 1
            if n < 5:
                return False
            chosen.update(range(e - n + 1, e + 1))
            for q in (e - n, e - n - 1, e + 1, e + 2, e + 3):       # room before and after: it can be read
                if q % 16:
                    chosen.discard(q)
            return True

        for ph in s.phrases:
            if ph.kind not in ('drop', 'build', 'verse') or len(ph.bars) < 2:
                continue
            for j, b in enumerate(ph.bars):
                if j % 2 == 0 or (ph.kind == 'drop' and ph.index == 0 and j < 2):
                    continue
                end = 16 * (b + 1)
                if end in self.breaths.ends:             # into the breath
                    place(self.breaths.run_end(end), 8)
                elif ph.kind != 'verse' and end + 1 < s.N:
                    place(end - 4, 6)                    # up to the last beat of the bar

    def shape_start(self, chosen):
        """First four hits: at least a beat apart; the first 8 beats stay light."""
        s = self.song
        hits = sorted(chosen)
        lim = s.P[self.first] + max(0.0, 5.0 - s.P[self.first]) - 0.05
        head = [p for p in hits if s.P[p] <= lim]
        start = min(head, key=lambda p: (p % 4 != 0, p % 8 != 0 if self.res == 2 else 0, p)) if head else hits[0]
        hits = [p for p in hits if p >= start]
        beat = 0.985 * 2 * s.eighth
        out = [hits[0]]
        while len(out) < 4:                              # a clear hit in every bar, on a beat if possible
            ahead = [p for p in range(out[-1] + 1, out[-1] + 17) if s.P[p] - s.P[out[-1]] >= beat]
            c = [p for p in ahead if p in chosen and (p % 4 == 0 or s.acc[p] >= 0.6)] \
                or [p for p in ahead if p % 4 == 0 and s.acc[p] >= 0.2 and p not in self.breaths.blocked
                    and (self.level == 'hard' or p in (self.base or ()))] \
                or [p for p in hits if p > out[-1] and s.P[p] - s.P[out[-1]] >= beat]
            out.append(c[0] if c[0] in chosen else max(c, key=lambda p: s.acc[p]))
        out += [p for p in hits if p > out[-1]]
        end8 = s.P[out[0]] + 4 * s.eighth * 4
        cap = max(3, int(0.60 * self.wanted * (end8 - s.P[out[0]]) + 0.5))
        early = [p for p in out if s.P[p] < end8 - 0.02]
        while len(early) > cap:
            v = min(early[min(4, cap):], key=lambda p: s.acc[p] * self.W[p % 16])
            early.remove(v)
            out.remove(v)
        return set(out)


# ---------------------------------------------------------------------------
# 3. Accents: which hits are doubles, chains, stacks
# ---------------------------------------------------------------------------
class Hit:
    """One moment of a chart: a swing, or a double (two swings)."""
    __slots__ = ('p', 't', 'kind', 'links', 'hands', 'state', 'acc', 'row', 'accent', 'run', 'tabu', 'opening',
                 'down', 'noise', 'whole', 'parity')

    def __init__(self, song, p):
        self.p, self.t = p, float(song.P[p])
        self.kind = 'single'                # single | double | chain | stack
        self.links = 1                      # chain: most links allowed here
        self.hands = ''
        self.state = {}                     # thumb -> state index
        self.acc, self.row = float(song.acc[p]), float(song.pitchRow[p])
        self.accent = False                 # a strong single: may be a big move
        self.run = 0                        # expert: length of the 16th run it belongs to
        self.tabu = {}
        self.opening = False
        self.parity = {}                    # thumb -> 0 a stroke down, 1 up (as planned with the hands)
        self.whole = False                  # the chain must have all its links
        self.down = 0.0                     # > 0: a double that wants to go down (drops, last hit)

    def shape(self):
        return {'double': 'single', 'chain': 'chain%d' % self.links}.get(self.kind, self.kind)

    def dur(self):
        return 0.0 if self.kind != 'chain' else 0.12 if self.links == 3 else 0.07

    def end(self):
        return self.t + self.dur()


def accent_ranks(song):
    """{kind: {pulse: priority}} for the whole song, the same for all levels."""
    s, st = song, song.strength
    double, chain, stack = {}, {}, {}
    loud = V.pulse_strength(s.a)
    big = lambda p: 2.2 * loud[p] ** 3 if p < len(loud) else 0.0            # doubles sit on the loudest sounds

    def put(d, p, pr):
        if 0 <= p < s.N and s.acc[p] >= 0.25:
            d[p] = max(d.get(p, -9), pr)

    mid = s.band['mid']
    for ph in s.phrases:
        for j, b in enumerate(ph.bars):
            p = 16 * b
            if p >= s.N:
                continue
            if j == 0 and ph.index == 0:
                put(double, p, (9.0 if ph.kind == 'drop' else 1.2) + big(p))
            elif j == 0 and ph.kind == 'drop':
                put(double, p, 2.6 + big(p))
            elif ph.kind == 'drop' and st(p) >= 0.5:
                put(double, p, 0.9 + big(p) + (0.7 if j % 4 == 0 else 0.5 if j % 2 == 0 else 0))
            for k in (4, 8, 12):                    # snares: doubles in the odd bars, stacks in the others
                if ph.kind == 'drop' and p + k < s.N and mid[p + k] >= 0.6:
                    if j % 2:
                        put(double, p + k, 0.6 + big(p + k) + (0.2 if k == 8 else 0))
                    put(stack, p + k, mid[p + k] + 0.3 * (j % 4 == 2) + 0.2 * ph.energy)
            if b in s.fills:
                for k in (8, 10, 12, 14):
                    put(chain, p + k, 2.0 + st(p + k))
            if ph.kind in ('drop', 'verse', 'build'):
                for k in range(14):                 # stutters: three strong 16ths in a row
                    if min(st(p + k), st(p + k + 1), st(p + k + 2)) >= 0.45:
                        put(chain, p + k, 1.0 + (st(p + k) + st(p + k + 1) + st(p + k + 2)) / 3
                            + 0.5 * (j % 4 == 3) + 0.3 * (k >= 8) - 0.4 * (k % 2))
    for p in s.impacts:
        put(double, p, 6.0 + st(p))
    for bu in s.a['bursts']:                        # rolls
        w = 3.0 if bu['band'] in ('mid', 'high') else 2.0 if bu['grid'] in ('32nd', '16t') else 1.2
        if bu['strength'] < 0.4:
            continue
        t = bu['t0']
        while t < bu['t1'] - 0.1 or t == bu['t0']:
            p = s.pulse(t)
            if abs(s.P[p] - t) < 0.05:
                put(chain, p, w + bu['strength'] - 0.5 * (p % 2))
            t += 4 * s.eighth
    return {'double': double, 'chain': chain, 'stack': stack}


def choose_accents(song, level, rhythm, ranks, base):
    """Turn hits into Hit objects with a kind. base: {pulse: kind} of the level this one comes from."""
    R, T = V.RULES[level], TASTE[level]
    hits = {p: Hit(song, p) for p in sorted(rhythm.hits)}
    base = base or {}
    per90 = song.musicEnd / 90.0
    order = sorted(hits)
    opening = set(order[:4])
    ends = rhythm.breaths.ends
    protected = {song.pulse(e['t']) for e in song.a['events'] if e['type'] in ('drop', 'impact')} | {rhythm.final}

    def around(p):
        ks = sorted(hits)
        i = ks.index(p)
        return (hits[ks[i - 1]] if i else None), (hits[ks[i + 1]] if i + 1 < len(ks) else None)

    # a drop with few sounds (half-time): expert has no more hits than hard, so more of them are big
    thin = set()
    if level == 'expert':
        for ph in song.phrases:
            n = [sum(1 for p in ps if ph.bars[0] <= p // 16 <= ph.bars[-1]) for ps in (hits, rhythm.base)]
            if ph.kind == 'drop' and n[0] < 1.25 * n[1]:
                thin.update(ph.bars)
    big = {p for b in thin for p in (16 * b, 16 * b + 8)}       # kick and snare

    # -- doubles
    free = max(R['doubleFree'], R['handGap']) - 0.008
    n_extra = 1.6 * T['chains'] * per90 + T['stacks'] * per90
    share = min(R['doublePct'][1] / 100.0, T['doubles'] + 0.10 * len(thin) / song.nbars)
    want = int(round(share * (len(hits) + n_extra) / (2 - share)))
    sep = {'easy': 4.0, 'normal': 2.4, 'hard': 1.2, 'expert': 0.9}[level]
    rank = {p: v + (1.5 if p in big else 0) for p, v in ranks['double'].items() if p in hits and p not in opening}
    rank[rhythm.final] = 99.0
    taken = []
    while rank and len(taken) < want:
        def score(p):
            near = [q for q in hits if q != p and abs(hits[q].t - hits[p].t) < free]
            if any(q in protected or q in taken or q in opening for q in near) or (level == 'easy' and len(near) > 1):
                return -9
            lag = 16 * song.lag.get(p // 16, 999)
            return rank[p] - (2.5 if p in big else 1.1) * sum(hits[q].acc for q in near) + (1.5 if base.get(p) == 'double' else 0) \
                - (0.5 if p - lag in taken and rank[p] < 3 else 0)
        p = max(sorted(rank), key=score)
        if score(p) < 0:
            break
        rank.pop(p)
        if p not in protected and any(abs(hits[p].t - hits[q].t) < (min(sep, 0.8) if p in big else sep) for q in taken):
            continue
        for q in [q for q in hits if q != p and abs(hits[q].t - hits[p].t) < free]:
            del hits[q]
            rank.pop(q, None)
        hits[p].kind = 'double'
        taken.append(p)
    for p in taken:
        if p == rhythm.final or p in protected and p % 16 == 0 and song.kind[p // 16] == 'drop':
            hits[p].down = 12.0                             # the heaviest hits: the strokes before them fit in

    # -- chains
    want = int(round(min(R['chains90'][1] - 1, T['chains'] + 12 * len(thin) / song.nbars) * per90))
    first = sorted(hits)[R['chainFirst'] + 2]
    rank = {p: v for p, v in ranks['chain'].items() if p in hits and p > first}
    for e in ends:                                       # the gesture that closes a phrase
        prev = [p for p in hits if e - 16 <= p < e]
        if prev and prev[-1] > first:
            q = max(prev)
            into_drop = song.kind[min(song.nbars - 1, e // 16)] == 'drop' and song.kind[e // 16 - 1] != 'drop'
            rank[q] = max(rank.get(q, 0), 2.2 + hits[q].acc + 1.2 * into_drop)
    sep = {'easy': 8.0, 'normal': 4.0, 'hard': 1.2, 'expert': 0.9}[level]
    chains = []

    def links_at(p):
        """Most links a chain may have here (0 = no chain)."""
        h = hits[p]
        if h.kind != 'single' or p % R['grid']:
            return 0
        a, b = around(p)
        if a and p - 1 == a.p and p - 2 in hits and p + 1 in hits:
            return 0
        for n, dur in ((3, 0.12), (2, 0.07)):
            if n > R['chainLinks'][1]:
                continue
            if b is None:
                return n
            gap = b.t - h.t
            need = dur + (max(R['doubleFree'], R['chainGap']) if b.kind == 'double' else 0.09)
            if b.p in ends and gap >= R['breather'][0] - 0.01:
                need = max(need, dur + R['breather'][0] - 0.01)
                if song.kind[b.p // 16] == 'drop' and song.kind[b.p // 16 - 1] != 'drop':
                    need = max(need, dur + 2 * song.eighth - 0.01)
            if gap >= need:
                return n
        return 0

    while rank and len(chains) < want:
        def score(p):
            lag = 16 * song.lag.get(p // 16, 999)
            near = sum(1 for q in chains if abs(hits[q].t - hits[p].t) < 3.0)
            riff = 0.6 * (p - 32 in chains or p + 32 in chains)      # a chain that comes back is a figure
            return rank[p] + riff + (1.5 if base.get(p) == 'chain' else 0) - 0.5 * near - (0.8 if p - lag in chains or p + lag in chains else 0) \
                - (0.6 * hits[p + 1].acc if p + 1 in hits else 0)
        p = max(sorted(rank), key=score)
        rank.pop(p)
        if any(abs(hits[p].t - hits[q].t) < sep for q in chains) or p in opening:
            continue
        if p + 1 < song.N and song.vol[p + 1] > 1.5 * song.vol[p]:      # the louder of two neighbours carries the figure
            continue
        if p + 1 in hits and level in ('hard', 'expert'):
            if p + 1 in protected or p + 1 in base or hits[p + 1].kind != 'single' or p + 2 in hits and p - 1 in hits:
                continue
            dropped = hits.pop(p + 1)
            n = links_at(p)
            if not n:
                hits[p + 1] = dropped
                continue
            rank.pop(p + 1, None)
        n = links_at(p)
        if n:
            hits[p].kind, hits[p].links = 'chain', n
            chains.append(p)
    introduce_long_chain(song, hits, chains, first, protected | opening)

    # -- stacks
    want = int(math.floor(min(R['stacks90'], T['stacks'] + 12.0 * len(thin) / song.nbars) * per90))
    rank = {p: v + (0.8 if p in big else 0) for p, v in ranks['stack'].items() if p in hits and p > first and hits[p].kind == 'single'
            and p - 1 not in hits and p + 1 not in hits}
    stacks = []
    for p in sorted(rank, key=lambda p: (-(rank[p] + (1.0 if base.get(p) == 'stack' else 0)), p)):
        if len(stacks) < want and all(abs(hits[p].t - hits[q].t) >= 3.0 for q in stacks):
            hits[p].kind = 'stack'
            stacks.append(p)

    if level == 'expert':
        refill_drops(song, hits, rhythm)
    settle_blocks(song, level, hits, protected | opening, rhythm)
    out = [hits[p] for p in sorted(hits)]
    if level in ('easy', 'normal'):
        close_holes(song, level, out, rhythm)
    limit_density(song, out, level, protected | opening, rhythm)
    never_easier(song, out, protected | opening)
    if level in ('easy', 'normal'):
        close_holes(song, level, out, rhythm)
    for h in out[:4]:
        h.opening = True
    mark_runs(out, level)
    singles = [h for h in out if h.kind == 'single' and not h.opening and not h.run]
    W = METRIC[level]
    singles.sort(key=lambda h: -h.acc * W[h.p % 16])
    for h in singles[:int(0.16 * len(singles))]:
        h.accent = True
    return out


def free_places(song, level, hits, rhythm, a, b):
    """Pulses in [a, b) where one more single would be legal and stands on a good sound. hits: {pulse: Hit}."""
    W, R, out = METRIC[level], V.RULES[level], []
    for p in range(a, b):
        if p in hits or not rhythm.usable(p) or song.acc[p] * W[p % 16] < (0.18 if level == 'expert' else 0.30) \
                or level in ('easy', 'normal') and p not in rhythm.base:
            continue
        ctx = rhythm.context(next(ph for ph in song.phrases if p // 16 in ph.bars), p // 16)
        if any(all(p - k - i in hits for i in range(5)) for k in (1, 2, 3)) or not rhythm.fits(p, hits.__contains__, song.strength, ctx):
            continue                                        # (rest after a run)
        for h in (hits[q] for q in range(p - 8, p + 9) if q in hits):
            need = max(R['doubleFree'], R['hitGap']) if h.kind == 'double' else R['hitGap']
            gap = h.t - song.P[p] if h.p > p else song.P[p] - h.end() - (R['chainGap'] - R['handGap'] if h.kind == 'chain' else 0)
            if gap < need - 0.008:
                break
        else:
            out.append(p)
    return out


def echoes(p, hits):
    """How many of the bars two before and two after have a hit at the same step."""
    return (p - 32 in hits) + (p + 32 in hits)


def refill_drops(song, hits, rhythm):
    """Expert: big accents push out their neighbours; a drop still gets its 1.25 x the hits of hard, if there are sounds."""
    for ph in song.phrases:
        if ph.kind != 'drop':
            continue
        a, b = 16 * ph.bars[0], 16 * ph.bars[-1] + 16
        need = 1.25 * sum(1 for p in rhythm.base if a <= p < b) - sum(1 for p in hits if a <= p < b)
        while need >= 0.5:
            free = free_places(song, 'expert', hits, rhythm, a + 4, b)
            if not free:
                break
            bar = lambda p: sum(1 for q in range(p - p % 16, p - p % 16 + 16) if q in hits)
            p = max(free, key=lambda p: (song.acc[p] * METRIC['expert'][p % 16] + 0.15 * echoes(p, hits) - 0.08 * bar(p), -p))
            hits[p] = Hit(song, p)
            need -= 1


def settle_blocks(song, level, hits, protected, rhythm):
    """Blocks that will be mirrored need an even number of single swings (see mirror_size): where the accents
    changed the count, one more sound joins if the block has too few hits, else the weakest step leaves."""
    W, start = METRIC[level], sorted(hits)[3] + 4            # (the opening stays as it is)
    for ph in song.phrases:
        blocks = [ph.bars[i:i + 2] for i in range(0, len(ph.bars), 2)]
        blocks = [bl for bl in blocks if len(bl) == 2 and ph.fill_bar() not in bl]
        if not blocks:
            continue
        odd = []
        for bl in blocks:
            own = [h for h in hits.values() if h.p // 16 in bl and h.kind != 'double']
            if len(own) % 2:
                odd.append((bl, own))
        for bl, own in odd:
            here = sum(1 for p in hits if p // 16 in bl)
            if here < sum(rhythm.asked.get(b, 0) for b in bl) + 0.5:
                free = [p for p in free_places(song, level, hits, rhythm, 16 * bl[0], 16 * bl[1] + 16) if p > start]
                if free:
                    p = max(free, key=lambda p: (song.acc[p] * W[p % 16] + 0.15 * echoes(p, hits), -p))
                    hits[p] = Hit(song, p)
                    continue
            ks = sorted(hits)
            loose = [h for h in own if h.kind == 'single' and h.p not in protected and h.p % 16 and not leaves_hole(level, [hits[k] for k in ks], h)]
            if len(own) < 4 or not loose:
                continue
            if level == 'expert' and ph.kind == 'drop' and here - 1 < 1.25 * sum(1 for p in rhythm.base if p // 16 in bl):
                continue                                    # a thin drop needs every hit it has

            def loss(h):
                others = sum(1 for b2, o2 in odd if any(x.p - 16 * b2[0] == h.p - 16 * bl[0] for x in o2))
                return h.acc * W[h.p % 16] - 0.12 * others + 0.1 * echoes(h.p, hits) + (1.0 if level == 'expert' and h.p in rhythm.base else 0.0)
            del hits[min(loose, key=loss).p]


def leaves_hole(level, hits, h):
    """Would the player wait too long without hit h?"""
    i = hits.index(h)
    return 0 < i < len(hits) - 1 and hits[i + 1].t - hits[i - 1].t > HOLE[level]


def introduce_long_chain(song, hits, chains, first, keep):
    """The first chain of 3 links stands alone, early in the song; before it only pairs."""
    ks = sorted(hits)

    def alone(p):
        i = ks.index(p)
        a, b = hits[ks[i - 1]], hits[ks[i + 1]] if i + 1 < len(ks) else None
        return hits[p].t - a.end() >= 0.60 and (b is None or b.t - hits[p].t - 0.12 >= 0.60)

    limit = 0.35 * song.musicEnd
    good = [p for p in sorted(chains) if hits[p].links == 3 and alone(p) and hits[p].t < limit]
    if not good and any(hits[p].links == 3 for p in chains):
        near = lambda p: [q for q in ks if q != p and -0.61 < hits[q].t - hits[p].t < 0.73]
        lead_in = {b - k for b in range(1, song.nbars) if song.kind[b] == 'drop' != song.kind[b - 1] for k in (1, 2)}
        free = [p for p in ks[1:] if first < p and hits[p].t < limit and hits[p].kind in ('single', 'chain') and p // 16 not in lead_in
                and all(hits[q].kind != 'double' and q not in keep and q % 16 for q in near(p))]
        if free:                                            # make room around the best place
            p = max(free, key=lambda p: (hits[p].acc + 0.5 * (hits[p].kind == 'chain') - 0.6 * len(near(p)), -p))
            for q in near(p):
                del hits[q]
                if q in chains:
                    chains.remove(q)
            if hits[p].kind == 'single':
                chains.append(p)
            hits[p].kind, hits[p].links = 'chain', 3
            good = [p]
    start = good[0] if good else 10 ** 9
    if good:
        hits[start].whole = True
    for p in chains:
        if p < start and good:
            hits[p].links = 2


class Effort:
    """The curve of effort of a list of hits: where are there too many swings?"""

    def __init__(self, song, level, hits):
        self.R, self.level, self.drops = V.RULES[level], level, song.dropTimes
        self.at = np.array([h.t for h in hits])
        self.ts = np.array([h.t for h in hits for _ in range(2 if h.kind == 'double' else 1)])      # one per swing
        self.n = np.array([self.count(t) for t in self.ts])
        self.end = self.ts[-1]
        self.avg = (len(self.ts) - 1) / (self.end - self.ts[0])

    def count(self, t, w=4.0, x=None):
        x = self.ts if x is None else x
        return int(np.searchsorted(x, t + w - 1e-6) - np.searchsorted(x, t - 1e-6))

    def limits(self):
        """The first stretch over a hard limit: (from, to), or None."""
        i = int(np.argmax(self.n))
        if self.n[i] > TASTE[self.level]['peak'] * 4 + 1e-6:
            return self.ts[i], self.ts[i] + 4.0
        start = None                                            # no long stay near the limit
        for t, k in zip(self.ts, self.n):
            if k >= 0.85 * self.R['peak'] * 4 - 1e-6:
                start = t if start is None else start
                if t - start > 6.0:
                    return t, t + 4.0
            elif start is not None and t - start > 0.6:
                start = None
        for t in self.at:                                       # too many hits on the screen
            if self.count(t, LEADS[self.level], self.at) > self.R['queue']:
                return t, t + LEADS[self.level]
        return None

    def wishes(self):
        """Stretches that make the curve ugly: [(rule, time, from, to)]."""
        out, ts, end = [], self.ts, self.end
        hot = [t for t, k in zip(ts, self.n) if k / 4.0 > 1.35 * self.avg]
        for t, after in zip(hot, hot[1:] + [1e9]):              # after a peak, four calmer seconds
            if after - t > 4.0 and t + 8.0 < end and self.count(t + 4.0) / 4.0 > 1.04 * self.avg:
                out.append(('relief', t, t, t + 4.0))
        for t in ts:                                            # no sudden jumps, except into a drop
            if t - 4.0 >= ts[0] - 1e-6 and self.count(t) > 1.5 * max(self.count(t - 4.0), 3) + 1 \
                    and not any(abs(t - x) <= 4.0 for x in self.drops):
                out.append(('jump', t, t, t + 4.0))
        tail = [t for t in ts if t + 4.0 > end - 6.0]           # the peak is not at the very end
        k = max(self.count(t) for t in tail)
        if k >= self.n.max():
            t = max(tail, key=self.count)
            out.append(('end', t, t, t + 4.0))
        return out


def limit_density(song, hits, level, protected, rhythm):
    """Shape the curve of effort by taking out the weakest plain singles where it is too high."""
    W = METRIC['hard']

    def weakest(hits, t0, t1, must=False):
        pulses = {h.p for h in hits}

        def worth(h):                       # hits that belong to no repetition go first; second passes stay full
            keep = 1.0 + 0.35 * ((h.p - 32 in pulses) + (h.p + 32 in pulses)) + 0.5 * (h.p // 16 in song.lag) \
                + 0.4 * (h.t >= song.lastDropT) + 0.5 * (level == 'expert' and h.p in rhythm.base)
            return h.acc * W[h.p % 16] * keep
        win = [h for h in hits if t0 - 1e-6 <= h.t < t1 and h.kind == 'single' and h.p not in protected]
        win = [h for h in win if not leaves_hole(level, hits, h)] or (win if must else [])
        return min(win, key=lambda h: (worth(h), -h.t)) if win else None

    while True:
        spot = Effort(song, level, hits).limits()
        h = weakest(hits, *spot, must=True) if spot else None
        if h is None:
            break
        hits.remove(h)
    given_up = []
    while True:                                                 # wishes: three hits each at most
        spots = [w for w in Effort(song, level, hits).wishes()
                 if not any(w[0] == r and abs(w[1] - t) < 3.0 for r, t in given_up)]
        if not spots:
            return
        rule, t, t0, t1 = spots[0]
        if rule == 'jump':                                      # a thin moment before it: rather fill that one
            at = {h.p: h for h in hits}
            free = [p for p in free_places(song, level, at, rhythm, song.pulse(t0 - 4.0), song.pulse(t0)) if p > hits[3].p + 4]
            if free:
                p = max(free, key=lambda p: (song.acc[p] * W[p % 16], -p))
                trial = sorted(hits + [Hit(song, p)], key=lambda h: h.p)
                if len(Effort(song, level, trial).wishes()) < len(spots) + len(given_up) and Effort(song, level, trial).limits() is None:
                    hits[:] = trial
                    continue
        trial, solved = list(hits), False
        for _ in range(3):
            h = weakest(trial, t0, t1)
            if h is None:
                break
            trial.remove(h)
            if not any(w[0] == rule and abs(w[1] - t) < 3.0 for w in Effort(song, level, trial).wishes()):
                solved = True
                break
        if solved:
            hits[:] = trial
        given_up.append((rule, t))


def never_easier(song, hits, protected):
    """A second pass has at least as many swings as the first: else the first one gives some up."""
    for r in V.find_repeats(song.a):
        lag = 16 * r['lag']
        while True:
            later = [h for h in hits if r['b0'] <= h.p // 16 <= r['b1']]
            first = [h for h in hits if r['b0'] <= (h.p + lag) // 16 <= r['b1']]
            size = lambda hs: sum(2 if h.kind == 'double' else 1 for h in hs)
            again = {h.p - lag for h in later}
            loose = [h for h in first if h.kind == 'single' and h.p not in again and h.p not in protected and not h.opening
                     and h.p // 16 not in song.lag]
            if size(later) >= size(first) or not loose:
                break
            hits.remove(min(loose, key=lambda h: (h.acc, h.p)))


def close_holes(song, level, hits, rhythm):
    """Easy and normal: nobody waits more than 2 s (1.4 s in a drop) once the song is going: the strongest hit of
    the level above steps in."""
    W, i = METRIC[level], 0
    while i + 1 < len(hits):
        a, b = hits[i], hits[i + 1]
        lim = 1.45 if song.kind[a.p // 16] == 'drop' and song.kind[b.p // 16] == 'drop' else 2.05
        free = [p for p in rhythm.base if p % 2 == 0 and song.P[p] - a.end() >= 0.62 and b.t - song.P[p] >= 0.62
                and p not in rhythm.breaths.blocked]
        if b.t - a.t > lim and free:
            mid = (a.t + b.t) / 2
            hits.insert(i + 1, Hit(song, max(free, key=lambda p: (song.acc[p] * W[p % 16] - 0.2 * abs(song.P[p] - mid), -p))))
        else:
            i += 1


def mark_runs(hits, level):
    for h in hits:
        h.run = 0
    if level != 'expert':
        return
    i = 0
    while i < len(hits):
        j = i
        while j + 1 < len(hits) and hits[j + 1].p == hits[j].p + 1:
            j += 1
        if j - i >= 2:
            for h in hits[i:j + 1]:
                h.run = j - i + 1
        i = j + 1


# ---------------------------------------------------------------------------
# 4. The plan of the figures: who echoes whom
# ---------------------------------------------------------------------------
# A slot is (x, row): x 0 = the thumb's outer lane, 1 = the inner one. Directions as this thumb feels them:
# O = outward (left for the left thumb), I = inward. The right thumb is the mirror image, so that one
# table serves both. TEMPLATES: motif = the strokes one thumb goes round and round.
TEMPLATES = {
    'step':   'D01 U02',                            # down in the middle, up at the top
    'ladder': 'D02 U01 D01 U02',
    'low':    'D00 U01 D01 U02',
    'fan':    'D01 UO02 D01 UI11',                  # one hub, changing exits
    'open':   'U01 DO01 U02 DI11',
    'slash':  'DI01 UO02',                          # one diagonal line
    'slash2': 'DI11 UO01 DI01 UO02',
    'cross':  'DO01 UI11',
    'cross2': 'DO00 UI11 DO01 UI01',
    'sweep':  'O01 I01',
    'sweep2': 'O01 I11',
    'swing':  'O01 DI01 UO02 I01',                  # a figure of eight lying down
    'wave':   'D01 UI11 O01 DI01 U02 DO01',
    'wheel':  'D01 UO02 I01 DO01 U02 DI01 O01 UI11',    # turns by 45 degrees each stroke
    'hammer': 'D02 U00 D02 U01',                    # big moves
}
# (motif of the thumb that opens the bar, motif of the answering thumb), by the feel of the song:
# the first pair is its signature (first and last drop).
MOTIFS = {
    'hard': {
        'half-time': ['hammer/slash', 'fan/fan', 'cross/wave', 'step/swing', 'slash2/slash2', 'low/fan'],
        'dembow':    ['fan/swing', 'slash/slash', 'step/cross', 'wave/wave', 'open/fan', 'cross2/low'],
        'riff':      ['fan/fan', 'slash/cross', 'low/swing', 'wheel/wheel', 'open/slash2', 'step/fan'],
        'arpeggio':  ['wheel/wheel', 'fan/fan', 'slash2/cross', 'wave/wave', 'step/swing', 'open/open'],
        'four':      ['step/fan', 'cross/cross', 'swing/swing', 'slash/fan', 'open/open', 'wave/low'],
    },
    'normal': {
        'half-time': ['ladder/slash', 'step/sweep2', 'fan/step', 'cross/low'],
        'dembow':    ['step/sweep', 'fan/fan', 'ladder/slash', 'sweep2/step'],
        'riff':      ['fan/step', 'ladder/sweep', 'slash/step', 'low/fan'],
        'arpeggio':  ['slash/slash', 'step/sweep2', 'fan/fan', 'ladder/step'],
        'four':      ['step/sweep', 'cross/step', 'ladder/fan', 'sweep2/ladder'],
    },
    'easy': {
        'half-time': ['ladder/step', 'step/sweep', 'low/ladder', 'sweep/step'],
        'dembow':    ['step/sweep', 'ladder/ladder', 'sweep2/step', 'low/step'],
        'riff':      ['step/ladder', 'step/sweep', 'low/step', 'sweep/ladder'],
        'arpeggio':  ['ladder/sweep', 'step/step', 'sweep2/low', 'step/ladder'],
        'four':      ['step/sweep', 'ladder/step', 'low/sweep2', 'step/low'],
    },
}
MOTIFS['expert'] = MOTIFS['hard']
FILL_FROM = {'easy': 12, 'normal': 8, 'hard': 8, 'expert': 8}       # step where a fill bar leaves the echo
FILL_MOTIFS = {'easy': ['ladder/ladder'], 'normal': ['ladder/fan', 'cross/ladder'],
               'hard': ['ladder/cross', 'swing/ladder', 'cross2/hammer'], 'expert': ['ladder/ladder', 'cross/step', 'low/slash']}


def song_feel(song):
    """The groove of the drops in one word; it decides the signature motif."""
    bars = [b for b in range(song.nbars) if song.kind[b] == 'drop' and 16 * b + 16 <= song.N] or list(range(song.nbars - 1))
    m = np.mean([song.acc[16 * b:16 * b + 16] for b in bars], axis=0)
    if m[8] > 1.5 * m[[4, 12]].mean():
        return 'half-time'                              # one big snare per bar
    if m[1::2].mean() > 0.72 * m[::2].mean():
        return 'arpeggio'                               # all sixteenths alike
    if m[3] > 1.2 * m[2]:
        return 'dembow' if m[11] > 0.6 * m[10] else 'riff'
    return 'four'


class Bar:
    """What the figure of a bar does: state a motif, echo an earlier bar, or fill."""
    __slots__ = ('role', 'motif', 'src', 'swap', 'turn', 'weight', 'step')

    def __init__(self, role, motif=None, src=None, swap=False, turn=0, weight=1.0, step=0):
        self.role, self.motif, self.src = role, motif, src
        self.swap, self.turn, self.weight = swap, turn, weight      # turn: arrows rotated by 45 deg x turn
        self.step = step                                            # bar number inside its 2-bar block


def passages(song):
    """Phrases as the player hears them: short calm ones (a 3-bar verse and its 1-bar build) are one passage."""
    out = []
    for ph in song.phrases:
        if out and 'drop' not in (ph.kind, out[-1][0].kind) and min(len(ph.bars), len(out[-1][1])) < 4 \
                and len(ph.bars) + len(out[-1][1]) <= 8:
            out[-1][1].extend(ph.bars)
        else:
            out.append((ph, list(ph.bars)))
    return out


def figure_plan(song, level, seed=0):
    """One Bar per bar. A passage goes A A' A B (A' = the thumbs swap parts, B = half echo, half fill); the next
    passage, of the same section too, has a new motif: nobody hears one figure more than four times in a row.
    A second pass (the audio repeats) has the parts swapped and the arrows turned; a third pass has a new motif."""
    pairs, fills = MOTIFS[level][song.feel], FILL_MOTIFS[level]
    plan = [None] * song.nbars
    used, fill_no = seed, seed
    turn = 2 if level == 'easy' else -1
    turned = lambda step: turn if level != 'easy' or step else 0        # easy: every other bar turns by 90 degrees
    seen_drop = False
    for ph, bars in passages(song):
        n = len(bars)
        if ph.kind == 'drop' and ph.index == 0 and (ph.lastDrop or not seen_drop):
            motif = pairs[0]                                # the signature; the last drop swaps its two parts
            if seen_drop:
                motif = '/'.join(reversed(motif.split('/')))
            seen_drop = True
        else:
            used = used % (len(pairs) - 1) + 1
            motif = pairs[used]
        for j, b in enumerate(bars):
            i, step = j // 2, j % 2
            lag = song.lag.get(b, 0)
            if n >= 3 and j == n - 1:
                fill_no += 1
                src = b - 4 if j >= 4 else b - 2
                plan[b] = Bar('fill', fills[fill_no % len(fills)], src=src, swap=j < 4)
            elif lag >= 8 and i == 0:
                first = plan[b - lag]
                if (b - lag) in song.lag:                               # third time
                    plan[b] = Bar('new', pairs[(used + 2) % len(pairs)], step=step)
                elif first.src is None or first.src // 2 != (b - lag) // 2:
                    plan[b] = Bar('echo', src=b - lag, swap=True, turn=turned(step), weight=0.9)
            elif song.lag.get(b) == 4:                                  # the 4-bar loop itself is copied
                plan[b] = Bar('echo', src=b - 4, swap=True, turn=turned(step) * (-1) ** i, weight=0.9)
            elif i == 0:
                plan[b] = Bar('new', motif, step=step)
            elif i % 2 == 1:
                plan[b] = Bar('echo', src=b - 2, swap=True)
            else:
                plan[b] = Bar('echo', src=b - 4)
    return plan


# ---------------------------------------------------------------------------
# 5. Thumbs
# ---------------------------------------------------------------------------
OTHER = {'L': 'R', 'R': 'L'}


class Hands:
    """Which thumb plays each hit: they alternate; echo bars copy or swap their source.

    A thumb goes down, up, down, up: whether its n-th stroke is an even or an odd one (its parity) decides
    whether a figure can come back. So the search keeps both parities: an echo wants the parity of its source,
    a double wants both thumbs on the same one."""

    def __init__(self, level, hits, plan, pairs=1.0):
        self.R, self.T, self.level, self.plan = V.RULES[level], dict(TASTE[level]), level, plan
        self.T['repeatHand'] *= pairs                       # < 1: one thumb plays two hits in a row more often
        self.max_streak = min(2 if level != 'expert' else 3, self.R['streak'])
        self.done, self.count = {}, {'L': 0, 'R': 0}        # done: pulse -> {thumb: parity}
        self.owner, self.owned = None, 0                    # the thumb that plays every beat, and for how many bars
        self.bars = {}
        for h in hits:
            self.bars.setdefault(h.p // 16, []).append(h)

    def run(self):
        """Sets the hands; returns the hits that some thumb can reach in time."""
        state = (-9.0, -9.0, 'R', 1, 1, 1)                  # free since (L, R), last thumb, streak, parities
        out = []
        order = sorted(self.bars)
        i = 0
        while i < len(order):
            b, pl = order[i], self.plan[order[i]]
            j = i + 1                                       # bars that echo the same block go together
            while j < len(order) and pl.role == 'echo' and self.plan[order[j]].role == 'echo' and order[j] == b + j - i \
                    and self.plan[order[j]].src == pl.src + j - i and j - i < 2:
                j += 1
            block = order[i:j]
            i = j
            swaps = [pl.swap]
            if pl.src is not None and b - pl.src < 8 and pl.turn == 0:
                swaps.append(not pl.swap)                   # the other way round, if that flows much better
            best = None
            ahead = self.bars[order[j]][0] if j < len(order) else None
            tired = self.owner if self.owned >= 3 else None     # this thumb had every beat for three bars
            for k, swap in enumerate(swaps):
                r = self.solve([h for q in block for h in self.bars[q]], state, swap, ahead if ahead and ahead.down else None, tired)
                if best is None or r[0] + 1.5 * k < best[0]:
                    best = (r[0] + 1.5 * k, swap) + r[1:]
            _, swap, state, hands, parity, kept = best
            for q in block:
                self.plan[q].swap = swap
            for h, x, pr in zip(kept, hands, parity):
                h.hands = x
                self.done[h.p] = h.parity = pr
                for y in x:
                    self.count[y] += 1
                out.append(h)
            for q in block:
                on = {h.hands for h in self.bars[q] if h.p % 4 == 0 and len(h.hands) == 1}
                if len(on) > 1:
                    self.owner, self.owned = None, 0
                elif on:
                    self.owner, self.owned = *on, self.owned + 1 if on == {self.owner} else 1
        return out

    def solve(self, hits, state, swap, ahead=None, tired=None):
        """Best assignment of a few bars: (cost, end state, hands, parities, hits kept). ahead: the next hit, a
        double that must go down: both thumbs should come to it from below. tired: the beats should leave this thumb."""
        hits, dropped = list(hits), 0
        planned = {}
        for h in hits:
            pl = self.plan[h.p // 16]
            if pl.src is not None and (pl.role != 'fill' or h.p % 16 < FILL_FROM[self.level]):
                src = self.done.get(h.p - 16 * (h.p // 16 - pl.src))
                if src:
                    planned[h.p] = {OTHER[x] if swap else x: v for x, v in src.items()}
        while True:
            front = {state: (0.0, (), ())}
            dead = None
            for h in hits:
                new = {}
                for st, (c, path, pars) in front.items():
                    for dc, x, st2, pr in self.options(h, st, planned.get(h.p)):
                        if x == tired and h.p % 4 == 0:
                            dc += 1.2
                        if st2 not in new or new[st2][0] > c + dc:
                            new[st2] = (c + dc, path + (x,), pars + (pr,))
                if not new:
                    dead = h
                    break
                if len(new) > 250:
                    new = dict(sorted(new.items(), key=lambda kv: (kv[1][0], kv[0]))[:250])
                front = new
            if dead is None:
                break
            victims = [x for x in hits if x.p < dead.p and x.kind != 'double' and dead.t - x.t < 0.7]
            if dead.kind == 'single' or not victims:
                victims.append(dead)
            hits.remove(min(victims, key=lambda x: x.acc))
            dropped += 1
        after = {st: min((c for c, _, _, _ in self.options(ahead, st, None)), default=12.0) if ahead else 0.0 for st in front}
        end, (cost, path, pars) = min(front.items(), key=lambda kv: (kv[1][0] + after[kv[0]], kv[0]))
        return cost + after[end] + 3 * dropped, end, path, pars, hits

    def options(self, h, state, planned):
        """[(cost, hands, new state, {thumb: parity})] for one hit."""
        R, T = self.R, self.T
        free = {'L': state[0], 'R': state[1]}
        par = {'L': state[4], 'R': state[5]}
        turnable = {x: h.t - free[x] >= R['resetGap'] for x in 'LR'}        # after a pause any stroke may follow
        res = []

        def add(c, x, streak, pr):
            c += sum(0.0 if pr[y] != par[y] else 0.25 for y in x)
            if planned:
                c += sum(0.0 if planned.get(y) == pr[y] else 0.9 if y in planned else 1.6 for y in x)
            e = h.end() + (max(0.0, R['chainGap'] - R['handGap']) if h.kind == 'chain' else 0.0)
            res.append((c, x, (e if 'L' in x else free['L'], e if 'R' in x else free['R'], x, streak,
                               pr.get('L', par['L']), pr.get('R', par['R'])), pr))

        need = R['handGap'] - 0.008
        if h.kind == 'double':
            if min(h.t - free['L'], h.t - free['R']) >= need:
                for l in {1 - par['L'], *((0, 1) if turnable['L'] else ())}:
                    for r in {1 - par['R'], *((0, 1) if turnable['R'] else ())}:
                        add((1.2 if l != r else 0.0) + ((6.0 if h.down else 0.5) if l + r else 0.0), 'LR', 1, {'L': l, 'R': r})
            return res
        for x in 'LR':
            own = h.t - free[x]
            if own < need:
                continue
            c, streak = 0.02 * clamp(self.count[x] - self.count[OTHER[x]], -10, 10), 1
            quick = own < 0.345
            if x in state[2]:
                streak = state[3] + 1 if quick else 1
                if streak > self.max_streak:
                    continue
            if x == state[2]:
                if h.opening:
                    continue
                c += T['repeatHand'] * (0.35 if own >= 1.0 else 1.0 if not quick else 1.3)
            for v in {1 - par[x], *((0, 1) if turnable[x] else ())}:
                add(c, x, streak, {x: v})
        return res


# ---------------------------------------------------------------------------
# 6. Placement: arrow and slot of every swing
# ---------------------------------------------------------------------------
# State of a thumb after a swing = arrow x lane x row, 8 x 2 x 3 = 48, seen by the left thumb.
REL = ['U', 'UI', 'I', 'DI', 'D', 'DO', 'O', 'UO']                   # clockwise, 45 degrees each
SCREEN = {'L': dict(U='U', UI='UR', I='R', DI='DR', D='D', DO='DL', O='L', UO='UL')}
SCREEN['R'] = {k: V.MIRROR_X[v] for k, v in SCREEN['L'].items()}
STATES = [(d, x, r) for d in range(8) for x in range(2) for r in range(3)]
NS = len(STATES)
SD, SX, SR = (np.array([s[i] for s in STATES]) for i in range(3))
VEC = np.array([V.GV[SCREEN['L'][d]] for d in REL])                  # grid: x inward, y up
STEP = np.array([V.GSTEP[SCREEN['L'][d]] for d in REL])
UX, UY = VEC[SD, 0], VEC[SD, 1]
ANGLE = np.minimum((SD[:, None] - SD[None, :]) % 8, (SD[None, :] - SD[:, None]) % 8) * 45     # 180 = exact reverse
FLIP = np.array([(-d) % 8 for d in range(8)])                        # the same screen arrow for the other thumb


def state_index(d, x, r):
    return d * 6 + x * 3 + r


def parse_motif(txt):
    """'D01 UO02' -> state indices."""
    return [state_index(REL.index(w[:-2]), int(w[-2]), int(w[-1])) for w in txt.split()]


MOTIF_STATES = {k: parse_motif(v) for k, v in TEMPLATES.items()}


def _shape_table(shape):
    """Elements of a swing for every state: count, slots, times."""
    n = np.ones(NS, int)
    for s, (d, x, r) in enumerate(STATES):
        fits = 1
        while 0 <= x + fits * STEP[d][0] <= 1 and 0 <= r + fits * STEP[d][1] <= 2:
            fits += 1
        if shape == 'stack' or shape == 'chain2' or (shape == 'chain3' and STEP[d][0] != 0):
            n[s] = 2 if fits >= 2 else 0
        elif shape == 'chain3':
            n[s] = 3 if fits >= 3 else 0            # the long chain is the whole column
    k = np.arange(3)
    xs = SX[:, None] + k * STEP[SD, 0][:, None]
    rs = SR[:, None] + k * STEP[SD, 1][:, None]
    dt = np.where(STEP[SD, 0] == 0, 0.06, 0.07) if shape.startswith('chain') else np.zeros(NS)
    last = np.maximum(n - 1, 0)
    i = np.arange(NS)
    return dict(n=n, ok=n > 0, xs=xs, rs=rs, dt=dt, dur=last * dt, lx=xs[i, last], lr=rs[i, last],
                inner=np.array([any(xs[s, j] == 1 for j in range(max(1, n[s]))) for s in i]),
                outer=np.array([any(xs[s, j] == 0 for j in range(max(1, n[s]))) for s in i]))


SHAPES = {k: _shape_table(k) for k in ('single', 'stack', 'chain2', 'chain3')}
# How much state b (column) looks like reference a (row): 1 = the same figure.
LIKE = np.where(np.eye(NS) > 0, 1.0, 0.42 * (SD[:, None] == SD[None, :]) + 0.16 * (ANGLE == 45)
                + 0.30 * ((SX[:, None] == SX[None, :]) & (SR[:, None] == SR[None, :]))
                + 0.10 * (SR[:, None] == SR[None, :])).astype(np.float32)
TURNED = {t: np.array([state_index((d + t) % 8, x, r) for d, x, r in STATES]) for t in range(-2, 3)}


class Rules:
    """Forbidden and unpleasant transitions of one level, as cost matrices (cached by time gap)."""

    cache = {}                                              # level -> (moves, crosses): the same for every tune

    def __init__(self, level, tune):
        self.level, self.R, self.T, self.tune = level, V.RULES[level], TASTE[level], tune
        self.pairs = {}
        self.moves, self.crosses = Rules.cache.setdefault(level, ({}, {}))
        hid = np.zeros((2, 3, 2, 3, 2))
        for ((x0, r0), (x1, r1)), rng in V.HIDDEN[level].items():
            hid[x0, r0, x1, r1] = rng
        self.hidden = hid
        slot = np.full((2, 3), self.R['slotGap'] or 0.0)
        if not self.R['slotGap']:
            slot[:] = [[0.21, 0.21, 0.21], [0.23, 0.35, 0.47]]
        self.slot = slot

    def move(self, dt, ka, kb, accent, run):
        """[state a, state b] for one thumb: a starts dt before b."""
        key = (round(dt, 3), ka, kb, accent, run)
        m = self.moves.get(key)
        if m is None:
            m = self.moves[key] = self._move(*key)
        extra = self.pairs.get(ka)
        if extra is None:                                   # steering: moves of two slots
            A = SHAPES[ka]
            far = np.maximum(np.abs(A['lx'][:, None] - SX[None, :]), np.abs(A['lr'][:, None] - SR[None, :])) >= 2
            extra = self.pairs[ka] = (self.tune['two'] * far).astype(np.float32)
        return m + extra

    def _move(self, dt, ka, kb, accent, run):
        R, T, A, B = self.R, self.T, SHAPES[ka], SHAPES[kb]
        tol = 0.010
        g = (dt - A['dur'])[:, None]
        dx, dr = np.abs(A['lx'][:, None] - SX[None, :]), np.abs(A['lr'][:, None] - SR[None, :])
        px = np.hypot(126.4 * (SX[None, :] - A['lx'][:, None]) - 50 * (UX[None, :] + UX[:, None]),
                      85.0 * (SR[None, :] - A['lr'][:, None]) - 50 * (UY[None, :] + UY[:, None]))
        same = (dx == 0) & (dr == 0)
        far = np.maximum(dx, dr) >= 2
        bad = g < R['handGap'] - tol
        bad = bad | (g < R['travel'][0] + R['travel'][1] * px)
        if R['move2']:
            bad |= far & (g < R['move2'] - tol)
        bad |= (ANGLE == 90) & (g < R['turnGap'] - tol)
        bad |= (ANGLE <= 45) & (g < R['resetGap'] - tol)
        if ka.startswith('chain'):
            bad |= g < R['chainGap'] - tol
        for i in range(3):                              # any cube of a and any cube of b in one slot
            for j in range(3):
                here = (A['xs'][:, i][:, None] == B['xs'][:, j][None, :]) & (A['rs'][:, i][:, None] == B['rs'][:, j][None, :]) \
                    & (i < A['n'])[:, None] & (j < B['n'])[None, :]
                lim = self.slot[np.clip(B['xs'][:, j], 0, 1), np.clip(B['rs'][:, j], 0, 2)][None, :]
                bad |= here & (dt - i * A['dt'][:, None] + j * B['dt'][None, :] < lim - tol)
        h = self.hidden[A['lx'], A['lr']][:, SX, SR]
        bad |= (g >= h[..., 0] - 0.0) & (g < h[..., 1] - 0.012) & (h[..., 1] > 0)
        top = (A['lx'] == 1) & (A['lr'] == 2)
        bad |= top[:, None] & ((g < R['topGap'] - tol) | ((B['lx'] == 1) & (B['lr'] == 2))[None, :])
        if run:
            bad |= ANGLE < 135
            bad |= (dx + dr > 1) if run <= 4 else (dx > 0) | (dr > 1) if run <= 8 else (dx > 0) | (dr > 0) | (SX[None, :] == 1)
        # pleasantness
        ex, ey = A['lx'] + 0.5 * UX, A['lr'] + 0.5 * UY
        sx, sy = SX - 0.5 * UX, SR - 0.5 * UY
        c = T['wTravel'] * ((ex[:, None] - sx[None, :]) ** 2 + (ey[:, None] - sy[None, :]) ** 2) \
            * np.clip(0.45 / np.maximum(g, 0.05), 0.35, 1.6)
        c = c + np.where(same, T['wSame'], 0.0)
        c = c + np.where(ANGLE == 90, T['turn'] if self.level != 'hard' or dt >= 2.0 else 6.0, 0.0)
        c = c + np.where(ANGLE <= 45, T['reset'] if self.level == 'expert' or dt >= 2.0 else 6.0, 0.0)
        c = c + np.where(far, T['twoSlotAccent'] if accent else T['twoSlot'], 0.0)
        if self.level == 'expert':
            c = c + np.where(g < 0.30, np.where(ANGLE == 180, -0.4, 0.0) + np.where(same & (SX[None, :] == 0), -0.7, 0.0),
                             np.where(ANGLE == 135, 0.1, 0.0))
        corner = (A['lx'] == 0) & (A['lr'] == 0)
        c = c + np.where(corner[:, None] & ((SX == 0) & (SR == 0))[None, :], 0.8, 0.0)
        return np.where(bad, BIG, c).astype(np.float32)

    def cross(self, dt, ko, kn):
        """[new state of this thumb, last state of the other thumb], the other one started dt earlier."""
        key = (round(dt, 3), ko, kn)
        m = self.crosses.get(key)
        if m is not None:
            return m
        O, N = SHAPES[ko], SHAPES[kn]
        g = dt - O['dur'][None, :]
        bad = np.zeros((NS, NS), bool)
        inward = UX > 0.1
        bad |= (g < 0.21) & (inward & (O['lx'] == 1))[None, :] & N['inner'][:, None]        # strokes that run into the other thumb
        bad |= (g < 0.21) & (inward & (N['lx'] == 1))[:, None] & O['inner'][None, :]
        # the follow-through of the other thumb must not eat this note: neither where it will be cut nor on its way there
        target = O['lr'] + STEP[SD, 1]
        across = (inward & (O['lx'] == 1))[None, :]
        diff = np.minimum((FLIP[SD][:, None] - SD[None, :]) % 8, (SD[None, :] - FLIP[SD][:, None]) % 8) * 45
        early = EARLY[self.level] + 0.10
        c = np.where((dt < 0.26) & ~N['outer'][:, None] & ~O['outer'][None, :], 2.5, 0.0)
        for j in range(2 if kn == 'stack' else 1):          # each cube of a stack, the first of a chain
            nx, off = N['xs'][:, j][:, None], np.abs(N['rs'][:, j][:, None] - target[None, :])
            here = (j < N['n'])[:, None] & (diff <= 45)
            bad |= here & across & (nx == 1) & (off == 0) & (g < self.R['eatGap'])
            bad |= here & across & (nx == 1) & (off <= 1) & (g < early)
            reach = inward[None, :] & ((nx == 1) | (O['lx'] == 1)[None, :])             # long swipes go one lane further
            c = c + np.where(here & reach & (off <= 1) & (g < early), 1.6, 0.0)
        m = self.crosses[key] = np.where(bad, BIG, c).astype(np.float32)
        return m

    def double(self, down, crossed):
        """[left state, right state] of a double."""
        key = (down, crossed)
        m = self.pairs.get(key)
        if m is not None:
            return m
        dirs = set(self.R['doubleDirs'])
        base = {'D': 0.0, 'DO': 0.15, 'U': 0.55, 'UO': 0.60, 'O': 0.80}
        m = np.full((NS, NS), BIG, np.float32)
        for a, (da, xa, ra) in enumerate(STATES):
            for b, (db, xb, rb) in enumerate(STATES):
                pair = (SCREEN['L'][REL[da]], SCREEN['R'][REL[db]])
                if pair not in dirs:
                    continue
                if pair in (('U', 'D'), ('D', 'U')):
                    if not crossed or xa or xb:
                        continue
                    m[a, b] = -1.5 + 0.2 * abs(ra - rb)
                    continue
                c = base[REL[da]] + (self.tune['upout'] if da != 4 else 0.0)
                if da == 4:
                    c -= down
                elif da == 5:
                    c -= 0.6 * down
                if xa == xb == 1:
                    if not self.R['innerPair']:
                        continue
                    c += 1.3 - 2 * min(0.0, self.tune['inner'])     # rare, however much the inner lanes are wanted
                m[a, b] = c + 0.9 * abs(ra - rb) + 0.6 * (xa != xb)
        self.pairs[key] = m
        return m


TUNE0 = dict(diag=0.0, side=0.0, low=-0.25, top=-0.05, inner=-0.30, innerTop=-0.10, two=-0.25, upout=0.0)


class Composer:
    """Places the swings bar by bar: the best path through both thumbs' states, one bar ahead."""

    def __init__(self, song, level, hits, plan, tune, seed, lead):
        self.song, self.level, self.plan, self.lead = song, level, plan, lead
        self.T, self.rules = TASTE[level], Rules(level, tune)
        self.hits = hits
        self.dropped = 0
        self.at = {}                                        # pulse -> placed Hit
        T = self.T
        dc = np.array([T['dirCost'].get(SCREEN['L'][d], T['dirCost']['diag']) for d in REL])
        dc = dc + np.array([0 if d in 'UD' else tune['side'] if d in 'OI' else tune['diag'] for d in REL])
        arc = {'UO': -0.05, 'DI': -0.05, 'UI': 0.05, 'DO': 0.05}
        if level in ('normal', 'expert'):
            dc = dc + np.array([arc.get(d, 0.0) for d in REL])
        # a stroke sits on the side it goes to; the middle of the thumb's half is home
        self.base = dc[SD] + T['wPos'] * ((SX - (0.5 + 0.5 * UX)) ** 2 + 0.5 * (SR - (1.0 + 0.8 * UY)) ** 2) \
            + np.where(SR == 0, tune['low'], 0) + np.where(SR == 2, tune['top'], 0) + np.where(SX == 1, tune['inner'], 0) \
            + np.where((SX == 1) & (SR == 2), 0.5 + tune['innerTop'], 0)
        rng = seeded(song.id, level, seed)
        for h in hits:
            h.noise = rng.random((2, NS)).astype(np.float32)
            h.tabu, h.state = {}, {}

    # -- costs of one hit ---------------------------------------------------------------
    def target(self, h, x):
        """(reference state index or None, weight): what this thumb should do here according to the plan."""
        b = h.p // 16
        pl = self.plan[b]
        if pl.src is not None and (pl.role != 'fill' or h.p % 16 < FILL_FROM[self.level]):
            src = self.at.get(h.p - 16 * (b - pl.src))
            if src is not None and src.state:
                y = OTHER[x] if pl.swap else x
                st = src.state.get(y, next(iter(src.state.values())))
                w = self.T['echo'] * pl.weight * (1.0 if src.kind == h.kind else 0.45)
                return int(TURNED[pl.turn][st]), w
            return None, 0.0
        motif = MOTIF_STATES[pl.motif.split('/')[0 if x == self.opener.get(b, 'L') else 1]]
        i, phase = self.count.get((b - pl.step, x, h.p), 0), self.phase.get((b - pl.step, x), 0)
        return motif[(i + phase) % len(motif)], self.T['motif'] if h.kind == 'single' else 0.5

    def node(self, h, x):
        shape = SHAPES[h.shape()]
        T = self.T
        c = self.base + T['wBand'] * (0.5 + h.acc) * 0.5 * (SR - h.row) ** 2 + 0.22 * h.noise['LR'.index(x)]
        if h.kind == 'chain':
            mx, mr = (SX + shape['lx']) / 2, (SR + shape['lr']) / 2
            c = c * 0.5 + 0.35 * ((mx - 0.5) ** 2 + 0.5 * (mr - 1.0) ** 2) + np.where(shape['n'] == h.links, -0.5, 0.0)
        ref, w = self.target(h, x)
        if ref is not None:
            c = c - w * LIKE[ref]
        c = c + 0.35 * ((UY < -0.1) if h.parity.get(x) else (UY > 0.1))
        c = np.where(shape['ok'] & (shape['n'] >= (h.links if h.whole else 1)), c, BIG)
        if h.opening:
            c = np.where((UX == 0) & (SX == 0), c, BIG)
        for s in h.tabu.get(x, ()):
            c[s] = BIG
        return c.astype(np.float32)

    # -- search ---------------------------------------------------------------------------
    def run(self):
        """Place everything; returns the hits that could be placed."""
        self.count, self.phase, self.opener = {}, {}, {}
        none = NS                                           # row "no swing yet"
        C = np.full((NS + 1, NS + 1), BIG, np.float32)
        C[none, none] = 0
        self.last = {'L': None, 'R': None}
        bars = {}
        for h in self.hits:
            bars.setdefault(h.p // 16, []).append(h)
        placed = []
        order = sorted(bars)
        for k, b in enumerate(order):
            ahead = bars[order[k + 1]][:7] if k + 1 < len(order) else []
            self.start_block(b, bars[b] + bars.get(b + 1, []))
            for attempt in range(40):
                evs = bars[b] + ahead
                path = self.search(C, evs)
                if path is None:                            # no legal way: give up the weakest hit of the spot
                    if not self.give_up(bars[b], evs):
                        break
                    continue
                for h, st in zip(bars[b], path):
                    h.state = st
                fault = self.check(placed, bars[b])
                if not fault:
                    break
                h, x = fault
                h.tabu.setdefault(x, set()).add(h.state[x])
            C = np.full((NS + 1, NS + 1), BIG, np.float32)
            for h in bars[b]:
                self.at[h.p] = h
                placed.append(h)
                for x in h.hands:
                    self.last[x] = h
            C[tuple(self.last[x].state[x] if self.last[x] else none for x in 'LR')] = 0
        self.hits = placed
        return placed

    def give_up(self, here, evs):
        """Remove (or simplify) the weakest hit around the point where the search got stuck."""
        spot = [h for h in evs[:self.stuck + 1] if h in here][-3:] or here[-1:]
        for h in spot:
            if h.kind in ('chain', 'stack'):
                h.kind, h.links = 'single', 1
                return True
        self.dropped += 1
        final = self.hits[-1]                               # this one stays
        for some in (spot, here):
            free = [h for h in some if h is not final]
            if free:
                here.remove(min(free, key=lambda h: (h.kind != 'single' or h.opening, h.acc)))
                return True
        return False

    def start_block(self, b, evs):
        """Number the swings of each thumb inside a 2-bar motif block and choose where the motif starts."""
        pl = self.plan[b]
        if pl.role == 'echo':
            return
        if pl.role == 'fill':                               # only its end has a motif of its own
            evs = [h for h in evs if 16 * b + FILL_FROM[self.level] <= h.p < 16 * b + 16]
        head = b - pl.step
        first = next(iter(evs), None)
        if pl.step == 0 or head not in self.opener:
            self.opener[head] = first.hands[0] if first else 'L'
        self.opener[b] = self.opener[head]
        self.opener.setdefault(b + 1, self.opener[head])
        seqs, motifs = {}, {}
        for x in 'LR':
            seqs[x] = [h for h in evs if x in h.hands and h.p // 16 < head + 2]
            motifs[x] = MOTIF_STATES[pl.motif.split('/')[0 if x == self.opener[head] else 1]]
            n0 = 1 + max([v for (hd, y, _), v in self.count.items() if hd == head and y == x], default=-1)
            for i, h in enumerate([q for q in seqs[x] if (head, x, q.p) not in self.count]):
                self.count[(head, x, h.p)] = n0 + i
        if (head, 'L') in self.phase or not (seqs['L'] and seqs['R']):
            return

        def fit(x, ph):
            """How well the motif of thumb x can start at stroke `ph` from where the thumb is."""
            prev, motif = self.last[x], motifs[x]
            c, a, ha = 0.0, prev.state[x] if prev else None, prev
            for i, h in enumerate(seqs[x][:3]):
                s = motif[(ph + i) % len(motif)]
                if ha is not None:
                    c += min(8.0, float(self.rules.move(h.t - ha.t, ha.shape(), 'single', False, 0)[a, s]))
                c += 1.0 * (UY[s] < -0.1 if h.parity.get(x) else UY[s] > 0.1)
                a, ha = s, h
            return c

        def pair(l, r):
            """Both start well, and each can go on with the other's part when the answer swaps them."""
            ml, mr, nl, nr = motifs['L'], motifs['R'], len(seqs['L']), len(seqs['R'])
            fl, fr = ml[l], mr[r]
            c = fit('L', l) + fit('R', r)
            for last, start in ((ml[(l + nl - 1) % len(ml)], fr), (mr[(r + nr - 1) % len(mr)], fl)):
                c += 3.0 if ANGLE[last, start] < 135 else 0.0
            if seqs['L'][0] is seqs['R'][0]:                                   # the block opens with a double
                c += (2.0 if SD[fl] != SD[fr] else 0.0) - (2.0 if REL[SD[fl]] == 'D' else 0.0)
            return c
        l, r = min(((l, r) for l in range(len(motifs['L'])) for r in range(len(motifs['R']))), key=lambda t: pair(*t))
        self.phase[(head, 'L')], self.phase[(head, 'R')] = l, r

    def search(self, C, evs):
        """Cheapest legal states for evs from the joint cost C[left, right]. None = impossible."""
        rules = self.rules
        last = dict(self.last)
        trail = []
        zero = np.zeros((NS, NS + 1), np.float32)
        for i, h in enumerate(evs):
            k = h.shape()
            T = {}
            for x in h.hands:
                p = last[x]
                T[x] = np.zeros((NS + 1, NS), np.float32)
                if p is not None:
                    run = h.run if h.run and p.run and h.p - p.p == 2 else 0
                    T[x][:NS] = rules.move(h.t - p.t, p.shape(), k, h.accent, run)
                    T[x][NS] = BIG
            if len(h.hands) == 2:
                A = (C[:, None, :] + T['L'][:, :, None]).min(0)                # [new L, old R]
                B = (A[:, :, None] + T['R'][None, :, :]).min(1)                # [new L, new R]
                N = B + self.node(h, 'L')[:, None] + self.node(h, 'R')[None, :] + rules.double(h.down, h.run == -1)
                new = np.full((NS + 1, NS + 1), BIG, np.float32)
                new[:NS, :NS] = N
                trail.append((h, C, T, A))
            else:
                x = h.hands
                o = last[OTHER[x]]
                X = zero
                if o is not None and h.t - o.t < 0.6:
                    X = np.full((NS, NS + 1), BIG, np.float32)
                    X[:, :NS] = rules.cross(h.t - o.t, o.shape(), k)
                D = C if x == 'L' else C.T
                new = np.full((NS + 1, NS + 1), BIG, np.float32)
                new[:NS] = (D[:, None, :] + T[x][:, :, None]).min(0) + self.node(h, x)[:, None] + X
                if x == 'R':
                    new = new.T
                trail.append((h, C, T, None))
            if new.min() >= BIG / 2:
                self.stuck = i
                return None
            C = np.minimum(new, BIG)
            for x in h.hands:
                last[x] = h
        l, r = np.unravel_index(int(np.argmin(C)), C.shape)
        path = []
        for h, C0, T, A in reversed(trail):                                    # walk back
            if A is not None:
                path.append({'L': int(l), 'R': int(r)})
                r0 = int(np.argmin(A[l, :] + T['R'][:, r]))
                l = int(np.argmin(C0[:, r0] + T['L'][:, l]))
                r = r0
            elif h.hands == 'L':
                path.append({'L': int(l)})
                l = int(np.argmin(C0[:, r] + T['L'][:, l]))
            else:
                path.append({'R': int(r)})
                r = int(np.argmin(C0[l, :] + T['R'][:, r]))
        return path[::-1]

    def check(self, placed, here):
        """What the pairwise search cannot see. Returns the (hit, thumb) to move, or None."""
        recent = placed[-14:] + here
        notes, owner = [], []
        for h in recent:
            for x, n in swing_notes(h):
                notes.append(n)
                owner.append((h, x))
        order = sorted(range(len(notes)), key=lambda i: notes[i]['t'])
        notes, owner = [notes[i] for i in order], [owner[i] for i in order]
        mine = {id(h) for h in here}
        idx = [i for i, (h, x) in enumerate(owner) if id(h) in mine]
        need = V.RULES[self.level]['view'] - 0.008
        for view in ('landscape', 'portrait'):
            for i, sec in V.clear_views(notes, self.lead, view, only=idx).items():
                if sec < need:
                    return owner[i]
        for i, h in enumerate(recent):                      # strokes that run into a double, or into a note two hits later
            if id(h) in mine:
                for x in h.hands:
                    for o in reversed(recent[:i]):
                        if h.t - o.t >= 0.6:
                            break
                        if OTHER[x] in o.hands and self.rules.cross(h.t - o.t, o.shape(), h.shape())[h.state[x], o.state[OTHER[x]]] >= BIG / 2:
                            return h, x
        run = {'L': 0, 'R': 0}
        for h in placed[-40:] + here:                       # endless up-down of one thumb
            for x in h.hands:
                run[x] = run[x] + 1 if UX[h.state[x]] == 0 else 0
                if run[x] > 9 and id(h) in mine and len(h.tabu.get(x, ())) < 12 and self.level != 'easy' and h.kind == 'single':
                    return h, x
        return None


def swing_notes(h):
    """[(thumb, note)] of a placed hit, without ids."""
    out = []
    S = SHAPES[h.shape()]
    for x in h.hands:
        s = h.state[x]
        for i in range(S['n'][s]):
            cx = int(S['xs'][s, i])
            out.append((x, {'t': round(h.t + i * float(S['dt'][s]), 4), 'lane': cx if x == 'L' else 3 - cx,
                            'row': int(S['rs'][s, i]), 'hand': x, 'dir': SCREEN[x][REL[SD[s]]],
                            'chain': {'id': h.p, 'index': i, 'count': int(S['n'][s])} if h.kind == 'chain' else None}))
    return out


# ---------------------------------------------------------------------------
# 7. Dots, notes, map
# ---------------------------------------------------------------------------
def choose_dots(song, level, hits):
    """Plain reversals in calm places become dots (any direction). Returns {(pulse, thumb)}."""
    R, T = V.RULES[level], TASTE[level]
    total = sum(len(swing_notes(h)) for h in hits)
    want = int(round(T['dots'] * total))
    last, cands, vertical = {}, {}, {'L': 0, 'R': 0}
    for h in hits:
        for x in h.hands:
            p = last.get(x)
            s = h.state[x]
            vertical[x] = vertical[x] + 1 if UX[s] == 0 else 0
            ok = h.kind == 'single' and not h.opening and p and h.t - p.end() >= R['dotGap'] + 0.012 \
                and ANGLE[p.state[x], s] == 180
            o = last.get(OTHER[x])
            if ok and o and h.t - o.end() < max(R['eatGap'], EARLY[level] + 0.10) + 0.01 and o.kind != 'double':
                so = o.state[OTHER[x]]                      # the other thumb's stroke may run into it
                if UX[so] > 0.1 and (SHAPES[o.shape()]['lx'][so] == 1 or SX[s] == 1):
                    ok = False
            if ok:
                kind = song.kind[h.p // 16]
                calm = song.sections[song.barSec[h.p // 16]]['energy'] + 0.4 * h.acc + (0.5 if kind in ('drop', 'build') else 0)
                cands[(h.p, x)] = calm - (3.0 if vertical[x] >= 9 else 0) + (0.3 if h.p % 16 == 0 else 0)
                if vertical[x] >= 9:
                    vertical[x] = 0
        for x in h.hands:
            last[x] = h
    out = []
    for (p, x), c in sorted(cands.items(), key=lambda kv: (kv[1], kv[0])):
        if len(out) >= want:
            break
        if any(abs(p - q) < 12 for q, _ in out) and c > -1:
            continue
        out.append((p, x))
    return set(out)


def make_map(song, level, hits, lead):
    a = song.a
    dots = choose_dots(song, level, hits)
    notes = []
    for h in hits:
        for x, n in swing_notes(h):
            if (h.p, x) in dots:
                n['dir'] = 'ANY'
            notes.append(n)
    notes.sort(key=lambda n: (n['t'], n['lane'], n['row']))
    ids = {}
    out = []
    for i, n in enumerate(notes):
        c = n['chain']
        if c:
            c = {'id': ids.setdefault(c['id'], len(ids)), 'index': c['index'], 'count': c['count']}
        out.append({'id': i, 't': n['t'], 'lane': n['lane'], 'row': n['row'], 'hand': n['hand'], 'dir': n['dir'], 'chain': c})
    return {
        'version': 1, 'song': song.id, 'difficulty': level, 'bpm': round(a['tempo']['bpm'], 2), 'leadTime': lead,
        'duration': round(a['duration'], 4), 'musicEnd': round(a['musicEnd'], 4),
        'beats': [round(x, 4) for x in a['beats']], 'downbeats': [round(x, 4) for x in a['downbeats']],
        'sections': [{'t0': round(s['t0'], 4), 't1': round(s['t1'], 4), 'energy': s['energy'], 'kind': s['kind']}
                     for s in a['sections']],
        'events': [{'t': round(e['t'], 4), 'type': e['type']} for e in a['events']],
        'notes': out,
    }


# ---------------------------------------------------------------------------
# 8. One chart: compose, measure, steer, keep the best
# ---------------------------------------------------------------------------
WARNING_COST = {'hidden-table': 0.5, 'view-portrait': 0.5, 'queue': 0.5, 'new-figure': 0.5}


def steer(tune, st, level, step, keys):
    """The cost offsets moved towards the shares of §2, §3.5, §3.7. step: how far; keys: the ones that may move."""
    R = V.RULES[level]
    t = dict(tune)
    row = st['rowPct']

    def push(key, value, lo, hi, gain):
        mid, half = (lo + hi) / 2.0, (hi - lo) / 2.0
        if key in keys and abs(value - mid) > 0.5 * half:       # near the edge or outside: act
            t[key] = clamp(t[key] + step * clamp(gain * (value - mid) / 10.0, -0.8, 0.8), -2.5, 2.5)
    push('diag', st['diagonalPct'], *R['diag'], 0.45)
    push('side', st['lrPct'], *R['lr'], 0.50)
    push('low', row[0], 12, 22, 0.50)
    push('top', row[2], 18, 28, 0.50)
    push('inner', 100 - st['outerPct'], 40, 52, 0.40)
    push('innerTop', st['innerTopPct'], 0, R['innerTop'], 0.8)
    if R['twoSlot']:
        push('two', st['twoSlotPct'], *R['twoSlot'], 0.9)
        push('upout', st['doubleUpOutPct'], 15, 30, 0.35)
    return t


def cost_of(res):
    st, R = res['stats'], V.RULES[res['stats']['difficulty']]
    row = st['rowPct']
    miss = sum(max(0.0, lo - v, v - hi) for v, lo, hi in (
        (row[0], 12, 22), (row[1],) + R['midRow'], (row[2], 18, 28), (st['outerPct'], 48, 60), (st['echo4Pct'], 55, 100),
        (st['diagonalPct'],) + R['diag'], (st['lrPct'],) + R['lr'], (st['doubleUpOutPct'], 10, 40),
        (st['twoSlotPct'],) + (R['twoSlot'] or (0, 100))))
    return 100 * len(res['errors']) + 0.12 * miss + sum(
        WARNING_COST.get(i['rule'], 1.0) for i in res['issues'] if i['sev'] == 'warning')


def build_chart(song, level, rhythm, ranks, base_kinds, rounds=18):
    """Returns (map, validation, {pulse: kind})."""
    tries = []
    for i in range(5):                                      # accents take hits away: aim again
        hits = choose_accents(song, level, rhythm.build(), ranks, base_kinds)
        got = sum(2 if h.kind == 'double' else 1 for h in hits) / (hits[-1].t - hits[0].t)
        tries.append((abs(got / rhythm.wanted - 1.0), i, hits))
        if tries[-1][0] < 0.03:
            break
        rhythm.target *= clamp(rhythm.wanted / got, 0.9, 1.15)
    hits = min(tries)[2]
    kinds = {h.p: (h.kind, h.links) for h in hits}

    def attempt(played, plan, tune, seed):
        for h in hits:                                      # an earlier attempt may have simplified some
            h.kind, h.links = kinds[h.p]
        comp = Composer(song, level, played, plan, tune, seed, LEADS[level])
        placed = comp.run()
        m = make_map(song, level, placed, LEADS[level])
        res = V.validate(m, song.a)
        return cost_of(res) + 0.2 * comp.dropped, m, res, {h.p: h.kind for h in placed}, tune

    # expert on a slow or sparse song: fewer swings, so more of them are pairs for one thumb and long moves
    lean = level == 'expert' and rhythm.wanted < 0.97 * V.RULES[level]['sps']
    pairs, tune0 = (0.25, dict(TUNE0, two=-0.8)) if lean else (1.0, TUNE0)
    best = None
    for seed in range(3):                                   # three orders of the motifs, two attempts each
        plan = figure_plan(song, level, seed)
        played = Hands(level, hits, plan, pairs).run()
        mark_runs(played, level)
        r = attempt(played, plan, tune0, seed)
        for r in (r, attempt(played, plan, steer(tune0, r[2]['stats'], level, 0.45, TUNE0), seed)):
            if best is None or r[0] < best[0]:
                best, setup = r, (played, plan, seed)
    played, plan, seed = setup
    played = Hands(level, hits, plan, pairs).run()           # (the hits carry the hands of the last plan)
    mark_runs(played, level)
    step, rng = 0.45, seeded(song.id, level, 'steer')
    for i in range(rounds - 6):                             # steer the best one towards the shares
        if best[0] < 0.5:
            break
        keys = [k for k in TUNE0 if i % 2 == 0 or rng.random() < 0.5]
        r = attempt(played, plan, steer(best[4], best[2]['stats'], level, step, keys), seed)
        if r[0] < best[0]:
            best, step = r, min(0.6, step * 1.2)
        else:
            step *= 0.65
    return best[1:4]


def build_song(sid):
    """All four charts of a song: {level: (map, validation)}."""
    song = Song(sid)
    ranks = accent_ranks(song)
    rhythm, kinds, out = {}, {}, {}
    for level in LEVELS:
        base = BASE_OF.get(level)
        rhythm[level] = Rhythm(song, level, set(kinds[base]) if base else None)
        m, res, kinds[level] = build_chart(song, level, rhythm[level], ranks, kinds.get(base))
        out[level] = (m, res)
    import arrange                                          # levels written as a score win over the search
    for level in V.DIFFS:
        path = arrange.score_path(sid, level)
        if os.path.exists(path):
            with open(path, encoding='utf-8') as f:
                m = arrange.chart(sid, level, f.read())
            out[level] = (m, V.validate(m, song.a))
    return song.feel, {d: out[d] for d in V.DIFFS}


# ---------------------------------------------------------------------------
# Output
# ---------------------------------------------------------------------------
def write_map(m):
    """Readable JSON: one note per line, number arrays on one line."""
    lines = ['{']
    keys = list(m)
    for i, k in enumerate(keys):
        v, comma = m[k], ',' if i < len(keys) - 1 else ''
        if k in ('notes', 'sections', 'events'):
            lines.append('  %s: [' % json.dumps(k))
            lines += ['    %s%s' % (json.dumps(x), ',' if j < len(v) - 1 else '') for j, x in enumerate(v)]
            lines.append('  ]%s' % comma)
        else:
            lines.append('  %s: %s%s' % (json.dumps(k), json.dumps(v, separators=(',', ':')), comma))
    lines.append('}')
    path = os.path.join(ROOT, 'maps', '%s.%s.json' % (m['song'], m['difficulty']))
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')
    return path


def preview_start(a, length):
    """The first drop; without drops, the most energetic stretch."""
    drops = [e['t'] for e in a['events'] if e['type'] == 'drop' and e['t'] + length <= a['musicEnd']]
    return drops[0] if drops else a['previewStart']


def update_songs(cat, results):
    for s in cat['songs']:
        if s['id'] not in results:
            continue
        a = V.load_analysis(s['id'])
        s['bpm'] = DISPLAY_BPM.get(s['id'], int(round(a['tempo']['bpm'])))
        s['duration'], s['musicEnd'] = round(a['duration'], 2), round(a['musicEnd'], 2)
        pv = s.setdefault('preview', {'duration': 12})
        pv['start'] = round(max(0.0, preview_start(a, pv['duration']) - 0.02), 2)
        s['preview'] = {'start': pv['start'], 'duration': pv['duration']}
        for d in s['difficulties']:
            m, res = results[s['id']][d['id']]
            d['noteCount'], d['level'] = len(m['notes']), res['stats']['level']
    with open(os.path.join(ROOT, 'songs.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps(cat, indent=2, ensure_ascii=False) + '\n')


def main(argv):
    def option(name, default):
        return argv[argv.index(name) + 1] if name in argv else default
    png, jobs, quiet = option('--png', None), int(option('--jobs', 3)), '--quiet' in argv
    skip = {argv.index(n) + 1 for n in ('--png', '--jobs') if n in argv}
    with open(os.path.join(ROOT, 'songs.json'), encoding='utf-8') as f:
        cat = json.load(f)
    ids = [s['id'] for s in cat['songs']]
    todo = [a for i, a in enumerate(argv) if not a.startswith('--') and i not in skip] or ids
    os.makedirs(os.path.join(ROOT, 'maps'), exist_ok=True)
    results, errors = {}, 0
    with ProcessPoolExecutor(max(1, min(jobs, len(todo)))) as pool:
        for sid, (feel, charts) in zip(todo, pool.map(build_song, todo)):
            results[sid] = charts
            group = V.validate_set({d: m for d, (m, _) in charts.items()}, V.load_analysis(sid),
                                   {d: r for d, (_, r) in charts.items()})
            for d, (m, res) in charts.items():
                path = write_map(m)
                errors += len(res['errors'])
                st = res['stats']
                if not quiet:
                    print('%-10s %-6s level %2d  %3d notes  %.2f swings/s (peak %.2f)  %d errors, %d warnings' % (
                        sid, d, st['level'], len(m['notes']), st['sps'], st['peak4'], len(res['errors']), len(res['warnings'])))
                    for x in res['errors'] + res['warnings']:
                        print('      ' + x)
                if png:
                    os.makedirs(png, exist_ok=True)
                    V.render_png(m, V.load_analysis(sid), os.path.join(png, os.path.basename(path)[:-5] + '.png'), res=res)
            errors += len(group['errors'])
            for x in group['errors'] + group['warnings']:
                print('      %s: %s' % (sid, x))
            if not quiet:
                print('%-10s feel: %s, signature motif: %s' % (sid, feel, MOTIFS['hard'][feel][0]))
    update_songs(cat, results)
    print('%d charts written, %d errors' % (sum(len(c) for c in results.values()), errors))
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
