# PARTY TUNNEL: how to chart a song, step by step (version 6, 2 January 2027)

> **Version 6: read `MAPPING.md` §3.15 and §3.16 first. They win over this page.** The client played the songs made with version 4 and did not love them: too many notes, all straight, in one place, in every song.
> What changes here: (a) the cuts per second of step 3, by genre, in the table there; (a2) peaks and real calm, wide gestures also where it is full (§3.16); (b) write **one line per bar**, `16 | 0+ 2 4 8+ 14`, and let `tools/hands.py` share it: no more "one thumb on the drums" as the way of a whole song; (c) put `# ladder: 3` on top of the table and a family of gestures per section (`@`);
> (d) Insane is the fullest level, not "every sound"; (e) step 7b below. The example to open beside your own is now `tools/tables/dubstep.txt`. For a fast song open `drumandbass.txt`, for one led by its tune `chiptune.txt`, for a slow one `synthwave.txt`, for a riff off the beat `cybermetal.txt`. Write with `tools/rows.py`, all levels on one line. Since 1.22.0 all nineteen songs are made this way (client, 2 January 2027: «abbiamo trovato, sembra, delle regole giuste»); figures by genre at the end of `MAPPING.md` §3.16.

**Start here.** One person or agent can take one song, follow this page from top to bottom, and hand over six charts that fit with everybody else's. It says *what to play and in which order to work*. The limits of hands, eyes and time (gaps, turns, hidden arrows, doubles) are in `MAPPING.md` §2, §3.9, §3.10, §3.11, §3.14 and the validator enforces them. Where the two disagree on **which sounds to play, pace, speed or ending, this page wins**.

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

**And the upper levels** (added in version 3). The client again, after playing the first two remade songs: with more notes the charts are more rhythmic, but many cuts feel «messe a caso», irregular, in an odd time. Looked at from another side, 110 well-loved maps against 138 disliked ones and against ours, always with **the rhythm of the two thumbs put together in one line** [M2] (Hard · Expert · Expert+, middle map of each group):

| | loved | disliked | ours before |
|---|---|---|---|
| bars with the rhythm of the bar 1, 2, 4 or 8 before | 58 · 50 · 50 % | 52 · 41 · 44 % | 40 · 34 · 34 % (Pixel Rush 23 · 19 · 12) |
| runs of 16ths that start on an 8th | 63 · 72 · 77 % | 62 · 65 · 88 % | 20 · 40 · 73 % |
| runs of 16ths that end on a beat | 47 · 50 · 55 % | 31 · 27 · 27 % | 76 · 71 · 62 % |
| 16ths that alternate the two hands | 100 % | 66 % | 100 % |
| cuts inside doubles | 15-21 % | 30-33 % | 10-30 % |
| calmest four bars against the average | 71 · 73 · 72 % | 67 · 66 · 64 % | 79 · 84 · 81 % |
| fullest four bars against the average | 123 · 127 · 129 % | 132 · 130 · 137 % | 118 · 118 · 116 % |
| cuts per second | 2.5 · 3.3 · 3.9 | | 3.0 · 3.9 · 4.7 (Pixel Rush 3.1 · 4.0 · 5.4) |

So on the upper levels our charts had **too many different bars, not too many notes**. Each thumb had a sensible part of its own, but the two parts laid over each other made a new rhythm in every bar, and the player feels the sum, not the parts. Our songs were also too even: no real calm, no real peak. Read bar by bar, five loved maps do the same thing: one figure of one or two bars, both hands together, kept for 4 to 12 bars while the hands exchange and the places move; when it changes, the music changed.

