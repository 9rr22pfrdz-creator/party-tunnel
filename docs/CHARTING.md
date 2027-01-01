# PARTY TUNNEL: how to chart a song, step by step (version 2, 1 January 2027)

**Start here.** One person or agent can take one song, follow this page from top to bottom, and hand over five charts that fit with everybody else's. It says *what to play and in which order to work*. The limits of hands, eyes and time (gaps, turns, hidden arrows, doubles) are in `MAPPING.md` §2, §3.9, §3.10, §3.11 and the validator enforces them. Where the two disagree on **which sounds to play, pace, speed or ending, this page wins**.

Why it exists. The client and their friends, on the charts of 2026: «va a tempo o tagli note a caso?», «la melodia viene completamente ignorata», «c'è ancora un colpo nella canzone che il giocatore non taglia». Measured against 50 well-loved maps of Beat Saber with the same tools [M]:

| | real maps, Easy · Normal · Hard · Expert · Expert+ | ours before |
|---|---|---|
| a cut waits as long as the one before it | 61 · 62 · 62 · 61 · 64 % | 28 · 28 · 35 · 50 · 59 % |
| cuts that belong to a steady run (4 or more equal gaps) | 48 · 56 · 50 · 52 · 57 % | 9 · 14 · 20 · 35 · 51 % |
| cuts on the beat | 86 · 78 · 61 · 49 · 46 % | 72 · 63 · 53 · 49 · 45 % |
| bars with the rhythm of the bar 1, 2 or 4 before | 64 · 55 · 43 · 37 · 36 % | 44 · 38 · 38 · 32 · 33 % |
| cuts per second | 1.2 · 1.7 · 2.5 · 3.4 · 3.8 | 1.4 · 2.1 · 3.0 · 3.9 · 4.7 |
| cuts that stand on a stroke of the tune (30 of those maps, tracks separated by a program: rough) | 49 · 45 · 45 · 45 · 45 % | 34 · 36 · 37 · 39 · 41 % |
| cuts that stand on the drums and on nothing of the tune (same) | 29 · 27 · 25 · 23 · 24 % | 37 · 35 · 35 · 33 · 31 % |

So the timing was right and two things were wrong: **our low levels hopped from sound to sound with uneven waits**, and **they stood on the tune a third of the time instead of half**. The ear found neither a pulse nor a tune in the cuts. Also true, so that nobody overdoes it: maps of electronic songs lean on the drums too (about 60 % of the cuts of Easy fall on a drum, often together with the tune), and nobody plays the whole tune on the low levels: of its strongest notes they cut about 23 · 30 · 39 · 50 · 56 %.

## 1. The idea
1. **The player plays what you would hum.** Hum the phrase: those strokes get the cuts first. [K, O, U]
2. **One line at a time.** A phrase has one leader. Change leader only where the music changes, never inside a phrase. [B, R]
3. **A pulse the body can hold.** The waits between cuts are equal until the tune has a reason to break them. The break is the event.
4. **A lower level is the same line with fewer notes**, never another line and never a random half of it. [S, R]
5. **The last stroke of the song is cut, by both thumbs, on all levels.** Nothing strikes after it. [client]
6. **Slow as it can be while it stays clear.** Hard comes from the rhythm, never from blocks that arrive too fast to be read. [B, G]

## 2. The steps
### Step 1. Song sheet (before any note)
Write it as comments (`#`) at the top of `tools/scores/<song>.hard.txt`. Look at the song with

    python3 tools/tune.py <song> --bars 8-15        the tune and its notes        (after tools/stems.py and tools/tune.py <song> DIR)
    python3 tools/ear.py <song>.hard --bars         tune, kick, snare and the cuts there are now, phrase by phrase
    python3 tools/arrange.py <song>.hard --dry --show        every instrument under the chart

and fill in one line per section: `bars | leader | its steps | what the drums do | intensity 1-5 | the moment to remember`. Then three more lines: **the hook** (the 1 or 2 bars people would recognise the song by, step by step), **the key moments** (first beat, each drop, each stop, each new instrument), **the last stroke** (bar:step, from the sound, not from the grid).
The tables are estimates: a tune the separation lost shows as an empty row (`MAPPING.md` §3.8, faults 9, 10, 13). Check whatever looks strange in the sound itself.

### Step 2. Who leads, phrase by phrase
Take the first that is really there and can be heard in the full song, not only in its own track:

1. voice or vocal chop with a rhythm; 2. **the main tune** (lead, riff, bells, plucks); 3. a stab or chord figure that stands out; 4. kick and snare; 5. bass.
   Never lead with hi-hats, a buried arpeggio, or a voice that only speaks. [P]

