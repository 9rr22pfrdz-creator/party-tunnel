# Da fare / da ricordare

## Maratona, online dalla 1.10.0 (29 dicembre 2026)

Chiesta dal cliente: le canzoni tutte di fila, «magari con dei mix tra una e l'altra», l'ambientazione che cambia, punteggio più alto possibile. Non infinita: ha una fine e un punteggio perfetto «a cui aspirare».
Si perde più facilmente che in una canzone normale ma non al primo errore; ogni errore azzera il moltiplicatore. Regole e funzionamento: `SPEC.md`, «Marathon»; numeri in `MARATHON` (`js/config.js`).

- In alto Album, Campagna, Maratona: la fila scorre e sul telefono la terza parola si vede a metà e sfuma (richiesta sua, perché nessuno se la perda).
- **Quando si aggiunge una canzone**: metterla nell'ordine di `songs.json` → `marathon` e **alzare `edition`** (un controllo lo ricorda).
- **Tutto ciò che è online si fa per ultimo** (deciso dal cliente il 29 dicembre 2026): classifiche della maratona, una per difficoltà, multiplayer online e magari multiplayer locale, «se si potrà fare»,
  quando il gioco è finito e sta per uscire. Fino ad allora non proporre servizi né account. Appunti per quel momento: serve un servizio esterno (idea: Cloudflare Workers + D1) e un account del cliente; solo un soprannome, niente dati personali;
  il punteggio va controllato dal servizio (mai fidarsi del telefono): massimo possibile per brano raggiunto, durata vera della corsa. Prima di aprirle: soprannomi offensivi, informativa sulla privacy, età.
- Prima prova del cliente (29 dicembre 2026): Esperto, arrivato alla seconda canzone, 4 errori e corsa finita: «mi sembra che funzioni, per ora ci può stare».
- Dalla 1.10.1 nei menu lo sfondo cambia nell'istante in cui si tocca una canzone (chiesto da lui): un solo shader con la prima figura di ogni canzone (`front` in `js/render/scenery.js`), senza dissolvenza.
- Ancora da capire giocando: quanto è dura (tacche, quanti tagli per riaverne una) e come suonano i passaggi. I giocatori finti non sbagliano a grappoli come le persone: i numeri vengono da un conto a parte
  (chi sbaglia 1 nota su 100 arriva di solito alla 3ª–5ª canzone, 1 su 250 alla 10ª, finirla è raro).
- **Campagna** (ne ha parlato lui il 1 gennaio 2027, poi messa in pausa: prima la velocità dei cubi, vedi sotto). Scopo: insegnare a giocare. Chi l'ha provato non riesce quasi a fare Medio:
  Facile deve andare bene per tutti, Medio dopo 10–15 minuti, Difficile dopo un paio d'ore. Percorso di canzoni, ognuna con una sfida da superare per aprire la successiva; capitoli; almeno qualche ora.
  Bozza in `docs/prototipi/campagna/`: le 53 tappe di quattro capitoli (`tappe.mjs`), provate da giocatori simulati (`prova.mjs`, risultati in `numeri.json`: circa 3 ore per una persona media). Lui non l'ha ancora vista.
- **Velocità dei cubi** (chiesto il 1 gennaio 2027, viene prima della campagna): in Beat Saber cambia da canzone a canzone anche a parità di difficoltà; da noi è una sola per difficoltà.
  Ricerca fatta (`MAPPING.md` §4.4): la sceglie chi fa la mappa, soprattutto in base a quante note ci sono. Rallentare non fa stare più note, ma le avvicina e la canzone sembra più piena. Pagina di prova «Party Tunnel, velocità dei cubi» (`docs/prototipi/velocita/`, da −40% a +20% su quattro canzoni).
  **Nel gioco dalla 1.11.0, su tutti e cinque i livelli** (1 gennaio 2027: «è da tenere in conto anche per le altre difficoltà»): la velocità viene scritta da sola con la mappa (`lead_of`, `MAPPING.md` §4.4). Resta: il suo parere con il telefono in mano.
- **Il suono del taglio** (chiesto da lui il 1 gennaio 2027: «senza la vibrazione non si percepisce nulla… una cosa molto poco percettibile»). Il primo, un tic acuto portato sul tempo della nota (1.11.1), è stato **bocciato**. Le sue regole, nel gioco dalla 1.11.2:
  **uguale per tutti i cubi**; **nell'istante in cui il giocatore taglia**, come se lo facesse il cubo («se lo fa fuori tempo sono affari del giocatore»: mai spostarlo sulla battuta); **grave, l'idea di un colpo contro il cubo**. `BLOW` in `js/audio.js`, appena sopra la musica di quel momento.
  Niente con le cuffie senza fili, dove arriverebbe tardi. Impostazioni: spento, leggero (di partenza), forte. Mai sentito da chi l'ha scritto: timbro e livello li decide lui con le orecchie.
