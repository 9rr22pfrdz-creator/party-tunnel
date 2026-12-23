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

## In corso: rifare le mappe come partitura, una canzone alla volta (dal 23 dicembre 2026)

La prova su **Midnight Cowbell (phonk1) Difficile** è piaciuta: «molto meglio, è più piacevole da suonare la canzone», «forse anche un
pochettino più semplice». Metodo e regole: `docs/MAPPING.md` §3.8–3.10. Il cliente ha chiesto di fare tutte le altre.

Le doppie che facevano ripetere lo stesso verso a un pollice sono state corrette (§3.9, regola del cliente).

Il cliente ha mandato le tracce separate di tutte e sei le canzoni e ha chiesto **tutte e quattro le difficoltà di tutte le canzoni**.
In `tools/scores/` c'è già una bozza anche per le mappe non finite: vale quella pubblicata solo se la tabella dice «fatta».

| canzone | Difficile | Esperto | Medio | Facile |
|---|---|---|---|---|
| phonk1 · Midnight Cowbell | fatta, piace | fatta | fatta | fatta |
| synthwave | fatta, da pubblicare | in revisione | in revisione | in revisione |
| moombahton | fatta | fatta | fatta | fatta |
| nudisco | fatta, da pubblicare | in revisione | in revisione | in revisione |
| dubstep | fatta, da pubblicare | in revisione | in revisione | in revisione |
| phonk2 | fatta, da pubblicare | in corso | in corso | in corso |

- [ ] parere del cliente sull'Esperto nuovo; solo dopo decidere se serve un livello «Esperto+» (idea sua, «vediamo se è il caso»)

Piccoli ritocchi rimasti, per il prossimo giro di mappe (dopo il parere del cliente):

- dubstep: la salita prima dell'ultimo drop (battute 40–43) è più fitta del drop, andrebbe sfoltita
- Esperto di dubstep, moombahton e phonk2 è più morbido degli altri tre: non aggiungere note senza un suono sotto
- synthwave e dubstep Esperto: in poche battute manca un colpo forte che Difficile ha
- schermi piccoli (667×375): in dubstep Esperto 49 frecce restano coperte un po' troppo a lungo

## Più avanti (non iniziare senza il via del cliente)

- app per iOS e Android, campagna, versione completa a pagamento, 20–25 canzoni
- idee emerse: prova guidata del ritardo audio, «Riprova da qui» dopo un fallimento