- If the drop's star *is* the kick or the bass (phonk, dubstep, hardstyle kicks between two tunes), it leads there. Say so in the sheet. [K]
- When a new instrument enters and the ear goes to it, the cuts go to it too, from that bar. [P]
- **The leader is silent for a beat or more**: the clearest drum fills the hole, on the beat. At most two lines in a phrase. [F]
- Hard and above may give the second line to the other thumb for a whole section (the client likes one thumb on the drums and one on the melody). On Easy and Medium the two thumbs share **one** line.
- An equal phrase is treated the same way every time. If you skip a note of the tune, skip it in every equal bar. [P]

### Step 3. The rhythm of each level
Write **hard first**, then expert and expertplus by adding, normal and easy by taking away (92 % of the cuts of a level exist one level up: keep the steps, change arrows and lanes freely).

| | Easy | Medium | Hard | Expert | Expert+ |
|---|---|---|---|---|---|
| for whom | anybody, first minute | after 10-15 minutes | after a couple of hours | fluent players | the whole song under the thumbs |
| ground pulse | one cut every 2 beats; every beat in the hook | every beat when the song is ≤ 125 BPM; faster songs 2 beats + runs of beats | beats and runs of 8ths | 8ths, 16ths of the hook | runs of 8ths and 16ths |
| plays | the notes of the tune **on the beat**, first of all 1 and 3; the kick or snare there when the tune rests | + the tune's 8ths in the hook | the whole rhythm of the hook; drums in the holes | the tune nearly whole + the strongest drums | tune whole + drums, ghost notes of the riff |
| off the beat | only the hook's own accent, alone, never two in a row; the place before and after it free | the hook's | free, in figures that return | free | free |
| cuts per second, aim | 1.1-1.4 | 1.6-2.1 | 2.3-3.0 | 3.2-4.1 | 4.3-5.4 |
| rest | 3 free beats every 8 bars or so | 1-2 free beats every 4 bars | 1 free beat every 8 bars | same | half a beat is enough |

- **Pace.** In a phrase choose one wait (2 beats, 1 beat, an 8th) and keep it for at least 4 cuts. Change it at the half or end of the phrase, or for the hook. `x...x...x...x...` is never boring on Easy if arrows and lanes follow the tune; `x...x.....x.x...` always sounds random.
- **But not a metronome.** The same row of beats under every song is the other way to fail: the hook must be recognisable from the cuts alone, even on Easy. Where the hook is off the beat, put the cut on the hook and not on the nearest beat. [Y]
- **When you thin a phrase out**, keep: its first note, the note on the strongest beat, the highest or longest note, the accent that makes the hook. Take out first: passing notes between two beats, repeats of the same pitch, fills. Simplify reach and arrows before breaking the rhythm. [S, H]
- **Many notes close together are welcome** (the client enjoys a row of blocks seen from afar and cut one after the other): prefer a steady run of 6-12 cuts to three pairs with holes. Steady runs are also easier than they look.
- Intensity follows the sheet: intro light, verse medium, before the drop lighter and then growing with a taste of the drop's figure, drop full, last drop the fullest. No level has one bar much harder than the rest. [K, P]

### Step 4. Arrows, lanes, doubles
`MAPPING.md` §3.6, §3.9 and §3.10 as they are. In short: each thumb alternates; the tune's pitch goes up, the block goes up; the drums stay low and straight; a repeated phrase keeps its rhythm and comes back mirrored or a little richer; doubles only on the strongest strokes, the same stroke always the same way. Every section has one figure of its own.

### Step 5. The end
1. Find the last stroke in the sound (spectrum with the 16ths drawn over it, not the tables). It may be off the 8ths: allowed for that cut on all levels.
2. Cut **every stroke of the closing figure** at the density of the level, and the last one with a double, both down, a figure not used in the bars just before. Leave the place before it free where you can.
3. `python3 tools/ear.py <song>` prints `last:` if anything still strikes after the last cut. If it is music (a bass that goes on, echoes), take it out of the sound with `tailCuts` in `tools/song_edits.json`; if the last stroke sits in the final fade, shorten it with `fade`. Keep 1-3 s of tail. If it is only the breath of the last chord, write `# ear: last - why` in the expertplus score.

### Step 6. Speed
Nothing to choose: `arrange.py` writes `leadTime` from the density and the BPM (`lead_of`, `MAPPING.md` §4.4). Roomy slow songs come slower, dense quick ones faster, on every level. If a chart looks too fast or too empty, it is usually the rhythm that is wrong.

