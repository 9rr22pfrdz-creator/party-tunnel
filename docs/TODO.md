# Da fare / da ricordare

## Da rimuovere in futuro: il sottomenu con le 4 canzoni vecchie

Le quattro canzoni di prova (`track1`–`track4`: Acid Bloom, Neon Vortex, Liquid Voltage, Mandala Drive) sono state
tenute su richiesta, in un sottomenu a parte aperto da un tastino con un simbolo nella schermata delle canzoni.
È **temporaneo**: va tolto quando verrà deciso, e comunque da ricordare prima di pubblicare il gioco sugli store.

Per toglierlo:

1. cancellare la cartella `legacy/` (catalogo, mappe, audio);
2. in `js/config.js` mettere `LEGACY_CATALOG = null` (il tastino sparisce da solo);
3. per pulizia, cancellare `js/game/shelf.js` e `tests/legacy-shelf.mjs` e togliere il codice segnato `LEGACY-SHELF`
   (`grep -rn LEGACY-SHELF js css tests dev index.html`);
4. togliere il paragrafo «Vecchie» da `SPEC.md` e questa voce.

I record salvati di quelle canzoni si cancellano da soli all'avvio successivo.

## Freccia sul cubo: scelta (versione 1.2.3)

Il cliente ha provato le forme proposte e ha scelto la **1C**: la nostra freccia, bassa e larga, sul lato da cui comincia il taglio.
«Non mi fa impazzire»: le più belle per lui erano le due col triangolo pieno e basso (2C, 2D), scartate perché troppo simili a Beat
Saber. Se torna sull'argomento, le forme provate (freccia, triangolo, lama, linea) sono nella 1.2.2 (commit `13a5edc`).

Tolte nella 1.2.0, su sua richiesta: catene e cubi impilati, in tutte le mappe, anche nelle «Vecchie». Idea da proporre solo se sente
la mancanza di qualcosa: la nota lunga (si taglia e si tiene il pollice sulla scia finché suona la melodia).

## Orizzontale: visuale alzata (versione 1.2.4)

Il cliente legge meglio in verticale («deve rimanere così perché va benissimo») e in orizzontale trovava «veramente difficile giocare».
Misurato sulle sei canzoni: in verticale chi arriva dopo sta più in alto sullo schermo, in orizzontale no. Alzato il punto di fuga appena
sopra la griglia: cubi, zone da colpire e mappe non cambiano. Scartato per ora: avvicinare le colonne (i pollici arrivano dai lati e
si allungano di più). Tolta anche l'icona «gira il telefono»
dalla schermata iniziale (1.2.7, chiesto dal cliente).

## Zona del taglio più larga, via la linea delle doppie (versione 1.2.6)

In verticale i cubi erano «un po' difficili da prendere». Provati cubi più grandi e zona del taglio più larga (prove nella 1.2.5, commit
`8e4cffc`). Il cliente ha scelto solo la zona, meno del +20 % proposto: «magari proviamo 15 %», «e sì, anche in orizzontale». I cubi non
cambiano. Il centro che fa scattare il taglio sbagliato è rimasto della misura di prima (`BAD_CUT_CORE`). Limite: non oltre il +20 %,
poi vale troppo spesso un taglio nella colonna accanto. Cubi più grandi: non oltre +10 %, da +15 % coprono le frecce dietro.

Tolta anche la linea che univa le due note di una doppia: non rimetterla.

Provata dal cliente: «le hitbox mi sembra che vadano bene». La fatica che resta è raggiungere le note al bordo dello schermo, soprattutto in
basso. **Il verticale è il modo principale**: «è più bello giocarlo in verticale». Ogni scelta nuova si giudica prima lì.

## Stato della versione 1.1 (23 dicembre 2026)

Salvataggi continui su `main`; il gioco online si aggiorna con `git push origin main:gh-pages`, solo a controlli finiti.

- [x] 6 canzoni nuove allungate (`tools/extend_songs.py`, `tools/song_edits.json`; i WAV originali li ha il cliente)
- [x] regole delle mappe dalle guide della community (`docs/MAPPING.md`)
- [x] 24 mappe, 4 difficoltà, livelli 1–10 (`tools/generate_maps.py`)
- [x] colori sinistra/destra, camera, lista canzoni, sottomenu «Vecchie»
- [x] revisione indipendente: musicalità, giocabilità, partita intera nel browser, codice
- [x] correzioni dalla revisione, poi tutti i controlli del README
- [x] pubblicazione su `gh-pages` (23 dicembre 2026)
- [ ] prova del cliente su iPhone: Esperto, colori, velocità percepita, giunte (dubstep 0:57)

