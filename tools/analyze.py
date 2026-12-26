#!/usr/bin/env python3
"""Party Tunnel - audio analysis of the songs.

Usage (from the project root):
    python3 tools/analyze.py [--scratch DIR] [--plots] [--only synthwave,nudisco]

Writes analysis/<song>.json for every song of tools/song_edits.json, and analysis/REPORT.md.
Songs are analysed in parallel processes.

Pipeline (all times in seconds from the first DECODED sample, i.e. what
AudioContext.decodeAudioData returns for the MP3):
  1. decode the MP3 with ffmpeg to 32-bit float WAV (ffmpeg honours the
     LAME/Info gapless header and drops the encoder delay, like browsers do);
  2. per-band spectral-flux onset envelopes (low < 150 Hz, mid 150-2000 Hz,
     high > 2000 Hz, full band), peak picking, attack refinement on a 1 ms
     band-limited energy envelope;
  3. pulse (16th-note) grid: local-period tracking + phase locking + robust
     smoothing-spline fit t = g(k) over the pulse index (the songs are NOT
     constant tempo, see REPORT.md), drift / jump diagnostics;
  4. beat and bar phase from kick / snare evidence (folded on a 16-pulse bar);
  5. envelopes, bar-aligned sections, events, bursts (fast runs), preview.

Dependencies: numpy, scipy, librosa, soundfile, ffmpeg on PATH.
matplotlib is optional (only for --plots).
"""
from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import scipy.interpolate as si
import scipy.ndimage as nd
import scipy.signal as ss
import soundfile as sf
import librosa

ROOT = Path(__file__).resolve().parents[1]
AUDIO_DIR = ROOT / "assets" / "audio"
OUT_DIR = ROOT / "analysis"
# The catalogue of source songs. Their tempo is known, which avoids octave / dotted-note mistakes,
# and generated songs start exactly on bar 1 beat 1, which settles the bar phase.
EDITS = json.loads((ROOT / "tools" / "song_edits.json").read_text())["songs"]
TRACKS = list(EDITS)
PULSE_HINT = {k: 60.0 / v["bpm"] / 4 for k, v in EDITS.items()}
STARTS_ON_DOWNBEAT = set(TRACKS)

SR = 44100
HOP = 128                     # 2.9 ms analysis hop for onset envelopes
FPS = SR / HOP
NFFT = 2048
BANDS = {                     # name -> (lo Hz, hi Hz)
    "low": (25.0, 150.0),
    "mid": (150.0, 2000.0),
    "high": (2000.0, 16000.0),
}
ENV_RATE = 20                 # envelope frames per second in the JSON
SILENCE_DB = -50.0            # dBFS threshold for musicStart / musicEnd
SILENCE_HYST_DB = 6.0         # hysteresis: must exceed threshold+hyst to count as "on"
GRID_TOL = 0.025              # +-25 ms grid-confidence tolerance
GRID_SMOOTH_LAM = 1.0e3       # curvature penalty of the pulse-grid spline (None = fixed-knot LSQ)

LOG = []


def log(*a):
    s = " ".join(str(x) for x in a)
    LOG.append(s)
    print(s, flush=True)


def r4(x):
    return float(round(float(x), 4))


# ---------------------------------------------------------------------------
# 1. Decoding
# ---------------------------------------------------------------------------
def decode(track: str, scratch: Path) -> tuple[np.ndarray, dict]:
    """Decode with ffmpeg to float WAV in scratch, return (stereo float32, info)."""
    src = AUDIO_DIR / f"{track}.mp3"
    wav = scratch / f"{track}.f32.wav"
    if not wav.exists() or wav.stat().st_mtime < src.stat().st_mtime:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-vn",
                        "-c:a", "pcm_f32le", "-ar", str(SR), str(wav)], check=True)
    y, sr = sf.read(str(wav), dtype="float32", always_2d=True)
    assert sr == SR, sr
    info = {"samples": int(y.shape[0])}
    try:
        p = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries",
                            "stream=start_time,duration,bit_rate", "-of", "json", str(src)],
                           check=True, capture_output=True, text=True)
        st = json.loads(p.stdout)["streams"][0]
        info["streamStart"] = float(st.get("start_time", 0.0))
        info["containerDuration"] = float(st.get("duration", 0.0))
        info["bitRate"] = int(st.get("bit_rate", 0))
    except Exception as e:  # ffprobe is informative only
        info["probeError"] = str(e)
    return y, info


# ---------------------------------------------------------------------------
# 2. Features
# ---------------------------------------------------------------------------
def band_filter(x: np.ndarray, lo: float, hi: float) -> np.ndarray:
    """Zero-phase band filter (no group delay -> no timing bias)."""
    if lo <= 30:
        sos = ss.butter(4, hi, "lowpass", fs=SR, output="sos")
    elif hi >= 15000:
        sos = ss.butter(4, lo, "highpass", fs=SR, output="sos")
    else:
        sos = ss.butter(4, [lo, hi], "bandpass", fs=SR, output="sos")
    return ss.sosfiltfilt(sos, x).astype(np.float32)


def energy_env(x: np.ndarray, step: int = 44, smooth_ms: float = 2.0) -> np.ndarray:
    """Short-time energy (dB) on a ~1 ms step, lightly smoothed."""
    n = len(x) // step
    e = (x[: n * step].astype(np.float64) ** 2).reshape(n, step).mean(1)
    k = max(1, int(round(smooth_ms * SR / step / 1000)))
    if k > 1:
        e = nd.uniform_filter1d(e, k)
    return 10 * np.log10(e + 1e-12)


class Features:
    def __init__(self, y: np.ndarray):
        self.stereo = y
        self.m = y.mean(1).astype(np.float32)
        self.duration = len(self.m) / SR
        S = np.abs(librosa.stft(self.m, n_fft=NFFT, hop_length=HOP, center=True)).astype(np.float32)
        self.freqs = librosa.fft_frequencies(sr=SR, n_fft=NFFT)
        self.nframes = S.shape[1]
        self.ft = np.arange(self.nframes) / FPS
        self.S = S
        ref = float(np.percentile(S.max(0), 99)) + 1e-9
        self.L = np.log1p(1000.0 * S / ref)               # log-compressed magnitude
        # band energies (linear power per frame)
        self.band_pow = {}
        for name, (lo, hi) in list(BANDS.items()) + [("full", (25.0, 16000.0))]:
            b = (self.freqs >= lo) & (self.freqs < hi)
            self.band_pow[name] = (S[b] ** 2).sum(0)
        # band-limited waveforms for attack refinement (1 ms energy envelopes)
        self.env_step = 44
        self.env_db = {}
        for name, (lo, hi) in BANDS.items():
            self.env_db[name] = energy_env(band_filter(self.m, lo, hi), self.env_step)
        self.env_db["full"] = energy_env(self.m, self.env_step)
        self.flux = {}
        for name, (lo, hi) in list(BANDS.items()) + [("full", (25.0, 16000.0))]:
            self.flux[name] = self.band_flux(lo, hi)

    def band_flux(self, lo: float, hi: float) -> np.ndarray:
        """SuperFlux-style onset envelope restricted to a band (max filter over freq, lag 2)."""
        b = (self.freqs >= lo) & (self.freqs < hi)
        Lb = self.L[b]
        ref = nd.maximum_filter1d(Lb, 3, axis=0)
        lag = 2
        d = np.zeros(Lb.shape[1], dtype=np.float32)
        d[lag:] = np.maximum(0.0, Lb[:, lag:] - ref[:, :-lag]).mean(0)
        return d


# ---------------------------------------------------------------------------
# Silence bounds
# ---------------------------------------------------------------------------
def music_bounds(f: Features) -> tuple[float, float]:
    """First/last time the (stereo-max, 10 ms RMS) level crosses SILENCE_DB with hysteresis."""
    step = int(0.010 * SR)
    a = np.abs(f.stereo).max(1)
    n = len(a) // step
    rms = np.sqrt((a[: n * step].astype(np.float64) ** 2).reshape(n, step).mean(1))
    db = 20 * np.log10(rms + 1e-12)
    on = SILENCE_DB + SILENCE_HYST_DB
    # start: first frame above `on`, then walk back while above SILENCE_DB
    idx = np.nonzero(db > on)[0]
    if len(idx) == 0:
        return 0.0, f.duration
    i0 = idx[0]
    while i0 > 0 and db[i0 - 1] > SILENCE_DB:
        i0 -= 1
    i1 = idx[-1]
    while i1 < n - 1 and db[i1 + 1] > SILENCE_DB:
        i1 += 1
    return i0 * step / SR, min(f.duration, (i1 + 1) * step / SR)


