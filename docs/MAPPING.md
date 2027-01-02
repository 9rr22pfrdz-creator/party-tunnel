# PARTY TUNNEL — charting house rules

Contract for the charts, their tools and the renderer. **To make or change a chart start from `CHARTING.md`**: the steps, which sounds to play, pace, ending and speed; it is the newest and wins. Then §3.8–3.10 here, which win over the older parts of §3 and over the shares marked W in §2. Two thumbs, swiping on glass; the client plays with the phone upright first of all, landscape too. `SPEC.md` (v1.1) and `js/config.js` win over this file if they ever disagree.

Where a number comes from: **[M]** measured here (real layout and hit code, simulated player `tests/human-sim.mjs`, or the old test charts) · **[S]** from a published guide, link in §10 · **[J]** our judgement, change it freely after a play test. [client] = the client's own words after playing on their phone. The simulator is a model: trust its comparisons, not its decimals.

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
11. Charts are written as a score, from the separate tracks (§3.8–3.10). `hard` comes first and is the anchor of the other three.
12. Beat Saber rules about wrists, body, bombs, walls and resets for pain do not apply: a thumb can lift off the glass.

## 2. Hard limits
Validator ERROR unless marked W (warning). Allow **15 ms of tolerance on gaps**: the beat at 110 BPM is 0.539–0.552 s, the 8th 0.269–0.276 s [M]. Only the distance formula has none (3 ms for rounding): the table in §3.2 was made without it.

**One swipe = one cube (client, 23 December 2026, version 1.2.0): no chains and no stacks in any chart.** «Non aggiungono nulla al gameplay e confondono un pochino il giocatore». `validate_maps.py` refuses them in a score (`one-swipe`). What this document says about chains, links, sweeps and stacks below is history: it is about the generated charts and the engine, which still knows how to play them. A drum roll faster than 16ths is one cut on its first stroke; a big hit gets its weight from a double, from the row it falls from and from the silence before it.