- **Le mappe rifatte con regole nuove** (chiesto il 1 gennaio 2027: «va a tempo o tagli note a caso?», «la melodia viene completamente ignorata», «c'è ancora un colpo che il giocatore non taglia»). Guida passo per passo: **`docs/CHARTING.md`**, da leggere prima di toccare una mappa.
  - Fatto: l'ultimo colpo si taglia in tutte le 19 canzoni (note nuove in Neon Horizon, Mirrorball Fever, Rubber City, Gravity Bloom, Night Circuit, Pixel Rush; code dell'audio accorciate in Acid Euphoria, Amber Coast, Heavy Traffic). Strumenti: `tools/tune.py` (trascrive la melodia), `tools/ear.py` (dice se una mappa suona come la canzone).
  - Prova: Iron Sunrise e Mirrorball Fever rifatte su tutti i livelli, online dalla 1.12.0; provate dal cliente: «siamo già a un buon livello». **Aspetta il suo sì per le altre**, nell'ordine della pagella in fondo a `CHARTING.md`.
  - **Livelli alti** (chiesto il 1 gennaio 2027, dopo aver provato le prime due: «aumentando il numero di note… tante sembrano un pochino messe a caso… applica tutto anche a tutte le altre difficoltà», «siamo già a un ottimo livello, però possiamo arrivare alla perfezione»).
    Confronto fra 110 mappe amate e 138 bocciate: da noi troppe battute tutte diverse, non troppe note. Regole nuove in `CHARTING.md`, passo 3b; strumenti nuovi `tools/thumbs.py` (dal piano alla partitura) e i fogli della melodia scritti a mano (`tools/tunes/`).
    Prova: **Pixel Rush** rifatta su tutti e cinque i livelli, online dalla 1.13.0, riletta da due lettori indipendenti. Aspetta il suo parere. Poi le altre 16, e un ripasso dei livelli alti di Iron Sunrise e Mirrorball Fever.
  - **Sei livelli, prova su Pixel Rush** (online dalla 1.14.0). Il cliente, 1 gennaio 2027: regole nuove approvate («molto meglio a livello di ritmo»), ma tutti i livelli «un pochino troppo semplici»; vuole un livello sopra Esperto+ e una sfida vera anche per i più bravi del mondo.
    Nuovo **Insane** (nome provvisorio) e Medio, Difficile, Esperto, Esperto+ più pieni; Facile fermo. Tagli al secondo: Medio 2,0 → 2,4, Difficile 3,2 → 3,7, Esperto 3,9 → 4,9, Esperto+ 5,0 → 6,5, Insane 7,7. Regole: `MAPPING.md` §3.14, `CHARTING.md` passi 3 e 3b.
    **Approvato dal cliente la sera del 1 gennaio 2027** («ok, ci siamo… procediamo pure con le altre»), con il suo consiglio di metodo: prima il livello più difficile con tutte le note, poi gli altri togliendo.
  - **Fermo tutto, 2 gennaio 2027.** Il cliente ha provato le canzoni su sei livelli: troppe note, «tutte dritte, mezze coperte», difficili ma non belle. «Non vengono fatte così perché quelle così non piacciono.»
    Studio nuovo su una quarantina di mappe amate e regole nuove: `MAPPING.md` §3.15. **Gravity Bloom rifatta da zero** su sei livelli, online dalla 1.19.0 (tagli: 134 · 178 · 258 · 328 · 398 · 494, prima 134 · 228 · 324 · 434 · 540 · 604).
    Se piace vanno rifatte tutte così, se non piace si cerca un'altra strada («altrimenti cerchiamo un'altra soluzione per mappare bene i pezzi»).
    **Provata, 2 gennaio 2027:** «abbastanza piacevole, bella, forse un po' troppo facile», ma va bene che alcune canzoni siano più facili di altre. Chiede di ricontrollare le fonti e **altre 2 di prova**.
    Fonti ricontrollate per genere, regole nuove in `MAPPING.md` §3.16 (quanti tagli dipende dal genere; i picchi e la calma; mani larghe anche nei momenti pieni; la melodia si copia). **Night Circuit e Pixel Rush rifatte**, online dalla 1.20.0 (tagli: 138 · 205 · 288 · 374 · 502 · 630, prima 136 · 224 · 360 · 478 · 610 · 712; e 168 · 248 · 352 · 430 · 561 · 750, prima 166 · 284 · 429 · 577 · 761 · 895).
    Il cliente, subito dopo: «Fanne altre 2». **Neon Horizon e Chrome Riot rifatte** con le stesse regole, online dalla 1.21.0 (tagli: 109 · 178 · 242 · 314 · 368 · 456, prima 122 · 216 · 314 · 388 · 456 · 506; e 165 · 267 · 414 · 506 · 642 · 792, prima 180 · 298 · 472 · 606 · 802 · 916).
    **Provate, 2 gennaio 2027:** «abbiamo trovato, sembra, delle regole giuste… quelle che ho fatto adesso mi sembra che andassero bene». Via libera per le altre 14, «ma non voglio che facendone 14 insieme scenda la qualità».
    **Le altre 14 rifatte**, a coppie, online dalla 1.22.0. Tagli prima → dopo, sei livelli (– = Insane non c'era): Heavy Traffic 194 · 330 · 482 · 658 · 806 · 940 → 164 · 284 · 392 · 505 · 639 · 745; Stampede 190 · 312 · 498 · 592 · 684 · 796 → 166 · 292 · 398 · 518 · 592 · 662;
    Acid Euphoria 200 · 324 · 496 · 670 · 854 · 988 → 178 · 294 · 422 · 542 · 666 · 780; Iron Sunrise 204 · 324 · 445 · 557 · 775 · – → 182 · 318 · 422 · 532 · 622 · 729; Sugar Rocket 149 · 230 · 329 · 436 · 622 · – → 128 · 220 · 320 · 400 · 501 · 610;
    Paper Comet 128 · 200 · 301 · 386 · 560 · – → 112 · 196 · 278 · 344 · 435 · 522; Midnight Cowbell 130 · 190 · 268 · 374 · 495 · – → 106 · 171 · 247 · 328 · 384 · 457; Ghost Drift 133 · 193 · 274 · 362 · 518 · – → 106 · 174 · 250 · 332 · 398 · 456;
    Rubber City 160 · 278 · 420 · 558 · 692 · 784 → 134 · 264 · 348 · 458 · 566 · 654; Lost Cartridge 138 · 242 · 336 · 428 · 526 · 592 → 130 · 192 · 266 · 330 · 400 · 466; Tropic Voltage 160 · 266 · 412 · 484 · 546 · 602 → 138 · 254 · 332 · 430 · 500 · 564;
    Marimba Moon 148 · 228 · 333 · 433 · 605 · – → 118 · 210 · 294 · 370 · 462 · 530; Mirrorball Fever 138 · 195 · 277 · 356 · 507 · – → 104 · 178 · 248 · 310 · 394 · 442; Amber Coast 189 · 332 · 471 · 609 · 800 · – → 186 · 326 · 447 · 560 · 683 · 789.
    **Aspettano il suo giudizio**: finora le hanno provate solo giocatori simulati. Da chiedergli anche: alzare i picchi di Gravity Bloom con le regole nuove? Poi: rifare i conti della campagna con le mappe nuove e fargliela vedere.
    La visuale è a metà strada fra quella vecchia e quella della 1.18.0 (`RISE` in `js/render/layout.js`): anche questa aspetta il suo parere, e non si cambia più senza chiederglielo.
  - *Superato dalla 1.22.0 (riga sopra).* **Le altre 18 canzoni su sei livelli** (un autore per canzone con `CHARTING.md`, poi una rilettura). Ordine: Heavy Traffic, Night Circuit, Chrome Riot, Lost Cartridge, Gravity Bloom, Tropic Voltage, Neon Horizon, Stampede, Rubber City, Acid Euphoria, Marimba Moon, Midnight Cowbell, Amber Coast, Ghost Drift, Sugar Rocket, Paper Comet, Iron Sunrise, Mirrorball Fever.
    **Fatte**: Pixel Rush (1.14.0); Heavy Traffic, Night Circuit, Chrome Riot (1.15.0); Lost Cartridge, Gravity Bloom, Tropic Voltage (1.16.0); Neon Horizon, Rubber City, Stampede (1.17.0).
    Nessuna è stata ancora provata da una persona: solo giocatori simulati. In queste il giocatore simulato medio prende il 90-92 % su Esperto+ (bersaglio 75-90): un filo morbido.
    **Stampede** ha il tempo in tre da metà in poi: due pollici che si alternano fanno al massimo 6,7 tagli al secondo, quindi Insane resta a 5,8 e il medio prende il 93 %.
    **Canzoni lente** (Tropic Voltage 104 BPM, Lost Cartridge 113): due pollici in ottavi danno al massimo 7 tagli al secondo, e Insane viene più facile che altrove (Tropic Voltage 5,1 al secondo, il medio prende il 98 %). Se al cliente sembra poco, la strada è lasciare a un pollice due sedicesimi di fila (0,145 s, oggi il minimo è 0,165) su Insane.
  - **Da decidere con lui**: se la difficoltà è giusta canzone per canzone; i nomi («Esperto+» viene da Beat Saber: proposta Facile, Medio, Difficile, Esperto, Maestro, Insane; «Impossible» sconsigliato); come si apre Insane (proposta: finendo Esperto+ di quella canzone; ora è aperto a tutti).
  - Non letto: Reddit (bloccato da qui). I sottotitoli dei 23 video-guida sono stati letti con il suo permesso.

## Aspetto nuovo: stile «Flash», nel gioco online dalla 1.8.0 (29 dicembre 2026)

- **Il tempo del taglio, scelto dal cliente il 29 dicembre 2026. Online dalla 1.9.0** (prova: `docs/prototipi/tempo/`, tempi nuovi e quelli della 1.8.0 a confronto, con il codice vero del gioco).
  - Perché: su una sua registrazione (Paper Comet, Esperto, 118 tagli, nessun errore) tagliava in media 0,04 s prima della battuta, un metro e mezzo più dentro.
  - La battuta cade 1,54 m prima del vetro (`WORLD.HIT_Z`), nello stesso punto dello schermo in tutti i livelli: cubi e righe del pavimento insieme. I cerchi del tocco e la fine del taglio restano dov'erano.
  - Il taglio comincia a metà fra il vecchio inizio e quello «un po' prima» della prova (`DIFFICULTY`, tempi contati dalla battuta); il cubo si accende di conseguenza. Nel primo 15 % di quel tempo un taglio dal lato sbagliato non conta (`HIT.BAD_CUT_EARLY`): era la coda del taglio prima.
  - EARLY e LATE al posto dei punti nell'ultimo quarto verso i bordi (`SCORING.WORD_FROM`); i punti valgono lo stesso. In inglese in tutte le lingue.
  - Centro e tempo si misurano sul più vicino fra il cubo come si vede e il suo cerchio sul vetro.
  - Giocatori finti contro la 1.8.0: uguale o meglio a tutti i livelli, anche in uno inventato (Esperto+ più veloce di un quarto, finestre 0,10 / 0,126 s: prova in `tests/run.mjs`). Quattro note in tre mappe (jerseyclub Medio e Difficile, drumandbass Esperto+) possono essere prese un po' presto da una passata lunga dell'altro pollice: solo avvisi.
- **Il taglio, prove del 29 dicembre 2026** (`docs/prototipi/taglio/`, fuori dal gioco): il tratto del giocatore con un po' di profondità. Un segno solo, quello del dito, che è la punta della lama: entra appena nel corridoio, con una lastra di luce fra sé e il vetro, e si spegne lì (`lancio.js`: Lancio e Lancio lungo, tre profondità; oggetto vero della scena, disegnato sopra i cubi). **Solo estetica**: dove e quando un cubo si taglia resta quello del gioco (`js/game/session.js`), deciso dal cliente. Scartati: la mezzaluna d'aria (due segni, e si apriva di lato), il tratto che vola in fondo al corridoio (troppo lontano), i cubi presi a distanza. Si decide con il cliente quale portare nel gioco. `sh docs/prototipi/taglio/pagina.sh CARTELLA` raccoglie la pagina (prima `python3 docs/prototipi/taglio/prepara.py` per i pezzi di canzone). **Chiuse dal cliente il 29 dicembre: il taglio resta com'è nel gioco.**
**Fatto, per tutte le 19 canzoni.** Temi, figure e come si aggiunge una canzone: `docs/TEMI.md`. Scelte sue del 29 dicembre: cubo **Piatto** che si accende **con lo scatto finale**, «puoi tagliare quando è acceso», freccia sempre bianca;
sfondo che **cambia da solo**, al drop **uno per mappa**; taglio di **una misura sola, per sempre** (quella appena sopra la minima, `POWER` in `js/render/cuts.js`): al massimo della combo era troppo largo. Contorno è nelle impostazioni («Cubi»).
Avviso sui lampi al primo avvio e una riga fissa nella prima schermata, in 14 lingue. Pratica: «solo arancioni / solo azzurre».

Resta: il suo parere giocando; **app a 120** sull'iPhone (fluidità, calore e microscatto mai visti su un telefono vero con questo aspetto); i tempi nuovi del taglio (1.9.0), mai provati in mano; **l'icona: il cubo è scelto** (29 dicembre 2026: azzurro, tagliato in due), **lo sfondo no**: viola, rosa e arancio a raggi non gli piacciono, ha chiesto disegni diversi. Pagina nuova con 18 sfondi presi dalle figure del gioco in 9 colori (`sfondi.py`, `sfondi.cjs`, `fogli.py`), si aspettano numero e colore. Prima c'erano quelle di `docs/prototipi/icone/` (gli piace la 1, ha chiesto di vederla col cubo azzurro: 11, 12, 13) (`python3 icone.py CARTELLA`; pagina «Icone di Party Tunnel»): quella di adesso per il cliente non riflette lo stile del gioco. Scelta quella, va in `assets/icons` e in `app/ios/PartyTunnel/Assets.xcassets`; «flash ridotti»; icona nuova.
Lampi contati sul gioco vero: quasi tutte le canzoni entro 3 al secondo, 4 a tratti in Heavy Traffic, Chrome Riot, Night Circuit, Stampede, Mirrorball Fever, Paper Comet, Ghost Drift, Acid Euphoria e Iron Sunrise (rossi). Prima degli store serve uno strumento vero.

Quello che segue è la storia di come ci si è arrivati (prototipo).

Il cliente (27 dicembre 2026) trova il gioco bello ma troppo somigliante, a vedersi, al gioco per visore che lo ha ispirato. **Il gioco non si tocca** finché non sceglie. Il 28 dicembre ha visto i mondi illustrati: troppo pastello e semplici, troppe cose che distraggono. La sua idea è lo **spazio**: sempre scuro dietro, una navicella che passa accanto a pianeti, anelli, galassie, un buco nero, asteroidi; corsie stilizzate che riprendono la luce di ciò che c'è attorno; contrasto pieno sulle note.

- Prototipo in `docs/prototipi/aspetto/`: `kit.js` (disegno, strada che curva), `note.js` (blocchi e loro colori), `mondi/spazio.js` (quattro viaggi: Terra, anelli, buco nero, galassia), gli altri `mondi/` (illustrati, uno per album, con le corsie smorzate), `prova.js` (la pagina: suona da sola o si prova con i pollici, con le regole vere).
- Blocchi per lo spazio: cristallo, cubo (bianco con freccia nera, chiesto dal cliente), satellite, capsula, meteora. I colori di sinistra, destra e freccia si scelgono nella pagina.
- `terra.png`: coste e luci delle città da Natural Earth (dominio pubblico).
- Il 28 dicembre lo spazio **gli è piaciuto molto** («è proprio come me lo immaginavo»): il tema è quello. Chiedeva più energia (i lampi della versione psichedelica), più viaggio (luci e detriti che passano) e sfondi più imponenti, senza esagerare. Nella pagina ci sono quindi tre versioni: **Calmo** (`mondi/spazio.js`), **Viaggio** e **Iperspazio** (`mondi/viaggio.js`, le stesse scene; cambia `uMode`).
- **Combo** (quarta versione, idea del cliente, 28 dicembre): l'iperspazio segue le note di fila (`ride`, `good`, `wrong` in `prova.js`). Piena velocità dopo 15 secondi senza errori a ogni livello, con uno scatto a ogni quarto; asteroidi fino a 5 volte più veloci, stelle fino a 12; i tagli mandano una lama di luce e un'onda più grandi con la serie. Un errore frena e toglie colore: «rallenti» lascia il 35 % della spinta (un secondo errore entro 6 secondi la azzera), «ti fermi» la azzera subito; si sceglie dal pulsante «Se sbagli». Le note arrivano sempre alla stessa velocità. Quando la pagina suona da sola sbaglia apposta due volte, per farlo vedere. Nelle canzoni intere i 15 secondi saranno forse pochi: da ritarare.
- Richieste del 28 dicembre, fatte nel prototipo e da portare nel gioco con il resto:
  - l'**onda dei bassi** è una cosa dello sfondo, non del corridoio (la cornice che veniva incontro non gli è piaciuta: lenta e messa a caso). È un colpo rettangolare e aperto che piega e illumina solo il cielo, veloce, con l'eco dietro (`wv` in `luce.js`, `boom` e `shake` in `prova.js`). Parte sui colpi di basso veri del brano, al massimo due per battuta, ognuno con la sua forza (`bass` in `prepara.py`); i momenti forti e la serie lo rendono più potente. L'onda dei tagli resta quadrata;
  - le scie corrono lungo le pareti dello schermo, centro libero, più rade al massimo; polvere e asteroidi arrivano dai lati; il **corridoio curva pochissimo** (vale anche per il gioco).
- **Un posto per ogni album** (sua idea). Nove pronti: Terra di notte, Anelli, Buco nero, Galassia (rifatta: spirale classica a tre quarti, `galassia.py`), e in `mondi/altri.js` e `viaggio.js` Terra e Luna, Mondo alieno, Anelli alieni, La stella, La nebulosa (`suolo.py`, `pilastri` in `dipingi.cjs`). Altre idee per gli album futuri: Marte con la tempesta di sabbia; Giove visto da vicino con i fulmini; Europa, crepe di ghiaccio e oceano che brilla sotto; due stelle che si scambiano fuoco; una pulsar che batte il tempo; una cometa seguita da dentro la coda; un cimitero di astronavi; una città costruita ad anello; una luna di cristallo; un pianeta di lava spezzato in due; due galassie che si scontrano; l'aurora vista da sopra; un oceano alieno di notte con creature luminose; il centro della galassia, pieno di stelle.
- **Blocchi**: le gemme gli piacciono ma tagliarle gli sembra strano, le gelatine no. Aggiunti `energia` (di partenza), `nucleo` (energia dentro una gabbia di metallo) e `materia` (schegge pressate, luce nelle crepe): tagliati, dentro bruciano. **Colori**: gli piacciono i due attuali e teme che cambiarli a ogni posto confonda chi gioca. Proposta: restano fissi, e il posto si riflette solo sugli spigoli; nel gioco, eventualmente, una coppia di colori scelta dal giocatore e uguale ovunque.
- `luce.js`: il cielo è dipinto oltre il bianco, poi alone, lampi, onda d'urto, colori che si separano; i blocchi sono disegnati dopo, nitidi. `drive` in `prova.js` decide velocità, scie e lampi dagli eventi della mappa (`build`, `drop`, `impact`, `fill`) e dai bassi.
- `cielo/*.webp`: dipinti una volta sola con `node dipingi.cjs CARTELLA nome,…` e `python3 dipingi.py CARTELLA`; `mappa.webp` (coste, città e strade vere, Natural Earth, dominio pubblico) con `mappa.py`.
- **Ritmo** (quinta versione, 28 dicembre; si apre per prima, `ritmo.js`). Il cliente: i blocchi nuovi «mi piacicchiano», ma troppo squadrati → angoli più tondi (`soft` in `note.js`). Senza iperspazio «troppo statico»: ha rivoluto i **quadrati luminosi in diagonale con gli angoli tondi** del gioco di prima, **alla velocità delle note**, e le particelle ai lati a velocità costante, solo un po' più numerose, **a gradini**, con la serie. L'**onda d'urto continua non gli piace**: solo **al drop**, grande: buio per una battuta di tempo, parete bianca che arriva sul colpo, lampo, tutto lo sfondo sbatte (`slam` e `rhythm` in `prova.js`).
- **Flash** (terza linguetta, `mondi/flash.js`, 28 dicembre): il cliente ha chiesto di studiare lo stile piatto, a lampi e cambi di colore di Geometry Dash, «non una copia… applicato nel modo giusto», guardando come si muove nel tempo e con la musica. Misurato sul filmato ufficiale (47 secondi, immagini contro audio): un colore riempie tutto e resta per molti secondi, scivolando piano di tinta; prima di un cambio lo sfondo cade nel nero; poi tre o quattro colori di fila, ognuno su un colpo (scarto 10–40 ms), e l'ultimo resta; sul tempo normale battono solo le forme bianche. Da lì vengono solo le regole; niente punte, ingranaggi, portali, facce o monete. Quattro livelli: Scatole, Vortice, Torri, Frecce; due blocchi: Piatto e Contorno. Corsie sempre nere, colori delle mani fissi. È anche molto più leggero da disegnare (50–60 ms contro 200 per immagine sul computer di prova).
- **Flash gli piace moltissimo** (28 dicembre: «spacca veramente tanto»), e lo spazio è un tema che ama da sempre: è indeciso. Chieste altre mappe Flash: ora sono nove, **una per brano**. Nuove: Pianeti, Voragine (buco nero), Spirale (galassia), cioè lo spazio disegnato con le regole di Flash; Labirinto e Onde (barre del suono e strisce che ondeggiano). Una mappa è una riga in fondo a `mondi/flash.js`: colori, disegni di sfondo (0–15), cornici (piene, solo angoli, trattini, due linee), come girano, pianeti ai lati. Dopo un drop il colore cambia ogni due battute e tutto pulsa a ogni battito.
- Domanda del cliente: sfondi per album o per brano? Proposta nostra, da confermare: **tutti e due**. L'album dà il tema (la famiglia di forme e il tipo di cornice), il brano la sua mappa: colori, ordine dei disegni, cambi sui momenti veri della canzone.
- **Terzo giro su Flash** (28 dicembre). «Mi piace un sacco, non so ancora se lo scegliamo».
  - **Scatti dei cubi**: errore vero della sola pagina di prova, non del gioco. Leggeva `currentTime` così com'è, che avanza a pezzi (fino a 20 ms sull'iPhone): i passi dei cubi andavano dallo 0 al 128 % di quello giusto. Ora `orologio.js`, come `js/audio.js`; in più toglie il ritardo dell'audio e usa l'ora vera di ogni tocco. Tolto anche il battito della misura dei cubi (4,5 % a ogni colpo): sembrava uno scatto. Punteggio e serie si riscrivono solo se cambiano.
  - **Taglio** (`taglio.js`): il cliente vuole che si ingrandisca **il suo taglio**, non un secondo taglio finto sopra. Un nastro solo, sul percorso vero del pollice: quando prende il cubo si allarga, comincia un po' prima del punto di partenza e sbuca oltre il dito, di più con la serie, poi si spegne in fretta. Tolte la lama finta e la riga di luce nello spazio.
  - **Blocchi**: di partenza quelli **vuoti** (`contorno`); i pieni (`piatto`) nel gioco saranno un'opzione.
  - **Pianeti interi in stile piatto: non lo convincono**; provato il pianeta mezzo fuori da un lato, con gli anelli che attraversano. I dettagli si decidono facendo i temi.
  - **Un tema per album e una mappa per brano: approvato** («mi piace tantissimo»). Temi proposti, da scegliere: Festa al tramonto (sole a fasce, palme nere, onde), Sala giochi (pixel, blocchi che cadono, labirinti), Città di notte (palazzi con finestre che si accendono, insegne, pioggia), Palco principale (casse, laser, muro di luci), Giungla segreta (foglie giganti, occhi nel buio, maschere di pietra), Castello stregato (archi, candele, vetrate, fulmini), Stazione spaziale (oblò, corridoi, stelle in corsa, pianeti solo a pezzi), Inseguimento (strada, frecce, fari, tunnel).