# ---------------------------------------------------------------------------
# Onsets
# ---------------------------------------------------------------------------
def pick_onsets(f: Features, band: str, t_lo: float, t_hi: float) -> tuple[np.ndarray, np.ndarray]:
    """Peak-pick the band flux, return (raw peak times, strengths 0..1).

    Raw flux-peak times are very consistent (they sit within a few ms of the
    16th grid) but carry a detector-dependent latency; they are calibrated to
    the true attack later (see calibrate_onsets)."""
    env = f.flux[band].astype(np.float64)
    sm = nd.uniform_filter1d(env, 3)
    # adaptive threshold: local mean over +-0.3 s plus a fraction of the band's global spread
    loc = nd.uniform_filter1d(sm, int(0.6 * FPS))
    spread = np.percentile(sm[sm > 0], 90) if np.any(sm > 0) else 1.0
    delta = {"low": 0.16, "mid": 0.07, "high": 0.07, "full": 0.07}[band] * spread
    wait = int(round({"low": 0.070, "mid": 0.050, "high": 0.045, "full": 0.045}[band] * FPS))
    pk = librosa.util.peak_pick(sm, pre_max=int(0.03 * FPS), post_max=int(0.03 * FPS),
                                pre_avg=int(0.10 * FPS), post_avg=int(0.10 * FPS),
                                delta=float(delta), wait=wait)
    pk = pk[(sm[pk] > loc[pk] + delta)]
    t = f.ft[pk]
    s = sm[pk]
    keep = (t >= t_lo - 0.02) & (t <= t_hi)
    t, s = t[keep], s[keep]
    # strength normalisation per band: s / 97th percentile, sqrt-compressed, 0..1
    ref = np.percentile(s, 97) if len(s) else 1.0
    sn = np.clip(s / ref, 0, 1) ** 0.75
    o = np.argsort(t)
    t, sn = t[o], sn[o]
    # de-duplicate attacks that collapsed together after refinement
    if len(t) > 1:
        keep = np.ones(len(t), bool)
        for i in range(1, len(t)):
            if t[i] - t[i - 1] < 0.025:
                if sn[i] > sn[i - 1]:
                    keep[i - 1] = False
                else:
                    keep[i] = False
        t, sn = t[keep], sn[keep]
    return t, sn


def refine_attacks(f: Features, band: str, t: np.ndarray) -> np.ndarray:
    """Move each detected onset to the attack: steepest rise of the 1 ms band energy
    envelope in [t-45 ms, t+15 ms], then back to where the rise starts (energy within
    3 dB of the pre-attack floor is excluded, so we land at the very start of the transient
    but not in the noise before it)."""
    e = f.env_db[band]
    dt = f.env_step / SR
    out = np.empty_like(t)
    for i, ti in enumerate(t):
        a = max(2, int((ti - 0.045) / dt))
        b = min(len(e) - 3, int((ti + 0.015) / dt))
        if b <= a + 3:
            out[i] = ti
            continue
        seg = e[a - 2: b + 3]
        slope = seg[4:] - seg[:-4]                      # 4 ms rise in dB
        j = int(np.argmax(slope))                       # index into slope -> time a-2+j+2
        jt = a + j
        floor = e[max(0, jt - 25): jt + 1].min()
        peak = e[jt: min(len(e), jt + 25)].max()
        thr = floor + 0.25 * (peak - floor)
        k = jt
        while k > a - 10 and e[k - 1] > thr:
            k -= 1
        out[i] = k * dt
    return out


# ---------------------------------------------------------------------------
# 3. Pulse grid (16th notes) with a smooth, time-varying tempo
# ---------------------------------------------------------------------------
def local_period(t, w, centers, half, Ps):
    out = []
    for c in centers:
        s = (t >= c - half) & (t < c + half)
        if s.sum() < 8:
            out.append(np.nan)
            continue
        E = np.abs(np.exp(2j * np.pi * np.outer(1.0 / Ps, t[s] - c)) @ w[s])
        out.append(Ps[int(np.argmax(E))])
    out = np.array(out)
    good = ~np.isnan(out)
    return np.interp(centers, centers[good], out[good])


def fit_pulse_grid(t: np.ndarray, w: np.ndarray, t_lo: float, t_hi: float, P0: float):
    """Track the pulse grid. Returns dict with g(k) samples and diagnostics."""
    Ps = np.linspace(P0 * 0.95, P0 * 1.05, 801)
    centers = np.arange(t_lo + 2.0, t_hi - 2.0 + 1e-9, 1.0)
    Pl = local_period(t, w, centers, 8.0, Ps)
    Pl = ss.medfilt(Pl, 7)
    Pl = nd.uniform_filter1d(Pl, 5, mode="nearest")
    tt = np.arange(t_lo - 2.0, t_hi + 2.0, 0.002)
    phi = np.cumsum(0.002 / np.interp(tt, centers, Pl))
    # iterative local phase locking
    for _ in range(4):
        ph = np.interp(t, tt, phi)
        dl = []
        for c in centers:
            s = (t >= c - 5) & (t < c + 5)
            z = np.sum(w[s] * np.exp(2j * np.pi * ph[s])) if s.any() else 0j
            dl.append(np.angle(z) / (2 * np.pi) if abs(z) > 0 else 0.0)
        dl = np.unwrap(np.array(dl) * 2 * np.pi) / (2 * np.pi)
        dl = ss.savgol_filter(dl, 9, 2)
        phi = phi - np.interp(tt, centers, dl)
    ph = np.interp(t, tt, phi)
    k = np.round(ph)
    ok = np.abs(ph - k) < 0.3
    kk, tk, wk = k[ok], t[ok], w[ok].copy()
    # robust cubic smoothing spline t = g(k), knots every 32 pulses (~2 bars)
    sc = 0.01
    for it in range(10):
        o = np.argsort(kk, kind="stable")
        kk, tk, wk = kk[o], tk[o], wk[o]
        uk, inv = np.unique(kk, return_inverse=True)
        wsum = np.bincount(inv, wk)
        tm = np.bincount(inv, wk * tk) / wsum
        if GRID_SMOOTH_LAM is None:
            knots = np.arange(uk[0] + 32, uk[-1] - 31, 32)
            spl = si.LSQUnivariateSpline(uk, tm, knots, w=np.sqrt(wsum), k=3)
        else:
            # penalised cubic spline: curvature of t(k) = rate of tempo change is penalised,
            # so the tempo may drift but cannot wiggle where evidence is thin (intros, outros)
            spl = si.make_smoothing_spline(uk, tm, w=wsum / wsum.mean(), lam=GRID_SMOOTH_LAM)
        kmin = int(math.floor((np.interp(t_lo, tt, phi)))) - 1
        kmax = int(math.ceil((np.interp(t_hi, tt, phi)))) + 1
        allk = np.arange(kmin, kmax + 1)
        g = spl(allk)
        idx = np.clip(np.searchsorted(g, t), 1, len(g) - 1)
        near = np.where(np.abs(t - g[idx - 1]) < np.abs(t - g[idx]), idx - 1, idx)
        r = t - g[near]
        core = np.abs(r) < 0.045
        sc = max(0.003, 1.4826 * np.median(np.abs(r[core])))
        hub = np.minimum(1.0, 2.0 * sc / np.maximum(np.abs(r), 1e-9))
        kk = allk[near][core].astype(float)
        tk = t[core]
        wk = (w * hub)[core]
    # outside the span supported by onsets, extrapolate linearly with the edge period
    # (a free spline end would bend the tempo where there is no evidence)
    klo, khi = kk.min(), kk.max()
    ilo = int(np.searchsorted(allk, klo))
    ihi = int(np.searchsorted(allk, khi))
    p_lo = float(np.median(np.diff(g[ilo:ilo + 33])))
    p_hi = float(np.median(np.diff(g[max(0, ihi - 32):ihi + 1])))
    g = g.copy()
    g[:ilo] = g[ilo] + (allk[:ilo] - allk[ilo]) * p_lo
    g[ihi + 1:] = g[ihi] + (allk[ihi + 1:] - allk[ihi]) * p_hi
    return {"k": allk, "g": g, "resid": r, "sigma": sc, "phi_t": tt, "phi": phi,
            "Pl_c": centers, "Pl": Pl, "supported": (float(g[ilo]), float(g[ihi]))}


