# Canzoni: fatte e da generare

Le genera il cliente con Suno (piano Pro) e le manda **una per volta: brano intero e tutte le tracce separate**. Prompt rivisti il
24 dicembre 2026 su quello che avevano insegnato le prime sei. **Provati sei (Chiptune, Afro house, Happy hardcore, Cyber metal, Jersey
club, Drum and bass): funzionano così come sono**, riff chiaro, due o tre drop. Quattro erano già lunghe giuste; Happy hardcore e Jersey club uscite di 1:21, allungate qui.

## Nel gioco (12)

1 Synthwave (Neon Horizon) · 2 Moombahton (Tropic Voltage) · 4 Nu-disco (Mirrorball Fever) · 8 Drift phonk, due versioni (Midnight
Cowbell, Ghost Drift) · 13 Melodic dubstep (Gravity Bloom) · 17 Chiptune (Pixel Rush) · 5 Afro house (Marimba Moon) · 19 Happy
hardcore (Sugar Rocket) · 18 Cyber metal (Chrome Riot) · 12 Jersey club (Rubber City) · 20 Drum and bass (Night Circuit). I titoli degli ultimi sei sono provvisori.

Da sapere su Chiptune e Afro house, se si rileggono: in Chiptune la melodia **non è nelle tracce separate** nelle battute 0–23 e 67–74, in Afro
house la marimba manca nelle battute 16–19: nel brano intero c'è, quindi va letta lì. In `analysis/chiptune.json` i due «drop» sono stati
spostati a mano sul colpo vero (77,90 e 104,16 s): rifacendo l'analisi vanno rimessi. In Chiptune la griglia comincia un quarto prima:
la battuta vera parte dal passo 4.

Le quattro del 25 dicembre 2026. **Allungate** (`tools/song_edits.json`, si salta indietro in un punto preciso; nessun rallentamento): Happy
hardcore da 1:21 a 1:43 (le battute 35–50, drop centrale + pausa + rullata, si sentono due volte), Jersey club da 1:21 a 1:55 (battute
24–43; i due passaggi coincidono al 99 %, la giunta è a 75,2 s). Cyber metal durava già 2:06, Drum and bass 1:39. Happy hardcore e Cyber metal **partono in
levare** (un quarto; mezza battuta e un sedicesimo): `pickup` in `song_edits.json` dice agli strumenti dove comincia la battuta 0. La happy hardcore va in
realtà a 177 bpm, non 170, la drum and bass a 175: un sedicesimo dura 85 ms, quindi niente coppie di sedicesimi a nessun livello.
Anche in `analysis/jerseyclub.json` i segni «drop» sono stati corretti a mano: dalle battute 31 e 51 (torna la cassa) alle 32 e 52 (il colpo
vero, dopo il silenzio), e la 64 è diventata l'ultimo drop.
In `analysis/cybermetal.json` parti e «drop» sono scritti a mano (battute 8, 32, 60 e 72): quelli automatici cadevano una battuta prima.
In `analysis/drumandbass.json` il secondo «drop» è stato spostato dalla battuta 28 alla 32, e i due colpi grossi del finale sono 64 e 68.

In `analysis/hardstyle.json` i «drop» sono messi a mano sui colpi veri: battute 11, 37 e 71 (alla 69 torna solo la cassa).

**Qualità dell'audio (26 dicembre 2026).** Il cliente vuole «la qualità migliore possibile», «ottima anche con delle cuffie col cavo»: tutte le
canzoni sono MP3 a 320 kbps, 48 kHz, fatte una volta sola dal WAV originale con gli stessi tagli (`MP3_KBPS` in `tools/extend_songs.py`). Scarto
dai file di prima: zero campioni, quindi le mappe non cambiano. Se un brano pesa troppo per la chat: FLAC, identico al WAV.

