# PARTY TUNNEL — charting house rules

Contract for `tools/generate_maps.py`, `tools/validate_maps.py` and the renderer. Two thumbs, swiping on glass, phone held in landscape. `SPEC.md` (v1.1) and `js/config.js` win over this file if they ever disagree.

Where a number comes from: **[M]** measured here (real layout and hit code, simulated player `tests/human-sim.mjs`, or the old test charts) · **[S]** from a published guide, link in §10 · **[J]** our judgement, change it freely after a play test. Nothing here has been tried by a person on a real phone yet. The simulator is a model: trust its comparisons, not its decimals.

**Words.** *Swing* = one gesture of one thumb: a note, a chain, or a stack. A *double* is one hit but two swings. *Gap* = start of a swing minus the LAST element of that thumb's previous swing. *Outer / inner lane* = 0,3 / 1,2. Slots are written (lane,row) for the left thumb, row 0 = bottom; mirror the lane (3 − lane) for the right thumb. Pixels are CSS px at 844×390: lane step 126, row step 85, hit radius 61.

## 1. Principles
1. Hard means *many real sounds, short gaps, good flow*. Never hidden notes, long reaches, colliding thumbs or tricks. [S]
2. Every hit stands on a sound you can hear. If the music is sparse, the chart is sparse. [S]
3. Each stroke goes back the way the last one came. On glass this costs no travel and almost no reading. [S, M]
4. Time and distance go together: the shorter the gap, the shorter the move. [S, M]
5. The next arrow must be seen before it must be cut. A cube or a thumb in front of it is a chart bug. [S, M]
6. Left thumb left, right thumb right, always.
7. Same sound, same figure; a small twist when it returns; a new figure when a long passage returns. [S]
8. Few accents, on the strongest hits. If everything is an accent, nothing is. [S]
9. Tension needs rest: pauses at phrase ends, one beat of silence before a drop. [S]
10. Each difficulty is the next one with things taken away, never a different song. [S]
11. `hard` is the anchor. The client likes it: do not re-tune it, only repair it (§5).
12. Beat Saber rules about wrists, body, bombs, walls and resets for pain do not apply: a thumb can lift off the glass.

## 2. Hard limits
Validator ERROR unless marked W (warning). Allow **15 ms of tolerance on gaps**: the beat at 110 BPM is 0.539–0.552 s, the 8th 0.269–0.276 s [M]. Only the distance formula has none (3 ms for rounding): the table in §3.2 was made without it.

