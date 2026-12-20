# PARTY TUNNEL

Gioco ritmico in stile Beat Saber per il browser dello smartphone (pensato per iPhone + Safari, in orizzontale).
Le note — cubi luminosi con una freccia — arrivano lungo un tunnel psichedelico a tempo di musica: si tagliano con i **pollici**, strisciando sullo schermo.

**Gioca subito:** https://<user>.github.io/party-tunnel/

## Come si gioca

- Striscia il pollice **attraverso la nota, nel verso della freccia** (le note con il pallino accettano qualsiasi verso). Pollice sinistro per le note magenta, destro per quelle azzurre.
- Taglia quando la nota **cambia colore** (diventa oro / lime): è il momento giusto. Le catene di note ravvicinate si tagliano con un solo gesto.

Due brani, due livelli di difficoltà (Facile / Difficile). Combo, moltiplicatore ×1/×2/×4/×8, precisione e voto finale.
Nelle impostazioni: ritardo audio (utile con le cuffie Bluetooth), qualità grafica, modalità senza fallimento, volume.

Consiglio: su iPhone gira il telefono in orizzontale e, se vuoi, usa "Condividi → Aggiungi alla schermata Home" per giocare a schermo intero.

## Avvio in locale

Il gioco è fatto solo di file statici (nessuna build). Dalla cartella del progetto:

```sh
python3 -m http.server 8100
```

poi apri http://localhost:8100/ (con il mouse si gioca trascinando).

Parametri utili per i test: `?debug=1` (fps, tempo, latenza), `?autoplay=1` (gioca da solo),
`?song=track1&diff=hard&autostart=1`.

## Rigenerare le mappe

Servono Python 3 con `numpy`, `scipy`, `librosa` e `soundfile`, più `ffmpeg` nel PATH per decodificare gli MP3.

```sh
python3 tools/analyze.py          # analisi dei brani → analysis/track*.json (+ REPORT.md)
python3 tools/generate_maps.py    # mappe → maps/*.json e aggiornamento di songs.json
python3 tools/validate_maps.py    # controlli sulle mappe
node tests/run.mjs                # test della logica di gioco (Node 18+)
```

La generazione è deterministica: gli stessi file di analisi producono sempre le stesse mappe.

## Struttura

- `index.html`, `css/`, `js/ui/` — schermate e interfaccia
- `js/render/` — grafica WebGL (Three.js) del tunnel e delle note
- `js/main.js`, `js/audio.js`, `js/input.js`, `js/game/` — motore di gioco, audio, input touch
- `maps/`, `songs.json` — mappe dei livelli e catalogo brani
- `tools/` — analisi audio e generazione delle mappe
- `dev/` — pagine di prova per lo sviluppo (non usate dal gioco)

## Crediti

- [Three.js](https://threejs.org/) — licenza MIT (`vendor/three/LICENSE`)
- Font [Unbounded](https://github.com/googlefonts/unbounded) e [Outfit](https://github.com/Outfitio/Outfit-Fonts) — SIL Open Font License 1.1 (`assets/fonts/`)
