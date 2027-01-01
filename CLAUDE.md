# PARTY TUNNEL — per chi lavora a questo progetto

Gioco ritmico a due pollici per il telefono, ispirato a Beat Saber (il gioco per visore), con musica e mappe originali.
Il cliente parla italiano, non è un tecnico: rispondigli in italiano, in parole semplici e in breve.

## Da leggere prima di toccare qualcosa

- `docs/TODO.md` — a che punto siamo, cosa aspetta il parere del cliente, cosa NON iniziare senza il suo via.
- `docs/CANZONI.md` — canzoni fatte, prompt di quelle da generare, come arrivano le tracce.
- `docs/MAPPING.md` — le regole delle mappe. Per fare o cambiare una mappa: **§3.8 metodo ed errori tipici, §3.9 flusso e doppie, §3.10 confini**, §3.12 terzine, §3.14 i sei livelli.
- `docs/CHARTING.md` — **come si fa una mappa, passo per passo**: si comincia da lì, con `tools/table.py`.
- `app/LEGGIMI.md` — l'app per iPhone (guscio Swift, vibrazione): come si prova e come è fatta.
- `SPEC.md` — formato dei file e del gioco. `README.md` — comandi.

## Le mappe in breve

1. Il ritmo di tutti i livelli si scrive in una tabella (`tools/tables/<canzone>.txt`), prima Insane con tutte le note, poi gli altri togliendo; `tools/table.py` ne fa piani e partiture. Si parte dalle tracce separate:
   un pollice tiene il tempo, l'altro suona la melodia; stesso riff, stesso ritmo di tagli.
2. Un pollice non taglia mai due volte di fila nello stesso verso, salvo un vero stacco della musica.
3. Nelle doppie le due frecce seguono il flusso dei pollici: giù+giù, su+su, una su e una giù, aperte, chiuse. Mai tutte e due
   a sinistra o tutte e due a destra.
4. Ogni nota sta su un suono che si sente. Facile ⊂ Medio ⊂ Difficile ⊂ Esperto ⊂ Esperto+ ⊂ Insane.
5. Un gesto, un cubo: niente catene né cubi impilati da tagliare con un solo swipe. Sulle note c'è solo la freccia: nessun altro segno.
6. I confini servono a non sbagliare, non a fare mappe tutte uguali. Se il cliente dà una regola nuova, scrivila in
   `docs/MAPPING.md` con le sue parole e, se si può, falla controllare a `tools/validate_maps.py`.

```sh
python3 tools/table.py phonk1                      # controlla la tabella di tutti i livelli; --sound, --try, --view, --missed: vedi in cima al file
python3 tools/stems.py phonk1 CARTELLA_TRACCE      # legge le tracce separate → analysis/parts/phonk1.json
python3 tools/stems.py phonk1 --bars 12-15         # rivede la lettura, senza le tracce
python3 tools/arrange.py phonk1.hard --dry --show  # la mappa sotto gli strumenti, battuta per battuta, e i controlli
python3 tools/arrange.py phonk1 --dry --set        # tutti i livelli della canzone e come crescono
python3 tools/arrange.py phonk1.hard --out FILE    # mappa di prova altrove, poi: node tests/playable.mjs FILE
python3 tools/arrange.py phonk1.hard               # scrive maps/phonk1.hard.json e aggiorna songs.json
```

## Prima di pubblicare

Tutti a zero errori: `python3 tools/validate_maps.py --brief`, `python3 tests/validator_selftest.py`, `node tests/run.mjs`,
`node tests/playable.mjs`, `node tests/bot-check.mjs`. Se cambiano mappe o codice, alza `VERSION` in `js/config.js`.
Si salva su `main` (niente pull request); il gioco online si aggiorna con `git push origin main:gh-pages`.

## Vincoli del cliente

- Mai guardare né usare il vecchio repository `tunnel-ritmo`: questo gioco è fatto da capo.
- Non aggiungere al repository le tracce separate né i WAV originali.
- Il progetto dell'app per iPhone ha avuto il via; invio agli store, account a pagamento, campagna e pagamenti: solo dopo il suo via.