**Psytrance (Acid Euphoria)** arrivava di 4:02: tagliata a 2:22 saltando dalla battuta 44 alla 104, dalla prima pausa a quella che prepara il
finale (giunta a 74,0 s). Il cliente pensava al drop di 2:27 come fine; dopo c'era un finale più forte con una chiusura vera.
**Electro house (Stampede)** accelera da 128 a 135 bpm e dalla battuta 24 va in terzine: `triplets` e `bpmPath`, `MAPPING.md` §3.12.

## Da generare (9), nell'ordine consigliato

1. **n. 3 Glitch hop**: `glitch hop, 110 bpm, straight 16th groove, punchy breakbeat, short catchy funky guitar riff, plucky synth stabs, tight bass, playful glitch fills, short intro, two energetic drops, instrumental`
2. **n. 10 Big beat**: `big beat, breakbeat, 132 bpm, chunky straight breakbeats, catchy distorted bass riff, short rock guitar stabs, punchy snare fills, short intro, short breakdown, two explosive drops, instrumental`
3. **n. 16 Hardstyle**: `euphoric hardstyle, 150 bpm, punchy distorted kick on every beat, reverse bass, catchy heroic lead melody with short notes, snare roll build-ups, short intro, short breakdown, two hard-hitting drops, instrumental`
4. **n. 7 Electro house**: `electro house, big room, 128 bpm, massive kick, simple catchy synth lead riff with short notes, snare roll build-ups, short intro, two huge drops with a short breakdown, instrumental`
5. **n. 11 Trance**: `uplifting trance, 138 bpm, driving kick and offbeat bass, catchy plucked supersaw melody, short intro, short euphoric breakdown, snare roll build-ups, two massive emotional drops, instrumental`
6. **n. 15 Future bass**: `future bass, 150 bpm, bright supersaw chord stabs, catchy plucky synth lead, punchy drums, big snare, colorful and playful, snare roll build-ups, two euphoric drops, short intro, instrumental`
7. **n. 14 Psytrance**: `psychedelic trance, 143 bpm, four-on-the-floor kick, offbeat bass, catchy plucked lead riff with short notes, short intro, short breakdown, snare roll build-ups, two explosive drops, instrumental`
8. **n. 9 Techno**: `peak-time techno, 132 bpm, pounding four-on-the-floor kick, hypnotic short synth stab riff, industrial percussion, touches of acid, short intro, tense build-ups, two dark drops, instrumental`
9. **n. 6 Electro swing**: `electro swing, 124 bpm, straight four-on-the-floor beat, punchy vintage brass stabs, catchy clarinet riff, upright bass, playful and bouncy, short intro, short breakdown, two big drops, instrumental`

## Perché sono scritti così

- **Un solo riff chiaro a note corte e staccate**: un pollice fa la batteria, l'altro la melodia (`MAPPING.md` §3.8). Arpeggi, linee
  acid e bassi continui riempiono ogni sedicesimo e nascondono il motivo (successo con synthwave).
- **Niente rullate, stutter o arpeggi veloci da 150 bpm in su**: un sedicesimo dura 100 ms o meno, due pollici non ci stanno.
- **Niente parole che portano voci o folla** (festival, rave, tribal, chopped, scratch).
- **Niente terzine e swing**: cadono fuori dalla nostra griglia (swing a 124 bpm: 29–57 ms). Per l'electro swing, ultimo apposta, prima
  va insegnato lo swing agli strumenti (`tools/analyze.py`, `tools/stems.py`).
- **Pausa centrale corta**: su Facile e Medio nessuno deve aspettare più di 2 s.

## Impostazioni e consegna

Instrumental attivo; Exclude `vocals, vocal chops, choir, chants, crowd noise`; Weirdness 30–35 %, Style Influence 70 %, Variety spento,
bacchetta spenta. Durata voluta 1:45–2:30: se c'è More Options → Duration mettere 2:10, altrimenti Extend e Get Whole Song **prima** di
scaricare. Tracce: Get Stems → Auto, in WAV normale, **non** «Tempo-Locked» (spostate sul tempo medio, non combaciano più). Originali e
tracce non vanno mai nel repository.