## Fatto: tutte le mappe rifatte come partitura (23 dicembre 2026, versione 1.1.9)

La prova su **Midnight Cowbell (phonk1) Difficile** è piaciuta: «molto meglio, è più piacevole da suonare la canzone», «forse anche un
pochettino più semplice». Metodo e regole: `docs/MAPPING.md` §3.8–3.10. Il cliente ha chiesto di fare tutte le altre.

Le doppie che facevano ripetere lo stesso verso a un pollice sono state corrette (§3.9, regola del cliente).

Il cliente ha mandato le tracce separate di tutte e sei le canzoni e ha chiesto **tutte e quattro le difficoltà di tutte le canzoni**:
sono online. Ogni mappa è stata scritta, rivista e corretta, ma solo il Difficile di phonk1 è stato giocato dal cliente.

| canzone | Difficile | Esperto | Medio | Facile |
|---|---|---|---|---|
| phonk1 · Midnight Cowbell | fatta, piace | fatta | fatta | fatta |
| synthwave | fatta | fatta | fatta | fatta |
| moombahton | fatta | fatta | fatta | fatta |
| nudisco | fatta | fatta | fatta | fatta |
| dubstep | fatta | fatta | fatta | fatta |
| phonk2 | fatta | fatta | fatta | fatta |

- [ ] parere del cliente sull'Esperto nuovo; solo dopo decidere se serve un livello «Esperto+» (idea sua, «vediamo se è il caso»)

Punti da guardare quando il cliente prova (ritocchi già pensati, battute contate da 0):

- synthwave Difficile (3,17 tagli/s) e phonk2 Difficile (3,24): i più pieni; in phonk2 togliere per primo il 12 del pollice destro in 16 e 18
- moombahton: il ritornello lungo può stancare, soprattutto in Difficile
- phonk2 Esperto, battuta 35: tre doppie in ottavi, la terza si legge male. Versione più facile:
  `2 I01, 6 O01, 12 I01 | 0 DI01, 4 O01, 8 I01, 10 O01, 12 I01`
- phonk2 Esperto, battute 31 e 43: 11 colpi subito dopo la pausa; se è troppo, togliere 3 e 7 (da provare)
- synthwave Medio, battute 28–31: il rullante non si taglia; se l'ultimo drop parte leggero, aggiungere il 12
- dubstep Esperto: la doppia sull'inizio della 52 e la cassa subito dopo il rullante in 23 e 35
- telefono in verticale: negli Esperto di phonk2 (18) e dubstep (12) alcune frecce si scoprono tardi

## Più avanti (non iniziare senza il via del cliente)

- app per iOS e Android, campagna, versione completa a pagamento, 20–25 canzoni (elenco e prompt: `CANZONI.md`)
- idee emerse: prova guidata del ritardo audio, «Riprova da qui» dopo un fallimento

### Appunti per l'app (24 dicembre 2026, solo studio: niente è iniziato)

Il cliente la vuole su App Store e Play Store, con la vibrazione sulle note. Strada consigliata: **questo stesso gioco dentro un guscio
nativo** (Capacitor 9, licenza MIT) con un nostro pezzetto per la vibrazione, non una riscrittura. Progetto dell'app fuori dal
repository pubblico.

- `js/audio.js:229`: sull'iPhone il guscio serve gli MP3 con stato 0 e il nostro `if (!res.ok)` li rifiuta. Senza correggerlo nessuna canzone parte.
- Vibrazione: Core Haptics con un plugin nostro, motore già caldo (quello pronto di Capacitor non lo scalda e su Android vibra 43–60 ms).
  Un colpetto per taglio, più secco se è preciso; doppia: uno solo più forte; nota mancata: niente. Interruttore Spenta / Leggera / Forte. Gli iPad non vibrano.
- Bordi: `.defersSystemGestures(on: .all)`, utile per le note in basso; non nascondere anche la barra home.
- 60 fotogrammi al secondo anche sugli iPhone a 120 Hz, 30 in Risparmio energetico (limite di WebKit). Provare con i file dentro l'app.
- Record: tenerne una copia nella memoria nativa, il telefono può svuotare `localStorage`.
- iOS minimo 16.4 (import map). Serve un Mac con Xcode 27 (macOS 26.6 o successivo): da questo ambiente non si può compilare.
- Prima degli store: via le canzoni vecchie e i nomi di altri giochi dai commenti in `js/`; avviso e opzione per i lampi.
