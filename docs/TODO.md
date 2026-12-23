# Da fare / da ricordare

## Da rimuovere in futuro: il sottomenu con le 4 canzoni vecchie

Le quattro canzoni di prova (`track1`–`track4`: Acid Bloom, Neon Vortex, Liquid Voltage, Mandala Drive) sono state
tenute su richiesta, in un sottomenu a parte aperto da un tastino con un simbolo nella schermata delle canzoni.
È **temporaneo**: va tolto quando verrà deciso, e comunque da ricordare prima di pubblicare il gioco sugli store.

Per toglierlo:

1. cancellare la cartella `legacy/` (catalogo, mappe, audio);
2. in `js/config.js` mettere `LEGACY_CATALOG = null` (il tastino sparisce da solo);
3. per pulizia, togliere il codice segnato `LEGACY-SHELF` (`grep -rn LEGACY-SHELF js css tests index.html`);
4. togliere il paragrafo «Vecchie» da `SPEC.md` e questa voce.

I record salvati di quelle canzoni si cancellano da soli all'avvio successivo.
