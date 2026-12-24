# Canzoni: fatte e da generare

Le genera il cliente con Suno (piano Pro) e le manda **una per volta: brano intero e tutte le tracce separate**. Prompt rivisti il
24 dicembre 2026 su quello che avevano insegnato le prime sei. **Provati due (Chiptune e Afro house): funzionano così come sono**,
canzoni già della durata giusta (2:00 e 1:46), riff chiaro, due drop. Nessun taglio da fare.

## Nel gioco (8)

1 Synthwave (Neon Horizon) · 2 Moombahton (Tropic Voltage) · 4 Nu-disco (Mirrorball Fever) · 8 Drift phonk, due versioni (Midnight
Cowbell, Ghost Drift) · 13 Melodic dubstep (Gravity Bloom) · 17 Chiptune (Pixel Rush) · 5 Afro house (Marimba Moon). I titoli degli ultimi due sono provvisori.

Da sapere sulle ultime due, se si rileggono: in Chiptune la melodia **non è nelle tracce separate** nelle battute 0–23 e 67–74, in Afro
house la marimba manca nelle battute 16–19: nel brano intero c'è, quindi va letta lì. In `analysis/chiptune.json` i due «drop» sono stati
spostati a mano sul colpo vero (77,90 e 104,16 s): rifacendo l'analisi vanno rimessi. In Chiptune la griglia comincia un quarto prima:
la battuta vera parte dal passo 4.

## Da generare (13), nell'ordine consigliato

1. **n. 19 Happy hardcore**: `happy hardcore, 170 bpm, bouncy hardcore kick, catchy euphoric piano stab riff, bright synth lead, super energetic, tight drum fills, short intro, short breakdown, two explosive drops, instrumental`
2. **n. 3 Glitch hop**: `glitch hop, 110 bpm, straight 16th groove, punchy breakbeat, short catchy funky guitar riff, plucky synth stabs, tight bass, playful glitch fills, short intro, two energetic drops, instrumental`
3. **n. 18 Cyber metal**: `cyber metal, industrial rock, 160 bpm, tight distorted guitar riff with clear accents, steady kick, big snare, aggressive synth bass, tight drum fills, short intro, two heavy drops, instrumental`
4. **n. 12 Jersey club**: `jersey club, 140 bpm, bouncy syncopated five-kick pattern, short catchy synth stab riff, squeaky synth hits, energetic and playful, tight drum fills, short intro, two high energy drops, instrumental`
5. **n. 20 Drum and bass**: `neurofunk drum and bass, 174 bpm, punchy breakbeats, crisp snare on 2 and 4, catchy staccato bass riff, short synth stabs, big build-ups, short intro, short breakdown, two massive drops, instrumental`
6. **n. 10 Big beat**: `big beat, breakbeat, 132 bpm, chunky straight breakbeats, catchy distorted bass riff, short rock guitar stabs, punchy snare fills, short intro, short breakdown, two explosive drops, instrumental`
7. **n. 16 Hardstyle**: `euphoric hardstyle, 150 bpm, punchy distorted kick on every beat, reverse bass, catchy heroic lead melody with short notes, snare roll build-ups, short intro, short breakdown, two hard-hitting drops, instrumental`
8. **n. 7 Electro house**: `electro house, big room, 128 bpm, massive kick, simple catchy synth lead riff with short notes, snare roll build-ups, short intro, two huge drops with a short breakdown, instrumental`
9. **n. 11 Trance**: `uplifting trance, 138 bpm, driving kick and offbeat bass, catchy plucked supersaw melody, short intro, short euphoric breakdown, snare roll build-ups, two massive emotional drops, instrumental`
10. **n. 15 Future bass**: `future bass, 150 bpm, bright supersaw chord stabs, catchy plucky synth lead, punchy drums, big snare, colorful and playful, snare roll build-ups, two euphoric drops, short intro, instrumental`
11. **n. 14 Psytrance**: `psychedelic trance, 143 bpm, four-on-the-floor kick, offbeat bass, catchy plucked lead riff with short notes, short intro, short breakdown, snare roll build-ups, two explosive drops, instrumental`
12. **n. 9 Techno**: `peak-time techno, 132 bpm, pounding four-on-the-floor kick, hypnotic short synth stab riff, industrial percussion, touches of acid, short intro, tense build-ups, two dark drops, instrumental`
13. **n. 6 Electro swing**: `electro swing, 124 bpm, straight four-on-the-floor beat, punchy vintage brass stabs, catchy clarinet riff, upright bass, playful and bouncy, short intro, short breakdown, two big drops, instrumental`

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
