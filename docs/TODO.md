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

## Da verticale a orizzontale in un movimento solo (versione 1.3.0)

Il cliente trovava il passaggio «molto scattoso e macchinoso» e vuole che valga anche per schermate, tasti e menu futuri. Ora un pezzo
solo del gioco se ne occupa per tutte le schermate (regole in `SPEC.md`, «Turning the phone»). Provato nel simulatore il 25 dicembre 2026.
Provata dal cliente sull'iPhone: «mi sembra che funzioni tutto», tranne da un orizzontale all'altro, dove la cornice nera di iOS girava da un
lato e il gioco dall'altro: ora girano insieme (1.3.1). Restano piccolezze: la barretta dell'elenco sparisce e ricompare; sull'iPad, da 2 a 3 colonne, le copertine si incrociano.

## Titolo che spariva scegliendo una canzone, solo nell'app in orizzontale (corretto nella 1.5.3)
Segnalato il 25 dicembre 2026, con uno screenshot. Nell'app la pagina è ruotata sul vetro (`#ui`), e lì WebKit confronta i ritagli
(`overflow: hidden`) in un verso e le posizioni nell'altro: crede che il titolo non stia sopra lo sfondo che gira e lo disegna sotto. Con il
telefono girato da una parte toccava la colonna di destra, dall'altra quasi tutte. Riprodotto nel simulatore, scheda per scheda.
Regola: **ciò che sta sopra qualcosa che si muove ha un livello suo** (`will-change: transform`), senza lasciarlo indovinare al motore:
ogni scheda, i pezzi di quella scelta, GIOCA, il voto dei risultati. Il riflesso di GIOCA usciva dal bordo: ora ha una sagoma sua (`clip-path`).
Ogni animazione nuova nei menu va guardata nell'app nei due versi orizzontali: nel browser questo difetto non si vede.

## Titoli che sparivano cambiando difficoltà, solo nell'app (corretto nella 1.5.2)
Segnalato il 25 dicembre 2026. Le barrette del livello si animavano con `transform`: a ogni cambio la pagina passava da 243 a 414 livelli
grafici (misurati nel simulatore), titoli e sfondi delle schede compresi, e sul telefono il titolo mancava finché il suo non era pronto. Ora si
animano con `width`: 249 al massimo. Il lampo in sé nel simulatore non si vede: la conferma la dà il cliente sul telefono.
Regola: nelle schede della lista niente `transform` o `opacity` che si muovono in tutte insieme.

## Tagli giusti che il gioco non contava (corretto nella 1.5.1)

Il cliente, 25 dicembre 2026: «sono convinto di prendere una nota ma il gioco non la registra». Trovate due cause e corrette:

- la nota era data per persa appena finito il suo tempo, senza aspettare i tocchi già fatti ma ancora in viaggio verso il gioco. Ora aspetta
  60 ms (`HIT.TOUCH_DELAY_S`); il tempo buono per tagliare resta lo stesso;
- il pollice fermo sul vetro e poi un colpo secco: il taglio era datato a metà della sosta, quindi troppo presto (`js/game/blades.js`).

Simulazione su tutte le mappe Esperto+, tagli giusti persi ogni 100 cubi, giocatore medio, con 33 ms di ritardo del tocco: prima 1,5, ora 0,4; a
120 Hz con la correzione 0,2. Con 50 ms di ritardo: prima 4,3, ora 0,4. Sull'Esperto erano 0,05-0,3. Il ritardo vero sul suo iPhone non è misurato.

- [ ] da chiedere: se succede ancora. Resta il caso del taglio troppo di traverso (fra 67,5° e 112,5° dalla freccia): il gioco lo ignora senza
  dire niente. Idea: registrare nell'app, per ogni nota persa, il motivo (tardi, storto, lontano, nessun tocco).

## 60 fotogrammi al secondo, non 120 (deciso dal cliente il 25 dicembre 2026)

