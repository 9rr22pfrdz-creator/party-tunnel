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
2. **One line at a time.** A phrase has one leader. Change leader only where the music changes, never inside a phrase (only a fill that plainly covers the tune may take the end of it). [B, R, V1]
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

and fill in one line per section: `bars | leader | its steps | what the drums do | repeats bars ... and what is different | intensity 1-5 | the moment to remember`. Give the 5 first, to the strongest section, then go down from there: the last chorus or drop is above the first. [V2] Then three more lines: **the hook** (the 1 or 2 bars people would recognise the song by, step by step), **the key moments** (first beat, each drop, each stop, each new instrument), **the last stroke** (bar:step, from the sound, not from the grid).
The tables are estimates: a tune the separation lost shows as an empty row (`MAPPING.md` §3.8, faults 9, 10, 13). Check whatever looks strange in the sound itself; voices above all, slowed down or on the spectrum: they start late and swell.

### Step 2. Who leads, phrase by phrase
Take the first that is really there and can be heard in the full song, not only in its own track:

1. voice or vocal chop with a rhythm; 2. **the main tune** (lead, riff, bells, plucks); 3. a stab or chord figure that stands out; 4. kick and snare; 5. bass.
   Never lead with hi-hats, a buried arpeggio, or a voice that only speaks. [P]

- If the drop's star *is* the kick or the bass (phonk, dubstep, hardstyle kicks between two tunes), it leads there. Say so in the sheet. [K]
- When a new instrument enters and the ear goes to it, the cuts go to it too, from that bar. [P]
- **The leader is silent, or holds one note, for a beat or more**: the clearest drum fills the hole, on the beat. At most two lines in a phrase. [F, V1] Leave the hole empty when the drum would come just before the strong note of the phrase and steal its weight, or would glue two phrases together. [V2]
- Hard and above may give the second line to the other thumb for a whole section (the client likes one thumb on the drums and one on the melody). On Easy and Medium the two thumbs share **one** line.
- An equal phrase is treated the same way every time. If you skip a note of the tune, skip it in every equal bar. [P] When the tune comes back over other drums, or with a new voice on top, keep its steps and change only the cuts where the music changed: the player must feel the difference that the ear hears. [V1, V2]
- Between two notes of the tune that count the same, cut the one with the sharper attack: the cut feels more in time.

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
- **Easy: 2 or 3 cuts in sight, never more than 4.** People who have never played drown in more [V3: «players get overwhelmed when there's more than two notes on screen at a time»]; at 2.2 s in sight that is 1.1-1.4 cuts a second. Single cuts far apart are no easier, they have no flow [V4]: in most phrases put one short run on consecutive beats (3-5 cuts), then a rest. In a fast song a hook of five beats, and the cut that leads into it, show up to six blocks: allowed for the hook only, with a rest after it. The long rows are for Hard and above.
- **Announce a change of wait**: on the cut where the pace changes, change lane or figure too; the player goes on with the old pace until something tells otherwise. After an off-beat figure, up to Hard, one plain bar. [V2, V3]
- Intensity follows the sheet: intro light, verse medium, before the drop lighter and then growing with a taste of the drop's figure, drop full, last drop the fullest. No level has one bar much harder than the rest, least of all in the first half of the song. [K, P, V2]

### Step 4. Arrows, lanes, doubles
`MAPPING.md` §3.6, §3.9 and §3.10 as they are. In short: each thumb alternates; the tune's pitch goes up, the block goes up; the drums stay low and straight; a repeated phrase keeps its rhythm and comes back mirrored or a little richer; doubles only on the strongest strokes, the same stroke always the same way. Every section has one figure of its own: it starts on the leader's first stroke, never one cut before, and two different leaders next to each other do not get the same figure. [V1]
Where drums fill in under a tune, lanes and heights go on following the tune; low and straight is for drums that lead alone. On Easy and Medium the two blocks of a double stand on the same row, or they do not look like one stroke. On Hard and above a special sound that returns (a boom, a scream) keeps the same thumb for its section. [V2]

### Step 5. The end
1. Find the last stroke in the sound (spectrum with the 16ths drawn over it, not the tables). It may be off the 8ths: allowed for that cut on all levels.
2. Cut **every stroke of the closing figure** at the density of the level, and the last one with a double, both down, a figure not used in the bars just before. Leave the place before it free where you can.
3. `python3 tools/ear.py <song>` prints `last:` if anything still strikes after the last cut. If it is music (a bass that goes on, echoes), take it out of the sound with `tailCuts` in `tools/song_edits.json`; if the last stroke sits in the final fade, shorten it with `fade`. Keep 1-3 s of tail. If it is only the breath of the last chord, write `# ear: last - why` in the expertplus score.

### Step 6. Speed
Nothing to choose: `arrange.py` writes `leadTime` from the density and the BPM (`lead_of`, `MAPPING.md` §4.4). Roomy slow songs come slower, dense quick ones faster, on every level. If a chart looks too fast or too empty, it is usually the rhythm that is wrong. The opposite fault exists: blocks seen for too long tempt the player to cut early and blur the beat [V5]. If testers cut early through a whole level, shorten the middle of that level in `js/config.js` before touching its charts.

### Step 7. Does it sound like the song?
    python3 tools/ear.py <song>                 the five charts against the aims
    python3 tools/ear.py <song>.easy --bars     where it goes wrong

    python3 tools/ear.py <song>.easy --sound F.mp3            the song with a tick on every cut (--alone: the ticks only; --half: at half speed)

Numbers do not hear. Somebody listens to the start, the middle and the end, Easy first: do the ticks alone sound like this song?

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

### Step 10. Somebody new plays it
The author knows what is coming and cannot judge («mapper blindness» [V2]); friends are kind. Give Easy to somebody who has never played, without explaining, and watch: note the bars where they stop, hesitate or cut early on the first try. Then ask about those bars, and ask them to hum what they were cutting. A tester judges only levels near their own.

## 3. Where the sources disagree
- *Tune or drums on the low levels?* The wiki's page on lower levels wants simplicity and a clear beat first; the Japanese charters, osu! and the players want the tune. Both are kept by taking **the notes of the tune that fall on the beat**, and drums only in the holes.
- *Only on the beat on Easy?* Yes, except the hook's own accent.
- *Exact repeats?* Same rhythm; mirrored or a little richer the second time.
- *Start from the drums?* Two video guides for new mappers do, because drums are easier to place; it is the habit our players complain about. The client's rule stands.
- *Cuts that are in no sound, to add a rhythm of one's own?* One osu! teacher likes them. Not here.
- *Two cuts the same way on the low levels?* One mapper allows them for beginners. The client does not want them.
- *The last note on the last stroke*: no guide says it in so many words, and none of the 23 videos. It is the client's rule, and players do complain of it on BeatSaver («you can't hit the last note»).