| | easy | normal | hard | expert | |
|---|---|---|---|---|---|
| Grid of the hits | 8ths; two hits an 8th apart only if ≥ 0.25 s, one such pair per bar | 8ths | 16ths; pairs only, never 3 in a row, ≤ 2 pairs per bar (3 before a drop) | 16ths; runs as in §3.3 | [M] old hard |
| Shortest gap, one thumb | 0.55 s | 0.38 | 0.27 | 0.18 | SPEC |
| …and gap ≥ a + b·travel (§3.2) | 0.29 + 0.0011 d | 0.24 + 0.0011 d | 0.18 + 0.0008 d | 0.15 + 0.0007 d | [M] |
| Move of 2 slots, one thumb | ≥ 0.55 s | ≥ 0.45 | ≥ 0.35 | formula only | [M] |
| Hits of different thumbs | together (0 ms) or ≥ 0.25 s | 0 or ≥ 0.18 | 0 or ≥ 0.10 | 0 or ≥ 0.10 | [J] |
| Same slot again | ≥ 0.60 s | ≥ 0.50 | ≥ 0.45 | §4.1 (outer lane 0.21) | [M] |
| 90° turn, one thumb | gap ≥ 1.20 s | ≥ 0.90 | ≥ 0.90 | ≥ 0.34, ≤ 6 % of swings | [M] |
| Reset (same way ± 45°) | gap ≥ 1.20 s | ≥ 0.90 | ≥ 0.90 | ≥ 0.40, ≤ 2 %, only as an announced accent | [M] |
| Swings/s, whole song | 1.4 | 2.0 | 2.7 | 3.7 (±15 %; lower if §3.1 says so) | SPEC |
| Swings/s, densest 4 s | 2.3 | 3.3 | 4.5 | 6.0; once 6.5 for ≤ 8 s in the last drop | [M] |
| …of one thumb, densest 4 s | 1.5 | 2.0 | 2.5 | 3.5 | [M] |
| Longest time at ≥ 85 % of the 4 s limit | 8 s W | 8 s W | 8 s | 8 s | [S] fatigue starts at 7–9 s |
| Other thumb silent, gaps < 0.35 s: swings in a row | 1 | 1 | 3 | 4 | [J] |
| Breather: no hit at all for | ≥ 1.0 s | ≥ 0.75 s | ≥ 0.55 s | ≥ 0.42 s (one empty beat) | [S] scaled |
| …at least once every | 8 bars | 8 bars | 8 bars | 4 bars | [S] |
| Chain links | 2 | 2 | 2–3 | 2–3 | [M] grid |
| Chains per 90 s, W | 2–6 | 4–10 | 10–16 | 14–24 | hard as today |
| Gap after a chain's last link | ≥ 0.60 s | ≥ 0.45 | ≥ 0.30 | ≥ 0.21 | [M] |
| Stacks (2 cubes, one swipe) per 90 s | 0 | ≤ 3 | ≤ 6 | ≤ 12 | [J] |
| Notes in doubles, W | 5–11 % | 7–12 % | 10–15 % | 12–18 % | hard as today |
| Double: free time on both sides | ≥ 0.42 s | ≥ 0.38 | ≥ 0.21 | ≥ 0.21 | [J] |
| Double arrows allowed | D+D, U+U, L+R outward | + mirrored diagonals (no inward) | same | + U+D: ≤ 10 % of doubles, lanes 0+3, ≥ 0.45 s free on both sides | [S, J] |
| Lane 1 + lane 2, same row, together | never | never | only both U, both D or both outward; ≤ 20 % of doubles | as hard | [M] 21 mm apart |
| Notes in the other thumb's lanes | 0 | 0 | 0 | 0 | [S] |
| Diagonal arrows | ≤ 8 % | 12–22 % | 33–42 % | 42–55 % | W, easy ERROR > 15 % |
| L/R arrows, W | 12–25 % | 10–20 % | 7–15 % | 7–15 % | [M] old charts |
| Dots, W | 8–11 % | 5–8 % | 3–4 % | 1–3 % | [M] old charts |
| Dot: gap to that thumb's last swing | ≥ 0.37 s | ≥ 0.35 | ≥ 0.33 | ≥ 0.30 | [M] windowEarly + 0.13 |
| Clear view of the arrow (§4.1) | ≥ 0.80 s | ≥ 0.60 | ≥ 0.45 | ≥ 0.35 | [M, J] |
| Different hits inside leadTime, W | ≤ 4 | ≤ 6 | ≤ 7 | ≤ 8 | [S, J] |
| On an onset within 30 ms (chain: its head) | 98 % | 98 % | 98 % | 98 % | [S], old charts 100 % |

**Chains** are straight: every link has the arrow's direction and sits one slot further along it. No zig-zag and no curves: a swipe has one direction, and a link one lane off the line falls outside a 61 px circle. No 4 or 5 links: 3 rows give 3 vertical links; horizontal and diagonal chains have 2, because a third one enters the other thumb's half. Spacing 0.06 s vertical, 0.07 s otherwise (a longer step). None in the first 16 hits on easy/normal, in the first 8 on hard/expert.
**Stacks** always lie along the arrow, 2 cubes, so one swipe takes both. No stack of 3. A dot is never in a double, stack or chain.

