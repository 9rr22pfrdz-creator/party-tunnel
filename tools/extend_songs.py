#!/usr/bin/env python3
"""Party Tunnel - lengthen the downloaded songs by repeating whole bars.

Usage (from the project root):
    python3 tools/extend_songs.py --src DIR [--only nudisco] [--wav-out DIR]

DIR holds the WAV files exactly as downloaded (they are NOT in the repository). The edits are in
tools/song_edits.json: "jump from bar b back to bar a" means bars a..b-1 are heard twice;
a jump forward (a > b) leaves bars b..a-1 out (psytrance).
Writes assets/audio/<id>.mp3 and prints a quality report of every join.

How a join is made
  1. the 16th-note grid of the source is tracked with the functions of tools/analyze.py, so both
     sides of the join are on the real beat (the songs are not metronome-perfect);
  2. the two passages are aligned to the sample by cross-correlating their attack envelopes;
  3. the switch may happen up to one bar before / after the bar line: the jump length never changes,
     only the instant at which the player's ear is handed from one copy to the other. The instant
     where the two copies differ least, just before a strong hit that masks it, wins;
  4. a short equal-power crossfade that ends right before that hit.
A jump may carry two optional keys that overrule this when a measurement says so: "pulse" = the switch
instant, in 16ths from the bar line (step 3 is skipped); "nudgeMs" = added to the jump length (step 2).
Two more optional keys belong to the end of a song (docs/MAPPING.md, "the last cut"): "tailCuts" = [[from, to], ...], seconds of the finished
song to leave out after the last cut (echoes or a bar that goes on, which the player would hear as strokes nobody cuts), and "fade" = seconds of the
final fade when the last stroke falls inside the usual one. After tailCuts bring `duration` and `musicEnd` of analysis/<song>.json up to date.
Nothing is time-stretched, and level and tone are untouched. Dates and ids in the file's tags are dropped, the credit stays.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import scipy.ndimage as nd
import scipy.signal as ss
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import analyze as A  # noqa: E402

EDITS = ROOT / "tools" / "song_edits.json"
OUT = ROOT / "assets" / "audio"
XFADE = 0.018                 # s, crossfade length
PRE = 0.004                   # s, the crossfade ends this long before the attack
FADE_OUT = 0.9                # s, final fade (tails are cut by the generator before they are silent)
MP3_KBPS = 320                # the client, 26 December 2026: the best quality we can give, also with wired headphones


def grid_of(y44: np.ndarray, bpm: float) -> np.ndarray:
    """16th-note times (s); index 0 = the pulse nearest to t = 0 (bar 0, beat 1)."""
    f = A.Features(y44)
    ms, me = A.music_bounds(f)
    raw = {b: A.pick_onsets(f, b, ms, me) for b in ("low", "mid", "high", "full")}
    G, _, _ = A.build_grid_and_calibrate(f, raw, ms, me, 60.0 / bpm / 4)
    g = G["g"]
    return g[int(np.argmin(np.abs(g))):]


def attack_env(x: np.ndarray, sr: int) -> np.ndarray:
    """Half-wave rectified slope of the log energy of three bands, 1 ms smoothing, audio rate / 8."""
    out = 0.0
    for lo, hi in ((30, 150), (150, 2000), (2000, 14000)):
        b = ss.sosfiltfilt(ss.butter(3, [lo, hi], "bandpass", fs=sr, output="sos"), x)
        e = nd.uniform_filter1d(b * b, max(1, int(0.002 * sr)))[::8]
        d = np.diff(np.log10(e + 1e-7), prepend=np.log10(e[0] + 1e-7))
        out = out + np.maximum(0.0, nd.uniform_filter1d(d, 5))
    return out


def spec(x: np.ndarray, sr: int) -> np.ndarray:
    """Log spectrum (dB, 40 log-spaced bands, 65 dB range) of one short frame."""
    w = x * np.hanning(len(x))
    p = np.abs(np.fft.rfft(w, 8192)) ** 2
    fr = np.fft.rfftfreq(8192, 1 / sr)
    ed = np.geomspace(40, 15000, 41)
    v = np.array([p[(fr >= a) & (fr < b)].sum() if np.any((fr >= a) & (fr < b)) else p[np.argmin(np.abs(fr - a))]
                  for a, b in zip(ed[:-1], ed[1:])])
    return 10 * np.log10(v + 1e-6)


def find_join(m: np.ndarray, sr: int, g: np.ndarray, b: int, a: int,
              pulse: int | None = None, nudge_ms: float = 0.0) -> dict:
    """Best switch instant for the jump bar b -> bar a. Returns times in the source file."""
    ib, ia = 16 * b, 16 * a
    env = attack_env(m, sr)
    es = sr / 8
    # sample alignment of the two passages (+- 14 ms around the grid distance)
    tb, ta = float(g[ib]), float(g[ia])
    half = 4 * float(g[ib + 4] - g[ib]) / 1.0        # +- one bar
    n = int(half * es)
    cb, ca = int(tb * es), int(ta * es)
    lim = int(0.014 * es)
    raw_env = env
    env = nd.gaussian_filter1d(env, 0.004 * es)      # 4 ms blur: hits of generated audio jitter a little
    A_ = env[cb - n:cb + n] - env[cb - n:cb + n].mean()
    best = (-1.0, 0)
    for lag in range(-lim, lim + 1):
        s = ca - n + lag
        if s < 0:
            continue
        B_ = env[s:s + 2 * n]
        B_ = B_ - B_.mean()
        k = min(len(A_), len(B_))
        c = float(A_[:k] @ B_[:k] / (np.linalg.norm(A_[:k]) * np.linalg.norm(B_[:k]) + 1e-12))
        if c > best[0]:
            best = (c, lag)
    corr, lag = best
    shift = (tb - ta) - lag / es                     # source distance between the two copies
    if corr < 0.25:                                  # unrelated passages: trust the grid
        shift, lag = tb - ta, 0
    shift += nudge_ms / 1000
    env = raw_env
    cands = []
    L = int(0.090 * sr)
    on = nd.maximum_filter1d(env, int(0.012 * es))
    ref = np.percentile(env, 99.5)
    for d in (range(-16, 17) if pulse is None else (pulse,)):
        t = float(g[ib + d]) if ib + d < len(g) else None
        if t is None or t - shift < 0.5:
            continue
        c1 = int((t - PRE) * sr)                     # end of the crossfade in the b copy
        c0 = int((t - PRE - shift) * sr)             # same instant in the a copy
        if c1 + L >= len(m):
            continue
        pre_b, pre_a = spec(m[c1 - L:c1], sr), spec(m[c0 - L:c0], sr)
        top = max(pre_b.max(), pre_a.max())
        diff = np.mean(np.abs(np.maximum(pre_b, top - 45) - np.maximum(pre_a, top - 45)))
        e_b = 10 * math.log10(float(np.mean(m[c1 - L:c1] ** 2)) + 1e-9)
        e_a = 10 * math.log10(float(np.mean(m[c0 - L:c0] ** 2)) + 1e-9)
        lvl = abs(e_b - e_a)
        i = int((t - shift) * es)
        mask = min(1.0, float(on[max(0, i - int(0.01 * es)):i + int(0.012 * es)].max()) / ref)
        cost = diff + 0.5 * lvl - 7.0 * mask + 0.06 * abs(d) - (1.5 if d == 0 else 0.0)
        cands.append((cost, d, t, diff, lvl, mask))
    cands.sort()
    cost, d, t, diff, lvl, mask = cands[0]
    return {"switch": t - PRE, "shift": shift, "pulseOffset": d, "corr": corr, "alignMs": 1000 * lag / es,
            "specDiffDb": diff, "levelDiffDb": lvl, "masking": mask,
            "gridShift": tb - ta, "runnerUp": [(round(c[0], 2), c[1]) for c in cands[1:4]]}


def join(y: np.ndarray, sr: int, J: dict) -> np.ndarray:
    n = int(round(XFADE * sr))
    e1 = int(round(J["switch"] * sr))
    e0 = int(round((J["switch"] - J["shift"]) * sr))
    # equal power when the two copies are unrelated, equal gain when they are the same sound
    x1, x0 = y[e1 - n:e1], y[e0 - n:e0]
    r = float(np.sum(x1 * x0) / (np.sqrt(np.sum(x1 ** 2) * np.sum(x0 ** 2)) + 1e-12))
    u = np.linspace(0, 1, n)[:, None]
    fo, fi = np.cos(u * np.pi / 2), np.sin(u * np.pi / 2)
    norm = np.sqrt(fo ** 2 + fi ** 2 + 2 * max(0.0, r) * fo * fi)
    J["xfadeCorr"] = r
    J["outTime"] = e1 / sr
    return np.concatenate([y[:e1 - n], (x1 * fo + x0 * fi) / norm, y[e0:]])


def fade_end(y: np.ndarray, sr: int, sec: float) -> np.ndarray:
    n = min(len(y), int(sec * sr))
    y = y.copy()
    y[-n:] *= (np.cos(np.linspace(0, np.pi, n)) * 0.5 + 0.5)[:, None]
    return y


def leave_out(y: np.ndarray, sr: int, cuts: list) -> np.ndarray:
    """Without the given stretches; 15 ms of crossfade at each place."""
    n = int(0.015 * sr)
    u = np.linspace(0, np.pi / 2, n)[:, None]
    for a, b in sorted(cuts, reverse=True):
        i, k = int(round(a * sr)), int(round(b * sr))
        y = np.concatenate([y[:i], y[i:i + n] * np.cos(u) + y[k:k + n] * np.sin(u), y[k + n:]])
    return y


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, type=Path)
    ap.add_argument("--only")
    ap.add_argument("--wav-out", type=Path)
    ap.add_argument("--out", type=Path, default=OUT, help="folder of the MP3 files (default: assets/audio)")
    o = ap.parse_args()
    cfg = json.loads(EDITS.read_text())["songs"]
    for sid, c in cfg.items():
        if o.only and sid not in o.only.split(","):
            continue
        src = o.src / c["file"]
        h = hashlib.sha256(src.read_bytes()).hexdigest()
        if c.get("sha256") and h != c["sha256"]:
            raise SystemExit(f"{sid}: {src.name} is not the file the edit was made for")
        y, sr = sf.read(str(src), dtype="float64", always_2d=True)
        info = {}
        if c.get("jump"):
            g = grid_of(ss.resample_poly(y, A.SR, sr, axis=0).astype(np.float32) if sr != A.SR
                        else y.astype(np.float32), c["bpm"])
            info = find_join(y.mean(1), sr, g, c["jump"]["from"], c["jump"]["to"],
                             c["jump"].get("pulse"), c["jump"].get("nudgeMs", 0.0))
            z = join(y, sr, info)
        else:
            z = y
        z = fade_end(leave_out(z, sr, c.get("tailCuts", [])), sr, c.get("fade", FADE_OUT))
        with tempfile.TemporaryDirectory() as td:
            wav = (o.wav_out or Path(td)) / f"{sid}.wav"
            wav.parent.mkdir(parents=True, exist_ok=True)
            sf.write(str(wav), z, sr, subtype="PCM_24")
            o.out.mkdir(parents=True, exist_ok=True)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-map", "0:a",
                            "-map_metadata", "-1", "-metadata", "comment=made with suno", "-c:a", "libmp3lame", "-b:a", f"{MP3_KBPS}k",
                            "-id3v2_version", "3", str(o.out / f"{sid}.mp3")], check=True)
        print(f"{sid}: {len(y) / sr:.2f} s -> {len(z) / sr:.2f} s", json.dumps(
            {k: (round(v, 4) if isinstance(v, float) else v) for k, v in info.items()}), flush=True)


if __name__ == "__main__":
    main()