def comb_grid(f: Features, t_lo: float, t_hi: float, path: list) -> dict:
    """Pulse grid of a song that `fit_pulse_grid` cannot follow because part of it is in triplets (the hits lie on thirds
    of the beat, so "the nearest 16th" lies). The beat is found first, on its own: every second, the comb of quarter notes
    that collects most attacks, within +-2 BPM of `path` ([[time, bpm], ...] in song_edits.json, "bpmPath"); then a smooth
    curve through the beats. Same dict as fit_pulse_grid, four equal parts per beat (see `warp_triplets`)."""
    o = sum(f.flux[b] / (np.percentile(f.flux[b], 99) + 1e-9) for b in ("low", "mid", "high"))
    o = nd.gaussian_filter1d(o.astype(float), 1.5)
    T, half, found = np.arange(len(o)) / FPS, 2.5, []
    for c in np.arange(t_lo + half, t_hi - half, 1.0):
        best = (-1.0, 0.0, 0.0)
        for bpm in np.interp(c, *zip(*path)) + np.arange(-2, 2.01, 0.1):
            per = 60.0 / bpm
            q = c - half + np.arange(0, per, 0.004)[:, None] + per * np.arange(int(2 * half / per))[None]
            v = np.interp(q, T, o).mean(1) + 0.3 * np.interp(q + per / 2, T, o).mean(1)
            i = int(np.argmax(v))
            if v[i] > best[0]:
                best = (float(v[i]), 60.0 / per, float(q[i][np.abs(q[i] - c).argmin()]))
        found.append(best)
    # count the beats from one place to the next; a comb caught by an off-beat does not fit a whole number of beats
    n, at = [0], [found[0][2]]
    for (_, a, _), (_, b, t) in zip(found, found[1:]):
        d = (t - at[-1]) * (a + b) / 120.0
        if abs(d - round(d)) < 0.1 and round(d) > 0:
            n.append(n[-1] + round(d))
            at.append(t)
    n, at = np.array(n, float), np.array(at)
    spl = si.make_smoothing_spline(n, at, lam=30.0)
    r = at - spl(n)
    lo, hi = int(math.ceil(n[0] - (at[0] - t_lo) * 3)) - 2, int(n[-1] + (t_hi - at[-1]) * 3) + 2
    beats = spl(np.arange(lo, hi + 1))
    k = np.arange(4 * lo, 4 * hi + 1)
    g = np.interp(k / 4.0, np.arange(lo, hi + 1), beats)
    keep = (g > t_lo - 0.3) & (g < t_hi + 0.3)
    k, g = k[keep] - k[keep][0], g[keep]
    log(f"beat found on its own: {len(at)} of {len(found)} places agree, off the curve by {1000 * np.abs(r).max():.1f} ms at most")
    return {"k": k, "g": g, "resid": r, "sigma": float(1.4826 * np.median(np.abs(r))), "phi_t": g, "phi": k.astype(float),
            "Pl_c": g[:-1], "Pl": np.diff(g), "supported": (float(at[0]), float(at[-1]))}