- **Il microscatto esiste** (film del cliente, 28 dicembre, 999 immagini a 60 al secondo). 139 immagini su 999 mostrate due volte (14 %), poi il passo dopo è doppio. Nelle 4 immagini prima di un
  taglio, quando il pollice si appoggia, è in ritardo il 32 %; subito dopo il taglio il 5 %; ai cambi di colore il 5 %: non sono i lampi. Tolte le immagini ripetute, i passi dei cubi sono regolari: l'orologio nuovo va bene.
  Il nostro lavoro è circa 1 ms per immagine (computer lento): il ritardo viene da come l'iPhone tratta il tocco. **Causa esatta da confermare.** Tentativo fatto: un foglio trasparente (`#glass`) prende i tocchi al posto della tela.
  A fine partita la pagina scrive «Immagini in tempo, sotto il dito, lavoro». Lo stesso controllo su un film qualsiasi: `tools/film_scatti.py`. **Prima di portare lo stile nel gioco: lo stesso film fatto nell'app a 120.**
- **Città di notte, quattro mappe astratte** (`mondi/flash.js`, disegni 16–27): Torri (finestre), Scie, Incrocio (una strada si muove e l'altra aspetta), Circuito (tunnel e linee ad angolo retto). Brani nuovi in `brani/`: `scie`,
  `incrocio`, `circuito`. Pianeti, Voragine e Spirale tolte dalla pagina (sono nella storia di git). Oltre 160 battute al minuto i colori cambiano la metà delle volte e passa metà delle cornici: Circuito faceva 8 lampi al secondo,
  ora di solito 2–4, 5 intorno al secondo drop. Le altre tre 3–4. Il cliente vuole giocarlo senza scatti per capire se è «un po' troppo» o «ci può stare».
- **Tunnel, deciso il 28 dicembre: durante la canzone non arriva niente addosso.** Le cornici che passavano sopra il giocatore erano troppo (parere suo e di un amico): tolte dal codice.
- **Il cambio lo fa l'ambientazione, non qualcosa che arriva contro** (deciso il 29 dicembre). Le forme che uscivano dai bordi della passerella (Onda, Ali, Nastri, Lame, Getti) non gli sono piaciute: tolte (storia di git, fa20b88).
  Lo sfondo si comporta in modo diverso a seconda del pezzo della canzone: `REGIA` e `lean()` in `mondi/flash.js`, per ogni mappa `regia: { calmo, drop, dopo }`. I modi: `fondo` (figura in fondo, com'era), `pareti` («mi piace molto»),
  `diagonali` («ha il suo perché»), `dietro` (pareti con lo sfondo che si vede in mezzo, chiesto da lui per curiosità), `piana` (tutto basso e scuro, per le parti calme). Nella **salita** le pareti si alzano di un gradino a ogni battito fino a
  chiudersi sopra la testa; al **drop** si spalancano. Lontano dai drop la scena nuova cresce dai bordi della passerella e spinge via la vecchia. Riga «Sfondo»: Cambia da solo, più ogni modo da solo.
- **Tocco leggero al drop** (`mondi/colpo.js`, al massimo due battute): Bianco e nero (piace sempre, anche il campo che si scurisce), Colpo unico («va bene, leggero», senza Ali), Incastro («abbastanza discreto»), Pila («un po' pesante»: ora nera con
  il bordo colorato, si accende solo l'ultimo quadrato). Uno per mappa: Torri e Onde Bianco e nero, Circuito e Vortice Colpo unico, Incrocio Incastro, Scatole Pila; Scie, Labirinto e Frecce solo lo sfondo. Per una canzone nuova: più la mappa è
  movimentata, più il tocco è leggero.
  Lampi, massimo in un secondo (28 e 29 dicembre): Torri 2, Scie 3, Incrocio 4, Circuito 4 al drop; 1–3 nei passaggi e nelle salite.
- I quattro brani di Città di notte nella pagina sono più lunghi (46–57 s): parte calma, salita, drop, dopo, secondo drop. Gli altri cinque sono ancora ritagli brevi.
- **Cubi che si accendono quando si può tagliare** (29 dicembre: nel gioco di prima il colore cambiava «in modo abbastanza drastico», con i cubi vuoti quasi niente; e «non mi è chiaro da quando a quando si può tagliare»).
  Dopo la prima prova: gli piace **tagliare quando il colore è cambiato** (regola `pieno`) e **in dissolvenza**; gli piace molto anche il cubo **Piatto**, scuro e morbido finché aspetta (ora la pagina si apre con quello; Contorno resta).
  **Freccia sempre bianca** (nera sul colore «confonde»): il cubo si accende con più colore, mai verso il bianco. Colori pieni: arancio `#ff8a00` e azzurro `#00b0dc`; il bordo prende il colore chiaro della stessa mano, giallo `#ffe42e` e menta
  `#3dffcf`, che si accende di scatto nell'istante in cui il taglio vale. Otto dissolvenze in `FILLS` (`note.js`): Tutto insieme, Con lo scatto finale, Dal centro, Dai bordi, Nel verso del taglio, A granelli, A strisce, A gradini.
  Tolti i riempimenti a bordo netto (storia di git, 6ef3b3b). **Si aspetta la sua scelta.**
  I tempi veri (`DIFFICULTY` in `js/config.js`): il taglio vale da 0,24 s prima a 0,20 dopo (Facile), 0,22/0,185 (Medio), 0,20/0,17 (Difficile), 0,165/0,145 (Esperto), 0,135/0,12 (Esperto+): sempre l'ultimo 12–14 % del corridoio. **Nel gioco
  online il colore comincia a cambiare molto prima** (0,65 s, cioè il 33–42 % del corridoio; 0,45 e 0,36 s in Esperto ed Esperto+) ed è a circa un terzo quando il taglio comincia a valere. Da allineare quando si porta l'aspetto nuovo nel gioco.
  Aiuti nella pagina: pulsante «Cubi» → Rallentatore (cinque volte più lento, senza musica) e Zona di taglio (cornice bianca = da qui vale, verde = momento perfetto; accanto ai punti presto / perfetto / tardi).
- **Lampi, decisione del cliente** (28 dicembre): non trattenerli. **Avviso all'inizio del gioco** (nella pagina c'è una prima versione; nel gioco va in tutte le lingue) e, più avanti, nelle impostazioni una modalità **«flash ridotti»**: sfondo più scuro e tranquillo, meno lampi e meno cambi. In Francia l'avviso è obbligatorio per legge (decreto 96-360 del 1996); una regola italiana o europea uguale non l'abbiamo trovata. Con un lampo pieno a ogni battito si resta comunque a 2–3 al secondo (4 in un punto di Labirinto).
- **Lampi, sicurezza**: la regola di TV e web è al massimo tre lampi al secondo su un quarto dello schermo. Contati a ogni fotogramma: in Flash al massimo 3; in Ritmo un lampo solo al drop, ma le cornici che passano danno ancora qualche punta di 4 (conteggio severo, sono linee sottili in movimento). Le cornici larghe e bianche vicino a chi gioca sono ciò che sfarfalla di più: da vicino vanno spente e colorate. Prima degli store serve una prova con uno strumento vero.
- Da fare se sceglie: blocco e colori, prova di velocità e di calore sul telefono, avviso per chi è sensibile ai lampi e un'opzione per ridurli.
- Il velo scuro al centro (`hush`) sta **dietro** alle note: i materiali dello sfondo non devono essere `transparent`, o Three.js li disegna dopo le note e le spegne.
- `python3 docs/prototipi/aspetto/prepara.py` taglia i pezzi di canzone; `sh docs/prototipi/aspetto/pagina.sh CARTELLA` fa la cartella da aprire ovunque.
- Colori di partenza: arancio → giallo a sinistra, petrolio → menta a destra (non più rosso e blu). Resta la freccia bassa e larga dal lato dove parte il taglio.
- Se piace, da portare nel gioco: `environment.js`, `notes.js`, `fx2d.js`, cubo dei menu, colori nei testi della pratica («solo rossi / solo blu»), icona, nomi di Esperto ed Esperto+, prova con occhi daltonici, prove di velocità sul telefono.

## Versione 1.7.0: i menu nuovi, gli album, la pratica, le lingue (26 dicembre 2026)

**Com'è fatto** (approvato dal cliente sul prototipo, `docs/prototipi/menu/`):
- Inizio: un cubo solo, «Gioca», da tagliare **in giù**: «visto che è in centro allo schermo non ha problemi con gesture di sistema di iOS». In alto a destra la lingua.
  Regola per ogni cubo dei menu: **al centro in giù, in basso a destra verso destra**. In giù vicino al bordo scatta «Accesso facilitato». Anche a fine brano il cubo sta al
  centro: in giù (deciso da noi con la stessa regola). Nessun taglio parte dal bordo sinistro: lì c'è «indietro», nell'app anche come gesto.
- In alto le linguette Album, Campagna e (dalla 1.10.0) Maratona. La campagna per ora dice solo «In arrivo».
- Album misti: i brani si scaricano da Suno al massimo venti al mese, quindi un album per genere non si riempie. Il genere è scritto accanto a ogni brano. Quattro album:
  Festa al tramonto, Sala giochi, Città di notte, Palco principale (nomi provvisori, `songs.json` → `albums`, nomi nelle lingue in `js/lang`).
- Pratica: velocità 50–150 % (il tono cambia con la velocità), tutte le note o di un colore solo (**mai nominare la mano nei testi**), tratto agganciato alle battute, scelte rapide
  dalle sezioni, «Dove sbagli di più», ripeti, «Accelera da sola» (+5 % a ogni giro senza errori, fino al 100 %). Niente sconfitta né record, niente tasti di velocità mentre si suona.
- Quattordici lingue (`js/lang`), quella del telefono all'inizio. Le traduzioni sono nostre, ricontrollate da un secondo agente: prima degli store farle leggere a chi le parla.
- Le quattro canzoni vecchie non sono più nel gioco: i file restano in `legacy/` («tienile lì da qualche parte»).
- Il cliente usa solo l'app di prova a 120 sui suoi dispositivi, e il gioco online a 60: quella a 60 non si aggiorna più.

**Audio muto tornando nell'app** (segnalato il 26 dicembre: dopo un po' di tempo in altre app bisognava chiuderla del tutto): iOS lascia il motore audio in uno stato da cui
`resume()` non lo riporta su. Ora, dopo una lunga assenza o se non riparte, il motore si rifà da zero (`js/audio.js`, `tests/audio-clock.mjs`). **Da confermare dal cliente sul telefono.**

**Si aspetta il suo parere su**: nomi degli album; se il taglio in giù dell'inizio e quello verso destra vanno bene in mano; la campagna, tutta da decidere.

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
| chiptune · Pixel Rush (rifatta il 1 gennaio 2027, 1.13.0) | fatta | fatta | fatta | fatta |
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
| ambercoast · Amber Coast (27 dicembre, 1.7.1) | fatta | fatta | fatta | fatta |
| papercomet · Paper Comet (27 dicembre, 1.7.1) | fatta | fatta | fatta | fatta |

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
| chiptune · Pixel Rush (1.13.0) | 11 | 582 (450) | 5.0 | 7.5 | 67–72: domanda e risposta con una raffica ogni due battute, i pollici si scambiano |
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
| ambercoast · Amber Coast | 12 | 800 (609) | 5.6 | 7.8 | 72–79: la pennata della pausa torna sull'ultimo drop, tutti e due i pollici insieme |
| papercomet · Paper Comet | 13 | 560 (386) | 6.1 | 8.5 | 53: la cometa, un pollice sale mentre l'altro scende, sette doppie di fila |

Punti da guardare quando il cliente prova (ritocchi già pensati, battute contate da 0):

- bigbeat Facile 40-46: il riff più bello ha solo due tagli a battuta; se sembra vuoto, Medio 0 4 7 9 12 e Facile con il 4. Difficile 48:14-49:00:
  un pollice poi l'altro, da provare. Esperto+ 68-71: i due cubi si spostano dalla stessa parte (le frecce no): dire se piace
- hardstyle Esperto+: al limite del morbido per un giocatore bravo; se serve più duro, doppie incrociate in 45-52. Medio: se stanca, togliere il 14 in 16, 24, 40, 48
- psytrance: ascoltare la giunta a 74,0 s (1:14). Medio 59:12-60:0 (1:40): due doppie a 0,41 s, il punto più duro; se non riesce, alleggerire 59:12
- electrohouse: il galoppo comincia alla battuta 24 (0:45). Esperto (liv. 8) ed Esperto+ (11) sono i più morbidi del gioco: in terzine ci sono tre posti
  per tempo e non quattro, ma i limiti di densità ne contano quattro; se il cliente li vuole più duri, prima un limite apposta per le terzine.
  Provare i due tagli rapidi dello stesso pollice (0,15 s) in 32-49 dell'Esperto+, soprattutto alla 35. Ultimo drop 69 e 73: ritmo diverso dal primo galoppo, voluto

- ambercoast: Esperto (liv. 9) ed Esperto+ (12) sono morbidi per il loro livello, come moombahton: il limite è il tempo del brano. Difficile e Medio
  32-47: i due pollici si dividono il giro in tre, quindi nessuno tiene la cassa. È leggibile, ma si stacca da «un pollice tiene il tempo»: chiedere se piace.
  Esperto+ 72 e 76: la pennata della pausa ritorna sull'ultimo drop, tutti e due i pollici insieme: è il passaggio da ricordare
- papercomet: 164,5 bpm, un ottavo dura 0,18 s: un pollice solo non ne fa due di fila fino all'Esperto. Difficile è al suo massimo di tagli. Drop 24-29: Esperto ha solo 1,14
  volte i tagli del Difficile (volevamo 1,15). Esperto+ 53 è il passaggio da ricordare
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
Prima degli store: via i nomi di altri giochi dai commenti in `js/`; avviso e opzione per i lampi; nome definitivo dell'app.

## Più avanti (non iniziare senza il via del cliente)

- app per Android, campagna, versione completa a pagamento, 20–25 canzoni (elenco e prompt: `CANZONI.md`)
- idee emerse: prova guidata del ritardo audio, «Riprova da qui» dopo un fallimento

## Come si è arrivati ai menu di adesso (26 dicembre 2026)
Prima idea del cliente: menu tutto a tagli, nel tunnel. Provata e scartata: «troppo tagliare». Il taglio resta in due punti, l'inizio e l'avvio di una canzone (e per rigiocarla);
tutto il resto si tocca e si scorre. Di quattro impostazioni ha scelto la 1, tutto insieme in una schermata. Due cubi all'inizio (Campagna, Brani): scartati, uno solo e due linguette.
Desideri che valgono sempre: niente cornici; passaggi rapidi; toccando un cubo da tagliare solo la parola «Taglia» e il gesto disegnato; anteprime (la musica parte da sola, si tocca un
brano per sentirlo); il cubo si divide come in partita; ogni schermata deve avere senso in verticale, in orizzontale e su iPad, e potersi rifare nativa per iOS.
Da verificare sul telefono: se «Accesso facilitato» scatta anche mentre si gioca, con le note basse da tagliare in giù.
**Campagna, idea del cliente (26 dicembre 2026), non ancora da fare («ma quello poi vedremo»)**: più campagne come **tappe di un tour**. Se ne fa una, poi man mano che
escono brani nuovi si aggiunge la tappa dopo, anche con qualche canzone già nota e scritte diverse, «in modo che la campagna non diventi obsoleta».
Idee per la campagna: gli obiettivi delle tappe possono usare le regole della pratica (velocità, un colore, un tratto).