## 4. Sources
[B] [BSMG wiki, intermediate mapping](https://bsmg.wiki/mapping/intermediate-mapping.html) and [lower difficulties](https://bsmg.wiki/mapping/downmapping.html) · [R] [BeatLeader ranking criteria](https://beatleader.wiki/en/ranking/rules/criteria) · [G] GalaxyMaster, [what makes a good map](https://docs.google.com/document/d/1E-BG62Y1BEsb0Vs6Lv7wErIY-zefeLkrfsTOwSc_EMY) · [S] [Skyler Wallace, guide to lower levels](https://github.com/SkylerWallace/bs-downmapper/blob/main/docs/mapping-guide.md) · [K] [Kisaragi Yukari, professional charter (CHUNITHM)](https://note.com/kisaragi_ykr/n/ne850ba974614) · [U] [Komugi, game with two lanes per hand](https://note.com/komugilake/n/n8c8d48188107) · [F] [Fushoku, Project Sekai charts](https://note.com/maengzombie/n/ne6e71861789a) · [Y] [Yutaro, charts for beginners](https://note.com/yutaro_sin42/n/n6abde54f5853) · [O] [Riverism on low levels of osu!](https://osu.ppy.sh/community/forums/topics/880746) and [osu! ranking criteria](https://osu.ppy.sh/wiki/en/Ranking_criteria/osu%21) · [H] Rock Band Network reductions, kept by the custom charters · [P] 2,920 reviews of maps read on [BeatSaver](https://beatsaver.com) and reviews of rhythm games on Steam.
Videos, read as subtitles with the client's permission (23; these gave something): [V1] pishifat, [rhythm](https://www.youtube.com/watch?v=3BC_I2ufqC8) and [hitsounds and rhythm](https://www.youtube.com/watch?v=-DoZnsMzaMw), and [mapping advice](https://www.youtube.com/watch?v=B1BuW7Y5x2A) · [V2] [how ranked mappers choose rhythm](https://www.youtube.com/watch?v=5K2s_ZmBnaQ), Fruhead on [patterns](https://www.youtube.com/watch?v=HqP0bGWrkKc) and [testing](https://www.youtube.com/watch?v=qMsTXVv4nrY), Skyler Wallace, [critique](https://www.youtube.com/watch?v=2vOPCI99YmY) · [V3] MECH, [how I design maps](https://www.youtube.com/watch?v=0yb2KTXR7Vk) · [V4] [the secret to good rhythm games](https://www.youtube.com/watch?v=LTaGouotcF4) · [V5] Skyler Wallace, [second critique](https://www.youtube.com/watch?v=LzTN_ZrL_E4).
Not read, because unreachable from here: Reddit, `officialmech.github.io`, the papers on automatic charting, the store reviews of Beatstar and Magic Tiles.
[M] = measured here: note files of 50 maps of BeatSaver counted, nothing copied; the same tools on our 95 charts.

## 5. What the first two songs taught
Iron Sunrise and Mirrorball Fever, remade on all levels on 1 January 2027: an author per song, then a reader who had not written it, then repairs.
- **One job per bar on Easy and Medium.** When the hook does not fall on the beat, do not mix the two in the same bar: one bar plays the beat, the next plays the riff whole, always in the same place (Mirrorball Fever: question = beat, answer = riff). Choosing again in every bar made the limp that newcomers heard as «a caso».
- **The hook comes back each time the song plays it**, with the same gesture, also in the second half of a tune: seven bars of plain pulse while the tune goes on is the old fault again.
- **Blows that stand alone in silence are all cut** (the bar before a drop). One left out is the one that the player hears.
- **The best chord of the song is cut on every level**, Easy too.
- **The densest bars belong to the last drop**, not to the verse. Count them.
- **Check the song sheet against the finished mix** before you build on it: in both songs the reader found a step of the sheet that was wrong, and with it the same bar on three levels.
- **The `tune` row of `ear.py` can be wrong.** In Iron Sunrise the synth swells back after each kick and the swells are read as strokes; in Mirrorball Fever soft pick-ups count more than clear chords. Then the sheet on top of the Hard score is the one to count against, and the `# ear:` line says so with the figures.
- `tests/bot-check.mjs` wants paths relative to the repository.

## 6. Ranking of the songs
Made with `ear.py` on 1 January 2027, the farthest from the aims first: the order in which to remake them. Figures are Easy · Medium · Hard · Expert · Expert+. *Pace*: cuts that wait as long as the one before; *on the tune*: cuts on a strong note of the tune where there is one. The two remade songs are at the bottom; their tune figures are low for the reason given in section 5.

| | song | aims met, Easy · Medium · Hard · Expert · Expert+ | pace | on the tune | strongest notes of the tune cut |
|---|---|---|---|---|---|
| 1 | Heavy Traffic (`bigbeat`) | 64 · 60 · 66 · 67 · 84 | 29 · 26 · 26 · 26 · 45 | 19 · 27 · 29 · 30 · 33 | 7 · 19 · 33 · 45 · 59 |
| 2 | Night Circuit (`drumandbass`) | 63 · 67 · 78 · 82 · 82 | 29 · 36 · 46 · 57 · 54 | 31 · 30 · 33 · 38 · 40 | 15 · 22 · 31 · 40 · 51 |
| 3 | Chrome Riot (`cybermetal`) | 66 · 70 · 84 · 90 · 97 | 21 · 21 · 34 · 50 · 72 | 51 · 52 · 53 · 51 · 50 | 23 · 33 · 43 · 55 · 67 |
| 4 | Lost Cartridge (`lostcartridge`) | 66 · 78 · 81 · 84 · 99 | 27 · 43 · 39 · 40 · 61 | 36 · 40 · 45 · 46 · 53 | 17 · 31 · 39 · 42 · 70 |
| 5 | Gravity Bloom (`dubstep`) | 77 · 75 · 85 · 88 · 95 | 46 · 49 · 53 · 63 · 68 | 46 · 48 · 58 · 62 · 65 | 19 · 25 · 42 · 55 · 78 |
| 6 | Tropic Voltage (`moombahton`) | 78 · 76 · 81 · 90 · 96 | 21 · 33 · 33 · 41 · 53 | 43 · 47 · 46 · 45 · 45 | 24 · 44 · 57 · 63 · 68 |
| 7 | Neon Horizon (`synthwave`) | 75 · 77 · 86 · 89 · 97 | 30 · 35 · 35 · 54 · 68 | 51 · 60 · 57 · 58 · 62 | 17 · 30 · 40 · 50 · 65 |
| 8 | Stampede (`electrohouse`) | 74 · 80 · 83 · 89 · 96 | 26 · 38 · 33 · 33 · 36 | 44 · 45 · 45 · 49 · 53 | 26 · 34 · 48 · 63 · 74 |
| 9 | Rubber City (`jerseyclub`) | 83 · 75 · 79 · 92 · 97 | 35 · 29 · 31 · 41 · 51 | 38 · 33 · 38 · 43 · 44 | 20 · 29 · 43 · 60 · 73 |
| 10 | Acid Euphoria (`psytrance`) | 78 · 87 · 84 · 87 · 96 | 45 · 47 · 33 · 35 · 55 | 44 · 49 · 48 · 51 · 51 | 20 · 33 · 43 · 54 · 63 |
| 11 | Marimba Moon (`afrohouse`) | 79 · 80 · 91 · 99 · 100 | 9 · 16 · 31 · 43 · 65 | 60 · 75 · 74 · 74 · 73 | 25 · 43 · 61 · 71 · 85 |
| 12 | Midnight Cowbell (`phonk1`) | 80 · 86 · 96 · 100 · 100 | 30 · 31 · 42 · 60 · 66 | 55 · 62 · 62 · 52 · 50 | 34 · 53 · 76 · 85 · 88 |
| 13 | Amber Coast (`ambercoast`) | 84 · 85 · 95 · 95 · 100 | 21 · 18 · 34 · 35 · 53 | 63 · 68 · 65 · 64 · 66 | 22 · 42 · 57 · 68 · 75 |
| 14 | Ghost Drift (`phonk2`) | 84 · 88 · 97 · 100 · 100 | 24 · 27 · 39 · 51 · 59 | 54 · 59 · 61 · 61 · 64 | 32 · 51 · 63 · 79 · 89 |
| 15 | Pixel Rush (`chiptune`) | 91 · 89 · 97 · 99 · 100 | 30 · 26 · 40 · 51 · 59 | 81 · 81 · 79 · 74 · 72 | 24 · 38 · 53 · 63 · 76 |
| 16 | Sugar Rocket (`happyhardcore`) | 93 · 89 · 95 · 100 · 100 | 37 · 27 · 36 · 53 · 60 | 70 · 73 · 73 · 74 · 68 | 22 · 36 · 52 · 67 · 78 |
| 17 | Paper Comet (`papercomet`) | 91 · 88 · 100 · 100 · 100 | 27 · 26 · 46 · 66 · 73 | 74 · 73 · 76 · 75 · 73 | 25 · 35 · 58 · 71 · 83 |
| done | Iron Sunrise (`hardstyle`) | 79 · 82 · 88 · 91 · 91 | 65 · 57 · 52 · 55 · 58 | 35 · 40 · 48 · 53 · 53 | 10 · 18 · 29 · 37 · 42 |
| done | Mirrorball Fever (`nudisco`) | 81 · 87 · 92 · 91 · 90 | 54 · 46 · 39 · 35 · 59 | 18 · 34 · 43 · 40 · 36 | 19 · 40 · 65 · 77 · 84 |
