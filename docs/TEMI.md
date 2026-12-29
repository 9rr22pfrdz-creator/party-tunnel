# Temi: prima la geometria, il tema è solo un sapore

Scelta del cliente (28 dicembre 2026): lo stile piatto a lampi («Flash», `docs/prototipi/aspetto/`) «mi piace tantissimo». Via dato il 29 dicembre: **fatto nel gioco online, versione 1.8.0, per tutte e 19
le canzoni** (`js/render/worlds.js`). Poi l'app di prova a 120 sul suo iPhone. Parole sue: «sii creativo e non fare troppo casino, deve essere leggibile, il giocatore deve poter giocare».

Corretto lo stesso giorno: la prima versione di questo piano era troppo illustrata (palme, fiori, mani della folla). Parole sue: gli piacciono molto «anche le mappe astratte: labirinto, onde,
scatole, vortice, torri, frecce»; il pianeta e soprattutto il buco nero con gli anelli arancioni e bianchi no: «un elemento così disegnato, grosso, che poi scompare, e arrivano tutti gli
svarioni che non c'entrano». «L'importante è che ci siano sempre svarioni geometrici, flash, robe in questo stile».

## Regole
- **Nessuna figura grande disegnata.** Lo sfondo è sempre fatto di forme geometriche che si muovono, si ribaltano e lampeggiano con la musica.
- **L'album dà** i colori, la famiglia di forme e il modo di muoversi. Il tema si intuisce, non si illustra: la città è una griglia di rettangoli accesi, non un palazzo disegnato.
- **Il brano dà** la sua figura geometrica e la coreografia sui momenti veri (`events` della mappa): inizio calmo, salita, buio prima del drop, lampo e cambio sul drop, respiro nella pausa, finale più pieno.
- **Tutte le scene di un brano nascono dalla stessa figura** (si ingrandisce, si moltiplica, si spezza, gira): niente che compare e poi sparisce senza legame col resto.
- **Lo sfondo cambia posto con la canzone** (29 dicembre): basso e scuro nelle parti calme, pareti che si alzano e si chiudono nella salita, spalancato al drop, poi un altro modo ancora. È lui a raccontare il drop; niente arriva addosso a chi gioca.
- Due brani dello stesso album non usano mai la stessa figura.
- Corsie nere e libere, contrasto pieno sulle note, colori delle mani fissi. Niente di riconoscibile di altri giochi.

## I 19 brani, come sono nel gioco
Tre figure a brano, tutte della stessa famiglia. Una riga di `WORLDS` (`js/render/worlds.js`) = colori, figure, dove sta lo sfondo nelle parti calme, al drop e dopo, tocco al drop. I nomi inglesi sono quelli di `js/render/figures.js`.

| Album | Brano | Figure | Tocco al drop |
|---|---|---|---|
| **Festa al tramonto**: colori caldi, fasce e curve | Tropic Voltage | barre del suono, onde, archi (`bars` `sway` `arches`) | bianco e nero |
| | Neon Horizon | orizzonte, fasce, colline (`horizon` `slats` `ridges`) | bianco e nero |
| | Mirrorball Fever | pista a piastrelle, specchi che girano, scacchi che oscillano (`dance` `mirror` `swing`) | colpo unico |
| | Marimba Moon | barre della marimba, greca, tasti (`marimba` `meander` `keys`) | incastro |
| | Amber Coast | rulli, tunnel d'onda, nastri intrecciati (`rollers` `barrel` `ribbons`) | solo lo sfondo |
| **Sala giochi**: colori acidi, pixel, scatti | Pixel Rush | frecce, pixel, scacchi (`chevrons` `pixels` `chess`) | solo lo sfondo |
| | Lost Cartridge | strisce che slittano, mosaico, codice a barre (`glitch` `mosaic` `barcode`) | bianco e nero |
| | Rubber City | gomma, elastici, fisarmonica (`rubber` `elastic` `accordion`) | colpo unico |
| | Paper Comet | strati di carta, pieghe, tagli (`paper` `folds` `cuts`) | incastro |
| | Sugar Rocket | pioggia di quadratini, scie, raggi (`rain` `dash` `jump`) | solo lo sfondo |
| **Città di notte**: nero e pochi neon, griglie e linee dritte | Midnight Cowbell | finestre, corridoio, saracinesche (`windows` `hallway` `shutters`) | bianco e nero |
| | Ghost Drift | derapata, curva, sbandata (`drift` `turn` `skid`) | solo lo sfondo |
| | Heavy Traffic | strade, traliccio, incroci (`streets` `lattice` `crosses`) | incastro |
| | Night Circuit | tunnel, piste, angoli (`tunnel` `tracks` `corner`) | colpo unico |
| **Palco principale**: contrasto massimo, fasci, forme enormi | Gravity Bloom | fiore, pozzo, caleidoscopio (`bloom` `well` `kaleido`) | bianco e nero |
| | Stampede | corridoio, scatole, bersaglio quadrato (`corridor` `boxes` `target`) | pila |
| | Acid Euphoria | vortice, raggi, acido (`whirl` `rays` `acid`) | colpo unico |
| | Iron Sunrise | labirinto, lastre, gemelli (`maze` `slabs` `twins`) | solo lo sfondo |
| | Chrome Riot | schegge, sega, diaframma (`shards` `saw` `iris`) | incastro |

**Canzone nuova**: una riga in `WORLDS` con figure non usate da un altro brano dell'album (se no `tests/worlds.mjs` fallisce); se serve, figure nuove in `figures.js`. I colori stanno lontani da arancio e azzurro delle mani.
Sopra i 160 battiti al minuto (`FAST`) i colori cambiano un battito sì e uno no. Si guarda in `dev/render-demo.html?song=…&diff=…&t=…`.

Album futuri: stesse regole, figure da decidere quando arrivano le canzoni.

## Ancora da fare
App di prova a 120 sull'iPhone (fluidità e calore mai provati su un telefono vero); «flash ridotti» nelle impostazioni; il taglio, da rivedere insieme al cliente; icona; nomi di Esperto ed Esperto+.