### Step 7. Does it sound like the song?
    python3 tools/ear.py <song>                 the five charts against the aims
    python3 tools/ear.py <song>.easy --bars     where it goes wrong

| word | what | Easy · Medium · Hard · Expert · Expert+ |
|---|---|---|
| `pace` | cuts that wait as long as the one before | ≥ 50 · 50 · 45 · 45 · 45 % |
| `beat` | cuts on the beat | ≥ 75 · 60 · 45 · 35 · 30 % |
| `tune` | cuts on a strong note of the tune, in the bars that have one | ≥ 60 · 60 · 55 · 50 · 50 % |
| `hook` | strongest notes of the tune that are cut | ≥ 25 · 40 · 55 · 65 · 75 % |
| `lost` | cuts on neither the tune nor a clear drum | ≤ 5 · 8 · 10 · 12 · 20 % |

They are aims for a whole song, not laws for a bar. A miss with a musical reason is fine: write `# ear: <word> - <reason>` in that score (for example `# ear: tune - the drop belongs to the kick, bars 24-39`). A miss without a reason is a fault. Never move a cut off a sound to please a number.

### Step 8. The checks
    python3 tools/arrange.py <song> --set                                0 errors; read every warning
    python3 tools/ear.py <song> --check
    node tests/playable.mjs maps/<song>.*.json && node tests/bot-check.mjs maps/<song>.*.json

Put `# charting: 2` in the score once it follows this page.

### Step 9. Somebody else reads it
Whoever did not write the chart answers, with bar numbers, from the score and the tables:

1. Hum the hook and read the cuts of each level: is it the hook? From Easy up?
2. In each phrase, what is being played? If you cannot say in two words, the phrase is wrong.
3. Is a loud, clear stroke left out while a faint one is cut?
4. Does the leader change inside a phrase, or one equal phrase get another treatment?
5. Is there a bar on Easy or Medium where the waits look random?
6. Does every new section feel new, is the drop heavier than what comes before, is the last stroke of the song cut?
7. The faults of `MAPPING.md` §3.8.

Faults go back to the author; the chart is done when a reading finds none that matters.

## 3. Where the sources disagree
- *Tune or drums on the low levels?* The wiki's page on lower levels wants simplicity and a clear beat first; the Japanese charters, osu! and the players want the tune. Both are kept by taking **the notes of the tune that fall on the beat**, and drums only in the holes.
- *Only on the beat on Easy?* Yes, except the hook's own accent.
- *Exact repeats?* Same rhythm; mirrored or a little richer the second time.
- *The last note on the last stroke*: no guide says it in so many words. It is the client's rule, and players do complain of it on BeatSaver («you can't hit the last note»).

## 4. Sources
[B] [BSMG wiki, intermediate mapping](https://bsmg.wiki/mapping/intermediate-mapping.html) and [lower difficulties](https://bsmg.wiki/mapping/downmapping.html) · [R] [BeatLeader ranking criteria](https://beatleader.wiki/en/ranking/rules/criteria) · [G] GalaxyMaster, [what makes a good map](https://docs.google.com/document/d/1E-BG62Y1BEsb0Vs6Lv7wErIY-zefeLkrfsTOwSc_EMY) · [S] [Skyler Wallace, guide to lower levels](https://github.com/SkylerWallace/bs-downmapper/blob/main/docs/mapping-guide.md) · [K] [Kisaragi Yukari, professional charter (CHUNITHM)](https://note.com/kisaragi_ykr/n/ne850ba974614) · [U] [Komugi, game with two lanes per hand](https://note.com/komugilake/n/n8c8d48188107) · [F] [Fushoku, Project Sekai charts](https://note.com/maengzombie/n/ne6e71861789a) · [Y] [Yutaro, charts for beginners](https://note.com/yutaro_sin42/n/n6abde54f5853) · [O] [Riverism on low levels of osu!](https://osu.ppy.sh/community/forums/topics/880746) and [osu! ranking criteria](https://osu.ppy.sh/wiki/en/Ranking_criteria/osu%21) · [H] Rock Band Network reductions, kept by the custom charters · [P] 2,920 reviews of maps read on [BeatSaver](https://beatsaver.com) and reviews of rhythm games on Steam.
Not read, because unreachable from here: video guides, Reddit, `officialmech.github.io`, the papers on automatic charting, the store reviews of Beatstar and Magic Tiles.
[M] = measured here: note files of 50 maps of BeatSaver counted, nothing copied; the same tools on our 95 charts.