**The way of working since version 4** (the client, 1 January 2027: «fare prima quella più difficile che contiene tutte le note possibili e poi andare a fare quelle più semplici man mano»):

    python3 tools/table.py <song> --start            once: makes tools/tables/<song>.txt from the old charts, with the old song sheet on top
    python3 tools/table.py <song> --sound 8-15       what strikes in those bars, and what each level cuts there
    (write the table: [insane] first, then each level below by taking away: step 3)
    python3 tools/table.py <song>                    the sums: thumbs, doubles, cuts per second, each level inside the one above
    python3 tools/table.py <song> --missed           loud strokes that a level leaves out
    python3 tools/table.py <song> --try insane       movement, checks, listening figures and simulated players, in some ten seconds
    python3 tools/table.py <song> --view insane 8-15 the movement, bar by bar
    python3 tools/arrange.py <song> --set            at the end: writes the six charts

`tools/tables/chiptune.txt` (Pixel Rush, which the client approved) is the example to open beside your own.

## 1. The idea
1. **The player plays what you would hum.** Hum the phrase: those strokes get the cuts first. [K, O, U]
2. **One line at a time.** A phrase has one leader. Change leader only where the music changes, never inside a phrase (only a fill that plainly covers the tune may take the end of it). [B, R, V1]
3. **A pulse the body can hold.** The waits between cuts are equal until the tune has a reason to break them. The break is the event.
4. **A lower level is the same line with fewer notes**, never another line and never a random half of it. [S, R]
5. **The last stroke of the song is cut, by both thumbs, on all levels.** Nothing strikes after it. [client]
6. **The player hears the sum of the two thumbs.** One figure per phrase, and it stays: read the two parts as one line before you read each of them. [M2]
7. **Slow as it can be while it stays clear.** Hard comes from the rhythm, never from blocks that arrive too fast to be read. [B, G]

## 2. The steps
### Step 1. Song sheet (before any note)
**First the bar line.** Kick, chord change and the start of the tune must fall on step 0. If everything important sits on 4, 8 or 12 of the tables, the song starts with a pick-up: give its length in beats with `"pickup"` in `tools/song_edits.json` and run the analysis again. A chart built on a wrong bar line has every strong stroke in the middle of a bar, and every table lies. (Pixel Rush was one beat off for months.)

**Then the tune, by hand if need be.** When `tune.py` shows holes, or strokes that you cannot hum, write the tune yourself in `tools/tunes/<song>.txt` (one line per bar, `step:pitch`, `9 = 8` for a repeat) from the sound and from the picture of the full mix minus drums and bass, then `python3 tools/tune.py <song> --sheet`. From then on `ear.py` counts against your sheet. It is an hour that saves five wrong charts.

Write it as comments (`#`) at the top of `tools/tables/<song>.txt`. `--start` puts the old sheet there: its facts about the music were measured with care (steps, pitches, what is buried), use them; its list of parts for the thumbs is the old chart, do not. Look at the song with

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
**From the top down, in one table** (`tools/tables/<song>.txt`).

1. **Insane is the full sheet.** Bar by bar, with `--sound` in front of you, write every stroke that a listener can really hear: the whole tune, all kicks and snares, the riff with its small notes, the rolls. Not: hats that only keep time, the 16ths of the bass alone, echoes, the flutter of a held sound. Arrange it as a figure that returns (step 3b), one part for each thumb, doubles on the accents.
2. **Each level below takes away what matters least, always the same things in equal bars.** Never every second cut. The order in which strokes go: doubles that are not on the strongest accents · ghost notes, passing 16ths, fills · drums under a tune that is there · second voice · repeats of one pitch · weak notes of the tune · the kick between two notes of the tune. What stays to the end: the first note of the phrase, the note on the strong beat, the highest or longest note, the accent that makes the hook, the strongest stroke of the bar.
3. **Then read each level alone, as if the others did not exist.** Taking away leaves limps: a bar with waits of 3, 5, 2, 6. Where it limps, take a different note, not one more. Easy must be a pulse that carries the tune, not the leftovers of Insane.
4. 92 % or more of the cuts of a level exist one level up (the tool says where not); arrows and lanes are free on each level.