Il limite è del motore web di iOS (`PreferPageRenderingUpdatesNear60FPSEnabled`, acceso di serie), non del gioco. Nell'app si toglierebbe solo
con una funzione privata di Apple, rischiosa per l'App Store, oppure riscrivendo la grafica in nativo. Proposta una prova: «Restiamo a 60».
Lo stesso giorno, più tardi: vuole l'app nativa, ma a gioco finito e quando lo dirà lui: `IOS-NATIVO.md`. Intanto una prova a 120 a parte, «Party 120».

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
| chiptune · Pixel Rush (24 dicembre, 1.2.9) | fatta | fatta | fatta | fatta |
| afrohouse · Marimba Moon (24 dicembre, 1.2.9) | fatta | fatta | fatta | fatta |
| happyhardcore · Sugar Rocket (25 dicembre, 1.4.0) | fatta | fatta | fatta | fatta |
| cybermetal · Chrome Riot (25 dicembre, 1.4.0; Facile e Medio ritoccati nella 1.4.1) | fatta | fatta | fatta | fatta |
| jerseyclub · Rubber City (25 dicembre, 1.4.0) | fatta | fatta | fatta | fatta |
| drumandbass · Night Circuit (25 dicembre, 1.4.0) | fatta | fatta | fatta | fatta |
| bigbeat · Heavy Traffic (26 dicembre, 1.6.0) | fatta | fatta | fatta | fatta |
| hardstyle · Iron Sunrise (26 dicembre, 1.6.0) | fatta | fatta | fatta | fatta |
| electrohouse · Stampede (26 dicembre, 1.6.1) | fatta | fatta | fatta | fatta |
| psytrance · Acid Euphoria (26 dicembre, 1.6.2) | fatta | fatta | fatta | fatta |
| lostcartridge · Lost Cartridge (26 dicembre, 1.6.3) | fatta | fatta | fatta | fatta |

- [x] parere del cliente sull'Esperto (25 dicembre 2026): riesce a finire le canzoni senza fallire, vuole un gradino in più «per i super pro
  che sia veramente da fuori di testa»
- [x] **Esperto+** per tutte le dodici canzoni (25 dicembre 2026, versione 1.5.0; regole: `MAPPING.md` §3.11)
- [ ] parere del cliente sull'Esperto+: nessuno l'ha ancora giocato, è controllato solo da misure e simulazioni

| Esperto+ | livello | tagli (Esperto) | al secondo | nei 4 s più fitti | il passaggio forte (battute contate da 0) |
|---|---|---|---|---|---|
| phonk1 · Midnight Cowbell | 13 | 495 (374) | 5.9 | 8.5 | 44–46: cerchi interi, prima con un pollice poi con due |
| synthwave · Neon Horizon | 12 | 495 (349) | 5.6 | 7.5 | 38–39: raffica di 31, ogni pollice disegna una stella |
| moombahton · Tropic Voltage | 11 | 593 (459) | 5.0 | 6.2 | 48–50: il dembow a zig zag, da una parte, dall’altra, insieme |
| nudisco · Mirrorball Fever | 13 | 503 (350) | 5.9 | 8.0 | 38–41: dal piano al soffitto a ogni ottavo |
| dubstep · Gravity Bloom | 13 | 549 (338) | 6.1 | 8.8 | 48–51: le fauci, i due pollici si aprono e si chiudono sul basso |
| phonk2 · Ghost Drift | 13 | 518 (362) | 6.1 | 7.8 | 44–47: la coda che sbanda |
| chiptune · Pixel Rush | 13 | 742 (492) | 6.3 | 8.8 | 73–74: ruote dentate, un pollice ogni 2 e l’altro ogni 3 |
| afrohouse · Marimba Moon | 13 | 605 (433) | 5.9 | 8.2 | 49–51: l’elica, raffica di 28 |
| happyhardcore · Sugar Rocket | 13 | 622 (436) | 6.2 | 8.8 | 67–72: scala, ali, muro di 15 tagli in 1,4 s |
| cybermetal · Chrome Riot | 13 | 801 (509) | 6.5 | 9.0 | 77–80: doppia cassa con un pollice, poi un otto sdraiato, poi insieme |
| jerseyclub · Rubber City | 13 | 681 (481) | 6.1 | 8.0 | 56–59 e 64–65: la doppia stella sui cinque colpi |
| drumandbass · Night Circuit | 13 | 580 (381) | 6.1 | 8.5 | 56–57: cinque terzine lanciate da un pollice all’altro |
| bigbeat · Heavy Traffic | 13 | 829 (587) | 6.2 | | 68–71: l’ultimo drop, che sterza a ogni battuta |
| hardstyle · Iron Sunrise | 12 | 774 (557) | 5.7 | 8.5 | 83–86: l’alba, i due pollici cantano la melodia insieme e i raggi salgono |
| electrohouse · Stampede | 11 | 705 (543) | 5.2 | 7.3 | 72–75: doppie ogni due terzi, falcate da cavallo |
| psytrance · Acid Euphoria | 13 | 813 (580) | 6.0 | 8.5 | 68–71: gli ingranaggi, un pollice gira ogni 2 sedicesimi e l’altro ogni 3 |
| lostcartridge · Lost Cartridge | 12 | 518 (352) | 5.4 | 7.3 | 40–43: il «codice segreto» ↑↑↓↓←→←→, prima da solo e poi sull'ultimo drop |