## 3. Flow — what makes it pleasant
### 3.1 Which sounds get a hit
- Per 4- or 8-bar phrase choose ONE lead layer (kick+snare, bass, or lead synth) and give it a score bonus. At least 70 % of the hits come from it, the rest are the strong full-band accents. Change layer only at a phrase line. [S]
- Rhythm mask of 2 bars, repeated; free changes only in the 4th/8th bar (fill) or where the audio changes. Hits shared with 2 bars earlier in the same section: ≥ 70 % (W). Today 53–74 %.
- Average density = min(SPEC target, 0.85 × the song's 16ths per second that carry an onset of strength ≥ 0.45). From the analysis files [M]: moombahton expert ≈ 3.2, dubstep ≈ 3.3, the other four reach 3.7. Never lower the onset threshold to reach a number.
- Density by section, × the song's average [J]: intro 0.5 · break 0.6 · verse 0.85 · build 0.7 rising to 1.1 · drop 1.15–1.3 · outro 0.5. The densest 8 s belong to the last drop that starts ≥ 14 s before the final hit (in phonk1 and phonk2 the very last drop is too short for that and for the wind-down of §5). From one 4 s window to the next, at most × 1.5, except on a drop line, where a section starts with clearly more energy (+0.15), and in the thin first 8 beats.
- Rolls faster than 16ths become chains, not single notes. No triplets off the grid.

### 3.2 Distance against time
`d` = distance from where the thumb leaves the last note to where it must start the next stroke (stroke = slot centre ± 50 px along the arrow; use the last link of a chain, the first cube along the arrow of a stack; a dot counts as the exact reverse):

```python
P = lambda lane, row: (126.4 * lane, -85.0 * row)          # px, y down
def travel(a, b):                                          # a, b: (lane, row, (ux, uy)) screen-space unit arrow
    (ax, ay), (bx, by) = P(a[0], a[1]), P(b[0], b[1])
    return math.hypot(bx - 50*b[2][0] - ax - 50*a[2][0], by - 50*b[2][1] - ay - 50*a[2][1])
```
Exact reverse in place 0 px · 135° turn in place 38 · 90° turn 71 · same way again 100 · one row with U/D 85 · one lane 126 · lane + row 152 · two rows 170. The limits of §2 are the simulator's *novice* line on easy (plus 0.05 s) and normal, its *average* line on hard, its *good* line on expert. The 0.18 s of the SPEC is a floor; on our grids the shortest gap of one thumb is an 8th.

What one thumb can do on two consecutive **8ths** [M]:

| song (8th) | expert | hard |
|---|---|---|
| dubstep 0.213 s, phonk1/2 0.230 s | in place, or one row | not used: next step is the dotted 8th, 0.319 / 0.345 s |
| nudisco 0.244 s | + one lane | not used (0.366 s) |
| synthwave 0.272 s | + lane and row, two rows | one row, ≤ 3 swings in a row |
| moombahton 0.290 s | anything in its half | one row or one lane, ≤ 3 in a row |

### 3.3 Hands and fast runs
- Default: strict alternation L R L R. Old hard charts alternate on 92–95 % of swings; keep it. Expert 80–92 %, the rest being short one-thumb pairs/triples on a recurring sound. Each thumb 45–55 % of the song, never above 65 % in any 8 s.
- Runs of 16ths exist only on expert, always alternating, one thumb on the 8ths and the other on the off 16ths. Allowed shapes [M]:

| hits in the run | shape | simulated hit rate at 141 BPM, average / good player |
|---|---|---|
| 3–4 | any flowing figure of ≤ 1 row or 1 lane per thumb | 95–100 / 100 % |
| 5–8 | in place or one row; no lane changes | 91–100 / 100 % (with lane changes 74 / 99) |
| 9–16 | in place, outer lanes; at most twice per song, in drops | 99 / 100 % (one row: 79–88 / 99–100) |
| > 16 | never | |

After a run of 5 or more: at least one empty beat for both thumbs. No 90° turns inside a run (average player 53–78 %).

### 3.4 Transition costs for the placement search
Same scale as the present `trans_costs` / `node_costs`. Hard keeps its present costs; the rest are starting values [J].

| term | easy | normal | hard | expert |
|---|---|---|---|---|
| Exact reverse (180°) / 135° | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0.1; gap < 0.30 s: −0.4 / 0 |
| 90° when legal | 0.8 | 1.5 | 0.8 if gap ≥ 2 s, else 6 | 2.0 |
| Same way again when legal | 0.8 if gap ≥ 2 s, else 6 | same | same | 5.0 |
| Same slot (`wSame`) | 0.55 | 0.6 | 0.70 | +0.4; outer lane and gap < 0.30 s: −0.3 |
| Two-slot move | +0.6 | +0.6 | +0.6; −0.6 on accents | +0.8; −1.0 on accents |
| Echo of the same step 2 bars before | 1.5 | 1.6 | 1.6 | 1.8 |
| Diagonals (`dirCost`) | 2.2 | 0.9 | 0.12 | 0 |
| Thumb's natural arc, left: UL/DR ; UR/DL (mirror for right; weak evidence) | – | −0.05 ; +0.05 | – | −0.05 ; +0.05 |

### 3.5 Position follows the sound
- Row follows pitch as today (kick/bass low, snare/lead middle, hats/cymbals high); start a stroke on the side it comes from (D from above, U from below). Rising lines climb, falling lines come down.
- Share of notes (W): bottom 12–22 %, middle 48–65 % (hard up to 70 %), top 18–28 %. Outer lanes 48–60 %.
- Inner top slots (1,2)(2,2): the furthest reach and the worst blocker. ≤ 6 % of notes on easy/normal, ≤ 8 % on hard/expert.
- Above 3 swings/s avoid two notes in a row in (0,0) or (3,0): the hand covers them.
- No more than 10 pure up/down strokes in a row for one thumb (W). The old easy charts reach 58 [M]: break them with L/R on a snare.

### 3.6 Figures (left thumb shown, right mirrored)
1. **Pump**: D–U in place on an outer lane. Kick or bass pulse. The backbone of fast passages on expert; on the other levels only with the same-slot gap of §2.
2. **Fan**: D(0,1) UL(0,2) D(0,1) UR(1,1). Same hub, changing exit. Melodies; needs gaps ≥ 0.27 s.
3. **Ladder**: D(0,2) U(0,1), or D(0,1) U(0,2). Rolling hats, builds.
4. **Mirror**: the right thumb repeats the left thumb's bar, mirrored. Question and answer: L phrase one bar, R answer one bar.
5. **Sweep**: chain D over three rows, then U from the exit slot. Fills, risers.
6. **Open door**: double D+D, then UL+UR or L+R outward. Phrase starts and drops.
- Phrase plan over 8 bars: **A A′ A B**, 2 bars each. A′ = A mirrored; B = the fill (new ending, chain or double). At most 3 motifs per 8 bars on hard/expert, 2 on easy/normal. Swings equal to, or the mirror of, the swing at the same step 2 or 4 bars earlier (of those that have one there): ≥ 50 % (W; old 25–49 %).
- A new or special figure (one-thumb triple, 3-link chain, U+D double, reset) first appears alone, ≥ 0.6 s free around it, in the first 35 % of the song. [S principle, J numbers]

### 3.7 Emphasis ladder
Rank the hits of a section by onset strength: bottom 70 % plain singles, 0–1 slot · next 15 % single with a 2-slot move or a change of axis · next 8–10 % chain or stack · top 5–8 % double. Doubles on phrase downbeats and impacts. In the old hard charts 97–98 % of moves are one slot and every double goes down; aim for 5–10 % two-slot moves on hard, 8–15 % on expert, and 15–30 % of doubles going up or out.
- **Drop**: build ramps, last chain on beat 3 or 4, then ≥ 1 empty beat for both thumbs, then a double on the drop's first kick. On the first 2 bars of a drop use the section's plainest motif at full size. Save runs for bars 3–8.
- **After the peak**: the 4 s after any window above 1.35 × average stay below 1.2 × average (a drop runs at 1.15–1.3, so it can go on, but it must breathe) (W). Break and verse breathe.

## 4. Readability
### 4.1 No arrow hidden behind the note before it
Far notes converge near the top row in the middle of the screen, so a nearer cube on the inner lane hides what follows. **Forbidden gaps between two consecutive notes A → B on the same half** [M]. The values cover both cameras, the old one (`CAM_DIST` 5.6, `BOOST` 1.15) and the one of §9 (9.5, 0.5), so the charts stay valid with either. Breaking the table alone is W; the full sum below, with the camera now in `layout.js`, is the ERROR in landscape and W in portrait.

| A → B | easy | normal | hard | expert |
|---|---|---|---|---|
| (1,1) → (1,1) | < 0.63 | < 0.51 | < 0.45 | < 0.35 |
| (1,1) → (1,0) | < 0.83 | < 0.67 | < 0.56 | < 0.47 |
| (1,1) → (0,0) | < 1.0 | 0.40–0.81 | 0.35–0.61 | 0.28–0.51 |
| (1,2) → (1,2) | < 0.83 | < 0.67 | < 0.56 | < 0.47 |
| (1,2) → (0,2) | < 1.0 | 0.40–0.81 | 0.35–0.66 | 0.28–0.56 |
| (1,2) → (0,1) | 0.62–1.0 | 0.54–0.81 | 0.50–0.66 | 0.39–0.56 |
| same slot, other slots | §2 | §2 | §2 | (1,0) < 0.23 · outer lane < 0.21 |

In words: *after a cut on (1,1) go up, or to (0,1); never down, never in place. After (1,2) wait (§4.2), then best come back down the inner lane.* Easy also avoids (1,1) → (0,1) at 0.55–0.61 s. Going up is always clear, outer → inner is always clear, and notes of opposite halves never hide each other. For a fast D → U use the outer lane, or D(1,1) → U(0,1) if the distance rule allows; not D(1,1) → U(1,0), which feels natural and is hidden.
The table is for the search. The validator does the full sum, because three notes in a row can hide more than two (pass only the last ~20 notes):

```python
def proj(lane, row, tu, lead):                # layout of 844x390 with CAM_DIST 9.5, BOOST 0.5 (the validator reads them from js/render/layout.js)
    d = 9.5 + max(0.0, tu) * 48.0 / lead; u = min(1.0, max(0.0, (max(0.0, tu) / lead - 0.035) / 0.565))
    X = (-1.395, -0.465, 0.465, 1.395)[lane]; Y = (0.75, 1.375, 2.0)[row]
    return 422 + 1291.5*X/d, 132.8 - 1291.5*(Y - 1.970)/d, 34.0 * 9.5/d * (1 + 0.5*u*u*(3 - 2*u))   # x, y, half size
def clear_view(notes, i, lead):               # seconds in which >= 65 % of the arrow of note i is uncovered
    n, s, tu = notes[i], 0.0, lead
    while tu >= 0.2 - 1e-9:
        now = n['t'] - tu; x, y, h = proj(n['lane'], n['row'], tu, lead); r = 0.62 * h
        occ = [(*proj(o['lane'], o['row'], o['t'] - now, lead), 0.64 if o['chain'] and o['chain']['index'] else 1)
               for o in notes[:i] if now - 0.02 < o['t'] < n['t'] - 0.02]      # 0.64: chain links are smaller
        pts = [(x + a*r/4, y + b*r/4) for a in range(-4, 5) for b in range(-4, 5)]
        s += 0.02 if sum(any(abs(px-ox) < oh*k and abs(py-oy) < oh*k for ox, oy, oh, k in occ) for px, py in pts) < 0.35*81 else 0
        tu -= 0.02
    return s
```
Check singles, stacks and chain heads, not links. In the old hard charts 32 of 1,234 swings fail this, so the repair is small [M]. In test charts built with the table alone, 0–3 notes per chart still fail the full sum: fix those one by one.

### 4.2 Thumbs
- After a cut on (1,2)/(2,2) that thumb covers its half's approach: next note on that half ≥ 0.45 s later on expert, 0.60 s on hard and normal, 0.80 s on easy. Never two such cuts in a row. [J: assumes an ordinary two-thumb grip]
- Thumbs are about 95 px wide. For two hits < 0.20 s apart, no left stroke R/UR/DR from lane 1 together with a note in lane 2, and the mirror case: the stroke would also cut, or bump into, the other side's note.
- Left/right at a glance: when two notes of different thumbs are < 0.25 s apart, at least one sits on an outer lane (≥ 90 % of cases, W).

### 4.3 One swipe must not eat the next note
The hit code accepts any arrow within 67.5° as soon as its window opens. If B sits in A's slot, or one step along A's arrow, and B is a dot or points within 67.5° of A, then A's follow-through cuts B early and B loses 15–30 points. So: gap ≥ **0.37 / 0.35 / 0.33 / 0.30 s** (easy … expert), or make it a chain. Applies across thumbs too. The exact reverse is safe at any legal gap [M].

## 5. The four difficulties of one song
- **Order of work**: (1) build `hard` with the present rhythm code and weights; (2) `expert` = all hits of hard + more real sounds (off 16ths, second layer, runs); (3) `normal` = a subset of hard on 8ths; (4) `easy` = a subset of normal. Rank by onset strength × metric weight × phrase role. ≥ 92 % of a level's hits exist in the next one up (W; old charts 79–96 %). Drop downbeats, impacts and the final hit are in all four.
- **Placement** is searched again per level. Accents keep their type where the level allows it (chain of 3 → 2 → single; stack → single; double stays a double).
- **Steps**: swings/s and the densest 4 s of a level = 60–90 % of the level above. [S]
- **One new skill per level.** *Easy*: swipe where the arrow points (U/D, some L/R, 2-link chains, simple doubles). *Normal*: diagonals, mirrored doubles, steady 8ths. *Hard*: syncopation (16th pairs), 3-link chains, stacks, turns at 135°. *Expert*: endurance and independent thumbs (runs, one-thumb pairs and triples, U+D doubles, chains inside flowing passages).
- **What changes on hard, and nothing else**: §4.1 pairs, §4.2 pauses, no crossed lanes (0–5 notes per song today), chains 2–3 links inside one half, one breather per 8 bars (the old charts run up to 30 s without one), some doubles going up or out, §8 variation.
- **Start** (all levels): first hit between 2.0 and 5.0 s; the first 4 hits are single, vertical, on outer lanes, alternating, at least one beat apart; the first 8 beats at most 60 % of the average density.
- **End**: a double on the last strong hit (easy: D+D), within 3.5 s of `musicEnd` (dubstep: the last strong hit is 3.2 s before it), no note inside the final 0.9 s fade. The densest window ends ≥ 6 s before the last hit.

## 6. Level 1–10
Load per swing = reading + moving; the level uses the song's average and its busy part. All swings in time order, both thumbs:

```python
def level(swings):      # each: t, tEnd, hand, first/last = (lane, row), u = unit arrow (dot: reverse of that thumb's previous)
    last, w = {}, []
    for s in sorted(swings, key=lambda s: s['t']):
        p, c = last.get(s['hand']), 0.65
        if p:
            g = max(0.05, s['t'] - p['tEnd'])
            ang = math.degrees(math.acos(max(-1, min(1, s['u'][0]*p['u'][0] + s['u'][1]*p['u'][1]))))
            c = 0.8 if g > 1.2 else 0.5 if ang > 170 else 0.65 if ang > 130 else 1.0 if ang > 80 else 1.3
            c += (0, 0.1, 0.25, 0.25)[max(abs(s['first'][0]-p['last'][0]), abs(s['first'][1]-p['last'][1]))]
            c += min(1.5, ((0.18 + 0.0008 * travel((*p['last'], p['u']), (*s['first'], s['u']))) / g) ** 2)
        w.append((s['t'], c)); last[s['hand']] = s
    t, W = w[0][0], []
    while t <= w[-1][0]:
        W.append(sum(c for x, c in w if t - 2 <= x < t + 2) / 4); t += 0.5
    D = (sum(W) / len(W) + sorted(W)[int(0.9 * (len(W) - 1))]) / 2
    return D, max(1, min(10, round(3.8 * math.log2(D))))
```
Checked on 160 random charts on our songs' tempos (0.8–1.4 × the target density) plus the 8 old charts [M]: rank correlation 0.98 with the simulated players' lost accuracy. Typical: easy 1–2, normal 3–4, hard 5–7, expert 8–10; the old hard charts get 6, 6, 5, 7. Within a song the level must rise by at least 1 at every step. If two songs tie, that is fine; do not tune charts to move the number.

## 7. Proof that nothing is impossible
All four must pass for every chart, before it is committed:
1. **Rules**: `python3 tools/validate_maps.py`, 0 errors. ERROR: §2 except its W rows, the run shapes of §3.3, §4 except its W lines, opening and end of §5, a level that does not rise, a copied pass (§8). The rest of §3 and §5 are aims: W. The simulator does not know about hidden arrows, so §4 is checked only here. `python3 tests/validator_selftest.py` tests the validator.
2. **Best-case thumb**: `checkPossible(map, diff)` → `possible === true` **and** `tight.length === 0`, landscape and portrait. (The command line exits 1 only for `possible`; `tight` has to be read.)
3. **Simulated people**: `simulateHuman(map, diff, { skill, runs: 10, projector })`, both orientations, table below. Also no entry of `worstSpots` with `failRate ≥ 0.6` for skill `good`, unless its reason is `lapse`.
4. **Bot**: `node tests/bot-check.mjs` cuts 100 %.

| hit rate | novice | average | good | expert preset | seen on test charts [M] |
|---|---|---|---|---|---|
| easy | ≥ 97 % | ≥ 99 % | ≥ 99.5 % | ≥ 99.8 % | novice 98–99, average 99.8–100 |
| normal | ≥ 95 % | ≥ 99 % | ≥ 99.5 % | ≥ 99.8 % | novice 97–98, average 99.9 |
| hard | ≥ 82 % W | ≥ 99 % | ≥ 99.5 % | ≥ 99.8 % | novice 84–95, average 99.4–99.9 |
| expert | not required (fails, about 70 %) | **≥ 92 %** and survives; W above 98.5 %: too soft | **≥ 99.5 %** | ≥ 99.8 % | average 94–98, good 99.8–99.9 |

As a test of the limits themselves: 400 charts of random notes on our songs' tempos, obeying the gap, turn and hidden-pair rules, at 1–1.15 × the target density (82,000 swings, all levels), were all possible with nothing tight. At 4.0 swings/s the average player drops to 91–95 % and sometimes fails: 3.7 is about the right ceiling for a song's average.
If a chart fails: shorten the move, then drop the weakest hit of the spot. Never widen the windows.

## 8. Variety where the song repeats
The songs were lengthened by repeating bars (`tools/song_edits.json`), and they loop by themselves. Players notice a copied chart.

| song | first pass | second pass | |
|---|---|---|---|
| synthwave | bars 30–33, 65.4 s | bars 34–37, 74.1 s | near-identical audio goes on to bar 39 |
| nudisco | bars 12–19, 23.4 s | bars 20–27, 39.0 s | then a **third** time, bars 28–31 |
| phonk1 | bars 12–27, 22.1 s | bars 28–43, 51.6 s | 30 s of repeat, goes on to bar 47 |
| phonk2 | bars 21–32, 38.7 s | bars 33–44, 60.7 s | |
| dubstep | bars 21–32, 35.9 s | bars 33–44, 56.3 s | |
| moombahton | not edited | | bars 42–46 sound like 16–20 |

- **Find repeats from the analysis**, not from this table: runs of ≥ 4 bars whose 16-step onset vectors have cosine ≥ 0.97 with the bars L ≥ 4 earlier. It must work for songs added later.
- **Second pass** = same rhythm mask (≥ 75 % of the hits shared: the music is the same), **mirrored figure** (L↔R thumbs and lanes), plus one change every 2 bars: vertical motif → diagonal, single accent → chain or stack, chain → double, or L-R alternation → question and answer. **Third pass** = a motif not used before, or the first one with the densest endings. Later passes are never easier.
- Check: swings with the same thumb, direction and slot at the same step in both passes ≤ 35 % (W), > 50 % ERROR. All levels. The ERROR is only for copied audio (≥ 4 bars in a row at cosine ≥ 0.99: exactly the five edits above); passages that merely sound alike (moombahton 42–46) get the W, and only if ≥ 16 bars apart, because closer ones are the loop of one passage (next line).
- Inside a pass the loop repeats every 2 bars: there §3.6 applies (A A′ A B), copying is welcome.

## 9. Renderer and UI recommendations, by value
Suggestions for the owners, not done here. Colour distances are ΔE2000 (bigger = easier to tell apart).
1. **Hot colours must still say left or right.** Gold vs lime at the cut: 26 with normal vision, 6 / 2 for the two red-green types of colour blindness. In `config.js`: `NOTE_L_HOT #ffc21f`, `NOTE_R_BASE #12a8ff`, `NOTE_R_HOT #3dffe8` → 44 / 28 / 36, never below 16 on the way (today 4), and cyan stays cyan. Price: the right hand's own change drops from 58 to 36, so keep the brightness ramp strong. Calculated, not rendered. Rendered by the researcher: `#1e9cff → #3df2ff` (46 / 42 / 48, own change 31).
2. **Do not bleach the cube at the hit.** Edge glow + flash + bloom turn both hands almost white (ΔE 4 at 20 ms before the hit). Flash in the hand's hue: `mix(col, white, 0.35) * edge * flash * 1.6`, `uEdgeGain` 1.35 → 0.9. Accept when L/R ΔE ≥ 15 with bloom (not rendered).
3. **Spread the queue**: `CAM_DIST` 5.6 → 9.5 and `BOOST` 1.15 → 0.5 in `layout.js`. Hiding pairs drop from 9 to 4 on expert and from 7 to 4 on hard [M]; the hit plane does not move. Look at the "rush" first: it must still feel like flying down a corridor.
4. **A left/right cue without colour**: a thick bright bar on the outer edge of the cube (left edge for L), ~14 % wide, not rotating with diagonals. Dots and links too.
5. **Link the two notes of a double** with a thin white-violet line, 1.0 → 0.15 s before the hit, behind the cubes.
6. **Show the order**: waiting notes at 45 % body brightness ≥ 1.0 s before the hit, full at 0.45 s; 1.5–2 px dark outline on each cube.
7. **Keep the reading zone clean** (x 322–522, y 95–205): dimmer rings, cut halves 0.28 s and thrown outward, score number on the outer side. Drop the tunnel accent `#b6ff00`: ΔE 3.5 from the right hand's hot colour.
8. **Chains**: this file never asks for more than 3 links (a comment in `notes.js` expects 5).
9. **Audio delay test** in the settings: 16 clicks, median of the taps; offer "Correggi ritardo" after a song if |median error| > 35 ms. Bluetooth delay makes a fair chart feel broken.
10. **Hit code, optional** (`session.js`): when a note was cut more than 0.10 s early, forgive that thumb's next stroke through the same slot (today it finds nothing and can bad-cut the note behind).
11. **Later**: fail screen with a progress bar, the fail point and "Riprova da qui" (no record saved); colour presets with a small L/R preview; "Effetti ridotti" (no flashes).

## 10. Sources
Read directly: BSMG wiki [basic](https://bsmg.wiki/mapping/basic-mapping), [intermediate](https://bsmg.wiki/mapping/intermediate-mapping), [downmapping](https://bsmg.wiki/mapping/downmapping), [play-testing](https://bsmg.wiki/mapping/how-to-testplay), [glossary](https://bsmg.wiki/mapping/glossary) (parity, vision blocks, handclaps, emphasis, spread) · [Beat Saber Map Check](https://github.com/KivalEvan/BeatSaber-MapCheck) (automatic checks) · osu! ranking criteria [osu!](https://osu.ppy.sh/wiki/Ranking_criteria/osu!), [taiko](https://osu.ppy.sh/wiki/Ranking_criteria/osu!taiko) (rest moments), [mania](https://osu.ppy.sh/wiki/Ranking_criteria/osu!mania) · osu! [flow](https://osu.ppy.sh/wiki/Beatmapping/Mapping_techniques/Flow), [time-distance](https://osu.ppy.sh/wiki/Beatmapping/Mapping_techniques/Time-distance_equality). Seen only as search extracts: [finger slowing after 7–9 s](https://pmc.ncbi.nlm.nih.gov/articles/PMC6746551), [ScoreSaber limits](https://wiki.scoresaber.com/ranking/criteria/technical-limitations-criteria.html), [Cytoid charting guide](https://cytoid.wiki/en/guide/charting/charting-and-you), [Xbox accessibility 103](https://learn.microsoft.com/en-gb/gaming/accessibility/xbox-accessibility-guidelines/103). Not verified: real thumbs and grips, real reaction times, any chart of the six new songs (none existed when this was written).
