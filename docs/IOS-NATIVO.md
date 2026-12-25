# App nativa per iPhone e iPad: da fare, quando lo dice il cliente

Deciso il 25 dicembre 2026. **Non iniziare e non ricordarglielo**: lo dirà lui («adesso la scriviamo per iPhone»). A quel punto deve
trovare tutto già saputo: si parte da qui, senza richiedergli cosa vuole.

## Quando
Dopo che sono state prese tutte le decisioni e sono finiti, sulla versione web, i menu «come vanno fatti», la campagna e il resto.

## Perché la vuole
- 120 immagini al secondo: «a 120 su canzoni complesse sicuramente migliora il gameplay».
- Tocco più pronto e nessun tocco perso.
- «Voglio fare un gioco di alta qualità, mi sembra giusto se c'è la possibilità puntare al massimo».

## Cosa vuole
**Identica alla versione web di quel momento**, nella grafica e nei tocchi: stessa zona di taglio, tempi, angoli, punteggi, mappe e canzoni.
È una traduzione con gli stessi numeri, non una nuova calibrazione.

La versione web resta la base: le novità nascono e si provano lì, diventa l'app Android (lì di solito non c'è il blocco a 60) e poi si riportano
nell'app Apple. Canzoni, mappe e numeri (oggi in `js/config.js`) in file comuni alle due versioni.

## Come
Oggi (1.5.1): 8.100 righe di JS, 1.900 di CSS, guscio Swift di 400. Swift + Metal, senza librerie.

| Parte | Come si porta |
|---|---|
| Regole (`js/game/session.js`, `blades.js`), lettura mappe, punti, energia | traduzione riga per riga |
| Disposizione e proiezione (`js/render/layout.js`) | uguale: i px CSS sono i punti di iOS (zona di taglio: `HIT` in `js/config.js`) |
| Tunnel, cubi, raggi (9 `ShaderMaterial` nostri) | shader da GLSL a Metal; oggi il disegno è al massimo a 2x, in nativo può essere 3x |
| Bagliori (`UnrealBloomPass` di three.js, parametri in `js/render/index.js`) | da riscrivere con la stessa ricetta |
| Effetti 2D (`js/render/fx2d.js`), scritte in gioco | da ridisegnare |
| Audio (`js/audio.js`) | AVAudioEngine; orologio della musica dal tempo del suono, ritardo d'uscita letto da iOS |
| Vibrazione, rotazione, bordi dello schermo | già in Swift (`app/ios/PartyTunnel`) |
| Menu, impostazioni, fine canzone (HTML/CSS) | da ricostruire copiando; per ultimi |
| Record salvati | leggere quelli dell'app di adesso (`partytunnel.save`) |

Tappe concordate: 1) una canzone giocabile a 120; 2) il cliente la confronta con l'app di quel momento sul suo iPhone; 3) se è meglio, tutto il
resto, menu per ultimi. Stima data al cliente, a spanne: 10-15 ore di lavoro di Claude (2-3 per la prima tappa), più le sue prove.

## Come si prova che è identica
- La stessa partita, con gli stessi tocchi registrati, data alle due versioni: ogni cubo deve avere lo stesso esito e lo stesso punteggio.
- La stessa immagine, nello stesso istante, nelle due versioni, una accanto all'altra.
- Da ricontrollare sul telefono: musica a tempo coi cubi (si regola una volta, per tutte le canzoni), bagliori, fluidità e calore a 120.

Attenzione a non riportare i difetti già tolti: vedi «Tagli giusti che il gioco non contava» in `TODO.md`.

## La prova a 120 dell'app di adesso
`sh app/ios/prova-120.sh <id del telefono>`: un'app a parte, «Party 120», accanto a quella normale. È il gioco web con un interruttore interno di
Apple: serve solo a sentire la differenza sui nostri telefoni, **mai da mandare sullo store**.
Installata il 25 dicembre 2026 sul suo iPhone Air: 118-120 immagini al secondo a qualità alta, misurate per una ventina di secondi col giocatore
automatico. Non ancora misurati una canzone intera e il calore. Parere del cliente: da chiedere.
