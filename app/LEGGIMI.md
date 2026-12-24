# L'app per iPhone

È lo stesso gioco del sito, chiuso dentro un'app: funziona senza internet e **vibra a ogni taglio** (sul sito l'iPhone non lo permette).
Versione di prova: serve a giocarci sul proprio iPhone, non è ancora quella per l'App Store.

## Metterla sul tuo iPhone (gratis, col cavo)

Servono: Mac con macOS 26.6 o successivo, **Xcode 27** dall'App Store del Mac, il cavo, il tuo Apple ID.

**Sul Mac, solo la prima volta**

1. Apri Xcode. Se chiede di scaricare componenti, tieni la spunta su **iOS** e aspetta che finisca.
2. Menu **Xcode → Settings**, sezione degli account Apple: premi **+** e accedi col tuo Apple ID.
3. Nella finestra di benvenuto (o menu **Window → Welcome to Xcode**) scegli **Clone Git Repository**, incolla
   `https://github.com/9rr22pfrdz-creator/party-tunnel.git` e premi **Clone**. Scegli una cartella facile, per esempio Documenti.
4. Dal Finder apri la cartella scaricata, poi `app`, poi `ios`, e fai doppio clic su **PartyTunnel** (icona blu, `.xcodeproj`).
5. Nella colonna a sinistra clicca la prima riga, **PartyTunnel**; al centro la scheda **Signing & Capabilities**; in **Team**
   scegli il tuo nome (Personal Team).

**Sull'iPhone, solo la prima volta**

6. Collega l'iPhone al Mac col cavo, sbloccalo e tocca **Autorizza**.
7. **Impostazioni → Privacy e sicurezza → Modalità sviluppatore**: accendila. L'iPhone si riavvia e chiede conferma.
   La voce compare solo dopo averlo collegato al Mac con Xcode aperto.

**Ogni volta**

8. In alto in Xcode, al centro, scegli il tuo iPhone e premi il triangolo **▶**. La prima volta ci vuole qualche minuto.
9. Se l'iPhone dice che lo sviluppatore non è attendibile: **Impostazioni → Generali → VPN e gestione dispositivi**, tocca il tuo
   Apple ID e poi **Autorizza**. Riapri l'app.
10. Per giudicare la fluidità stacca il cavo e apri l'app dalla sua icona, col Risparmio energetico spento.

Con l'Apple ID gratuito l'app **scade dopo 7 giorni**: ricollega l'iPhone e ripeti il punto 8. I record restano, se non cancelli l'app.

## Se qualcosa non va

- *«Failed to register bundle identifier»*: in **Signing & Capabilities**, alla voce **Bundle Identifier**, aggiungi qualcosa di tuo in fondo,
  per esempio `com.partytunnel.prova.mario`.
- *L'iPhone non compare in alto*: sbloccalo, ricollega il cavo, controlla che Xcode sia aggiornato.
- *Non vibra*: sull'iPhone **Impostazioni → Accessibilità → Tocco → Vibrazione** dev'essere accesa; nel gioco, **Impostazioni → Vibrazione**.
- *Versione nuova del gioco*: in Xcode menu **Integrate → Pull**, poi di nuovo ▶. Se chiede dei cambiamenti locali, fai **Stash** e
  poi riscegli il Team (punto 5).
- Altro: manda a Claude una foto dello schermo.

## Cosa guardare quando provi

- La vibrazione: arriva insieme al taglio? È troppa, poca, stanca dopo una canzone? Un taglio preciso è più secco, una doppia è un colpo solo
  più forte, il verso sbagliato è un colpo sordo, una nota mancata non vibra.
- Le note in basso e ai bordi: l'iPhone non deve far uscire dall'app né aprire il Centro di Controllo al primo colpo.
- Una canzone intera in Esperto: resta fluida? Il telefono scalda?

## Per chi lavora sul codice

- `ios/PartyTunnel/`: guscio in Swift (UIKit + WKWebView), senza librerie. `GameFiles` serve i file del gioco, `Haptics` suona la vibrazione,
  `GameViewController` tiene insieme tutto. Le regole della vibrazione stanno nel gioco: `js/native.js`, provate da `tests/native.mjs`.
- A ogni compilazione `ios/copy-game.sh` copia il gioco nell'app: niente da aggiornare a mano. Le canzoni «Vecchie» restano fuori.
- Prova su un Mac con Xcode, dalla cartella del progetto: compilare per il simulatore (`xcodebuild … -configuration Debug
  -destination "generic/platform=iOS Simulator" -derivedDataPath app/ios/build build`), poi `mkdir -p out` e
  `APP=com.partytunnel.prova sh app/ios/trial.sh`: apre l'app in un iPhone Air simulato, gioca da solo, lascia foto e registri in `out/`
  (da cancellare dopo). Il simulatore non vibra. Fatto il 24 dicembre 2026 con Xcode 27.3: compila, 60 fps, nessuna nota persa.
  Per guardare la rotazione: avviare l'app con `-turn 3` (solo Debug), gira il telefono simulato ogni 3 secondi.
- `.github/workflows/app-ios.yml` fa lo stesso sui Mac di GitHub, solo a mano: spesso non ne hanno di liberi.
- `com.partytunnel.prova` è un nome di prova: per lo store ne servirà un altro, da decidere col cliente.
