# IronHorse per Android

Il guscio nativo di IronHorse: una sola Activity con una WebView che carica il sito pubblicato
(`https://alessandrovizzini1986-a11y.github.io/barcellona-40/gym/`) e gli offre il ponte
`window.IronHorseNativo` per ciò che il browser da solo non fa. Kotlin, `minSdk` 26, `targetSdk` 35.
Tutta l'app vera resta il sito: qui non c'è logica di allenamento.

## Costruire

Servono JDK 21 e l'SDK Android (vedi sotto). Gradle 8.14.3 lo scarica il wrapper.

    ./costruisci.sh              # debug   → app/build/outputs/apk/debug/app-debug.apk
    ./costruisci.sh release      # release → app/build/outputs/apk/release/app-release-unsigned.apk
    ./costruisci.sh debug http://localhost:4173/barcellona-40/gym/     # contro un server di prova

    ./gradlew :app:testDebugUnitTest     # test (JVM e Robolectric)
    ./gradlew :app:lintDebug             # lint → app/build/reports/lint-results-debug.html

I test disegnano anche la schermata «Serve la rete la prima volta» in `app/build/anteprime/schermata-errore.png`.

Se Maven Central risponde `429 Too Many Requests` (succede dagli indirizzi di rete condivisi), le stesse cose
passano dal suo specchio ufficiale su Google Cloud:

    SPECCHIO_MAVEN=1 ./costruisci.sh release
    ./gradlew --init-script gradle/specchio-maven.init.gradle.kts :app:testDebugUnitTest :app:lintDebug

Il debug si installa accanto al release (`it.ironhorse.gym.debug`), ha la WebView ispezionabile da
`chrome://inspect` e lascia passare `http` solo verso `localhost`: per il server di prova sul telefono
basta `adb reverse tcp:4173 tcp:4173`.

Il release esce **non firmato**. Si firma così (la chiave non sta nel repo):

    B=$ANDROID_HOME/build-tools/35.0.0
    $B/apksigner sign --ks chiave.jks --out IronHorse.apk app/build/outputs/apk/release/app-release-unsigned.apk
    $B/apksigner verify --print-certs IronHorse.apk

## L'SDK da zero

    export ANDROID_HOME=/home/user/android-sdk
    mkdir -p $ANDROID_HOME/cmdline-tools && cd "$(mktemp -d)"
    curl -O https://dl.google.com/android/repository/commandlinetools-linux-17093898_latest.zip
    echo "004febf4fc1c08a429c3a8bb9811ce5b48c69652  commandlinetools-linux-17093898_latest.zip" | sha1sum -c
    unzip -q commandlinetools-linux-17093898_latest.zip
    mv cmdline-tools $ANDROID_HOME/cmdline-tools/latest
    yes | $ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager "platform-tools" "platforms;android-36" "build-tools;35.0.0"

`yes` accetta le licenze. Poi basta `ANDROID_HOME` nell'ambiente, oppure una riga
`sdk.dir=/home/user/android-sdk` in `local.properties` (che non si versiona).

## Com'è fatto

    app/src/main/kotlin/it/ironhorse/gym/
      MainActivity.kt     WebView, splash, bordi, navigazione, errori, tasto Indietro; fa da Guscio ai gestori
      Indirizzi.kt        quale indirizzo resta nell'app, quale si apre fuori, quale no (pura)
      SceltaFile.kt       i tipi per <input type="file"> (pura)
      Processo.kt         «l'app è in primo piano?», per chi lavora senza Activity
      ponte/Ponte.kt      info() e invia(): il contratto del ponte, versione 1
      ponte/Registro.kt   l'interfaccia Gestore e l'elenco GESTORI
      ponte/Guscio.kt     ciò che un gestore può chiedere all'Activity
      ponte/Messaggi.kt   lettura dei messaggi e risposte {"ok":…}
      ponte/gestori/      un file per ogni tipo di messaggio
      voce/MotoreVoce.kt  la voce: TextToSpeech in italiano, audio con abbassamento della musica
      timer/DatiTimer.kt  il messaggio «timer», letto e rimesso in testo
      timer/Sveglia.kt    la sveglia di fine timer: esatta dove Android la concede (la scelta è pura)
      timer/Avvisi.kt     i due canali e le due notifiche: conto alla rovescia, fine recupero (i dati sono puri)
      timer/MemoriaTimer.kt       il timer in corso e l'ultimo avviso dato, su disco
      timer/RicevitoreSveglia.kt  ciò che succede quando la sveglia suona
      timer/ServizioVoce.kt       il servizio breve che dice la frase quando l'app non è aperta

Per aggiungere un tipo di messaggio: un `object` che implementa `Gestore` in `ponte/gestori/` e una riga in
`GESTORI`. Se dichiara una `capacita`, compare da sola in `info()`. I gestori girano sul thread del ponte:
ciò che tocca l'interfaccia passa da `guscio.suPrincipale { attivita -> … }`, gli eventi verso il web da
`guscio.evento(…)`. Chi apre l'Activity con l'extra `azione` (`oggi` o `storico`) fa arrivare al web
l'evento `azione`, dopo `pronto`.

## Voce e timer

La voce parte con l'app e resta pronta. `voce` risponde `voce-non-pronta` finché il motore non c'è, e non
mette frasi in coda: una frase in ritardo è peggio del silenzio. `voce-stato` risponde subito con lo stato di
quel momento; la pagina che riceve `pronta: false` lo richiede più tardi.

`timer` tiene su disco il timer in corso, mostra la notifica continua sul canale «Recupero» e programma una
sveglia. Quando suona, `RicevitoreSveglia` toglie il conto alla rovescia e, se l'app non è in primo piano,
mette l'avviso sul canale «Fine recupero», se lo ricorda per `timer-esito` e avvia `ServizioVoce` per la
frase. L'avviso va via quando l'app torna in primo piano.

Perché un servizio per una frase di tre secondi: tiene vivo il processo finché il motore della voce parte e
finisce, e da Android 15 un'app che non è aperta può abbassare la musica delle altre solo da un servizio in
primo piano di tipo audio. Da Android 12 un servizio parte dal background solo dopo una sveglia **esatta**
(`USE_EXACT_ALARM` da Android 13, `SCHEDULE_EXACT_ALARM` su Android 12): senza, la frase si dice dal receiver,
per i pochi secondi che Android gli lascia. La notifica col suo suono parte in ogni caso prima della voce.

I test di timer e voce girano su Android 8, 12, 15 e 16 (`@Config(sdk = [26, 31, 35, 36])`): al primo giro
Robolectric scarica quelle versioni. L'icona piccola delle notifiche (`res/drawable/ic_notifica.xml`) la
disegnano i test in `app/build/anteprime/icona-notifica.png`.

Le icone (livello adattivo, sagoma per le icone a tema, immagine dello splash) le genera `icone.mjs`, dalla
radice del repo. Il soggetto è il cavallo (`gym/public/cavallo.webp`); con `--anello` è quello dell'icona della
PWA (`gym/public/icon-512.png`). Con una cartella in più scrive anche le anteprime da guardare:

    node gym/android/icone.mjs [--anello] [cartella-per-le-anteprime]
