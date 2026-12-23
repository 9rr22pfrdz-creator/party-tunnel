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

## In attesa del cliente: dove sta la freccia sul cubo (versioni 1.2.0–1.2.2)

Il cliente vuole la freccia dal lato da cui comincia il taglio, perché si legge meglio, senza copiare Beat Saber (là è un triangolo
pieno, piatto e largo, staccato dal bordo). Tre prove si vedono aggiungendo all'indirizzo del gioco `?cubo=1` (la nostra freccia
spostata sul bordo), `?cubo=2` (triangolo pieno), `?cubo=3` (la «lama»: tutto il lato d'ingresso bianco che si stringe in una punta;
consigliata). Senza niente resta la freccia di prima, al centro.

Poi ha chiesto la 1 e la 2 con la punta sempre più bassa, «a gradini fino a farlo arrivare quasi piatto»: `?cubo=1a` … `1f` e `2a` … `2f`.
Misure: la 1 si legge uguale a ogni altezza, ma da `1d` in poi la punta quasi non si vede; la 2 abbassandosi perde bianco e si legge
meno, e `2c`–`2d` hanno quasi le proporzioni del triangolo di Beat Saber (0,74 × 0,21 del lato). Consigliata allora: `1c`.

Poi, ancora indeciso, ha chiesto «solo una linea bianca, abbastanza spessotta», dritta, con «un cuscinetto» tra lei e il bordo e gli
angoli che seguono la curva del cubo «come lo schermo di un iPad»: `?cubo=4a` `4b` `4c`, dalla più sottile alla più spessa. Consigliata: `4b`.
Se sceglie la linea, il tutorial deve dirlo a parole («Taglia partendo dal lato bianco»): senza punta un giocatore nuovo può leggerla al contrario.

Quando ha scelto: tenere solo quella in `js/render/notes.js` (`entryArrow`, `trialArrow`), togliere `mark` da `js/main.js` e `js/render/index.js`,
rifare la stessa forma nel tutorial (`js/ui/tutorial.js`) e togliere questa voce.

Tolte nella 1.2.0, su sua richiesta: catene e cubi impilati, in tutte le mappe, anche nelle «Vecchie». Idea da proporre solo se sente
la mancanza di qualcosa: la nota lunga (si taglia e si tiene il pollice sulla scia finché suona la melodia).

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

- app per iOS e Android, campagna, versione completa a pagamento, 20–25 canzoni
- idee emerse: prova guidata del ritardo audio, «Riprova da qui» dopo un fallimento