| | Easy | Medium | Hard | Expert | Expert+ | Insane |
|---|---|---|---|---|---|---|
| for whom | anybody, first minute | after 10-15 minutes | after a couple of hours | fluent players | very good ones, not at the first try | the best there are |
| ground pulse | one cut every 2 beats; every beat in the hook | every beat when the song is ≤ 125 BPM; faster songs 2 beats + runs of beats | beats and runs of 8ths | 8ths, 16ths of the hook | 8ths of both thumbs, runs of 16ths | both thumbs nearly all the time |
| plays | the notes of the tune **on the beat**, first of all 1 and 3; the kick or snare there when the tune rests | + the tune's 8ths in the hook | the whole rhythm of the hook; drums in the holes | the tune nearly whole + the strongest drums | tune whole + drums, doubles on the accents | everything |
| off the beat | only the hook's own accent, alone, never two in a row; the place before and after it free | the hook's | free, in figures that return | free | free | free |
| **cuts per second, aim** (song of 140 BPM) | 1.3-1.5 | 1.8-2.0 | 2.7-3.0 | 3.5-3.9 | 4.4-4.9 | 5.5-6.3 |
| …drum and bass, 170 BPM and above | 1.4-1.6 | 2.1-2.4 | 3.0-3.3 | 3.9-4.3 | 5.1-5.5 | 6.3-6.8 |
| …slow songs, below 120 BPM | the same | the same | 2.5-2.8 | 3.2-3.6 | 4.1-4.6 | 5.1-5.8 |
| rest (before a strong stroke, never in its place) | 3 free beats every 8 bars or so | 1-2 free beats every 4 bars | 1 free beat every 8 bars | same | half a beat is enough | same |

The client found the first charts written with this page «un pochino troppo semplici»: and then the fuller ones heavy and not beautiful. **What makes a level hard is its peaks and its wide gestures, not its average** (§3.16). Never above these ranges. All songs are to have Insane; if the music really has not the strokes for it, say so instead of inventing them.