**For a chart written as a score (all of them since December 2026) §3.8–3.10 win where they differ from this table**: density borders, shares of doubles, diagonals and dots, the arrows allowed in a double (closing and opening ones too). The rows on gaps, travel, breathers and clear view hold as they are.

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
- A roll faster than 16ths is one cut, on its first stroke. No triplets off the grid.
- **A step up in every part**: each phrase of a level has ≥ 1.2 × the hits of the level below, each drop of expert ≥ 1.25 × those of hard, as long as there are sounds. W: 4 bars in a row without more hits than the level below while strong sounds stay unplayed; a drop of expert with < 1.15 × the hits **and** < 1.25 × the swings of hard. Where a drop has few sounds (dubstep, half-time) the step comes from bigger strokes: doubles and stacks on kick and snare.
- **Nothing before a drop is denser than the drop.** The bars before it keep or raise their density; the last thing before it is the empty beat of §3.7.
- **Loud bars lead.** When a loud bar has its own accents (cosine with the phrase's mask < 0.91: a drum fill), its rhythm follows them, not the mask. A chain never starts on a 16th if the next one is > 1.5 × as loud, and never takes away a hit that the level below plays. An off-beat 16th that only the bass has (mid, high and full band < 0.3) is not a sound to hit.
- **No holes** on easy and normal: once the song is going, nobody waits > 2 s (1.4 s in a drop). The strongest hit of the level above steps in, if there is one.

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
- No thumb plays every beat for more than 4 bars in a row (W): the parts are swapped, or a new motif starts.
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
- The same two bars at most 4 times in a row, mirrored or not (W): a section longer than 8 bars gets a new motif after the fill.
- A new or special figure (one-thumb triple, 3-link chain, U+D double, reset) first appears alone, ≥ 0.6 s free around it, in the first 35 % of the song. [S principle, J numbers]

### 3.7 Emphasis ladder
Rank the hits of a section by onset strength: bottom 70 % plain singles, 0–1 slot · next 15 % single with a 2-slot move or a change of axis · next 8–10 % chain or stack · top 5–8 % double. Doubles on phrase downbeats and impacts. In the old hard charts 97–98 % of moves are one slot and every double goes down; aim for 5–10 % two-slot moves on hard, 8–15 % on expert, and 15–30 % of doubles going up or out.
- **Drop**: build ramps, last chain on beat 3 or 4, then ≥ 1 empty beat for both thumbs, then a double on the drop's first kick. That double and the last one of the song go **down** (D+D, or DL+DR; W): the strokes before them are chosen so that both thumbs arrive from below. Doubles that go up belong inside a phrase. On the first 2 bars of a drop use the section's plainest motif at full size. Save runs for bars 3–8.
- **After the peak**: the 4 s after any window above 1.35 × average stay below 1.2 × average (a drop runs at 1.15–1.3, so it can go on, but it must breathe) (W). Break and verse breathe.

### 3.8 Method: charts written as a score, playing the instruments
**This is how charts are made from now on.** The client on the generated charts: positions fine, but cutting "does not feel like keeping the beat or following the melody". Measured: where the music of phonk1 came back unchanged, the rhythm of the cuts never did. The search of `generate_maps.py` picks the loudest sounds one by one; it does not know what a riff is. The first chart written as a score (phonk1 hard) was "much better, more pleasant to play". The generated charts stay until each song is redone.

1. **Get the separate tracks** (the client: Suno, "Get Stems") and read them: `python3 tools/stems.py <song> DIR` → `analysis/parts/<song>.json`, one character per 16th for kick, clap, hat, bass, melody, with the pitches. Bars count from 0, steps from 0 to 15, here and in the scores. Where an arpeggio fills every 16th `melody` is full: look at `lead` (the notes that come in new). `clap` also shows the click of the kick: for the real snare look at `drums-mid`. In house music the chords sink under every kick and come back: `melody`, `synth` and `keyboard` then show strokes (often on 1, 2, 5, 9) that nobody plays. Each row has its own scale, so a very quiet track looks as strong as a loud one. In syncopated beats `kick` also shows the low body of the snare. The best check is a picture of the spectrum with the lines of the 16ths over it. Whatever is strange, trust the audio (the tracks start about 23 ms after the game's file). The tracks are not committed, the reading is. The names of the tracks are not reliable: in phonk1 part of the cowbell is inside "Drums".
2. **Write the song down in one paragraph, and plan the rests first** (§2: a breather at least every 8 bars, 4 on expert; best one empty beat before every new part): sections, the riff (steps and pitches), what the drums do, the bars that break the pattern. This goes at the top of the score.
3. **One instrument for each thumb, for a whole section**: one keeps the beat, the other plays the melody [S: "pedal point"]. Not always the same thumb (the real maps have no fixed side): swap at a section line, for instance in the second drop. **The two parts must add up to one figure that stays** (`CHARTING.md`, step 3b): two patterns that run past each other make a new rhythm in every bar.
4. **The rhythm of a riff never changes while the riff does not.** Arrows and slots may: A, A, B, end.
5. **Sections differ by layers, not by new rhythms**: kick on 1, then on 1 and 3, then on all four. Where the drums stop, both thumbs share the melody. Where the drums speed up, the thumb on the drums speeds up too. A moment that happens once gets a figure that happens once.
6. **Kick and snare: up and down; bass low; a melody goes where its pitch goes** [S: Freeek, level designer of Beat Saber]. In phonk1 the high note is a cut upwards on top, the low note a cut downwards at the bottom.
7. **Write** `tools/scores/<song>.<level>.txt` (format at the top of `tools/arrange.py`; since 1.13.0 from a plan, `tools/plans/` and `tools/thumbs.py`, `CHARTING.md` step 4), look at it under the instruments with `python3 tools/arrange.py <song>.<level> --dry --show`, repair until there are no ERRORs, then run it without `--dry`. Read every warning: keep it only for a reason you can say. `--out FILE` writes the map elsewhere, to try it with `node tests/playable.mjs FILE` (`--spots` lists where a novice fails: mostly doubles a beat or less apart and turns of both thumbs at once); `python3 tools/arrange.py <song> --dry --set` compares the levels of a song.
8. **Order**: hard first (the client tries it), then expert = hard + more real sounds, normal = hard with things taken away, easy = normal with things taken away. Never another song: ≥ 92 % of the hits of a level exist one level up.
9. Then all the checks of §7, and the client plays it. The checks prove that a chart is possible and tidy, not that it is fun.

#### What the reviews of the first scores found, over and over
Every chart is read by somebody who did not write it. These are the faults they found, all in charts with 0 ERRORs. Look for them first.

1. **A drop that takes the beat away.** The thumb on the kick keeps the one through verse and build, then leaves it just when the kick gets loudest, because the riff is off the beat. A drop starts with the beat under one thumb; the riff alone can be the second layer.
2. **A peak that sinks every second bar.** The loudest bars of a drop must not have fewer cuts than the bars before them.
3. **A hand that changes instrument in the middle of a phrase**, or a riff whose last note goes to the other thumb. Hand over at a phrase line.
4. **A special moment played like any other bar**: the impact at the top of a drop, the bar where the drums stop, the return of the kick after a break, the last hit. Each gets a figure used only there.
5. **The new idea used up too early**: the gallop that belongs to phrase 2 already in phrase 1. In a drop of 8 or 12 bars something is added every 4.
6. **The two thumbs meeting in the middle**: one cuts into the inner low slot, and 0.23 s later the other must cut there too. One of the two goes to the outer lane.
7. **Doubles that are all down+down.** Real expert maps have one up one down more often than any other shape.
8. **The end.** Leave one empty beat before the last double, and do not play that double anywhere else in the last bars. It wins over a fuller last drop.
9. **Swells read as strokes.** In songs where the kick pushes the other instruments down (phonk2, nudisco), bass, synth and keyboard show a stroke one 16th after every kick (steps 1 5 9 13), and held chords seem to start again on 1, 2 and 5. It is the sound coming back, not a note: check on the row of the melody or on the raw track.
10. **A tune that is in the song and in none of the tracks.** The separation can lose the melody for whole bars (chiptune 0-23 and 67-74, afrohouse 16-19): the tables then show an empty melody row with no warning. When a drop looks like "drums and bass almost alone", listen for the tune in the whole song before believing it, and write it by hand in `tools/tunes/<song>.txt` (done for chiptune).
11. **A riff moved because the drums got busier.** In the last drop the riff keeps its steps (rule 4 above); the thumb on the drums makes the room.
12. **The grid starts a beat early.** Many songs begin with one beat of upbeat (ambercoast and papercomet: both). The sign: every phrase, stop and crash falls on step 12 or 4 and never on 0, or the snares sit on 0 and 8. Put it right with `"pickup"` in `tools/song_edits.json` before writing a single note, never by shifting the score. Chiptune had it too, and nobody saw it until its third remake.
13. **The pitch tracker taken for a drum.** The row with the notes says where a pitch is recognised, which can be one or two steps after the stroke. A cut goes where the row of the *strokes* has its peak (ambercoast 25: the C#5 was read on 13 and is struck on 14).
14. **The last bar of a phrase copied from the second.** A phrase A B A C is not A B A B: bar 4 often holds a note or goes elsewhere (papercomet 11 and 51: the high note on 12 and not on 10). Read every bar 4 on its own, on all levels.

The check of one chart does not see the faults of the set: as soon as two levels of a song exist, run `python3 tools/arrange.py <song> --dry --set`. The drops it uses come from `analysis/<song>.json`: if one is a beat early or late, move it there onto the real hit.

### 3.9 Flow: a thumb never cuts the same way twice, doubles take the arrow each thumb needs
From the client's play test of phonk1 hard: at some doubles one thumb had to cut down after having just cut down; it stops, goes back up for nothing, and the flow breaks. The real maps agree [M, 18 maps, 29,000 swings]:

| | easy | normal | hard | expert | expert+ |
|---|---|---|---|---|---|
| same direction twice for one hand (± 45°), median map | 9.7 % | 0 % | **0 %** | **0 %** | 0 % |
| …worst map | 31 % | 7 % | 0 % | 0.2 % | 2.3 % |
| doubles: down+down | 55 % | 31 % | 26 % | 22 % | 16 % |
| up+up | 28 | 27 | 16 | 12 | 10 |
| **one up, one down** | 13 | 24 | 26 | **34** | 29 |
| opening | 3 | 9 | 11 | 11 | 11 |
| closing | 0 | 0 | 1 | 2 | 6 |
| both to the same side | 0 | 8 | 20 | 18 | 27 |

1. **Each thumb alternates, always**: after a cut down one that goes up, whatever the time in between. ERROR if not.
2. **The exception is a real break**: both thumbs silent for ≥ 2 beats before it, at most twice in a song, and not in every song [client]. Then the repeated arrow says "new start".
3. **The arrows of a double come from the flow, not from the wish for a down+down.** Ask what each thumb did last: both up → down+down; one up, one down → one down, one up; both from an outward diagonal → closing; both from an inward one → opening (L+R arrows can follow both an up and a down diagonal).
4. **To land a drop on down+down**, turn a thumb round before it: a bar with an odd number of strokes (`turn` in the score of phonk1) does it.
5. **Allowed doubles**: down, up, one up one down, opening, closing (from the outer lanes only: two thumbs need the room). **Never both to the left or both to the right**: common on Beat Saber, where arms swing; uncomfortable for thumbs [client]. On easy, where hits cannot be added freely, a sideways stroke (I, O) is the main tool to set a thumb right: after enough time both U and D may follow it. On easy and normal the two arrows are of the same family (both vertical, both diagonal, both horizontal).
6. **Vary them**: no shape above 70 % of the doubles of a song.
7. A double on the strong hit of the percussion, at a section start or an impact; it is also the way to play two instruments at once.

**Counting strokes** is most of the work of writing a score. A thumb with an even number of strokes in a bar repeats the same arrows bar after bar; with an odd number they turn over every bar (the high note comes up one time, down the next). To put an arrow back in its place: one stroke more or one less, or an L/R stroke. An L/R stroke may follow a *diagonal* one (135°) at any time; after a straight U or D it is a 90° turn and needs the time of the table below. After a closing double (I+I) the next stroke of each thumb goes outward (O, UO, DO), and before it each thumb must have gone outward: a straight U or D there is a 90° turn. The same for an X of diagonals (up-out, then down-out). For a beat that is not four straight kicks, let one thumb dance it whole (dembow: 0 down, 3 up, 8 down, 11 up) and leave the other thumb to the tune. `--show` prints the last cut of each thumb before every bar.

### 3.10 The borders of a score
Inside them the author is free; the point of the borders is that a chart stays playable and readable, not that all charts look alike. In §2 the hard limits (time, distance, hidden arrows, thumbs) stay as they are; the shares marked W were tuned on the generated charts, and for a score (`"made": "score"` in the map) these replace them. They are the range of the real maps, widened a little; outside it is a warning, except where it says ERROR.

| | easy | normal | hard | expert |
|---|---|---|---|---|
| Swings/s over the song, ERROR | 1.1–1.7 | 1.55–2.45 | 2.1–3.3 | 2.9–4.5 |
| Real maps: median (lowest–highest) | 1.1 (0.9–2.0) | 1.7 (1.3–2.6) | 2.7 (2.2–3.8) | 3.4 (1.7–4.4) |
| Same way twice, ERROR | only §3.9.2 | same | same | same |
| Hits off the 8ths | none | ≤ 25 %, only the riff's own, ERROR | 16th pairs (§2) | runs (§3.3) |
| Bars with exactly the rhythm of the bar 1, 2, 4 or 8 before | ≥ 35 % | same | same | same (real maps 37–71 %) |
| Notes in doubles | 4–20 % | 6–25 % | 8–25 % | 10–32 % |
| One up one down: free time around | 0.80 s | 0.38 | 0.33 | 0.21 |
| Diagonals | 0–15 % | 5–40 % | 15–50 % | 18–58 % |
| L/R arrows | 0–25 % | 0–20 % | 0–20 % | 0–20 % |
| Dots | none | none | none | none |
| Change of thumb | free | free | 72–100 % | 65–100 % |
| Outer lanes · bottom · top row | 40–88 · 8–38 · 8–36 % | same | same | same |
| Swings of one thumb in 8 s | ≤ 75 % | same | same | same |
| One thumb on every beat | ≤ 8 bars | same | same | same |
| Straight up/down strokes in a row, one thumb | ≤ 24 | same | same | same |

If a chart that the client likes breaks one of these, change the number and write why here.

**The limits of time, in 16ths** (gaps of §2 at the speed of each song; the distance formula of §3.2 may ask for more):

| least distance, in 16ths | happyhardcore 177 BPM, drumandbass 175 | cybermetal 163 | chiptune 155 | dubstep 141, jerseyclub 142 | phonk1, phonk2 130 | afrohouse 124 | nudisco 123 | synthwave 110 | moombahton 104 |
|---|---|---|---|---|---|---|---|---|---|
| easy | 7 · 3 · 14 · 5 · 10 · 7 · 12 | 6 · 3 · 13 · 5 · 9 · 7 · 11 | 6 · 3 · 13 · 5 · 9 · 7 · 11 | 6 · 3 · 12 · 4 · 8 · 6 · 10 | 5 · 3 · 11 · 4 · 7 · 6 · 9 | 5 · 2 · 10 · 4 · 7 · 5 · 9 | 5 · 2 · 10 · 4 · 7 · 5 · 9 | 4 · 2 · 9 · 3 · 6 · 5 · 8 | 4 · 2 · 9 · 3 · 6 · 5 · 7 |
| normal | 5 · 2 · 11 · 5 · 5 · 6 · 9 | 4 · 2 · 10 · 4 · 4 · 6 · 8 | 4 · 2 · 10 · 4 · 4 · 6 · 8 | 4 · 2 · 9 · 4 · 4 · 5 · 7 | 4 · 2 · 8 · 4 · 4 · 5 · 7 | 4 · 2 · 8 · 4 · 4 · 5 · 7 | 3 · 2 · 8 · 3 · 3 · 4 · 7 | 3 · 2 · 7 · 3 · 3 · 4 · 6 | 3 · 2 · 7 · 3 · 3 · 4 · 6 |
| hard | 4 · 2 · 11 · 3 · 4 · 6 · 7 | 3 · 1 · 10 · 3 · 4 · 5 · 6 | 3 · 1 · 10 · 3 · 4 · 5 · 6 | 3 · 1 · 9 · 2 · 3 · 5 · 6 | 3 · 1 · 8 · 2 · 3 · 4 · 5 | 3 · 1 · 8 · 2 · 3 · 4 · 5 | 3 · 1 · 8 · 2 · 3 · 4 · 5 | 2 · 1 · 7 · 2 · 3 · 4 · 4 | 2 · 1 · 7 · 2 · 3 · 4 · 4 |
| expert | 3 · 2 · 4 · 3 · 3 · §4.1 · 5 | 2 · 1 · 4 · 3 · 3 · §4.1 · 5 | 2 · 1 · 4 · 3 · 3 · §4.1 · 5 | 2 · 1 · 4 · 2 · 2 · §4.1 · 4 | 2 · 1 · 3 · 2 · 2 · §4.1 · 4 | 2 · 1 · 3 · 2 · 2 · §4.1 · 4 | 2 · 1 · 3 · 2 · 2 · §4.1 · 4 | 2 · 1 · 3 · 2 · 2 · §4.1 · 3 | 2 · 1 · 3 · 2 · 2 · §4.1 · 3 |

In each cell, in this order: one thumb, two cuts · hits of different thumbs · 90° turn · free time around a double · around a one up one down · same slot again, same thumb · the breather (no hit at all).

On easy and normal the hits lie on 8ths, so an odd number means the next even one: at 130 BPM and faster an 8th is shorter than 0.25 s and on easy all hits must be 4 apart (a hit on step 14 then excludes one on step 0 of the next bar). One thumb on all four kicks of every bar is 2.58 swings/s at 155 BPM (above the 2.5 of hard over 4 s: the other thumb takes one now and then), 2.35 at 141, 2.17 at 130, 2.05 at 123, 1.84 at 110, 1.73 at 104: on normal (limit 2.0 in 4 s) and easy (1.5) it lasts only a bar or two in the fast songs, and the other thumb takes some of the kicks.

**What follows from the distances.** A run of 16ths cannot land on a double. On easy at 130 BPM and faster a cut on 6 or 10 excludes the kick on 8. An even number of strokes in two bars keeps the "one" of that thumb always down; three strokes that turn it over: down-in, sideways, up-in. When a run or a stutter is hard for the novice, first give its notes to the two thumbs in turn, before taking hits away. One thumb in 8ths on expert: going up one row stays readable everywhere; in place or down one row the arrow is hidden on small screens or with the phone upright. Where the number falls exactly on the limit (nudisco, one thumb on normal: 3) the beat of the recording is a few ms short in some bars and the check refuses it: use the next number there. On easy only one pair of 8ths per bar, counted in the bar of its first hit (14 into 0 too), and never three 8ths in a row. A fill into a double stops an 8th before it, at most 4 cuts long: a run of 5 or more wants an empty beat after it. A thumb with three strokes in a bar either turns over every bar or has one L/R stroke, placed on its longest gap; when the drum thumb has five, an outward cut on its second kick keeps every other kick down and every snare up. After a double neither thumb can cut again before the distance of the table: on hard at 141 BPM a double on the snare at 8 excludes a hit on 10. A one up one down double counts its free time from the *last* link of a chain. When four 16ths are shorter than the time for the same slot (§2), as at 141 BPM on hard, a thumb on every beat changes slot at each stroke. Triplets have no place on the grid: cut only the notes they share with it.

**Reading the warnings on a score.** `accents` ranks the doubles by the loudness of the whole mix, which says little where every 8th is loud: ignore it if the doubles sit on section starts and strong claps. "Too soft for expert" was tuned on charts full of turns; a score that flows goes above 98.5 % and is fine. `queue`: one place, for a moment, is fine. Density of expert: 3.9–4.4 swings/s is the aim, 4.5 the border; a drop has about 1.2 × the hits of hard (in swings 1.25 ×), but not where hard already plays every sound. Real sounds only: the 16ths of the bass alone are not sounds to hit; and where hats or an arpeggio fill every 16th, "on a sound 100 %" proves nothing: look at the rows of the instruments.

Where the numbers come from: the note files of 18 maps of BeatSaver (the site where players publish their maps for Beat Saber), sixteen rated 0.98 or more, and two charts of one song at 0.87–0.88, one of which the BSMG wiki gives as an example, 100–145 BPM: 7 easy, 7 normal, 10 hard, 12 expert, 16 expert+ charts. Only counted, nothing copied. Guides: GalaxyMaster, [On representation](https://docs.google.com/document/d/19YrYY4dl_dKfk--7bMpWNqKW2bZx93kvzegP6h7XN8M) and [What makes for a good map](https://docs.google.com/document/d/1E-BG62Y1BEsb0Vs6Lv7wErIY-zefeLkrfsTOwSc_EMY) · [Freeek, PlayStation blog](https://blog.playstation.com/2019/06/27/how-the-beat-saber-devs-make-their-game-feel-so-fun/) · [Cytoid patterns](https://sites.google.com/site/cytoidcommunity/charting/extra-information-on-charting/patterns) · BSMG wiki, [Representation](https://bsmg.wiki/mapping/intermediate-mapping.html).

### 3.11 Esperto+ (`expertplus`), since 1.5.0
The client on 25 December 2026, after playing the Esperto charts: he finishes them without failing, while on Beat Saber he plays the last level but one and still has room to grow. «Ci vuole anche una difficoltà per i super pro che sia veramente da fuori di testa.» So this level is **not** meant to be finished by a good player at the first try. It must still be fair: every cut on a real sound, every arrow visible, nothing a thumb cannot do. It is Esperto with everything the song still has to give, never another song.

What changes in the game: the cubes come faster (1.0 s instead of 1.25), the timing window is tighter (see `DIFFICULTY` in `js/config.js`). Client rules stay whole: a thumb never cuts the same way twice, never both thumbs to one side, one swipe = one cube, only the arrow on the cube.

| | expertplus | expert, to compare |
|---|---|---|
| Swings/s over the song, ERROR | 4.4–6.8, aim 5.2–6.2 | 2.9–4.5 |
| Swings/s, densest 4 s | 9.0; aim 7.5–8.8 in the last real drop | 6.0 |
| …of one thumb | 4.75 | 3.5 |
| One thumb, two cuts | ≥ 0.165 s (every 8th of every song) and ≥ 0.13 + 0.00045 · travel | 0.18; 0.15 + 0.0007 · travel |
| Different thumbs | together or ≥ 0.085 s (every 16th of every song) | 0.10 |
| 90° turn | ≥ 0.24 s, ≤ 12 % of the swings, never inside a run | 0.34, 6 % |
| Around a double, also one up one down | 0.165 s: doubles in 8ths are allowed | 0.21 |
| Other thumb silent, swings in a row under 0.35 s | 8 | 4 |
| Breather (no hit at all) | ≥ 0.34 s at least every 8 bars | 0.42 s, 4 bars |
| Run of 16ths, always alternating thumbs | up to 32 hits | up to 16 |
| …of 3–8 hits | any move the distance allows | one row or one lane, then one row |
| …of 9–16 | one row or one lane per step | in place |
| …of 17–32 | in place or one row, only in a drop or a build, ≤ 6 in a song, half a beat of rest after it | never |
| Notes in doubles · diagonals · L/R | 12–60 % (near the top only where the song has no 16ths) · 18–65 % · 0–20 % | 10–32 · 18–58 · 0–20 |
| Clear view of the arrow | ≥ 0.28 s | 0.35 |

In 16ths, same order as the table of §3.10 (one thumb · different thumbs · 90° turn · around a double · one up one down · same slot, outer lane · breather): 163–177 BPM **2 · 1 · 3 · 2 · 2 · 2 · 4**; 141–155 the same; 104–130 **2 · 1 · 2 · 2 · 2 · 2 · 3**. What one thumb can do on two consecutive 8ths: at 175–177 BPM in place, in place with a 135° turn, or one row; at 155–163 also one lane; at 141 and slower anything in its half.

Hit rates of the simulated players on patterns that never stop (3 bars on, 1 off), average / good / expert player [M]:

| 8ths of the song | 110 BPM | 130 | 141 | 155 | 163 | 176 |
|---|---|---|---|---|---|---|
| one thumb in 8ths, in place | 100/100/100 | 100/100/100 | 100/100/100 | 99/100/100 | 98/100/100 | 92/100/100 |
| …a lane at every stroke | 98/100/100 | 89/99/100 | 76/99/100 | 66/87/100 | 64/80/100 | too far |
| run of 16ths, one row | 100/100/100 | 98/100/100 | 86/100/100 | 70/100/100 | 64/98/100 | 61/95/100 |
| run climbing and falling over three rows | 98/100/100 | 82/100/100 | 71/100/100 | 64/98/100 | 61/91/100 | 57/81/100 |
| run of slanted cuts that changes lane | 66/100/100 | 56/77/100 | 54/74/100 | 48/67/99 | 45/65/99 | 42/55/99 |
| both thumbs together in 8ths, one row | 100/100/100 | 95/100/100 | 63/100/100 | 60/100/100 | 57/98/100 | 51/95/100 |

So the hard part is not the number of cubes but the moves inside a run: long runs stay simple, short ones (up to 8) may do everything.

**What to use the room for**, in this order: (1) every drum stroke Esperto leaves out, so that one thumb plays the whole drum pattern; (2) the complete tune or arpeggio on the other thumb, with its fast notes; (3) doubles where drums and tune strike together, also several in a row in 8ths; (4) runs of 16ths where the song really has 16ths (rolls, arpeggios, hats that lead, fast riffs); (5) 90° turns and slanted cuts where the tune turns. Not: weak hats or the 16ths of the bass alone as filling, or a run where nothing runs. Contrast makes it crazy: a break that breathes, then a wall. One passage in the last drop is the one people will film: give it a figure of its own.

Found by the first charts (phonk1): in a song of 104–141 BPM plain doubles in 8ths are easy for a good player; what makes them hard is 90° turns, doubles that are not mirrored and jumps of two rows. A thumb that draws a circle in 8ths, turning 90° at every cut (the "lasso"), is a fine special moment. The check cannot tell a cut on the wrong neighbour sound: `--dry --set` lists the hits of Esperto that are missing here (`missing`, bar:step), look at each one. Never both thumbs on the inner lanes of the same row within a 16th. From the second one (happyhardcore, 177 BPM): a row of the table of the tracks that is full on every 16th may be the tail of a kick or a held sound, not a roll (measure it on the track before writing a run); `off-sound` lists the cuts that stand on nothing. In 8ths faster than 0.20 s a thumb may go up one row, but not twice in a row (it arrives 45–60 ms late), and going *down* one row hides the arrow with the phone upright: go down on gaps of 3 steps or more. A change of lane in 8ths works there with a 135° turn (outer to inner UI→D or DI→U, inner to outer DO→U or UO→D).

From nudisco and phonk2: what bites a good player most is a double where one thumb goes straight and the other sideways, the two swapping every 8th: one bar of it, not two in a row. In 8ths below 141 BPM two rows in the outer lane, or one row and one lane, are fine; inner lane low ↔ outer lane top arrives 40–55 ms late (`playable.mjs` calls it tight), so use it only with a turn that helps, or on gaps of 3 steps.
From afrohouse (124 BPM, hit rate of average / good player on a pattern that never stops): two-row jumps inside a run 71/100, doubles whose 90° turns are out of phase 57/80, a run whose cut rotates 45° every two strokes 74/91 (the "helix"), the same moving over the rows 53/81. Runs in place and lane zigzags are nearly free there (93–99 % for the average player).
From dubstep, synthwave, moombahton, drumandbass and jerseyclub: the ceiling depends on the tempo (at 104 BPM about 6–7 swings/s, at 110 BPM 7.5: a thumb cannot go faster than 8ths there), so a slow song is the softest of this level and that is right. At 140 BPM and above a jump of two rows in 8ths is too far (limit about 150 px: one lane + one row along the arrow), and on the outer lane one row down in 8ths is hidden with the phone upright: change lane on the way down. A long run where every cut turns 135° ("the star") bites at any tempo. A build must not be denser than the drop after it: no check sees it. From cybermetal (163 BPM): a straight change of lane in 8ths (D11→U01, 126 px) is at the limit; the slanted ones (D11→UO01, UI01→D11, DI01→U11, U11→DO01, 92 px) always arrive.

Player limits (`tests/playable.mjs`): expert preset ≥ 99 %, good ≥ 95 % and does not fail, no place that stops the good player in 85 % of the runs, average expected to fail (above 90 % is a warning: too soft). The level number may go above 10.

### 3.12 A beat in three (triplets, shuffle), since electrohouse
Some songs turn to a beat in three (electrohouse: bars 0-23 straight, from bar 24 on a gallop, long-short: 0, 2/3). There the score keeps its 16 steps a bar, but **of the four steps of each beat, 0 1 3 are the three thirds**; step 2 stays on the half, for the odd straight sound, and is hardly ever used. So the gallop is 0 3 4 7 8 11 12 15, the whole triplet run 0 1 3 4 5 7 8 9 11 12 13 15. `tools/song_edits.json` says in which bars (`triplets`, with `bpmPath` when the tempo drifts), `analyze.py` moves the grid, and every other tool (`stems.py`, `arrange.py`, the checks) follows by itself.
- One third lasts more than a 16th and less than an 8th (at 131-135 BPM 0.15 s; 0→3 is 0.30 s, 3→0 0.15 s): judge by seconds, not by steps. One thumb cannot take 3 and the next 0 except on expertplus; between two thumbs it is the gallop, a figure that everybody feels.
- "On the 8ths" there means steps 0 and 3 of the beat. Hard may have one pair 3→0 on every beat; expert may run in thirds. An odd number of strokes per beat turns the arrows of a thumb over: count them.
- The bar where the beat changes must be felt: the first gallop on easy hands, the figure simple, then it grows.

### 3.13 Swing, since lostcartridge
In a song that swings, the 16ths in between (odd steps) always come late, while kick, snare and 8ths stay where they are. `swing` in `tools/song_edits.json` is the share of the 8th taken by its first 16th (0.5 straight, 0.667 triplets; lostcartridge 0.587, 24 ms late, measured on every track within 5 ms); `analyze.py` moves the grid and all the other tools follow. The steps and the scores do not change.
- The two 16ths of an 8th are not equal: even → odd is the long one, odd → even the short one (at 113 BPM 0.156 s and 0.110 s). Judge pairs by seconds. The natural pair leans on the short gap: 3→4, 7→8, 15→0, the little push into the beat.
- How to see it: the median distance of the hits from a straight grid, step by step in the beat. If steps 1 and 3 are both more than 10 ms late on every track, it swings.

### 3.14 The ladder of six levels and `insane`, since 1.14.0 (trial on Pixel Rush)
The client on 1 January 2027, after playing Pixel Rush remade: the rhythm is much better, but all levels are «un pochino troppo semplici»: he was getting through Expert+, and «sono sicuro che qualche asiatico saprebbe fare molto meglio di me e voglio che anche quella fetta di mercato sia soddisfatta». So there is one more level on top, **Insane** (name provisional), and Medium to Expert+ move up to fill the room. **Easy does not move**: it stays open to everybody.

A song is on this ladder when its plans and scores say `# ladder: 2`. Songs without the line keep the limits of §3.10 and §3.11 until they are written again. Not every song gets Insane: only one that has the strokes for it. The game shows the sixth button only where the chart exists, and the marathon uses only levels that every song has.

| on the ladder of six | Medium | Hard | Expert | Expert+ | Insane |
|---|---|---|---|---|---|
| swings/s over the song, aim | 2.3 | 3.6 | 4.8 | 6.3 | 7.7 |
| densest 4 s, at most | 3.6 | 5.25 | 7.5 | 9.5 | 10.4 |
| …of one thumb | – | 3.0 | 4.0 | 5.0 | 5.25 |
| before and after a double, 155 BPM | as before | 3 sixteenths | 2 | 2 | 2 |
| breather | as before | 0.38 s in 8 bars | 0.36 s in 8 bars | as before | as Expert+ |
| run of 16ths, hits at most | – | – | 16 | 32 | 64, over 8 hits only one lane or one row at a time |
| cubes seen for (Pixel Rush) | 1.90 s | 1.65 s | 1.35 s | 1.25 s | 0.90 s |
| Pixel Rush: swings/s, average and densest | 2.4 · 3.5 | 3.7 · 5.25 | 4.9 · 7.25 | 6.5 · 8.5 | 7.7 · 9.75 |
| simulated player, average / good / expert | 99.9 / 100 / 100 | 99.8 / 100 / 100 | 99 / 100 / 100 | 87-90 / 99.7 / 100 | 73-77 / 98-99.7 / 100 |

Expert+ came **slower and fuller** (his idea): 1.25 s in sight instead of 1.15, 31 % more cuts. Insane is the opposite: everything, fast. All the rest of §3.11 holds for both: every cut on a real sound, every arrow visible, no thumb twice the same way.

In a slow song two thumbs in 8ths without a stop give BPM / 15 cuts a second and not one more, so there the aims of the three top levels are a share of that: Expert 60 %, Expert+ 72 %, Insane 85 % (`aim_sps` in `tools/validate_maps.py`; below 120, 131 and 136 BPM). There the difficulty comes from larger moves: two rows, lane and row together, 90° turns.

What was learned:
- **The number of cubes alone does not make it hard.** The same rhythm, one thumb zigzagging at a time: the simulated average player takes 75-79 % of Insane (upright and sideways); both zigzagging in the drops: 73-77 %, the chart in the game; both all the time: 67-74 %, but it looks like a storm. So each figure has one thumb that changes **lane** at every cut (`01-11`, a zigzag: 126 px, just possible in 8ths at 155 BPM) while the other changes **row** or slant; then they exchange. In the drops both may zigzag, on different rows. Lane and row together in an 8th is out of reach at this tempo.
- **Never both thumbs on the inner lanes of the same row** within a 16th, and one zigzag at a time next to a run.
- **With the phone upright the cube in front hides the arrow behind it** much sooner at this density: `thumbs.py` pays three times more for a hidden arrow on this ladder, and it was worth it (0 hidden arrows left on the two top levels).
- The good simulated player never fails Insane. He has no nerves and does not tire: only people can tell whether it is hard enough.

### 3.15 What people love: fewer cuts, gestures that move, hands that talk (`# ladder: 3`), since 1.19.0 (Gravity Bloom)
The client on 2 January 2027, after playing the songs of §3.14: «sono molto difficili da leggere… un po' pesanti»; «non sono molto belle note così in successione, tutte dritte, mezze coperte… in tutte le canzoni non va bene»; «non vengono fatte così perché quelle così non piacciono. Dobbiamo farle belle che piacciono»; «erano molto difficili, sì, ma non per questo molto belle». **Hard is not a merit.** This section wins over §3.5, §3.6, §3.10, §3.11, §3.14 and `CHARTING.md` where they disagree. Songs with `# ladder: 3` in their table follow it; the others wait for the client's verdict on Gravity Bloom and are then written again.

**Measured**, cut by cut, on some 45 maps that people love (curators' picks, high votes; 8 of them dubstep, listened to next to their audio). Middle map, Easy · Medium · Hard · Expert · Expert+:

| | loved | ours on ladder 2 | Gravity Bloom now (+ Insane) |
|---|---|---|---|
| cuts per second | 1.3 · 1.8 · 2.65 · 3.6 · 4.5 | 1.4 · 2.4 · 3.6 · 4.9 · 6.0 (Insane 7.0) | 1.5 · 1.9 · 2.8 · 3.6 · 4.3 (5.4) |
| **the same cube (arrow and place) as two cuts of that hand before** | 0 · 4 · 9 · 15 · 14 % | 0 · 7 · **54 · 58 · 60 %** (67) | 0 · 0 · 1 · 0 · 1 % (2) |
| way from cut to cut, in cells | 1.2 · 1.2 · 1.4 · 1.5 · 1.8 | 0.9-1.1 | 1.6 · 1.4 · 1.6 · 1.4 · 1.2 (1.05) |
| diagonal arrows, Expert+ | 36 % | 50 % | 30 % |
| doubles, share of the hits | 14-19 % | 6-21 % (Insane 32) | 10 · 9 · 18 · 18 · 25 % (30) |
| doubles both down / both up / one up one down | 73/25/0 · 46/33/18 · 38/30/29 · 31/28/40 · 31/25/42 | half down, half up, hardly ever one up and one down | 67/33/0 · 93/7/0 · 59/15/26 · 55/27/18 · 52/13/35 |
| calmest against fullest part | 0.42 | 0.62 | 0.56 |

The third row was the fault, and **our own tool made it**: `thumbs.py` paid for every move away from home, so each thumb went up and down in one place for the whole song. Every chart passed every check and every song felt the same.

**The rules**
1. **Never fuller than loved maps of that genre** (§3.16). The aims, for a song of 140 BPM, are `LADDER3` in `tools/validate_maps.py`: 1.3 · 1.85 · 2.65 · 3.5 · 4.5 cuts a second, Insane 5.6. When in doubt take the note out: "if everything is emphasised, nothing is" [BSMG]. What gets a cut is the strongest sounds of the bar; the rest is heard, not cut.
2. **The gesture moves.** A thumb comes back to the same cube after two cuts once in ten, not once in two (`[saw]`: warning above 22 %, error above 33 %). Down cuts land low, next to the middle (`↓10` of the left thumb); up cuts go to the middle row outside or to the top (`↑01`, `↖01`, `↑02`). Hardly anything on the inner middle places.
3. **The hands talk.** They share one line of melody: the left asks on 2 6 10, the right answers on 0 4 8, then they exchange. One thumb on the drums and the other on the tune is a colour for one section, not the way of the whole song: it is what nailed the drum thumb to one place.
4. **A phrase that comes back brings its gesture back**, the same (the tune) or mirrored (drums, bass; §3.16): 22-29 % of the cuts of loved maps are the cube of four or eight cuts before. Variety inside the phrase, recognition between phrases.
5. **Each section has a gesture of its own** (`@` lines of the table): up and down in an intro, outwards in the first drop, towards the middle on a held chord. When the music changes, the player's hands must notice.
6. **Silence is part of it.** Before a drop, nearly nothing. In half time (dubstep) a drop is *wide and slow*: kick, growl, snare, hole. Bursts only where the ear hears a stutter.
7. **Doubles on the strongest sounds** of the bar. On the first beat of the big bars both straight down; the others up, down, or one up and one down, more of these from Hard up. All down is as dull as all in one place.
8. **The lower levels are chosen by gesture, not only by rhythm** [BSMG, downmapping]: keep the cuts that make the movement of the phrase, then look whether each thumb still goes down and up by itself.
9. **Cubes must not cover each other** (`[queue-cover]`).
10. **A chart that passes the checks is not yet a good chart.** Put it next to a loved one: same numbers? then read it bar by bar and say what each gesture answers to.

**The tools.** `tools/hands.py` shares one line of strokes between the thumbs (a row of the table with one column, `0+ 2 4 8+ 14`; `+` both, `4L` this thumb, `8+:D` both down). `tools/learn_moves.py` counted how hands go from cube to cube in 18-40 loved maps per level; `tools/moves.json` holds only those sums, no map of anybody, and `tools/thumbs.py` prefers the moves that people make. `tools/ear.py --check` and the simulated players as before; the average player now takes 95 % of Expert+ and 87 % of Insane, and "too soft" is not a fault on this ladder.

**Not known.** Whether it is *beautiful*: no program can tell, only the client with the phone. Reddit cannot be read from here.

Read for this: BSMG wiki (intermediate mapping, downmapping), ScoreSaber ranking criteria, Curators' Picks: Dubstep and the reviews under its maps (Colors, Smoke, Enigma, Hollow, First of the Year, BREAKSH!T, Overthinker), the official team on PlayStation Blog, GalaxyMaster's essay.

### 3.16 The second look: genre, peaks, width (`# ladder: 3`), since 1.20.0 (Night Circuit, Pixel Rush)
The client on 2 January 2027, after Gravity Bloom: «abbastanza piacevole, bella, forse un po' troppo facile… ci sta che ci siano canzoni un pochino più facili… controlla bene tra le varie fonti se ti fossi dimenticato qualcosa». Loved maps counted again, this time **by genre** (21-25 drum and bass, 25 dubstep, 14-22 chiptune and game music; middle map, Easy · Medium · Hard · Expert · Expert+) [M]:

| | drum and bass | chiptune, game music | dubstep | what we had missed |
|---|---|---|---|---|
| cuts per second | 1.7 · 2.5 · 3.1 · 4.2 · 5.2 | 1.2 · 1.7 · 3.0 · 3.8 · 4.7 | 1.4 · 1.9 · 2.6 · 3.7 · 4.4 | one aim for every song was wrong |
| densest 4 s | 2.8 · 4.8 · 5.6 · 6.5 · 9.0 | 2.5 · 3.1 · 4.3 · 5.8 · 6.6 | 2.5 · 3.4 · 4.5 · 6.0 · 7.8 | 1.5-1.7 times the average, ours 1.25-1.4 |
| calm against full | .39 · .37 · .44 · .39 · .40 | .40 · .41 · .50 · .50 · .53 | – · – · .44 · .45 · .34 | ours .56-.60 |
| a hand cuts twice in the same place, Expert+ | 3 % | 8 % | 5 % | Gravity Bloom 19 % |
| cells from cut to cut, Expert · Expert+ | 1.7 · 1.8 | 1.5 · 1.7 | 1.5 · 1.85 | 1.4 · 1.2 |
| slanted, Hard · Expert · Expert+ | 17 · 25 · 38 % | 20 · 27 · 34 % | 15 · 23 · 36 % | 26 · 22 · 30 % |

**The rules, after those of §3.15**
11. **The number of cuts depends on the song.** `aim_sps` moves with the tempo (+0.4 % per BPM above 140, at most +15 %, at least -8 %; Easy never). A song with many notes may be harder than one with few: no levelling.
12. **Hard comes from peaks, not from the average.** One or two places per song at 1.4-1.6 times the average for 3-6 seconds, and the bar before them held back (Night Circuit: 53 stops early, 54-55 run). Calm really calm: a roll that starts from one cut every two beats is felt, one that starts full is not. Phrases end early now and then (every 8 bars at most) and the next one begins on fresh hands.
13. **Hands stay wide when it gets full.** In loved maps the fullest quarter of a chart travels as far per cut as the calmest (Expert+ 1.81 against 1.88 cells). Ours used to shrink to 1.0: the thumbs sawed in place just where the song asks most, and it felt easy and dull. `STAY`, `REACH`, `SLANT` and `FAMILY` in `tools/thumbs.py`; only pairs under 0.2 s may stay where they are.
14. **Fast songs: two hands in turn, not doubles with fills.** A double with single cuts an 8th around it makes one thumb saw. Above 160 BPM a full Expert+ bar is a row of 8ths, each thumb every second one, with a double on the first kick and on a snare.
15. **The tune is copied, drums may be mirrored.** When the recognisable phrase comes back, high stays high and low stays low [Shoegazer]. The hook has rows of its own, used nowhere else, or it does not stand out.
16. **Say what grows.** One line in the song sheet for each return: what stays, what is new (Night Circuit A, B, C). Reviewers complain of drops that are all the same («very intense parts with no variation»).
17. **Strong and light beats at the same number of cuts**: wide, slanted or double on the strong ones; straight and near on the light ones. It is the first way to raise a level without adding notes.

**In the two songs** (loved of the genre → ours; six levels, cuts a second): drum and bass → Night Circuit 1.4 · 2.1 · 3.0 · 3.9 · 5.3 (Insane 6.6); chiptune → Pixel Rush 1.4 · 2.1 · 3.0 · 3.7 · 4.8 (6.4). Expert+ now travels 1.45 and 1.6 cells, slanted 35 and 33 %, twice in place 13 and 7 %.

**Two more genres, since 1.21.0** (22 metal maps, 12-17 synthwave and electronic maps of 95-125 BPM, same counting) [M]:

| | metal | Chrome Riot | synthwave, about 110 BPM | Neon Horizon |
|---|---|---|---|---|
| cuts per second | 2.0 · 2.8 · 3.35 · 4.3 · 5.15 | 1.35 · 2.2 · 3.4 · 4.1 · 5.2 (6.5) | 1.5 · 2.1 · 2.9 · 3.9 · 4.3 | 1.25 · 2.0 · 2.7 · 3.5 · 4.15 (5.1) |
| densest 4 s, Hard · Expert · Expert+ | 5.3 · 6.6 · 7.9 | 4.8 · 5.8 · 7.3 | 4.3 · 6.0 · 6.6 | 4.0 · 6.0 · 6.3 |
| cells from cut to cut, Expert+ | 1.7 | 1.45 | 1.7 | 1.8 |
| slanted, Hard · Expert · Expert+ | 28 · 37 · 43 % | 30 · 28 · 39 % | 16 · 32 · 45 % | 29 · 36 · 44 % |

- **A slow song is hard by width and by groups of 16ths**: a thumb has 0.27 s between two 8ths at 110 BPM, room for a wide slanted move at every cut. Do not fill it up to reach the numbers of a fast one.
- **A riff off the beat needs the beat beside it on Easy.** Newcomers hear the snares: where the riff stands on 2 6 10 14, let Easy play the snares 4 12 and only the real tune off the beat. `ear.py`, column *beat*: 70 % or more, or say why.
- A `+` in a row is a wish: `tools/hands.py` may give the double up where the cuts between two doubles are odd. With the line `# doubles: keep` in the song sheet (new songs: always) the three top levels give up last of all the doubles on the first and third beat. Read the count "doubles" of `table.py` and the movement, not the row.
- Before a stroke of both thumbs leave two free 16ths: a roll that runs to step 15 cannot be followed by a double.

**The other fourteen, since 1.22.0** (12-25 loved maps of each genre, same counting; cuts a second, Easy · Medium · Hard · Expert · Expert+, and Insane in brackets) [M]:

| genre | loved, middle map | ours |
|---|---|---|
| house | 1.2 · 1.8 · 2.7 · 3.55 · 4.7 | Stampede 1.2 · 2.1 · 2.9 · 3.8 · 4.3 (4.8) · Rubber City 1.2 · 2.35 · 3.1 · 4.1 · 5.0 (5.8) · Marimba Moon 1.2 · 2.05 · 2.9 · 3.6 · 4.5 (5.2) |
| trance | 1.5 · 2.2 · 3.05 · 4.0 · 5.2 | Acid Euphoria 1.3 · 2.1 · 3.1 · 3.9 · 4.8 (5.7) · Amber Coast 1.3 · 2.3 · 3.1 · 3.9 · 4.8 (5.5) |
| hardstyle | 1.1 · 1.7 · 2.95 · 4.2 · 5.0 | Iron Sunrise 1.35 · 2.35 · 3.1 · 3.9 · 4.6 (5.4) |
| happy hardcore | 1.9 · 2.6 · 3.6 · 4.55 · 5.5 | Sugar Rocket 1.3 · 2.2 · 3.2 · 4.0 · 5.0 (6.1) · Paper Comet 1.2 · 2.15 · 3.0 · 3.8 · 4.8 (5.7) |
| phonk, hip hop | 1.1 · 2.0 · 2.9 · 4.3 · 4.9 | Midnight Cowbell 1.25 · 2.0 · 2.9 · 3.9 · 4.5 (5.4) · Ghost Drift 1.25 · 2.1 · 3.0 · 3.9 · 4.7 (5.4) · Lost Cartridge 1.4 · 2.0 · 2.8 · 3.45 · 4.2 (4.9) |
| disco, funk | 1.1 · 1.7 · 2.7 · 3.6 · 4.7 | Mirrorball Fever 1.2 · 2.1 · 2.9 · 3.6 · 4.6 (5.2) |
| latin | 1.9 · 2.5 · 3.6 · 4.2 · 4.85 | Tropic Voltage 1.2 · 2.15 · 2.8 · 3.6 · 4.2 (4.8) |

What these taught, besides the rules above:
- **Medium: one bar the whole figure, the next only its beats.** Rubber City, Mirrorball Fever (question = the floor `0 4 8 12`, answer = the chords `0 3 6 10`): it is played in time and the hook is still there.
- **Easy is one steady figure per part**, kick `0 8` or snares `4 12`, `0 4 8 12` in the last drop; it goes off the beat only where the tune is alone (the guitar of Amber Coast) or where a phrase ends on its loudest stroke (Marimba Moon, 10).
- **Songs that swing or go in threes: `# clock: real` in the song sheet** (Stampede, Lost Cartridge). `tools/hands.py` then measures the gaps in seconds, not in steps; thirds of a beat in a bar of three are not a run of 16ths (`check_runs`).
- **A double needs both thumbs**: two free 16ths before it and after it. A bar that ends on 15 is followed by a single stroke; if the first beat of the next part must be a double, the bar ends on 14 or before.
- A part that comes back after 16 bars with the same rhythm is charted alike by the search and fails `repeat`: change one or two strokes the second time, more often the fuller way.

**How well a rhythm that comes back brings its gesture back** [M]: in loved maps 62 % of the bars have a rhythm already heard, and of those about 28 % of the cubes and 45 % of the arrows are the same, straight or mirrored. Ours 29-54 %: enough, no need to copy every bar.

**Write with `tools/rows.py`**: all six levels of a bar on one line, `16: 0+ 2 4+ 8 / 0+ 4 8 / …`, so that one sees at once what each level takes away.

Read for this, in the second round: BeatSaver ratings and reviews by genre (34600, ae3c, a73f, 1188e, 2a035 praised; 2c401, 2a16d, 2c293, 3bef7, 4154c, 4eea9 criticised for constant intensity, artificial or «gallopy» doubles; 44102, ac0a, 49cac for game music), [Shoegazer on pattern stress and motifs](https://docs.google.com/document/d/1zdAM1O2seIhjRB48sjgqIlnwWdMrpVnCtgCoIQSUo3A), [Happy Elements on top levels](https://note.com/happyelements/n/n280fc567f976), [PID. on a chart with a late finale](https://note.com/_p_i_d_/n/ndde8dfa7773f), the Cytoid community on overlap (about a sixth of a note on a phone). Could not be read from here: Reddit, arxiv.org, pmc.ncbi.nlm.nih.gov, game8.jp, cytoid.wiki. Nobody seems to have written on two-thumb swipes, nor on charting drum and bass.

## 4. Readability
*The client, 2 January 2027, after ten songs on six levels:* «ci sono un po' troppe note, tutte di fila, una dietro l'altra, mezze nascoste… sono molto difficili da leggere… un po' pesanti». Measured [M], phone upright, share of the time in which a cube on the last three fifths of its way is more than a quarter covered by the cubes before it: Hard 8-10 %, Expert 9 %, Expert+ 8 %, Insane 8 %, about twice what it was before the six levels (more notes, and Expert+ also slower: 8 cubes in sight at once; loved maps of Beat Saber have about 4).
The check of §4.1 did not see it: it asks that the *arrow* be clear for long enough, not that the *queue* be clear.
Done in 1.18.0, for every chart at once: the corridor ends higher (`RISE` 0.13 → 0.25 in `js/render/layout.js`), far cubes are enlarged less (`BOOST` 0.5 → 0.2). Now Hard 4.6 %, Expert 1.1 %, Expert+ 0.6 %, Insane 5 % (what is left: two cuts of a thumb in the same place). The client, after trying it: «così la visuale si vede molto meglio, però è un po' troppo… diventano un po' troppo piccoli i cubi… arrivano un po' troppo bassi»: 1.18.1 stands halfway (`RISE` 0.19, `BOOST` 0.35). Changes to the view are to be proposed and tried with the client first. Loved maps also have fewer cuts: 1.7 · 2.5 · 3.4 · 3.8 a second from Normal to Expert+, ours 2.3 · 3.6 · 4.8 · 6.3.

### 4.1 No arrow hidden behind the note before it
Far notes converge near the top row in the middle of the screen, so a nearer cube on the inner lane hides what follows. **Forbidden gaps between two consecutive notes A → B on the same half** [M]. The values cover both cameras, the old one (`CAM_DIST` 5.6, `BOOST` 1.15) and the one of §9 (9.5, 0.5), so the charts stay valid with either. Since 1.2.4 landscape is seen a little from above (vanishing point just above the grid, client: «alza la visuale»): it hides less than the table says, so the table is on the safe side. Breaking the table alone is W; the full sum below, with the camera now in `layout.js`, is the ERROR in landscape and W in portrait and on a small screen (667 × 375, iPhone SE).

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
def proj(lane, row, tu, lead):                # layout of 844x390 with CAM_DIST 9.5, BOOST 0.5, raised view of 1.2.4 (the validator reads them from js/render/layout.js)
    d = 9.5 + max(0.0, tu) * 48.0 / lead; u = min(1.0, max(0.0, (max(0.0, tu) / lead - 0.035) / 0.565))
    X = (-1.395, -0.465, 0.465, 1.395)[lane]; Y = (0.75, 1.375, 2.0)[row]
    return 422 + 1291.5*X/d, 71.0 - 1291.5*(Y - 2.425)/d, 34.0 * 9.5/d * (1 + 0.5*u*u*(3 - 2*u))   # x, y, half size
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
The gaps below were set with the times of version 1.8.0 (windowEarly 0.24 / 0.22 / 0.20 / 0.165 s). Since 29 December 2026 the beat falls 1.54 m before the glass (`WORLD.HIT_Z`) and a cut can come 0.205 / 0.195 / 0.175 / 0.148 / 0.12 s before it: a little less, so the old gaps are still safe. In the first 15 % of that time a wrong swipe does nothing.
The hit code accepts any arrow within 67.5° as soon as its window opens. If B sits in A's slot, or one step along A's arrow, and B is a dot or points within 67.5° of A, then A's follow-through cuts B early and B loses 15–30 points. So: gap ≥ **0.37 / 0.35 / 0.33 / 0.30 s** (easy … expert), or make it a chain. Applies across thumbs too. The exact reverse is safe at any legal gap [M].
A real swipe is longer than the arrow. An inward stroke that ends on an inner lane also reaches the other thumb's inner lane, one row up or down included, while that note's window is already open. So the search never puts there a note whose arrow (± 45°) agrees with the stroke before `windowEarly` + 0.10 s (**0.34 / 0.32 / 0.30 / 0.265 s**), and avoids the same with one lane more in between. The validator swipes from 75 px before to 95 px after the slot at 1300 px/s, against both hit circles of the game (slot and flying note), on 844 × 390, 390 × 844 and 667 × 375: a note cut > 0.10 s early that way is a W. [M: 78 → 13 notes in the 24 charts that longer and faster strokes could steal]

### 4.4 The speed of the blocks, song by song (research of 1 January 2027; in the game since 1.11.0)

*Since 1.16.0 (ladder of six):* in a slow song the "usual" number of notes is the aim at that tempo (`aim_sps`), not the one of the table: before, a song at 104 BPM had few notes, so its blocks came slow twice over, and Expert+ was as slow as Expert (1.6 s in sight). Now 1.45 s there, 1.1 on Insane.
Asked by the client: in Beat Saber songs of the same difficulty do not run at the same speed; what decides it, and should some of ours run slower. Trial to choose by hand: `docs/prototipi/velocita/` (also `consiglio.mjs`, `suoni.py`).

- **Two separate things.** The speed of the blocks (ours: `leadTime`, the seconds a block stays in sight) is not the number of notes. Slower blocks do not make room for more notes: that is set by the thumbs (§2). They put the same notes closer
  together, so more of them are seen at once and the song looks fuller. Every rhythm game has this trade: too slow = clutter and timing harder to read, too fast = an empty road and only reflexes (osu! wiki on approach rate; BSMG wiki; Bemuse guide; players of Spin Rhythm, osu!mania, Trombone Champ).
- **In Beat Saber the map's author chooses it, for each song and level** (note jump speed + spawn offset). The mappers' rule: as low as it can be before the map looks cluttered; up when the notes are dense or the song is very fast, down for roomy, slow songs; never to make a map harder. Expert+ starts at 16, 14-16 roomy, 18-20 dense, 20-22 very fast.
- **Measured [M]** on 1399 community maps (BeatSaver) and the 303 official songs of Standard in `officialMECH/bs-analysis`. Official: Easy and Normal always 10; Expert 12-17 (median 14), Expert+ 14-23 (17); in sight for 0.94 s (Expert) and 0.72 s (Expert+) at the median.
  The speed goes with the density (correlation 0.43-0.69) more than with the BPM (0.21-0.41). In the official songs the pack, that is who made the maps and when, tells more than the song: it alone explains 59 % of the differences in Expert (2018-19 packs all at 12, later ones 13-15, Metallica and Camellia 15-16).
- **Ours**: one time per level, so every song of a level runs the same. In Esperto+ a block is in sight 1.0 s (more than there), with 5-6.5 blocks in sight on average (there 3.7), but our road is long: 48 units in that second, about 96 blocks' lengths, against about 35-40 there. The same notes stand more than twice as far apart: this is the "so fast, so empty" the client feels.
- **In the game since 1.11.0, on all five levels** (the client: «è da tenere in conto anche per le altre difficoltà»): `lead_of` in `tools/validate_maps.py`, written by `tools/arrange.py`, checked by the validator. Time in sight = the middle of the level (2.2 · 1.95 · 1.7 · 1.4 · 1.15 s)
  × (middling notes per second of the level / those of the chart)^0.5 × (135 / BPM)^0.3, kept within 0.88-1.22. The shape comes from about 1400 community maps per level: there the time goes with density^-0.21..-0.31 and BPM^-0.10..-0.20; the exponents are doubled, because those are averages and single maps go about twice as far.
  Result: Easy 1.95-2.3 s, Medium 1.75-2.05, Hard 1.5-1.85, Expert 1.25-1.55, Expert+ 1.0-1.3. The middles are ours: on a phone everything is read on a small road and nobody turns the head, so we stay at about twice the time of the VR maps (1.00 · .88 · .77 · .65 · .56 s).
- **First proposal**, now overtaken: a `leadTime` per song, from its densest eight bars: as slow as they allow with about as many blocks in sight as the densest song of the level has now (8 in Esperto+, 6.8 in Esperto), at most a fifth slower. Esperto+: -20 % Tropic Voltage, Neon Horizon, Lost Cartridge, Stampede; -17 % Amber Coast;
  -13 % Midnight Cowbell, Ghost Drift; -9 % Mirrorball Fever, Marimba Moon, Rubber City; -5 % the others; Sugar Rocket and Chrome Riot as now. The client may want more: the trial goes to -40 %.
- **Arrows stay readable [M]**: with 15-60 % more time in sight `clear_views` finds nearly nothing new with the phone held sideways; upright, most charts are unchanged and some pass the limit by 0.02-0.06 s (Esperto+: Amber Coast, Heavy Traffic; Esperto: Sugar Rocket). To be looked at if the speed changes.
  `HIDDEN` in the validator scales with the `leadTime` of the chart.
- The simulated players do not feel the speed (same results from -26 % to +18 %): only a hand can choose it.
- **Sounds without a block [M, rough: strong onsets on the 16ths]**, Esperto+: the roomy songs already play 84-90 % of theirs (Tropic Voltage, Rubber City, Lost Cartridge, Amber Coast, Marimba Moon, Mirrorball Fever). The rich, fast ones play 27-55 % (Sugar Rocket 27, Night Circuit 37, Iron Sunrise 37, Chrome Riot 40, Gravity Bloom 46, Heavy Traffic 50, Paper Comet 52, Pixel Rush 55): at 10-12
  sixteenths a second no thumb could play them all, at any speed of the blocks. What can be done: fewer doubles and more single notes, so the same number of blocks plays more different sounds. Room for it where there are only 4-4.4 strokes a second: Iron Sunrise, Ghost Drift, Stampede, Gravity Bloom, Neon Horizon.

## 5. The difficulties of one song (Esperto+: §3.11, six levels: §3.14)
- **Order of work**: (1) build `hard` with the present rhythm code and weights; (2) `expert` = all hits of hard + more real sounds (off 16ths, second layer, runs); (3) `normal` = a subset of hard on 8ths; (4) `easy` = a subset of normal. Rank by onset strength × metric weight × phrase role. ≥ 92 % of a level's hits exist in the next one up (W; old charts 79–96 %). Drop downbeats, impacts and the final hit are in all four.
- **Placement** is searched again per level. Accents keep their type where the level allows it (chain of 3 → 2 → single; stack → single; double stays a double).
- **Steps**: swings/s and the densest 4 s of a level = 60–90 % of the level above. [S]
- **One new skill per level.** *Easy*: swipe where the arrow points (U/D, some L/R, 2-link chains, simple doubles). *Normal*: diagonals, mirrored doubles, steady 8ths. *Hard*: syncopation (16th pairs), 3-link chains, stacks, turns at 135°. *Expert*: endurance and independent thumbs (runs, one-thumb pairs and triples, U+D doubles, chains inside flowing passages).
- **What changes on hard, and nothing else**: §4.1 pairs, §4.2 pauses, no crossed lanes (0–5 notes per song today), chains 2–3 links inside one half, one breather per 8 bars (the old charts run up to 30 s without one), some doubles going up or out, §8 variation.
- **Start** (all levels): first hit between 2.0 and 5.0 s; the first 4 hits are single, vertical, on outer lanes, alternating, at least one beat apart; the first 8 beats at most 60 % of the average density.
- **End**: a double that goes down (easy: always D+D) on the **last** strong hit: the song must not go on at full level without the player (W: two or more strong 8ths, ≥ 0.7, after it with drums and bass still on). Normal rhythm up to it, one empty beat before it, within 3.5 s of `musicEnd` (dubstep: the last strong hit is 3.2 s before it), no note inside the final 0.9 s fade. The densest window ends ≥ 6 s before the last hit.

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

`node tests/playable.mjs` does 2 and 3 for all the charts (exit status 1 if one fails). `node tests/run.mjs` tests the game logic and checks that the catalogue and the maps can be loaded.

| hit rate | novice | average | good | expert preset | seen on test charts [M] |
|---|---|---|---|---|---|
| easy | ≥ 97 % | ≥ 99 % | ≥ 99.5 % | ≥ 99.8 % | novice 98–99, average 99.8–100 |
| normal | ≥ 95 % | ≥ 99 % | ≥ 99.5 % | ≥ 99.8 % | novice 97–98, average 99.9 |
| hard | ≥ 82 % W | ≥ 99 % | ≥ 99.5 % | ≥ 99.8 % | novice 84–95, average 99.4–99.9 |
| expert | not required (fails, about 70 %) | **≥ 92 %** and survives; W above 98.5 %: too soft | **≥ 99.5 %** | ≥ 99.8 % | average 94–98, good 99.8–99.9 |

"Too soft" is accepted where the song has no more sounds to play (moombahton: every 8th of the drops is already a hit). There expert gets more one-thumb pairs and two-slot moves instead; hits without a sound are never the answer.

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
| happyhardcore | bars 35–50, 48.0 s | bars 51–66, 69.7 s | then the last drop, bar 67 |
| jerseyclub | bars 24–43, 40.6 s | bars 44–63, 74.4 s | bars 64–66 begin like it once more |
| chiptune, afrohouse, cybermetal, drumandbass | not edited | | |
| moombahton | not edited | | bars 42–46 sound like 16–20 |

- **Find repeats from the analysis**, not from this table: runs of ≥ 4 bars whose 16-step onset vectors have cosine ≥ 0.97 with the bars L ≥ 4 earlier. It must work for songs added later.
- **Second pass** = same rhythm mask (≥ 75 % of the hits shared: the music is the same), **mirrored figure** (L↔R thumbs and lanes), plus one change every 2 bars: vertical motif → diagonal, single accent → chain or stack, chain → double, or L-R alternation → question and answer. **Third pass** = a motif not used before, or the first one with the densest endings. Later passes are never easier.
- Check: swings with the same thumb, direction and slot at the same step in both passes ≤ 35 % (W), > 50 % ERROR. All levels. The ERROR is only for copied audio (≥ 4 bars in a row at cosine ≥ 0.99: exactly the edits above); passages that merely sound alike (moombahton 42–46) get the W, and only if ≥ 16 bars apart, because closer ones are the loop of one passage (next line).
- Inside a pass the loop repeats every 2 bars: there §3.6 applies (A A′ A B), copying is welcome.

## 9. Renderer and UI recommendations
Colour distances are ΔE2000 (bigger = easier to tell apart).

**Done** (values as they are in `js/config.js`, `js/render/`):
1. **The colours still say left or right** (since 1.8.0): left `#ff8a00` with a `#ffe42e` rim when it can be cut, right `#00b0dc` with `#3dffcf`. ΔE2000 between the hands: full 52, lit rims 36, waiting 36; for red-green colour-blind eyes at least 49, 21 and 31.
2. **The cube is not bleached at the hit**: it lights up by taking more colour, never towards white; the arrow is always white with a dark edge.
3. **The queue is spread**: `CAM_DIST` 5.6 → 9.5, `BOOST` 1.15 → 0.5 in `layout.js` (since 1.18 `BOOST` 0.35 and a higher end of the corridor, §4). Hiding pairs drop from 9 to 4 on expert and from 7 to 4 on hard [M]; the hit plane did not move.
4. **No marks around the cubes.** A light arc on the outer side (a left/right cue without colour) was tried and removed: the client confused it with the arrow. The arrow must be the only sign on a note; hue and side of the screen tell the hand.
5. **No line between the two notes of a double.** There was a thin one behind the cubes; the client had it removed.
6. **The order can be seen**: waiting notes are dark; they light up when a cut starts to count (`cutCue`); dark outline on each cube.
7. **The reading zone is kept clean**: cut halves live 0.28 s; the lanes are black and no colour of a setting comes near the two of the hands.
8. **Chains**: 2–3 links, here and in `notes.js`.

**Open**, suggestions for the owners:
9. **Audio delay test** in the settings: 16 clicks, median of the taps; offer "Correggi ritardo" after a song if |median error| > 35 ms. Bluetooth delay makes a fair chart feel broken.
10. **Hit code, optional** (`session.js`): when a note was cut more than 0.10 s early, forgive that thumb's next stroke through the same slot (today it finds nothing and can bad-cut the note behind).
11. **Later**: fail screen with a progress bar, the fail point and "Riprova da qui" (no record saved); colour presets with a small L/R preview; "Effetti ridotti" (no flashes).

## 10. Sources
Read directly: BSMG wiki [basic](https://bsmg.wiki/mapping/basic-mapping), [intermediate](https://bsmg.wiki/mapping/intermediate-mapping), [downmapping](https://bsmg.wiki/mapping/downmapping), [play-testing](https://bsmg.wiki/mapping/how-to-testplay), [glossary](https://bsmg.wiki/mapping/glossary) (parity, vision blocks, handclaps, emphasis, spread) · [Beat Saber Map Check](https://github.com/KivalEvan/BeatSaber-MapCheck) (automatic checks) · osu! ranking criteria [osu!](https://osu.ppy.sh/wiki/Ranking_criteria/osu!), [taiko](https://osu.ppy.sh/wiki/Ranking_criteria/osu!taiko) (rest moments), [mania](https://osu.ppy.sh/wiki/Ranking_criteria/osu!mania) · osu! [flow](https://osu.ppy.sh/wiki/Beatmapping/Mapping_techniques/Flow), [time-distance](https://osu.ppy.sh/wiki/Beatmapping/Mapping_techniques/Time-distance_equality). Seen only as search extracts: [finger slowing after 7–9 s](https://pmc.ncbi.nlm.nih.gov/articles/PMC6746551), [ScoreSaber limits](https://wiki.scoresaber.com/ranking/criteria/technical-limitations-criteria.html), [Cytoid charting guide](https://cytoid.wiki/en/guide/charting/charting-and-you), [Xbox accessibility 103](https://learn.microsoft.com/en-gb/gaming/accessibility/xbox-accessibility-guidelines/103). Not verified: real thumbs and grips, real reaction times. The 24 charts of the six songs exist now and were checked with the validator, the simulated players and the bot, not yet by people.

Speed of the blocks (§4.4), read on 1 January 2027: BSMG wiki, [intermediate mapping](https://bsmg.wiki/mapping/intermediate-mapping) and [basic mapping](https://bsmg.wiki/mapping/basic-mapping); [official songs, figures](https://github.com/officialMECH/bs-analysis); [beatsaber.com, editor terms](https://beatsaber.com/documentation/terminology/index.html); [osu! wiki, approach rate](https://osu.ppy.sh/wiki/en/Beatmap/Approach_rate);
osu!mania players [1](https://osu.ppy.sh/community/forums/posts/7294917) [2](https://osu.ppy.sh/community/forums/posts/7515655); [Bemuse guide](https://bemuse.ninja/project/docs/user-guide); Steam: Beat Saber [1](https://steamcommunity.com/app/620980/discussions/0/1753525962483702557) [2](https://steamcommunity.com/app/620980/discussions/0/3105768154701422417) [3](https://steamcommunity.com/app/620980/discussions/0/3279193518785106029),
[Spin Rhythm](https://steamcommunity.com/app/1058830/discussions/0/3826413307963361499), [Trombone Champ](https://steamcommunity.com/app/1059990/discussions/0/3371530631540942431); [a player on reaction time](https://note.com/wacky0514/n/ncf3c41edbf81?hl=en). Reddit cannot be opened from here.