Punti da guardare quando il cliente prova (ritocchi già pensati, battute contate da 0):

- bigbeat Facile 40-46: il riff più bello ha solo due tagli a battuta; se sembra vuoto, Medio 0 4 7 9 12 e Facile con il 4. Difficile 48:14-49:00:
  un pollice poi l'altro, da provare. Esperto+ 68-71: i due cubi si spostano dalla stessa parte (le frecce no): dire se piace
- hardstyle Esperto+: al limite del morbido per un giocatore bravo; se serve più duro, doppie incrociate in 45-52. Medio: se stanca, togliere il 14 in 16, 24, 40, 48
- psytrance: ascoltare la giunta a 74,0 s (1:14). Medio 59:12-60:0 (1:40): due doppie a 0,41 s, il punto più duro; se non riesce, alleggerire 59:12
- electrohouse: il galoppo comincia alla battuta 24 (0:45). Esperto (liv. 8) ed Esperto+ (11) sono i più morbidi del gioco: in terzine ci sono tre posti
  per tempo e non quattro, ma i limiti di densità ne contano quattro; se il cliente li vuole più duri, prima un limite apposta per le terzine.
  Provare i due tagli rapidi dello stesso pollice (0,15 s) in 32-49 dell'Esperto+, soprattutto alla 35. Ultimo drop 69 e 73: ritmo diverso dal primo galoppo, voluto

- lostcartridge: Difficile (307 tagli) ed Esperto (352) sono vicini, perché il brano ha pochi suoni forti e il limite di densità è pieno. Se il gradino
  non si sente, alleggerire il Difficile (scende a livello 6). Medio 20:00 pollice destro: due doppie a un tempo di distanza, il punto più duro.
  Esperto+: il codice ↑↑↓↓←→←→ deve restare unico in 40 e 42, non ripeterlo se si ritoccano 8, 10 o 22