- **Pace.** In a phrase choose one wait (2 beats, 1 beat, an 8th) and keep it for at least 4 cuts. Change it at the half or end of the phrase, or for the hook. `x...x...x...x...` is never boring on Easy if arrows and lanes follow the tune; `x...x.....x.x...` always sounds random.
- **But not a metronome.** The same row of beats under every song is the other way to fail: the hook must be recognisable from the cuts alone, even on Easy. Where the hook is off the beat, put the cut on the hook and not on the nearest beat. [Y]
- **When you thin a phrase out**, keep: its first note, the note on the strongest beat, the highest or longest note, the accent that makes the hook. Take out first: passing notes between two beats, repeats of the same pitch, fills. Simplify reach and arrows before breaking the rhythm. [S, H]
- **Many notes close together are welcome** (the client enjoys a row of blocks seen from afar and cut one after the other): prefer a steady run of 6-12 cuts to three pairs with holes. Steady runs are also easier than they look.
- **Easy: 2 or 3 cuts in sight, never more than 4.** People who have never played drown in more [V3: «players get overwhelmed when there's more than two notes on screen at a time»]; at 2.2 s in sight that is 1.1-1.4 cuts a second. Single cuts far apart are no easier, they have no flow [V4]: in most phrases put one short run on consecutive beats (3-5 cuts), then a rest. In a fast song a hook of five beats, and the cut that leads into it, show up to six blocks: allowed for the hook only, with a rest after it. Above 150 BPM a run of four beats shows five: fine, now and then. The long rows are for Hard and above.
- **Blows in silence on Easy**: there is no room for all of them. The downbeat comes first, then the last or longest of the group; the validator accepts that an off-beat blow is missing when the beat an 8th away is cut.
- **Medium above 150 BPM**: two cuts an 8th apart (0.19 s) belong to the riff that makes the song, one bar in two at most. Everywhere else three 16ths between the thumbs. An 8th before every downbeat (`14` then `0`) is how Medium becomes a blur for a newcomer.
- **Announce a change of wait**: on the cut where the pace changes, change lane or figure too; the player goes on with the old pace until something tells otherwise. After an off-beat figure, up to Hard, one plain bar. [V2, V3]
- Intensity follows the sheet: intro light, verse medium, before the drop lighter and then growing with a taste of the drop's figure, drop full, last drop the fullest. No level has one bar much harder than the rest, least of all in the first half of the song. [K, P, V2]

### Step 3b. Hard to Insane: the figure
The four upper levels are **one chart with four finishes**, not four charts.

1. **Choose the figure.** For each phrase write one or two bars as a single line of 16ths, both thumbs together (`0 2 4 6 8`, `0 4 8 11 14`). It holds the strokes of the leader; the drums fill only where the line stays simple. If you cannot tap it with one finger after two tries, it is too odd.
2. **Keep it.** 4 bars at least, 8 where the music stays the same. Inside, change one or two cuts of a bar when the tune changes, never the whole bar. Call and answer is fine: A B A B is two figures, each coming back every second bar.
   The best shape found so far is **question and answer over two bars**, the answer with its hole in another place than the question: `0 2 4 6 8` | `0 2 4 · 10 12 14` (Pixel Rush, A and the last drop). The level above fills the same holes the same way each time.
3. **Variety comes from the movement, not from the rhythm**: the thumbs exchange their parts, the lane, the height, the line of the cut change. The same rhythm must feel the same in the hand: same gesture, or its mirror.
4. **Hard** = the figure in 8ths, plus the accent of the tune that is off the 8ths.
   **Expert** = the same figure **+ 16ths always in the same spot** of it (the end of the bar, the pick-up of the tune), so that the player waits for them.
   **Expert+** = the same figure + the same 16ths + **doubles on its accents**, longer runs in the peaks. Not a third rhythm laid on top.
   **Insane** (six levels only) = the same figure with its holes filled in 8ths by the thumb that was waiting, doubles on every accent, the 16ths of the riff whole. Both hands go nearly all the time; what moves the rhythm is where the doubles and the pairs fall. Example, question of Pixel Rush A: Hard `0 2 4 6 8 11`, Expert `0 2 4 6 8 10 11 14`, Expert+ `0D 2 4 5 6 8 10 11 12 14`, Insane the same with doubles on 8 and 14 too. Doubles must leave from a place where both thumbs can go on: decide them before the arrows.
5. **Runs of 16ths start on an 8th, end on a beat or an 8th, and alternate the thumbs.** One thumb twice in a row at that speed breaks the run. After a run of five or more, a beat to breathe. **Pairs have a rule of their own** (above 150 BPM Expert has room for nothing longer): always in the same spot of the figure, one of the two strokes on an 8th, both on a sound you can name. The gallop that falls on the beat (`3-4 7-8 11-12`) is right.
6. **One thumb on the drums and one on the tune is welcome when the sum stays one figure.** Two independent figures (three strokes against four) make the waits change at every cut: a special moment of a bar or two that the tune itself asks for, not the way of a whole section. If the tune is in threes (`0 3 6 8 11 14`) let both thumbs play the threes and the drums keep to the strokes that fall on them.
7. **Not every sound that is there.** The player can cut everything, the ear cannot follow everything: two equal streams of cuts say nothing. «If everything is emphasized, nothing is» [B]; players complain of maps that follow «only the fastest rhythm» and of «hard for the sake of being hard» [P].
8. **Calm is calm.** Count moments, a double is one. Breakdown and intro at 70-75 % of the average cuts per bar or less, the peak at 125 % or more, on every level. The one way to make the last drop feel full is to leave the verse light.
9. **Strong strokes get room.** An 8th of silence before, a double on it, the big movement on it. Doubles are for the strokes that you would hit with both hands on a table. Where a double meets a steady row of 8ths and there is no room for both, **the 8th next to it goes** (at 155 BPM a double wants three free 16ths before and after it on Hard and Expert, two on Expert+): the blow of a drop is worth more than one cut. Decide the peak of the song first, then keep something for it.
10. **When a tune comes back in the last drop** it keeps its steps. What makes the drop fuller is put in its holes: the drum that was not there before, the pair of 16ths, the double on the first stroke. Never move a stroke of the tune for it.
11. **The hands must not stop where the song hits.** After the figure is written, look at the strongest stroke of each bar: a snare on 12 left out while a low kick on 8 is cut is the commonest fault that two readers found in a chart without errors. A kick that lives only in the low notes is not a «clear drum»: a phone speaker hardly plays it.
12. **After a hard bar, an easy one.** And a new hard figure is shown once slowly, or with half its notes, before it comes at full length.

### Step 4. Arrows, lanes, doubles
**Work in two passes.** First the rhythm and which thumb plays what, in the table of step 3 (`--try` makes from it the *plans* `tools/plans/<song>.<level>.txt`: do not write in those); then the movement, which `--try` also looks for with

    python3 tools/thumbs.py <song>.<level>      looks for arrows and places without a jolt and writes tools/scores/<song>.<level>.txt

It gives the same gesture each time a rhythm comes back, moves up and down with the tune, and stays inside the limits of hands and eyes; the plan says what each section looks like (`@ L V 00-01 | R M 11-02` = preferred line of the cut and home of each thumb) and fixes the gestures that matter (`0:D0`). When it stops at a bar, the thumbs arrive there wrong: change the thumb, drop a weak stroke before it, or mark it `?`. **Changing the rhythm of a plan takes a minute; do it until the sums are right, and only then look at arrows.** After the last run, go over the score by hand for the gestures the music asks for; do not run the tool on it again.

- **Movement on the two top levels** (`@` lines of the table): one thumb changes lane at every cut (`W 01-11` or `M 11-01`, a zigzag), the other changes row or slant (`V 01-02`, `W 01-02`); a style stays for a whole section and is exchanged when the thumbs exchange. In the last drop both may zigzag. Lower levels: outer lanes, one thumb straight (`V`), one slanted (`W`, `M`). Give every section a style of its own, the drop the largest one.
- **Count the strokes.** Each thumb goes down, up, down, up. Two thumbs that must meet in a double the same way need the right number of cuts before it: one cut more or less in the bar before is the whole secret (`?` lets the tool choose).
- **One thumb cannot cut twice in two 16ths above about 150 BPM** up to Expert (0.19 s at 155): give the second cut to the other thumb, and exchange the thumbs at the bar line (`9 = x8`) when step 14 meets step 0.

`MAPPING.md` §3.6, §3.9 and §3.10 as they are. In short: each thumb alternates; the tune's pitch goes up, the block goes up; the drums stay low and straight; a repeated phrase keeps its rhythm and comes back mirrored or a little richer; doubles only on the strongest strokes, the same stroke always the same way. Every section has one figure of its own: it starts on the leader's first stroke, never one cut before (if the hook rests on the first beat, so do the hands; a drop is different: there the beat itself is the first stroke), and two different leaders next to each other do not get the same figure. [V1]
Where drums fill in under a tune, lanes and heights go on following the tune; low and straight is for drums that lead alone. On Easy and Medium the two blocks of a double stand on the same row, or they do not look like one stroke. On Hard and above a special sound that returns (a boom, a scream) keeps the same thumb for its section. [V2]

### Step 5. The end
1. Find the last stroke in the sound (spectrum with the 16ths drawn over it, not the tables). It may be off the 8ths: allowed for that cut on all levels.
2. Cut **every stroke of the closing figure** at the density of the level, and the last one with a double, both down, a figure not used in the bars just before. Before it stay free: one beat on Easy and Medium, three 16ths on Hard and Expert, two on Expert+. Loud strokes that fall before that are cut; the ones inside it are left.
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

| `again` | bars whose rhythm, both thumbs together, is that of the bar 1, 2, 4 or 8 before | ≥ 60 · 55 · 50 · 45 · 45 % |
| `swell` | swing of the cuts per four bars, from calm to full, over their mean | ≥ 17 · 18 · 18 · 19 · 19 % |
| `runs` | runs of 16ths that start on an 8th | – · – · ≥ 40 · 45 · 60 % |

Insane: `pace` 40, `beat` 25, `tune` 45, `hook` 85, `lost` at most 30, `again` 45, `swell` 19, `runs` 60. They are aims for a whole song, not laws for a bar. A miss with a musical reason is fine: write `# ear: <word> - <reason>` in that score (for example `# ear: tune - the drop belongs to the kick, bars 24-39`). A miss without a reason is a fault. Never move a cut off a sound to please a number.

### Step 7b. Next to a loved map (version 5)
Before the checks, fill in this row for each level and compare it with the table of `MAPPING.md` §3.15: cuts per second · same cube after two cuts · way from cut to cut · diagonals · doubles and their three shapes · calmest against fullest part. `--try` prints most of it. Then read four bars of each section with `--view` and say in words what the gesture answers to ("growl: both down, then the hands open"). If the words are the same for two sections, one of them is wrong.
The limits of version 4 for `again` stay; a bar that the music repeats must be **the same row** in the table (`17,19,21 | …`), or the repetition is lost: the first draft of Gravity Bloom had 25 % where loved maps have 50.

### Step 8. The checks
    python3 tools/arrange.py <song> --set                                0 errors; read every warning
    python3 tools/ear.py <song> --check
    node tests/playable.mjs maps/<song>.*.json && node tests/bot-check.mjs maps/<song>.*.json

`--try` writes `# charting: 3` and the ladder of the table in the plans by itself. `node tests/playable.mjs` and `node tests/bot-check.mjs` on the written charts close the work. What the simulated players should do: average player 99 % or more on Easy and Medium, 97-100 on Hard and Expert, 80-96 on Expert+, 60-90 on Insane; the good one 99 or more up to Expert+, 93-99 on Insane. "Too soft" on Expert is normal.

### Step 9. Somebody else reads it
Whoever did not write the chart answers, with bar numbers, from the score and the tables:

1. Hum the hook and read the cuts of each level: is it the hook? From Easy up?
2. In each phrase, what is being played? If you cannot say in two words, the phrase is wrong.
3. Is a loud, clear stroke left out while a faint one is cut?
4. Does the leader change inside a phrase, or one equal phrase get another treatment?
5. Is there a bar on Easy or Medium where the waits look random?
6. Does every new section feel new, is the drop heavier than what comes before, is the last stroke of the song cut?
7. On Hard, Expert and Expert+, phrase by phrase: what is the figure of the two thumbs together, for how many bars does it stay, and when it changes, what changed in the music?
8. Are the 16ths of Expert and Expert+ always in the same spot of the figure? Do they belong to a sound that you can name?
9. Where are the calm bars and where is the peak? Does the peak stand where the song has it?
10. The faults of `MAPPING.md` §3.8.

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
[M] = measured here: note files of 50 maps of BeatSaver counted, nothing copied; the same tools on our 95 charts. [M2] = the same with 110 maps that players love and 138 that they vote down, and five loved ones read bar by bar.

## 5. What the first two songs taught
Iron Sunrise and Mirrorball Fever, remade on all levels on 1 January 2027: an author per song, then a reader who had not written it, then repairs.
- **One job per bar on Easy and Medium.** When the hook does not fall on the beat, do not mix the two in the same bar: one bar plays the beat, the next plays the riff whole, always in the same place (Mirrorball Fever: question = beat, answer = riff). Choosing again in every bar made the limp that newcomers heard as «a caso».
- **The hook comes back each time the song plays it**, with the same gesture, also in the second half of a tune: seven bars of plain pulse while the tune goes on is the old fault again.
- **Blows that stand alone in silence are all cut** (the bar before a drop). One left out is the one that the player hears.
- **The best chord of the song is cut on every level**, Easy too.
- **The densest bars belong to the last drop**, not to the verse. Count them over eight seconds; one bar of a build may be denser.
- **Check the song sheet against the finished mix** before you build on it: in both songs the reader found a step of the sheet that was wrong, and with it the same bar on three levels.
- **The `tune` row of `ear.py` can be wrong.** In Iron Sunrise the synth swells back after each kick and the swells are read as strokes; in Mirrorball Fever soft pick-ups count more than clear chords. Then the sheet on top of the Hard score is the one to count against, and the `# ear:` line says so with the figures.
- `tests/bot-check.mjs` wants paths relative to the repository.

**Pixel Rush**, remade on all levels on 1 January 2027, upper levels first:
- **The bar line was wrong** and nobody had seen it: everything strong fell on step 12. With `pickup` put right, half of the odd rhythms of the old charts turned out to be plain figures written a beat late.
- **No separate track held the tune**, so every older chart of this song had followed drums and arpeggio. Written by hand from the picture of the mix, it showed that the song is made of five figures: call and answer in 8ths (A), the same over a gallop (B), threes (C, and both drops), a bass riff (D), a hook that starts after the beat (F).
- **First the sums.** The rhythm of all five levels was decided in one table, bar by bar, before a single arrow: the lower level is a subset of the upper by construction, and the repeats are seen at a glance.
- **Hands exchange, rhythm stays.** Bars 8-13 are one question and one answer, three times, with the thumbs exchanged every two bars: it feels new and is understood at once. The last drop is the same with its holes filled.
- **Two readers found what no number had shown**: the hands stopped on the snare of every second bar, the last drop began with a single cut, three loud blows before it had none, a faint stroke was cut next to a loud one in three places, and the closing stabs were thinned in four different ways. All in charts with 0 errors and good figures. Step 9 is not optional.
- **A number may miss its aim.** `swell` and `again` stayed a little low because the song never rests after bar 3 and has nine bars that come once; the scores say so.
- **Random polishing of arrows ruins gestures.** A program that changes one arrow at a time until the errors go away leaves a chart without errors and without shape. `thumbs.py` searches whole phrases and holds on to the gesture of the bar that came before with the same rhythm.

**Pixel Rush again, on six levels** (1 January 2027, same evening):
- **Ladder first.** The rhythm of all levels stays in one table; the new top level was written by filling the table, and Medium to Expert+ by moving each figure one step up. So every level still holds the one below.
- **Look for loud strokes that nobody cuts**, after the table is full: list the strongest 16ths of every bar that are not cut. It found a drum roll with its first accents missing on four levels.
- **Movement per phrase, not per note**: one style for each thumb for a whole section (`@` lines of the plan), exchanged when the thumbs exchange. The eye learns it in two bars, also at Insane speed.

## 6. Ranking of the songs
Made with `ear.py` on 1 January 2027, the farthest from the aims first: the order in which to remake them. Figures are Easy · Medium · Hard · Expert · Expert+. *Pace*: cuts that wait as long as the one before; *on the tune*: cuts on a strong note of the tune where there is one. The remade songs are at the bottom; the tune figures of the first two are low for the reason given in section 5. Iron Sunrise and Mirrorball Fever were made before step 3b: their upper levels are to be looked at again.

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
| 15 | Sugar Rocket (`happyhardcore`) | 93 · 89 · 95 · 100 · 100 | 37 · 27 · 36 · 53 · 60 | 70 · 73 · 73 · 74 · 68 | 22 · 36 · 52 · 67 · 78 |
| 16 | Paper Comet (`papercomet`) | 91 · 88 · 100 · 100 · 100 | 27 · 26 · 46 · 66 · 73 | 74 · 73 · 76 · 75 · 73 | 25 · 35 · 58 · 71 · 83 |
| done | Iron Sunrise (`hardstyle`) | 79 · 82 · 88 · 91 · 91 | 65 · 57 · 52 · 55 · 58 | 35 · 40 · 48 · 53 · 53 | 10 · 18 · 29 · 37 · 42 |
| done | Mirrorball Fever (`nudisco`) | 81 · 87 · 92 · 91 · 90 | 54 · 46 · 39 · 35 · 59 | 18 · 34 · 43 · 40 · 36 | 19 · 40 · 65 · 77 · 84 |
| done | Pixel Rush (`chiptune`), Insane last | counted against the tune written by hand | 47 · 38 · 47 · 50 · 53 · 53 | 91 · 85 · 88 · 85 · 83 · 75 | 32 · 53 · 73 · 83 · 88 · 92 |