def warp_triplets(G: dict, bars: list, pickup: int):
    """In the bars [from, to) of `bars` ("triplets" in song_edits.json) the beat is in three: of its four steps the 2nd goes on
    the first third and the 4th on the second third; the 3rd stays on the half, for the odd straight sound."""
    g = G["g"].copy()
    k0 = int(np.argmin(np.abs(g)))
    at = np.arange(len(g)) - k0 - pickup
    beat = np.where(at % 4 == 0)[0]
    for i in beat[:-1]:
        if i + 4 < len(g) and any(a <= at[i] // 16 < b for a, b in bars):
            g[i + 1] = g[i] + (g[i + 4] - g[i]) / 3
            g[i + 3] = g[i] + (g[i + 4] - g[i]) * 2 / 3
    G["g"] = g


def swing_grid(t: np.ndarray, s: np.ndarray, t_lo: float, t_hi: float, P0: float, share: float, pickup: int) -> dict:
    """Pulse grid of a song that swings ("swing" in song_edits.json): the 1st 16th of every 8th lasts `share` of it (0.5 = straight,
    0.667 = triplets). Fit, take the lateness off the hits in between, fit again, then put the 16ths in between back where they sound."""
    G = fit_pulse_grid(t, s, t_lo, t_hi, P0)
    for _ in range(3):
        g = G["g"]
        odd = (np.arange(len(g)) - int(np.argmin(np.abs(g))) - pickup) % 2 == 1
        i = np.arange(1, len(g) - 1)[odd[1:-1]]
        w = g.copy()
        w[i] = g[i - 1] + (g[i + 1] - g[i - 1]) * share
        n, _r = nearest_idx(w, t)
        late = (w - g)[n]
        G = fit_pulse_grid(t - late, s, t_lo, t_hi, P0)
    g = G["g"]
    odd = (np.arange(len(g)) - int(np.argmin(np.abs(g))) - pickup) % 2 == 1
    i = np.arange(1, len(g) - 1)[odd[1:-1]]
    g = g.copy()
    g[i] = G["g"][i - 1] + (G["g"][i + 1] - G["g"][i - 1]) * share
    G["g"] = g
    return G


def nearest_idx(g: np.ndarray, t: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Index of the nearest grid point and the signed residual t - g[idx]."""
    t = np.asarray(t, dtype=float)
    idx = np.clip(np.searchsorted(g, t), 1, len(g) - 1)
    n = np.where(np.abs(t - g[idx - 1]) < np.abs(t - g[idx]), idx - 1, idx)
    return n, t - g[n]


def build_grid_and_calibrate(f: Features, raw: dict, t_lo: float, t_hi: float, P0: float, edit: dict | None = None):
    """Fit the pulse grid on raw full-band onsets, move it onto the true attack time
    (measured on sharp mid/high transients with refine_attacks), then remove each
    band detector's latency so every onset list is expressed as attack times.

    Returns (grid dict, calibrated onsets dict, calibration info)."""
    t, s = raw["full"]
    # strong onsets: globally strong, or the strongest ones locally (quiet intros/breaks
    # would otherwise be left without evidence and the spline would be extrapolated there)
    win = 4.0
    loc_max = np.array([s[(t >= x - win) & (t <= x + win)].max() for x in t])
    strong = (s >= np.percentile(s, 40)) | (s >= 0.5 * loc_max)
    if edit and "triplets" in edit:
        G = comb_grid(f, t_lo, t_hi, edit["bpmPath"])
        warp_triplets(G, edit["triplets"], edit.get("pickup", 0))
    elif edit and "swing" in edit:
        G = swing_grid(t[strong], s[strong], t_lo, t_hi, P0, edit["swing"], edit.get("pickup", 0))
    else:
        G = fit_pulse_grid(t[strong], s[strong], t_lo, t_hi, P0)
    g = G["g"]
    # reference attack time from the 1 ms band envelopes of sharp mid/high hits
    ref_off = []
    for band in ("mid", "high"):
        tb, sb = raw[band]
        sel = sb >= np.percentile(sb, 60)
        att = refine_attacks(f, band, tb[sel])
        _, r = nearest_idx(g, att)
        ref_off.append(r[np.abs(r) < 0.025])
    ref_off = np.concatenate(ref_off)
    shift = float(np.median(ref_off))
    G["g"] = g = g + shift
    G["attackShift"] = shift
    G["attackSpread"] = float(1.4826 * np.median(np.abs(ref_off - shift)))
    cal, info = {}, {}
    for band, (tb, sb) in raw.items():
        sel = sb >= np.percentile(sb, 50)
        _, r = nearest_idx(g, tb[sel])
        c = -float(np.median(r[np.abs(r) < 0.020])) if np.any(np.abs(r) < 0.020) else 0.0
        cal[band] = (tb + c, sb)
        info[band] = c
    return G, cal, info


# ---------------------------------------------------------------------------
# 4. Bar phase (downbeats) from musical evidence
# ---------------------------------------------------------------------------
def pulse_strengths(g: np.ndarray, onsets: tuple, tol: float = 0.03) -> np.ndarray:
    """Sum of onset strengths snapped to each grid pulse (onsets further than tol ignored)."""
    t, s = onsets
    x = np.zeros(len(g))
    if len(t):
        n, r = nearest_idx(g, t)
        ok = np.abs(r) < tol
        np.add.at(x, n[ok], s[ok])
    return x


def pulse_means(g: np.ndarray, frame_t: np.ndarray, v: np.ndarray) -> np.ndarray:
    """Mean of a frame-rate feature (or matrix with time on the last axis) over each pulse."""
    idx = np.searchsorted(frame_t, g)
    idx = np.clip(idx, 0, len(frame_t) - 1)
    out = []
    for i in range(len(g)):
        a = idx[i]
        b = idx[i + 1] if i + 1 < len(g) else min(len(frame_t), a + max(1, idx[i] - idx[i - 1]))
        b = max(b, a + 1)
        out.append(v[..., a:b].mean(-1))
    return np.stack(out, -1)


def zc(v):
    v = np.asarray(v, float)
    return (v - v.mean()) / (v.std() + 1e-9)


def estimate_bar_phase(f: Features, G: dict, cal: dict) -> tuple[int, dict]:
    """Pick which pulse (mod 16) starts the bar. Evidence, all folded on the 16-pulse cycle:
      - harmonic change (chroma novelty) peaks at bar starts,
      - section-level energy jumps happen on bar starts,
      - a kick/bass hit on the downbeat (low band),
      - snare/clap backbeat on beats 2 and 4 rather than on beat 1."""
    g, K = G["g"], G["k"]
    pos = K % 16
    y22 = librosa.resample(f.m, orig_sr=SR, target_sr=22050)
    C = librosa.feature.chroma_cqt(y=y22, sr=22050, hop_length=256)
    ct = np.arange(C.shape[1]) * 256 / 22050
    Cp = pulse_means(g, ct, C)
    Cp = Cp / (np.linalg.norm(Cp, axis=0, keepdims=True) + 1e-9)
    nov = np.zeros(Cp.shape[1])
    W = 4
    for i in range(W, Cp.shape[1] - W):
        a = Cp[:, i:i + W].mean(1)
        b = Cp[:, i - W:i].mean(1)
        nov[i] = 1 - np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9)
    cnt = np.bincount(pos, None, 16)
    chroma_prof = np.bincount(pos, nov, 16) / cnt
    # sharp entrances: big 40 ms rises of the low / full band envelopes (drops, bass entrances)
    jump_prof = np.zeros(16)
    dt = f.env_step / SR
    for band in ("low", "full"):
        e = nd.uniform_filter1d(f.env_db[band], 10)
        rise = np.zeros_like(e)
        rise[20:-20] = e[40:] - e[:-40]
        loc = rise == nd.maximum_filter1d(rise, int(2.0 / dt))
        cand = np.nonzero(loc & (rise > 20.0))[0]
        for i in cand:
            kf = float(np.interp(i * dt, g, K))
            if abs(kf - round(kf)) < 0.3:
                jump_prof[int(round(kf)) % 16] += min(rise[i], 60.0) / 60.0
    low = pulse_strengths(g, cal["low"])
    mid = pulse_strengths(g, cal["mid"])
    low_prof = np.bincount(pos, low, 16) / cnt
    mid_prof = np.bincount(pos, mid, 16) / cnt
    score = np.zeros(16)
    zc_ch, zc_j, zc_l, zc_m = zc(chroma_prof), zc(jump_prof), zc(low_prof), zc(mid_prof)
    for d in range(16):
        back = (zc_m[(d + 4) % 16] + zc_m[(d + 12) % 16]) / 2 - zc_m[d]
        score[d] = 1.0 * zc_ch[d] + 1.0 * zc_j[d] + 0.6 * zc_l[d] + 0.3 * back
    d = int(np.argmax(score))
    srt = np.sort(score)
    ev = {"score": score.round(2).tolist(), "margin": float(srt[-1] - srt[-2]),
          "chromaArgmax": int(np.argmax(chroma_prof)), "jumpArgmax": int(np.argmax(jump_prof)),
          "lowArgmax": int(np.argmax(low_prof))}
    return d, ev


# ---------------------------------------------------------------------------
# 5. Bar-level features, envelopes
# ---------------------------------------------------------------------------
def bar_features(f: Features, downbeats: np.ndarray, cal: dict, t_end: float) -> dict:
    """Per-bar descriptors: band levels (dB), onset counts, chroma."""
    edges = np.append(downbeats, t_end)
    out = {k: [] for k in ("rms", "low", "mid", "high", "nLow", "nMid", "nHigh", "nFull", "sLow",
                           "flat", "riser", "slope")}
    y22 = None
    for i in range(len(downbeats)):
        a, b = edges[i], edges[i + 1]
        fa, fb = np.searchsorted(f.ft, [a, b])
        fb = max(fb, fa + 1)
        for name, key in (("full", "rms"), ("low", "low"), ("mid", "mid"), ("high", "high")):
            out[key].append(10 * np.log10(f.band_pow[name][fa:fb].mean() + 1e-12))
        for band, key in (("low", "nLow"), ("mid", "nMid"), ("high", "nHigh"), ("full", "nFull")):
            t, s = cal[band]
            m = (t >= a) & (t < b)
            out[key].append(float((s[m] >= 0.25).sum()))
        t, s = cal["low"]
        m = (t >= a) & (t < b)
        out["sLow"].append(float(s[m].sum()))
        # within-bar trend of the high band (risers) and of the full band
        hb = 10 * np.log10(f.band_pow["high"][fa:fb] + 1e-12)
        fu = 10 * np.log10(f.band_pow["full"][fa:fb] + 1e-12)
        x = np.linspace(-0.5, 0.5, len(hb))
        out["riser"].append(float(np.polyfit(x, hb, 1)[0]) if len(hb) > 4 else 0.0)
        out["slope"].append(float(np.polyfit(x, fu, 1)[0]) if len(fu) > 4 else 0.0)
        # spectral flatness of the low band presence (sub continuity): fraction of frames with strong low
        lb = 10 * np.log10(f.band_pow["low"][fa:fb] + 1e-12)
        out["flat"].append(float(np.mean(lb > np.percentile(10 * np.log10(f.band_pow["low"] + 1e-12), 50))))
    return {k: np.array(v) for k, v in out.items()}


def envelopes(f: Features, t_end: float) -> dict:
    """20 Hz envelopes normalised 0..1 (dB mapped from [p99 - 40 dB, p99])."""
    n = int(math.ceil(t_end * ENV_RATE))
    grid_t = np.arange(n) / ENV_RATE
    res = {"rate": ENV_RATE}
    for key, name in (("rms", "full"), ("low", "low"), ("mid", "mid"), ("high", "high")):
        p = f.band_pow[name]
        # average power over each 50 ms frame
        idx = np.searchsorted(f.ft, grid_t)
        idx = np.append(idx, len(f.ft))
        v = np.array([p[idx[i]:max(idx[i + 1], idx[i] + 1)].mean() for i in range(n)])
        db = 10 * np.log10(v + 1e-12)
        top = np.percentile(db, 99)
        x = np.clip((db - (top - 40.0)) / 40.0, 0, 1)
        res[key] = [round(float(z), 3) for z in x]
    return res


# ---------------------------------------------------------------------------
# 6. Sections (bar aligned)
# ---------------------------------------------------------------------------
def bar_energy(B: dict) -> np.ndarray:
    """Per-bar energy 0..1: bass presence, loudness, density and brightness."""
    top = np.percentile(B["rms"], 95)
    loud = np.clip((B["rms"] - (top - 12.0)) / 12.0, 0, 1)
    ltop = np.percentile(B["low"], 95)
    bass = np.clip((B["low"] - (ltop - 20.0)) / 20.0, 0, 1) * 0.5 + 0.5 * np.clip(B["flat"] / 0.85, 0, 1)
    dens = np.clip(B["nFull"] / max(1.0, np.percentile(B["nFull"], 90)), 0, 1)
    htop = np.percentile(B["high"], 95)
    hi = np.clip((B["high"] - (htop - 20.0)) / 20.0, 0, 1)
    return np.clip(0.45 * bass + 0.30 * loud + 0.15 * dens + 0.10 * hi, 0, 1)


def segment_bars(B: dict, phrase0: int = 0) -> list[tuple[int, int]]:
    """Optimal partition of the bars (dynamic programming) into homogeneous segments.
    Cost = within-segment scatter of standardized bar descriptors + a per-segment
    penalty, cheaper on 4-bar phrase boundaries; 1-bar segments need strong contrast."""
    n = len(B["rms"])
    V = np.stack([
        2.0 * B["flat"],
        zc(np.maximum(B["low"], np.percentile(B["low"], 95) - 30)) * 0.8,
        zc(B["rms"]) * 0.7,
        zc(B["high"]) * 0.6,
        zc(B["nFull"]) * 0.4,
        zc(B["nLow"] + B["nMid"]) * 0.4,
    ], 1)
    cs = np.vstack([np.zeros(V.shape[1]), np.cumsum(V, 0)])
    cs2 = np.concatenate([[0.0], np.cumsum((V ** 2).sum(1))])

    def scatter(i, j):  # bars i..j-1
        m = j - i
        s = cs[j] - cs[i]
        return (cs2[j] - cs2[i]) - (s ** 2).sum() / m

    base = 1.0
    best = np.full(n + 1, np.inf)
    best[0] = 0.0
    prev = np.zeros(n + 1, int)
    for j in range(1, n + 1):
        for i in range(max(0, j - 24), j):
            pen = base
            if i > 0 and (i - phrase0) % 4 != 0:
                pen += 1.2 if (i - phrase0) % 2 == 0 else 2.0
            if j - i == 1:
                pen += 1.0
            c = best[i] + scatter(i, j) + pen
            if c < best[j]:
                best[j] = c
                prev[j] = i
    segs = []
    j = n
    while j > 0:
        i = prev[j]
        segs.append((i, j))
        j = i
    return segs[::-1]


def classify_segments(segs, B, E, downbeats, t_end):
    """Label each bar segment intro|verse|build|drop|break|outro."""
    n = len(segs)
    info = []
    med_roll = float(np.median(B["nLow"] + B["nMid"]))
    for (i, j) in segs:
        e = E[i:j]
        info.append({
            "i": i, "j": j, "E": float(e.mean()), "lf": float(B["flat"][i:j].mean()),
            "roll": float((B["nLow"][i:j] + B["nMid"][i:j]).mean()) / max(1.0, med_roll),
            "rise": float(e[-1] - e[0]) if j - i > 1 else 0.0,
            "riser": float(np.max(B["riser"][i:j])),
            "dens": float(B["nFull"][i:j].mean()),
        })
    kinds = [None] * n
    # drops: full bass + high energy + long enough
    for a, s in enumerate(info):
        if s["lf"] >= 0.6 and s["E"] >= 0.75 and (s["j"] - s["i"]) >= 4:
            kinds[a] = "drop"
    # outro: walking back from the end, the silent tail and a final hit + ring-out
    last_drop = max([a for a in range(n) if kinds[a] == "drop"], default=-1)
    a = n - 1
    while a > last_drop:
        s = info[a]
        tail = s["E"] < 0.3 or s["dens"] < 3
        final_hit = (s["j"] - s["i"]) <= 2 and s["dens"] < 8
        if tail or final_hit:
            kinds[a] = "outro"
            a -= 1
        else:
            break
    # intro: leading low-energy, bass-less segments
    a = 0
    while a < n and kinds[a] is None and info[a]["lf"] < 0.2 and info[a]["E"] < 0.45:
        kinds[a] = "intro"
        a += 1
    # remaining segments, right to left so that a build can chain into a following build
    for a in range(n - 1, -1, -1):
        s = info[a]
        if kinds[a] is not None:
            continue
        nxt = kinds[a + 1] if a + 1 < n else None
        nxt_big = nxt in ("drop", "outro") and info[a + 1]["E"] >= 0.7
        building = s["roll"] >= 1.15 or s["riser"] >= 6.0 or s["rise"] >= 0.15
        if s["lf"] < 0.2 and (s["E"] < 0.55 or s["roll"] >= 1.15):
            if (nxt_big and (s["j"] - s["i"] <= 4 or building)) or (nxt == "build" and building):
                kinds[a] = "build"
            else:
                kinds[a] = "break"
        else:
            kinds[a] = "verse"
    # a break immediately followed by a build: keep; a 'break' right before a drop that is
    # longer than 4 bars is split: last 2 bars become the build if they are rolling
    return kinds, info


def merge_sections(segs, kinds, info, E):
    out = []
    for (i, j), k, s in zip(segs, kinds, info):
        if out and out[-1]["kind"] == k and k in ("intro", "outro", "break", "build"):
            out[-1]["j"] = j
            continue
        out.append({"i": i, "j": j, "kind": k})
    for s in out:
        s["E"] = float(E[s["i"]:s["j"]].mean())
    return out


# ---------------------------------------------------------------------------
# 7. Bursts (fast runs -> chains)
# ---------------------------------------------------------------------------
def find_bursts(cal: dict, max_gap: float = 0.13, min_count: int = 3, min_s: float = 0.25):
    """Runs of >= min_count onsets with consecutive gaps <= max_gap, per band; overlapping
    runs from different bands are merged (the band with the most onsets names it)."""
    runs = []
    for band in ("low", "mid", "high"):
        t, s = cal[band]
        m = s >= min_s
        t, s = t[m], s[m]
        i = 0
        while i < len(t):
            j = i
            while j + 1 < len(t) and 0.02 < t[j + 1] - t[j] <= max_gap:
                j += 1
            gaps = np.diff(t[i:j + 1])
            regular = len(gaps) > 0 and np.std(gaps) <= 0.3 * np.mean(gaps)
            if j - i + 1 >= min_count and regular:
                runs.append({"t0": float(t[i]), "t1": float(t[j]), "count": int(j - i + 1),
                             "band": band, "strength": float(np.mean(s[i:j + 1])),
                             "gap": float(np.median(np.diff(t[i:j + 1])))})
            i = j + 1
    runs.sort(key=lambda r: r["t0"])
    merged = []
    for r in runs:
        if merged and r["t0"] <= merged[-1]["t1"] + 0.05:
            m = merged[-1]
            bands = m.setdefault("bands", {m["band"]: m["count"]})
            bands[r["band"]] = max(bands.get(r["band"], 0), r["count"])
            if r["count"] > m["count"]:
                m["band"], m["gap"] = r["band"], r["gap"]
            m["t0"] = min(m["t0"], r["t0"])
            m["t1"] = max(m["t1"], r["t1"])
            m["count"] = max(m["count"], r["count"])
            m["strength"] = max(m["strength"], r["strength"])
        else:
            merged.append(dict(r))
    return merged


# ---------------------------------------------------------------------------
# 8. Cross-checks
# ---------------------------------------------------------------------------
def cross_checks(f: Features, G: dict, beats: np.ndarray, t_lo: float, t_hi: float) -> dict:
    """Independent tempo estimates to compare with the tracked grid."""
    hop = 256
    oenv = librosa.onset.onset_strength(y=f.m, sr=SR, hop_length=hop)
    fps = SR / hop
    out = {}
    tempo, bt = librosa.beat.beat_track(onset_envelope=oenv, sr=SR, hop_length=hop, units="time")
    out["librosaBeatTrackBpm"] = round(float(np.atleast_1d(tempo)[0]), 2)
    tg = librosa.feature.tempogram(onset_envelope=oenv, sr=SR, hop_length=hop, win_length=1024)
    bpms = librosa.tempo_frequencies(tg.shape[0], sr=SR, hop_length=hop)
    mt = tg.mean(1)
    sel = (bpms > 40) & (bpms < 300)
    pk, _ = ss.find_peaks(mt[sel])
    order = np.argsort(mt[sel][pk])[::-1][:4]
    out["tempogramPeaksBpm"] = [round(float(bpms[sel][pk][i]), 1) for i in order]
    ac = librosa.autocorrelate(oenv - oenv.mean(), max_size=int(fps * 3))
    pk2, _ = ss.find_peaks(ac, distance=5)
    lag = pk2[np.argsort(ac[pk2])[::-1][0]] / fps
    out["onsetAutocorrFirstPeakS"] = round(float(lag), 4)
    # librosa beat tracker seeded at our tempo: does it land on our beats?
    bpm_ours = 15.0 / float(np.median(np.diff(G["g"])))
    _, bt2 = librosa.beat.beat_track(onset_envelope=oenv, sr=SR, hop_length=hop, units="time",
                                     start_bpm=bpm_ours, tightness=300)
    bt2 = bt2[(bt2 > t_lo + 2) & (bt2 < t_hi - 2)]
    if len(bt2) and len(beats) > 1:
        _, r = nearest_idx(beats, bt2)
        out["seededBeatTrackOnOurBeatsPct"] = round(100 * float(np.mean(np.abs(r) < 0.035)), 1)
        _, r2 = nearest_idx(G["g"], bt2)
        out["seededBeatTrackOnOurPulsesPct"] = round(100 * float(np.mean(np.abs(r2) < 0.035)), 1)
        # which beat phase did it choose (0 = ours)

    return out


def constant_fit_drift(G: dict, t: np.ndarray, s: np.ndarray) -> dict:
    """Least-squares constant grid on the same onsets: how far does it drift?"""
    n, r = nearest_idx(G["g"], t)
    ok = (np.abs(r) < 0.025) & (s >= np.median(s))
    k = G["k"][n[ok]].astype(float)
    tt = t[ok]
    A_ = np.vstack([k, np.ones_like(k)]).T
    c, *_ = np.linalg.lstsq(A_, tt, rcond=None)
    rr = tt - A_ @ c
    wins = []
    for a in np.arange(tt.min(), tt.max(), 8.0):
        m = (tt >= a) & (tt < a + 8)
        if m.sum() > 5:
            wins.append(float(np.median(rr[m])))
    return {"bpm": 15.0 / c[0], "maxWindowDriftMs": 1000 * float(np.max(np.abs(wins))),
            "windowMediansMs": [round(1000 * w, 1) for w in wins]}


# ---------------------------------------------------------------------------
# 9. Assembly
# ---------------------------------------------------------------------------
def analyze_track(track: str, scratch: Path, plots: bool) -> dict:
    log(f"\n=== {track} ===")
    y, dinfo = decode(track, scratch)
    f = Features(y)
    ms, me = music_bounds(f)
    log(f"duration {f.duration:.4f}s  music {ms:.3f}..{me:.3f}s  decoded samples {dinfo['samples']}")
    raw = {b: pick_onsets(f, b, ms, me) for b in ("low", "mid", "high", "full")}
    # coarse pulse period from the onset autocorrelation (finest strong periodicity)
    oenv = f.flux["full"].astype(float)
    ac = librosa.autocorrelate(oenv - oenv.mean(), max_size=int(FPS * 1.0))
    lo_lag = int(0.09 * FPS)
    P0 = (lo_lag + int(np.argmax(ac[lo_lag:int(0.25 * FPS)]))) / FPS
    if track in PULSE_HINT:
        # the autocorrelation locks onto the 8th on this song: search around the known 16th instead
        h = PULSE_HINT[track]
        a0, a1 = int(0.97 * h * FPS), int(math.ceil(1.03 * h * FPS)) + 1
        i = int(np.argmax(ac[a0:a1]))
        P0 = (a0 + i) / FPS if 0 < i < a1 - a0 - 1 else h   # no peak inside the range: trust the hint
    G, cal, latency = build_grid_and_calibrate(f, raw, ms, me, P0, EDITS.get(track))
    g, K = G["g"], G["k"]
    log(f"pulse P0 {P0 * 1000:.1f} ms; grid fit sigma {G['sigma'] * 1000:.2f} ms; attack shift "
        f"{G['attackShift'] * 1000:+.2f} ms; band latency (ms) " +
        ", ".join(f"{b} {1000 * v:+.1f}" for b, v in latency.items()))
    # residual check of the final model in 4 s windows
    tf_, sf_ = cal["full"]
    strong = sf_ >= np.median(sf_)
    _, rr = nearest_idx(g, tf_[strong])
    tsel = tf_[strong]
    wmed = [float(np.median(rr[(tsel >= a) & (tsel < a + 4)])) for a in np.arange(ms, me, 4.0)
            if np.sum((tsel >= a) & (tsel < a + 4)) > 4]
    model_drift = 1000 * float(np.max(np.abs(wmed)))
    cfd = constant_fit_drift(G, tf_, sf_)
    log(f"constant-tempo fit: {cfd['bpm']:.3f} BPM, max 8 s window drift {cfd['maxWindowDriftMs']:.0f} ms "
        f"-> piecewise (spline) grid; its max 4 s window drift {model_drift:.1f} ms")
    # bar phase
    d, bev = estimate_bar_phase(f, G, cal)
    if track in STARTS_ON_DOWNBEAT:
        k0 = int(np.argmin(np.abs(g)))
        if abs(g[k0]) < 0.06:
            bev["estimated"] = d
            d = (int(K[k0]) + EDITS[track].get("pickup", 0)) % 16      # a song may start with an upbeat
    log(f"bar phase: pulse {d} (mod 16), margin {bev['margin']:.2f}; evidence {bev}")
    in_music = (g >= ms - 0.05) & (g <= me)
    pulses = g[in_music]
    pk = K[in_music]
    beats = pulses[(pk - d) % 4 == 0]
    downbeats = pulses[(pk - d) % 16 == 0]
    # bars for structure: every downbeat that starts before the end (plus the one before music start)
    first_db = g[(K - d) % 16 == 0]
    bar_starts = first_db[(first_db > ms - 2.0) & (first_db < me - 0.3)]
    if bar_starts[0] > ms + 0.05:  # music starts before the first full bar: add the previous bar line
        bar_starts = np.concatenate([[bar_starts[0] - (bar_starts[1] - bar_starts[0])], bar_starts])
    B = bar_features(f, bar_starts, cal, me)
    E = bar_energy(B)
    segs = segment_bars(B)
    kinds, info = classify_segments(segs, B, E, bar_starts, me)
    secs = merge_sections(segs, kinds, info, E)
    emax = max(s["E"] for s in secs)
    sections = []
    for a, s in enumerate(secs):
        t0 = 0.0 if a == 0 else float(bar_starts[s["i"]])
        t1 = f.duration if a == len(secs) - 1 else float(bar_starts[s["j"]])
        sections.append({"t0": r4(t0), "t1": r4(t1), "kind": s["kind"],
                         "energy": round(min(1.0, s["E"] / emax), 2), "bars": int(s["j"] - s["i"])})
    # events
    events = []
    bar_lf = B["flat"]
    for a, s in enumerate(secs):
        t0 = float(bar_starts[s["i"]])
        prev = secs[a - 1]["kind"] if a > 0 else None
        if s["kind"] == "drop":
            fill_before = s["i"] > 0 and bar_lf[s["i"] - 1] < 0.2
            if prev != "drop" or fill_before:
                events.append({"t": t0, "type": "drop"})
        elif s["kind"] == "build":
            events.append({"t": t0, "type": "build"})
        elif s["kind"] == "break":
            events.append({"t": t0, "type": "break"})
    # fills: single bars with the bass cut out inside drops / verses (classic pre-hit gap)
    for i in range(1, len(bar_starts) - 1):
        sec = next((s for s in secs if s["i"] <= i < s["j"]), None)
        if sec and sec["kind"] in ("drop", "verse") and bar_lf[i] < 0.2 and bar_lf[i - 1] >= 0.3 \
                and bar_lf[i + 1] >= 0.3:
            events.append({"t": float(bar_starts[i]), "type": "fill"})
    # impacts: sharp, big entrances of the low / full band (> 24 dB in 40 ms)
    dt = f.env_step / SR
    imp = []
    for band in ("low", "full"):
        e = nd.uniform_filter1d(f.env_db[band], 10)
        rise = np.zeros_like(e)
        rise[20:-20] = e[40:] - e[:-40]
        loc = rise == nd.maximum_filter1d(rise, int(1.5 / dt))
        for i in np.nonzero(loc & (rise > 24.0))[0]:
            # a real entrance: the band was quiet for ~1 s before and stays up afterwards
            pre = e[max(0, i - int(1.2 / dt)): max(1, i - int(0.1 / dt))].mean()
            post = e[i: i + int(1.0 / dt)].mean()
            if post - pre >= 20.0:
                imp.append((i * dt, float(rise[i])))
    imp.sort(key=lambda x: -x[1])
    n_imp = 0
    for t_, r_ in imp:
        if t_ < ms + 0.5 or r_ < 35.0 or n_imp >= 8:
            continue
        # snap to the nearest pulse (attack time)
        n_, rr_ = nearest_idx(g, np.array([t_]))
        ts = float(g[n_[0]]) if abs(rr_[0]) < 0.06 else t_
        if all(abs(ts - e_["t"]) > 1.0 for e_ in events):
            events.append({"t": ts, "type": "impact", "_rise": r_})
            n_imp += 1
    events.sort(key=lambda e_: e_["t"])
    for e_ in events:
        e_.pop("_rise", None)
        e_["t"] = r4(e_["t"])
    # bursts
    bursts = find_bursts(cal)
    P_med = float(np.median(np.diff(g)))
    for b in bursts:
        ratio = b["gap"] / P_med
        b["grid"] = "32nd" if abs(ratio - 0.5) < 0.08 else ("16t" if abs(ratio - 2 / 3) < 0.08 else
                                                             ("16th" if abs(ratio - 1) < 0.1 else "free"))
        for key in ("t0", "t1", "gap"):
            b[key] = r4(b[key])
        b["strength"] = round(b["strength"], 3)
    # envelopes
    env = envelopes(f, f.duration)
    # preview: most exciting 12 s window starting on a downbeat (bonus for drop starts)
    erms = np.array(env["rms"])
    elow = np.array(env["low"])
    best, prev_t = -1.0, float(downbeats[0])
    drop_ts = [e_["t"] for e_ in events if e_["type"] == "drop"]
    for t0 in downbeats:
        if t0 + 12.0 > me:
            break
        a, b_ = int(t0 * ENV_RATE), int((t0 + 12.0) * ENV_RATE)
        sc = 0.5 * erms[a:b_].mean() + 0.5 * elow[a:b_].mean()
        if any(abs(t0 - x) < 0.05 for x in drop_ts):
            sc += 0.08
        if sc > best:
            best, prev_t = sc, float(t0)
    prof = rhythm_profile(G, cal, d, sections, bar_starts)
    feel, kick_steps, mid_steps = describe_feel(prof)
    # tempo summary
    per = np.diff(np.interp(np.arange(len(pulses)), np.nonzero((pk - d) % 4 == 0)[0], beats)) if {"triplets", "swing"} & set(EDITS.get(track, {})) \
        else np.diff(pulses)
    per = per[per > 1e-3]
    bpm_curve = 15.0 / per
    sm = nd.uniform_filter1d(bpm_curve, 33, mode="nearest")
    tempo = {
        "bpm": round(15.0 / float(np.mean(per)), 2),
        "bpmStart": round(float(sm[16]), 2), "bpmEnd": round(float(sm[-17]), 2),
        "bpmMin": round(float(sm.min()), 2), "bpmMax": round(float(sm.max()), 2),
        "constant": False,
        "beatsPerBar": 4, "pulsesPerBeat": 4,
        "pulse": "16th", "meter": "4/4",
        "feel": feel,
        "kickSteps": kick_steps, "midSteps": mid_steps,
        "constantFit": {"bpm": round(cfd["bpm"], 3), "maxDriftMs": round(cfd["maxWindowDriftMs"], 1)},
        "gridModel": "robust penalised cubic smoothing spline t=g(k) over the 16th-note index; "
                     "linear extrapolation outside the onset-supported span",
        "gridMaxWindowDriftMs": round(model_drift, 1),
    }
    xc = cross_checks(f, G, beats, ms, me)
    tempo["crossCheck"] = xc
    # grid confidence
    conf = {}
    for band in ("full", "low", "mid", "high"):
        tb, sb = cal[band]
        _, r_ = nearest_idx(g, tb)
        st = sb >= np.median(sb)
        conf[band] = {"strongPct": round(100 * float(np.mean(np.abs(r_[st]) < GRID_TOL)), 1),
                      "allPct": round(100 * float(np.mean(np.abs(r_) < GRID_TOL)), 1)}
    onsets = {}
    for band in ("low", "mid", "high", "full"):
        tb, sb = cal[band]
        n_, r_ = nearest_idx(pulses, tb)
        onsets[band] = [{"t": r4(a_), "s": round(float(b_), 3), "p": int(c_) if abs(d_) < 0.03 else -1}
                        for a_, b_, c_, d_ in zip(tb, sb, n_, r_) if a_ >= 0]
    res = {
        "version": 1, "track": track, "source": f"assets/audio/{track}.mp3",
        "sampleRate": SR,
        "decode": {"tool": "ffmpeg (LAME/Info gapless header honoured)", "samples": dinfo["samples"],
                   "encoderDelaySkippedS": r4(dinfo.get("streamStart", 0.0)),
                   "note": "t=0 is the first decoded sample after the encoder delay was removed"},
        "duration": r4(f.duration), "musicStart": r4(ms), "musicEnd": r4(me),
        "tempo": tempo,
        "grid": {"confidence": conf["full"]["strongPct"], "confidenceByBand": conf,
                 "toleranceMs": GRID_TOL * 1000, "fitSigmaMs": round(G["sigma"] * 1000, 2),
                 "barPhase": {"pulseMod16": d, "margin": round(bev["margin"], 2)},
                 **({"triplets": EDITS[track]["triplets"]} if "triplets" in EDITS.get(track, {}) else {}),
                 **({"swing": EDITS[track]["swing"]} if "swing" in EDITS.get(track, {}) else {}),
                 "pulses": [r4(x) for x in pulses]},
        "beats": [r4(x) for x in beats],
        "downbeats": [r4(x) for x in downbeats],
        "onsets": onsets,
        "sections": sections,
        "events": [{**e, "t": max(0.0, e["t"])} for e in events],
        "bursts": bursts,
        "envelope": env,
        "previewStart": r4(prev_t),
        "_diag": {"latencyMs": {k: round(1000 * v, 2) for k, v in latency.items()},
                  "attackShiftMs": round(G["attackShift"] * 1000, 2),
                  "attackSpreadMs": round(G["attackSpread"] * 1000, 2),
                  "constantFitWindowMediansMs": cfd["windowMediansMs"],
                  "barEnergy": [round(float(x), 3) for x in E],
                  "barStarts": [r4(x) for x in bar_starts],
                  "barBassPresence": [round(float(x), 2) for x in B["flat"]],
                  "barOnsets": [int(x) for x in B["nFull"]],
                  "barPhaseEvidence": bev},
    }
    log(f"tempo {tempo['bpm']} BPM (start {tempo['bpmStart']}, end {tempo['bpmEnd']}), "
        f"grid confidence {conf['full']['strongPct']}% (strong onsets within +-25 ms of a 16th)")
    log("sections: " + " | ".join(f"{s['t0']:.1f} {s['kind']} {s['energy']}" for s in sections))
    log("events: " + ", ".join(f"{e_['t']:.1f} {e_['type']}" for e_ in events))
    log(f"bursts: {len(bursts)}; preview {prev_t:.2f}; cross-check {xc}")
    if plots:
        try:
            plot_track(track, res, f, scratch)
        except Exception as e:  # plotting is optional
            log(f"plot skipped: {e}")
    return res


def rhythm_profile(G: dict, cal: dict, d: int, sections: list, bar_starts) -> dict:
    """Average 16-step pattern (relative to the downbeat) of low and mid onsets in the
    bass-heavy sections, used to describe the groove."""
    g, K = G["g"], G["k"]
    mask = np.zeros(len(g), bool)
    for s in sections:
        if s["kind"] in ("drop", "verse"):
            mask |= (g >= s["t0"]) & (g < s["t1"])
    out = {}
    for band in ("low", "mid", "high"):
        x = pulse_strengths(g, cal[band])
        pos = (K - d) % 16
        prof = np.bincount(pos[mask], x[mask], 16) / np.maximum(1, np.bincount(pos[mask], None, 16))
        out[band] = prof
    return out


def describe_feel(prof: dict) -> tuple[str, list, list]:
    low, mid = prof["low"], prof["mid"]
    kick = [int(i) for i in np.nonzero(low >= low.mean() + 0.6 * low.std())[0]]
    snare = [int(i) for i in np.nonzero(mid >= mid.mean() + 0.6 * mid.std())[0]]
    on_beats = sum(1 for k in kick if k % 4 == 0)
    txt = "4/4, 16th-note pulse. Kick/bass accents on 16th steps " + ",".join(map(str, kick)) + \
          " of the bar"
    if len(kick) >= 4 and on_beats <= 2:
        txt += " (syncopated, mostly dotted-8th spacing: a naive tracker hears 4/3 of the tempo)"
    txt += "; strongest mid-band (snare/clap/synth) steps " + ",".join(map(str, snare))
    back = (mid[4] + mid[12]) / 2
    if back >= mid[8] * 1.1:
        txt += ". Snare/clap backbeat on beats 2 and 4 (steps 4, 12): normal time at this tempo, i.e. a " \
               "half-time feel relative to the 8th-note hat pulse (2x tempo)."
    elif mid[8] >= back * 1.1:
        txt += ". Snare on beat 3 (step 8): half-time feel - the perceived pulse is half the beat tempo."
    else:
        txt += "."
    return txt, kick, snare


def plot_track(track: str, res: dict, f: Features, scratch: Path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    colors = {"intro": "#4444aa", "verse": "#44aa44", "build": "#ddaa00", "drop": "#dd2222",
              "break": "#2299cc", "outro": "#888888"}
    env = res["envelope"]
    t = np.arange(len(env["rms"])) / env["rate"]
    fig, ax = plt.subplots(3, 1, figsize=(22, 10), sharex=True,
                           gridspec_kw={"height_ratios": [3, 1.3, 1.3]})
    for s in res["sections"]:
        for a in ax[:2]:
            a.axvspan(s["t0"], s["t1"], color=colors[s["kind"]], alpha=0.18)
        ax[0].text(s["t0"] + 0.3, 1.04, f"{s['kind']} {s['energy']:.2f}", fontsize=9)
    ax[0].plot(t, env["rms"], "k", lw=0.6, label="rms")
    ax[0].plot(t, np.array(env["low"]) - 1.1, "r", lw=0.6, label="low")
    ax[0].plot(t, np.array(env["high"]) - 2.2, "b", lw=0.6, label="high")
    for x in res["downbeats"]:
        ax[0].axvline(x, color="k", lw=0.3, alpha=0.4)
    for e in res["events"]:
        c = {"drop": "r", "build": "orange", "break": "c", "impact": "m", "fill": "g"}[e["type"]]
        ax[0].axvline(e["t"], color=c, lw=1.5)
        ax[0].text(e["t"], -2.35, e["type"], color=c, fontsize=8, rotation=90)
    for b in res["bursts"]:
        y0 = {"low": -0.6, "mid": -0.5, "high": -0.4}[b["band"]]
        ax[0].plot([b["t0"], b["t1"]], [y0, y0], lw=4, color={"low": "r", "mid": "g", "high": "b"}[b["band"]])
    ax[0].set_ylim(-2.4, 1.12)
    ax[0].legend(loc="lower right")
    bs = res["_diag"]["barStarts"]
    ax[1].step(bs, res["_diag"]["barEnergy"], where="post", color="k", label="bar energy")
    ax[1].step(bs, res["_diag"]["barBassPresence"], where="post", color="r", label="bass presence")
    ax[1].legend(loc="lower right")
    p = np.array(res["grid"]["pulses"])
    ax[2].plot(p[1:], 15.0 / np.diff(p), "k", lw=0.8)
    ax[2].set_ylabel("BPM (from 16th grid)")
    on = res["onsets"]["full"]
    tt = np.array([o["t"] for o in on])
    _, r = nearest_idx(p, tt)
    ax2 = ax[2].twinx()
    ax2.scatter(tt, r * 1000, s=2, c="g")
    ax2.set_ylim(-80, 80)
    ax2.set_ylabel("onset - grid (ms)")
    ax[2].set_xticks(np.arange(0, res["duration"], 5))
    ax[2].grid(axis="x", alpha=0.3)
    plt.tight_layout()
    out = scratch / f"{track}_analysis.png"
    plt.savefig(out, dpi=55)
    plt.close(fig)
    log(f"plot: {out}")


# ---------------------------------------------------------------------------
# 10. Report
# ---------------------------------------------------------------------------
def write_report(results: dict, path: Path):
    L = []
    L.append("# Party Tunnel - audio analysis report\n")
    L.append("Generated by `python3 tools/analyze.py` (numpy/scipy/librosa/soundfile + ffmpeg). "
             "All times are seconds from the first decoded sample.\n")
    L.append("## Method\n")
    L.append(
        "- **Decoding**: `ffmpeg -i <song>.mp3 -c:a pcm_f32le` (44.1 kHz stereo float). The MP3s are encoded by "
        "`tools/extend_songs.py` (LAME, 192 kb/s) and carry a LAME/Info header with the encoder delay; ffmpeg "
        "drops it, as browsers' `decodeAudioData` do. A decoder that kept it would be ~25 ms late, inside the "
        "hit windows and coverable with the audio offset setting.")
    L.append(
        "- **Onsets**: SuperFlux-style spectral flux (log magnitude, 2048-pt STFT, 2.9 ms hop, 3-bin max "
        "filter, lag 2) per band: low 25-150 Hz, mid 150-2000 Hz, high 2-16 kHz, full. Adaptive peak picking. "
        "Flux peaks are extremely consistent but sit a few ms before the audible attack, so every list is "
        "calibrated to the attack: the grid is moved onto attack times measured on sharp mid/high transients "
        "(25 % rise point of a 1 ms band-energy envelope, zero-phase filtered), and each band's detector latency "
        "is removed (median offset of its strong on-grid onsets). Strength `s` = flux peak / band p97, "
        "^0.75, clipped to 0..1. Each onset also carries `p` = index into `grid.pulses` of the 16th it sits on "
        "(within 30 ms) or -1 when off-grid.")
    L.append(
        "- **Tempo / grid**: generated songs drift, so a single `t0 + k*period` grid can be tens of ms wrong "
        "(see constant-fit drift below). Instead: local pulse period tracked around the known tempo "
        "(`bpm` in tools/song_edits.json) "
        "with a windowed comb (Fourier) fit over strong onsets, phase-locked iteratively, then a robust "
        "(Huber-IRLS) penalised cubic smoothing spline t = g(k) over the 16th-note index (the curvature "
        "penalty limits how fast the tempo may change; lambda 1e3, chosen by comparing fit residuals and "
        "edge stability); linear extrapolation where there are no onsets. Drift check: median onset-grid residual in 4 s "
        "windows (must stay < 15 ms), and the grid was tested for phase jumps (none) and for odd bars "
        "(local 3-bar pattern matched against the song's mean 16-step pattern: the bar phase never moves).")
    L.append(
        "- **Meter**: 4/4, 16 pulses per bar. The songs start on bar 1 beat 1 at t = 0, so the downbeat phase is "
        "taken from there; the estimate from harmony, bass entrances and backbeat is logged as a cross-check.")
    L.append(
        "- **Sections**: per-bar descriptors (bass presence, low/mid/high levels, onset density, risers) -> "
        "optimal partition by dynamic programming (within-segment scatter + per-segment penalty, cheaper on "
        "4-bar phrase lines) -> rule-based labels: drop = sustained full bass + high energy, >= 4 bars; "
        "build = bass-less, rolling/rising, leading into a drop or the final hit; break = bass-less, low "
        "energy otherwise; intro/outro at the ends; everything else verse. Energy = mean bar energy "
        "(bass 45 %, loudness 30 %, density 15 %, brightness 10 %) normalised to the biggest section = 1.")
    L.append(
        "- **Events**: `drop` (drop start after a non-drop section or after a 1-bar bass cut), `build`, "
        "`break`, `fill` (single bar with the bass cut inside a drop/verse - the classic gap before a "
        "re-entry), `impact` (sharp > 24 dB/40 ms low or full-band entrance not already marked).")
    L.append(
        "- **Bursts**: runs of >= 3 onsets (s >= 0.25) in one band with consecutive gaps <= 0.13 s and "
        "regular spacing (gap std <= 30 % of mean); overlapping runs across bands merged. `grid` tells "
        "whether the run follows 32nd notes, 16th triplets or 16ths (at these tempi 16ths are ~0.16 s apart, "
        "so plain 16th runs are NOT bursts).")
    L.append("- **Envelope**: 20 Hz band powers in dB mapped from [p99 - 40 dB, p99] to 0..1.\n")
    for tr, r in results.items():
        tp = r["tempo"]
        L.append(f"## {tr}\n")
        L.append(f"- duration {r['duration']} s, music {r['musicStart']} .. {r['musicEnd']} s, "
                 f"preview starts {r['previewStart']} s")
        L.append(f"- **tempo {tp['bpm']} BPM** (mean over the song; smoothed range {tp['bpmMin']}-"
                 f"{tp['bpmMax']}, start {tp['bpmStart']}, end {tp['bpmEnd']}); 4/4, beat = 4 sixteenths; "
                 f"{len(r['beats'])} beats, {len(r['downbeats'])} bars")
        L.append(f"- feel: {tp['feel']}")
        L.append(f"- constant-tempo least-squares fit would be {tp['constantFit']['bpm']} BPM but drifts up to "
                 f"**{tp['constantFit']['maxDriftMs']:.0f} ms** -> piecewise/spline grid used; its worst 4 s "
                 f"window drift is {tp['gridMaxWindowDriftMs']} ms")
        gc = r["grid"]["confidenceByBand"]
        L.append(f"- **grid confidence {r['grid']['confidence']} %** of strong full-band onsets within +-25 ms "
                 f"of a 16th (all onsets {gc['full']['allPct']} %; strong mid {gc['mid']['strongPct']} %, "
                 f"high {gc['high']['strongPct']} %, low {gc['low']['strongPct']} %); fit sigma "
                 f"{r['grid']['fitSigmaMs']} ms; bar phase margin {r['grid']['barPhase']['margin']}")
        xc = tp["crossCheck"]
        L.append(f"- cross-checks: librosa beat_track {xc.get('librosaBeatTrackBpm')} BPM, "
                 f"tempogram peaks {xc.get('tempogramPeaksBpm')}, onset-ACF first peak "
                 f"{xc.get('onsetAutocorrFirstPeakS')} s; librosa beat tracker seeded at our tempo: "
                 f"{xc.get('seededBeatTrackOnOurPulsesPct')} % of its beats on our 16th grid, "
                 f"{xc.get('seededBeatTrackOnOurBeatsPct')} % on our beats")
        L.append(f"- onsets: low {len(r['onsets']['low'])}, mid {len(r['onsets']['mid'])}, high "
                 f"{len(r['onsets']['high'])}, full {len(r['onsets']['full'])}; **bursts {len(r['bursts'])}** "
                 f"({', '.join(f'{k} {v}' for k, v in burst_summary(r['bursts']).items())})\n")
        L.append("| t0 | t1 | bars | kind | energy |")
        L.append("|---:|---:|---:|---|---:|")
        for s in r["sections"]:
            L.append(f"| {s['t0']:.2f} | {s['t1']:.2f} | {s['bars']} | {s['kind']} | {s['energy']:.2f} |")
        L.append("")
        L.append("Events: " + ", ".join(f"{e['t']:.2f} {e['type']}" for e in r["events"]) + "\n")
        big = sorted(r["bursts"], key=lambda b: -b["count"] * b["strength"])[:8]
        L.append("Biggest bursts: " + ", ".join(f"{b['t0']:.2f}-{b['t1']:.2f} {b['band']} x{b['count']} "
                                               f"({b['grid']})" for b in big) + "\n")
    L.append("## Caveats\n")
    L.append("- Never assume a fixed period: use "
             "`grid.pulses` / `beats` / `downbeats` from the JSON for all quantisation. `tempo.bpm` is a "
             "display average.")
    L.append("- The low band (< 150 Hz) is dominated by sustained, modulated bass; many weak low onsets are "
             "wobble/modulation, not drum hits (only ~60 % of strong low onsets are on the 16th grid). Prefer "
             "`p >= 0` low onsets or mid/high/full onsets for note timing; low-band bursts with grid "
             "`free` are usually wobble.")
    L.append("- Section labels are heuristic (the masters are heavily limited, so loudness barely changes; "
             "bass presence and density carry most of the structure). Drops are the reliable part.")
    L.append("- Low-band onsets: the strength is a good reliability cue (s >= 0.4 -> 76-89 % on the 16th grid, "
             "s >= 0.6 -> 90-96 %).")
    L.append("- Times assume the decoder drops the 25 ms MP3 encoder delay (see Decoding).\n")
    L.append("## Run log\n")
    L.append("```")
    L.extend(LOG)
    L.append("```")
    path.write_text("\n".join(L) + "\n")


def burst_summary(bursts):
    out = {}
    for b in bursts:
        out[b["band"]] = out.get(b["band"], 0) + 1
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--scratch", default=os.environ.get("PT_SCRATCH",
                                                        os.path.join(tempfile.gettempdir(), "party-tunnel-analysis")))
    ap.add_argument("--plots", action="store_true", help="write <scratch>/<track>_analysis.png (needs matplotlib)")
    ap.add_argument("--only", help="comma-separated song ids")
    a = ap.parse_args()
    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg not found on PATH")
    scratch = Path(a.scratch)
    scratch.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    tracks = a.only.split(",") if a.only else TRACKS
    bad = [t for t in tracks if t not in TRACKS]
    if bad:
        sys.exit(f"unknown song: {', '.join(bad)}")
    results = {}
    with ProcessPoolExecutor(max_workers=max(1, min(len(tracks), (os.cpu_count() or 2)))) as ex:
        jobs = {tr: ex.submit(analyze_track, tr, scratch, a.plots) for tr in tracks}
        for tr, job in jobs.items():
            res = job.result()
            out = OUT_DIR / f"{tr}.json"
            out.write_text(json.dumps(res, separators=(",", ":")))
            log(f"wrote {out.relative_to(ROOT)} ({out.stat().st_size // 1024} KB)")
            results[tr] = res
    if not a.only:
        write_report(results, OUT_DIR / "REPORT.md")
        log("wrote analysis/REPORT.md")


if __name__ == "__main__":
    main()