- le quattro canzoni del 25 dicembre sono controllate solo da misure e simulazioni, nessuno le ha ancora giocate
- happyhardcore Esperto: 16 e 67-72 (doppie fitte nell'ultimo ritornello); il taglio sul 7 nei ritornelli A è su un suono debole
- cybermetal Difficile (3,27 tagli/s) e jerseyclub Difficile (3,26): i più pieni; nell'Esperto di cybermetal, 71:12 la chitarra al contrario resta senza tagli apposta
- drumandbass Difficile, 33 e 41: il riff a tre lascia il tempo per una battuta e mezza; Esperto, 6-7: i quarti di giro sono la prima cosa da semplificare
- synthwave Difficile (3,17 tagli/s) e phonk2 Difficile (3,24): i più pieni; in phonk2 togliere per primo il 12 del pollice destro in 16 e 18
- moombahton: il ritornello lungo può stancare, soprattutto in Difficile
- phonk2 Esperto, battuta 35: tre doppie in ottavi, la terza si legge male. Versione più facile:
  `2 I01, 6 O01, 12 I01 | 0 DI01, 4 O01, 8 I01, 10 O01, 12 I01`
- phonk2 Esperto, battute 31 e 43: 11 colpi subito dopo la pausa; se è troppo, togliere 3 e 7 (da provare)
- synthwave Medio, battute 28–31: il rullante non si taglia; se l'ultimo drop parte leggero, aggiungere il 12
- dubstep Esperto: la doppia sull'inizio della 52 e la cassa subito dopo il rullante in 23 e 35
- chiptune: negli ultimi drop i due pollici cadono insieme sul colpo; se è troppo, togliere una doppia per battuta
- afrohouse Difficile (3,25 tagli/s), battute 20–27: quasi otto battute senza un vero respiro; se stanca, in 23 lasciare solo `0 DI01, 5 UO01`
- afrohouse Esperto: le due rullate lunghe (1:23 e 1:38) e gli ottavi con un pollice solo in 45 e 49
- telefono in verticale: negli Esperto di phonk2 (18) e dubstep (12) alcune frecce si scoprono tardi

## App per iPhone: provata sul telefono (24 dicembre 2026, versione 1.2.8)

Il cliente ha dato il via al progetto («Prepara il progetto»), non ancora a campagna, pagamenti, account a pagamento e invio allo store.
Tutto in `app/` (guida per lui: `app/LEGGIMI.md`): lo stesso gioco in un guscio Swift scritto da noi, con la vibrazione sui tagli.
Niente Capacitor: sul Mac servirebbe altro da installare, e la sua vibrazione non tiene il motore pronto.

- [x] installata sul suo iPhone Air dal suo Mac: «si apre, funziona»
- [x] vibrazione: «va benissimo, è una bomba» (numeri in cima a `js/native.js`: non toccarli senza motivo)
- con l'account Apple gratuito l'app scade dopo 7 giorni: va reinstallata dal Mac
- [ ] poi Android: Core Haptics non c'è, la vibrazione va rifatta (`VibrationEffect`, i telefoni economici vibrano 40 ms e più)

Da sapere: 60 fotogrammi al secondo anche sugli iPhone a 120 Hz, 30 in Risparmio energetico (limite di WebKit). Gli iPad non vibrano.
Prima degli store: via le canzoni vecchie e i nomi di altri giochi dai commenti in `js/`; avviso e opzione per i lampi; nome definitivo dell'app.

## Più avanti (non iniziare senza il via del cliente)

- app per Android, campagna, versione completa a pagamento, 20–25 canzoni (elenco e prompt: `CANZONI.md`)
- idee emerse: prova guidata del ritardo audio, «Riprova da qui» dopo un fallimento

## Menu: si riparte (26 dicembre 2026, terza tornata) — nel gioco non toccare niente finché non sceglie
Provato il menu tutto a tagli qui sotto, il cliente dice: **troppo tagliare**, concetto da rivedere. Il taglio resta solo in due punti: schermata d'inizio, e avvio della
canzone (dopo aver scelto album, brano, difficoltà, sentito l'anteprima e visto il punteggio). Tutto il resto si tocca e si scorre. Restano valide: anteprime, niente
tagli dal bordo sinistro, gesto indietro dal bordo, fine canzone con Riprova / Prossima / Brani / Album. Mostrate quattro impostazioni, si aspetta la scelta.

Le quattro: 1 Tutto insieme (album in fila, sei brani, difficoltà, record e cubo in una schermata), 2 Copertine (album da sfogliare → sei brani → scheda del brano), 3 Una alla
volta (ogni brano a tutto schermo, si scorre in su), 4 Giradischi (disco da girare, cubo al centro). Consiglio nostro: album come nella 2, brani come nella 1. Prototipo: artefatto
«Menu Party Tunnel, quattro idee»; copia del codice in `docs/prototipi/menu/` (le copertine disegnate per i venti album sono in `covers.js`). Punteggi inventati.

**Scelta dell'utente (26/12): la 1, «Tutto insieme»**, rifinita così: titolo «Album» con il tasto «Mostra tutti» e le impostazioni, album grandi, brani che scorrono, difficoltà
uguali, cubo in basso a destra. Il taglio va **verso destra**: verso il basso, vicino al bordo, fa scattare «Accesso facilitato» (Reachability) dell'iPhone. Pronta anche coricata e
su iPad. In `docs/prototipi/menu/` ora c'è questa versione (le altre tre sono nella storia di git). Si aspetta l'ok per portarla nel gioco.
Da verificare sul telefono: se lo stesso gesto scatta anche mentre si gioca, con le note basse da tagliare in giù (l'app chiede già a iOS di rimandare i gesti dei bordi).

**Campagna e pratica (chieste dall'utente il 26/12, nel prototipo; si aspetta il suo parere):**
- chiesto da lui: campagna nel gioco completo; pratica nei brani con velocità ridotta o aumentata, solo le note di un colore, inizio e fine del tratto, ripetizione. **Mai nominare la
  mano nei testi**: si dice «solo rosse» / «solo blu».
- proposto da noi: la schermata iniziale ha due cubi, Campagna e Brani (nessuna schermata in più); «Pratica» è un tasto accanto al cubo nei brani, non una modalità a parte; velocità
  50–150 %; tratto agganciato alle battute (`downbeats`) con scelte rapide dalle `sections`; «dove sbagli di più» (servono gli errori per battuta salvati a fine brano); «accelera da
  sola» +5 % a giro pulito; niente sconfitta e niente record; a fine brano «Allena dove hai sbagliato di più»; le stesse regole possono diventare gli obiettivi delle tappe.
- da decidere: cambiando velocità cambia anche il tono (come nel prototipo) oppure lo si tiene fermo (più lavoro, può suonare un po' artefatto). Nel motore: `audio.play` ha già
  `offset`; mancano `playbackRate` nell'orologio, la fine del tratto e il conto alla rovescia prima di ogni giro.
- la campagna nel prototipo è solo uno schizzo del posto che avrà.

**Risposta dell'utente (26/12):** pratica approvata («dove sbagli di più», sezioni, accelera da sola: il giro è il tratto scelto); **no** ai tasti di velocità mentre si suona. No ai due
cubi all'inizio: la prima schermata ha un solo cubo «Gioca» con il cenno del taglio, poi si entra negli album; **in alto due linguette, Album e Campagna** (quella non attiva piccola e
opaca). «Mostra tutti» è ora un'icona accanto alle impostazioni. Ogni schermata deve avere senso in verticale e in orizzontale (campagna: percorso in su da dritto, di lato da coricato).
Tutto poi va rifatto nativo per iOS: niente nei menu che non si possa fare lì. Sta guardando questa versione; se va bene si passa al gioco vero.

## (superato) Menu nel tunnel (idea del cliente, 26 dicembre 2026) — SOLO PROPOSTA, nel gioco non toccare niente finché non dà il via
Le schermate stanno una dietro l'altra nel tunnel; una schermata è solo le sue icone, **senza cornice**. Si sceglie tagliando un cubo con la freccia: si taglia
**solo il cubo**, con l'animazione di taglio della partita, e si vola avanti fino alle icone dopo. Indietro: le icone di prima tornano già intere.
Percorso: avvio («Taglia per iniziare») → Album → canzoni → difficoltà (tagliarla fa partire). Se si tocca: schermo scuro, dito finto, «Non toccare: taglia!».
Fine canzone, quattro cubi: Riprova, Prossima, Album (quello della canzone), Menu (tutti gli album).
Indietro: tasto in alto a sinistra **e gesto dell'iPhone dal bordo sinistro**, che segue il dito (nel gioco; nella prova è spento, `EDGE` in main.js).
Proposte nostre: si tocca solo per indietro, pausa e impostazioni; negli elenchi le frecce sono solo di lato, così su e giù scorre;
cubo «Continua da dove eri» in cima agli album. Prova giocabile: artefatto «Menu nel tunnel, prova» (usa js/render del gioco, stanze disegnate in 3D e non in HTML).
Decisioni del 26 dicembre, seconda tornata: i cubi arrivano **sfalsati e in ordine casuale** (mai a onda dall'alto in basso) e si stampano uno alla volta; passaggio
rapido (0,55 s, ultimo cubo a 0,78 s); al tocco solo la parola «Taglia» e il disegno; fine canzone: Riprova, Prossima, **Brani** (canzoni dell'album), **Album** (tutti).
**Nessun taglio può partire dal bordo sinistro** (lì c'è il gesto indietro): niente frecce verso destra nella metà sinistra dello schermo.
Anteprime (approvate): in Album e nell'elenco delle canzoni la musica parte da sola e gira ogni 12 s circa, il cubo che suona batte a tempo; toccare un cubo lo fa
sentire e resta su quello; tagliarlo lo sceglie e nelle difficoltà la musica continua. In questi due elenchi toccare non mostra «Taglia»: il taglio si disegna ogni tanto sul cubo che suona.
