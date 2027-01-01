# PARTY TUNNEL

Gioco ritmico a due pollici per il browser dello smartphone (pensato per iPhone + Safari, in verticale o in orizzontale).
Le note — cubi luminosi con una freccia — arrivano lungo un tunnel psichedelico a tempo di musica: si tagliano con i **pollici**, strisciando sullo schermo.

**Gioca subito:** https://9rr22pfrdz-creator.github.io/party-tunnel/

## Come si gioca

- Striscia il pollice **attraverso la nota, nel verso della freccia** (le note con il pallino accettano qualsiasi verso). Pollice sinistro per le note magenta, destro per quelle azzurre.
- Il cubo aspetta scuro: taglia quando **si accende**.

Diciannove brani, cinque difficoltà (Facile / Medio / Difficile / Esperto / Esperto+); Pixel Rush ne ha in prova una sesta, Insane. Ogni mappa ha un livello, da 1 a 10 e oltre per le più alte. Combo, moltiplicatore ×1/×2/×4/×8, precisione e voto finale.
Quattro album; in **Pratica** si rallenta, si sceglie un tratto e lo si ripete, anche con le note di un colore solo. Nella **Maratona** le canzoni vanno tutte di fila, una mixata nell'altra: ogni errore svuota una tacca e azzera il moltiplicatore. Il gioco parla quattordici lingue.
Nelle impostazioni: lingua, ritardo audio (utile con le cuffie Bluetooth), qualità grafica, modalità senza fallimento, volume.

Consiglio: in verticale le note si leggono meglio. Su iPhone, se vuoi, usa "Condividi → Aggiungi alla schermata Home" per giocare a schermo intero.

## Avvio in locale

Il gioco è fatto solo di file statici (nessuna build). Dalla cartella del progetto:

```sh
python3 -m http.server 8100
```

poi apri http://localhost:8100/ (con il mouse si gioca trascinando).

Parametri utili per i test: `?debug=1` (fps, tempo, latenza), `?autoplay=1` (gioca da solo),
`?song=synthwave&diff=hard&autostart=1`.

## Aggiungere o rigenerare un brano

Servono Python 3 con `numpy`, `scipy`, `librosa` e `soundfile`, più `ffmpeg` nel PATH.

```sh
python3 tools/extend_songs.py --src CARTELLA_WAV   # tagli e allungamenti (tools/song_edits.json) → assets/audio/*.mp3
python3 tools/analyze.py                           # analisi dei brani → analysis/*.json (+ REPORT.md)
python3 tools/generate_maps.py                     # mappe → maps/*.json e aggiornamento di songs.json
python3 tools/stems.py phonk1 CARTELLA_TRACCE      # tracce separate (Suno) → analysis/parts/*.json: chi suona su ogni sedicesimo
python3 tools/thumbs.py chiptune.hard              # dal piano (ritmo e pollici, tools/plans/*.txt) alla partitura: trova frecce e posti comodi
python3 tools/arrange.py phonk1.hard               # mappa scritta come partitura (tools/scores/*.txt): vince sul generatore
python3 tools/validate_maps.py                     # regole delle mappe (docs/MAPPING.md)
node tests/playable.mjs                            # pollici simulati: nessuna mappa deve essere impossibile
node tests/run.mjs                                 # test della logica di gioco (Node 18+)
```

I WAV originali non sono nel repository. Le regole con cui nascono le mappe sono in `docs/CHARTING.md` (che cosa suonare, passo per passo) e `docs/MAPPING.md` (limiti di mani, occhi e tempo).
La generazione è deterministica: gli stessi file di analisi producono sempre le stesse mappe.

## Struttura

- `index.html`, `css/`, `js/ui/` — schermate e interfaccia
- `js/render/` — grafica WebGL (Three.js) del tunnel e delle note
- `js/main.js`, `js/audio.js`, `js/input.js`, `js/game/` — motore di gioco, audio, input touch
- `js/view.js`, `js/ui/glide.js`, `js/ui/scroll.js` — passaggio fluido tra verticale e orizzontale, uguale per tutte le schermate (regole in `SPEC.md`)
- `js/i18n.js`, `js/lang/` — i testi, una lingua per file (cambiando un testo `boot.*`: `node tools/boot_text.mjs`)
- `maps/`, `songs.json` — mappe dei livelli, catalogo dei brani e degli album
- `analysis/` — analisi dei brani (battiti, sezioni, suoni) da cui nascono le mappe
- `tools/` — analisi audio, generazione e controllo delle mappe
- `tests/` — test della logica di gioco, delle regole delle mappe e pollici simulati
- `docs/` — regole delle mappe (`MAPPING.md`) e altre note di progetto
- `app/` — l'app per iPhone: lo stesso gioco con la vibrazione (`app/LEGGIMI.md`)
- `legacy/` — i quattro brani di prova dell'inizio con le loro mappe: tenuti da parte, il gioco non li usa
- `dev/` — pagine di prova per lo sviluppo (non usate dal gioco)

## Crediti

- [Three.js](https://threejs.org/) — licenza MIT (`vendor/three/LICENSE`)
- Font [Unbounded](https://github.com/googlefonts/unbounded) e [Outfit](https://github.com/Outfitio/Outfit-Fonts) — SIL Open Font License 1.1 (`assets/fonts/`)
