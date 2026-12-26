# IronHorse per Android

Il guscio nativo di IronHorse: una sola Activity con una WebView che carica il sito pubblicato
(`https://alessandrovizzini1986-a11y.github.io/barcellona-40/gym/`) e gli offre il ponte
`window.IronHorseNativo` per ciò che il browser da solo non fa: voce, timer a schermo spento, file, stampa,
widget, scorciatoie. Kotlin, `minSdk` 26, `targetSdk` 35. Tutta l'app vera resta il sito: qui non c'è logica di
allenamento.

## Costruire

Servono JDK 21 e l'SDK Android (vedi sotto). Gradle 8.14.3 lo scarica il wrapper.

    ./costruisci.sh release      # produzione → app/build/outputs/apk/release/app-release-unsigned.apk
    ./costruisci.sh              # debug      → app/build/outputs/apk/debug/app-debug.apk
    ./costruisci.sh debug http://localhost:4173/barcellona-40/gym/     # debug contro un server locale

    ./gradlew :app:testDebugUnitTest     # test (JVM e Robolectric)
    ./gradlew :app:lintDebug             # lint → app/build/reports/lint-results-debug.html

L'indirizzo in più è il sito che la WebView carica; senza, vale quello pubblicato. Deve finire con «/». Il release
accetta solo `https`. Il debug si installa accanto al release (`it.ironhorse.gym.debug`), ha la WebView
ispezionabile da `chrome://inspect` e lascia passare `http` solo verso `localhost`: per il server locale sul
telefono basta `adb reverse tcp:4173 tcp:4173`.

Se Maven Central risponde `429 Too Many Requests` (succede dagli indirizzi di rete condivisi), le stesse cose
passano dal suo specchio ufficiale su Google Cloud:

    SPECCHIO_MAVEN=1 ./costruisci.sh release
    ./gradlew --init-script gradle/specchio-maven.init.gradle.kts :app:testDebugUnitTest :app:lintDebug

I test disegnano anche ciò che senza telefono non si vedrebbe, in `app/build/anteprime/`: la schermata «Serve la
rete la prima volta», l'icona delle notifiche, il widget in ogni misura (`widget.png`) e l'immagine per il
selettore dei widget (`widget-anteprima.png`, da ricopiare in `res/drawable-nodpi/widget_anteprima.png` quando il
widget cambia aspetto).

## Firmare il release

Il release esce **non firmato** e già allineato (`zipalign` non serve). La chiave non sta nel repo e nel progetto
non c'è nessun keystore. Si firma solo con `firma/firma.sh` (vedi `firma/LEGGIMI.md`):

    ./costruisci.sh release
    IRONHORSE_CHIAVE=… ./firma/firma.sh "cosa cambia in questa versione"

Stesso certificato sempre, impronta SHA-256
`3C:34:22:CC:8B:BC:FB:2D:6E:0F:60:91:FD:73:FE:E8:24:CF:84:4D:FB:E4:60:EE:B5:C2:B8:8A:B9:6E:47:5B`. Mai un keystore
nuovo, mai una firma a mano con un'altra chiave: Android aggiorna un'app solo se la firma coincide, quindi
rifiuterebbe l'aggiornamento e l'utente dovrebbe disinstallare, perdendo i dati.

`firma.sh` mette `ironhorse.apk` e `versione.json` in `public/ironhorse/` alla radice del repo: il sito li
pubblica in `…/barcellona-40/ironhorse/`, accanto a `gym/` e non dentro, insieme alla pagina di download. A ogni
versione si alzano `versionCode` e `versionName` in `app/build.gradle.kts`; il sito propone l'aggiornamento quando
`../ironhorse/versione.json` (visto dalla cartella dell'app) porta un codice più alto di quello installato.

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
      Scorciatoia.kt      l'Activity di passaggio delle scorciatoie dell'icona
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
      file/FileUtente.kt  il file di un messaggio: nome e tipo ripuliti, base64 decodificato (pura)
      file/Scaricati.kt   la cartella Download, con MediaStore
      file/Condivisione.kt        il foglio di condivisione, col file nella cache dietro il FileProvider
      file/FileCondivisi.kt       il FileProvider dell'app: la sottoclasse vuota che la sua documentazione chiede
      widget/DatiWidget.kt        il messaggio «widget», e che cosa si mostra in un dato giorno (pura)
      widget/WidgetProssimo.kt    il widget «Prossimo allenamento»

Per aggiungere un tipo di messaggio: un `object` che implementa `Gestore` in `ponte/gestori/` e una riga in
`GESTORI`. Se dichiara una `capacita`, compare da sola in `info()`. I gestori girano sul thread del ponte:
ciò che tocca l'interfaccia passa da `guscio.suPrincipale { attivita -> … }`, gli eventi verso il web da
`guscio.evento(…)`. Nei log (`adb logcat -s IronHorse`) finiscono solo il tipo del messaggio e il nome
dell'errore, mai i dati.

## Il ponte

La pagina vede `window.IronHorseNativo` solo dentro l'app. Stringa JSON in, stringa JSON fuori, mai
un'eccezione verso JavaScript. Il ponte risponde solo se la pagina principale sta sotto l'indirizzo dell'app:
altrimenti `{"ok":false,"errore":"origine"}`. Risponde già da quando il guscio carica l'app, senza aspettare
`onPageStarted`: quello arriva in coda sul thread principale, e la pagina può chiamare `info()` prima. Il permesso
GitHub e la chiave del trainer non passano mai di qui.

- `info()` → `{"v":1,"app":{"codice","nome"},"android","webview","capacita":[…]}`. Le capacità sono tutte e otto:
  `voce`, `schermo`, `timer`, `aptica`, `file`, `stampa`, `widget`, `notifiche`.
- `invia(json)` → `{"ok":true,…}` oppure `{"ok":false,"errore":"<codice>"}`.

| tipo | campi | che cosa fa |
|---|---|---|
| `pronto` | | via lo splash; parte l'azione che aspettava |
| `schermo` | `acceso` | tiene acceso lo schermo; a ogni pagina nuova si rispegne |
| `voce` | `testo`, `volume`, `velocita` | dice la frase in italiano abbassando la musica |
| `voce-zitta` | | ferma la frase |
| `voce-stato` | | → `pronta`, `italiano` |
| `vibra` | `schema` | millisecondi acceso/spento, come `navigator.vibrate` |
| `timer` | `id`, `fine`, `tot`, `titolo`, `testo`, `fineTitolo`, `fineTesto`, `frase?`, `volume?`, `velocita?` | notifica col conto alla rovescia e sveglia di fine |
| `timer-ferma` | | annulla sveglia e conto alla rovescia |
| `timer-esito` | `id` | → `avvisato`, `alle` |
| `file-salva` | `nome`, `mime`, `base64` | → `dove`: `"Download"`, oppure `"condivisione"` su Android 8 e 9 |
| `file-condividi` | `nome`, `mime`, `base64`, `titolo?` | apre il foglio di condivisione |
| `stampa` | `nome` | finestra di stampa di Android sulla pagina corrente |
| `widget` | `data`, `oggi`, `poi`, `stella?` | i dati del widget |
| `apri` | `url` | apre nel browser; solo `https` |
| `permessi` | | → `notifiche` (false anche col solo canale «Fine recupero» bloccato), `svegliaEsatta` |
| `chiedi-notifiche` | | chiede il permesso (Android 13+); l'esito arriva come evento |

Codici d'errore: `json`, `tipo-sconosciuto`, `origine`, `interno` (un gestore si è rotto), `parametri`,
`solo-https`, `nessuna-app`, `senza-vibrazione`, `voce-non-pronta`, `sveglia`, `base64`, `scrittura`,
`senza-stampa`.

Eventi verso la pagina, come `CustomEvent("ironhorse-nativo")`: `{tipo:"permessi", notifiche, svegliaEsatta}` e
`{tipo:"azione", azione:"oggi"|"storico"}`, questo sempre dopo `pronto`.

Tasto Indietro: il guscio chiede a `window.__ihIndietro()`. `true` = la pagina ha chiuso qualcosa; `false` =
l'app va in background, mai chiusa. Una pagina dell'app senza quella funzione (per esempio `trainer.html`) torna
indietro nella cronologia.

## Primo piano: chi avvisa a fine timer

A fine timer deve avvisare uno solo. La pagina tace quando è nascosta (`document.visibilityState`) e lascia fare
al guscio; il guscio avvisa quando `Processo.inPrimoPiano` è false. Le due cose devono coincidere sempre: se no,
doppio avviso o nessuno.

Per questo c'è **un solo punto** che le cambia, insieme: `MainActivity.allineaPrimoPiano()`. In primo piano vuol
dire «Activity fra `onResume` e `onPause`, e pagina viva»: la WebView c'è, dentro c'è la pagina dell'app, la
pagina ha detto `pronto` e la schermata d'errore non è in vista. Nello stesso momento la WebView riceve
`onResume()` oppure `onPause()`, che dipendono solo dall'Activity. La funzione si chiama a ogni `onResume` e
`onPause`, ogni volta che la WebView nasce o muore, a `pronto`, a ogni pagina nuova (`onPageStarted`) e quando la
schermata d'errore compare o sparisce: così anche la WebView rifatta dopo un crollo del processo di rendering
parte nello stato giusto.

Con l'app davanti ma senza pagina viva avvisa quindi il guscio: mentre la pagina carica (avvio a freddo, ricarica,
WebView rifatta), sotto la schermata «Riprova», senza WebView (due crolli di fila). La pagina, quando parte,
riconcilia il timer, chiede `timer-esito`, trova che il guscio ha già avvisato e tace; a `pronto` l'avviso di fine
va via. Fra la riconciliazione e `pronto` passano pochi millisecondi in cui la pagina conta già e il guscio non lo
sa ancora: un recupero che finisse proprio lì potrebbe avere due avvisi, mai nessuno.

`WebView.onPause()` serve perché l'Activity può essere in pausa e vedersi ancora (la finestra di un permesso, il
foglio di condivisione, un dialogo di sistema): la finestra resta visibile, e senza quella chiamata la pagina si
crederebbe visibile. La documentazione di Android dice solo che `onPause()` «mette in pausa ciò che si può
mettere in pausa, come animazioni e geolocalizzazione» e che non ferma JavaScript; che la pagina diventi `hidden`
con l'evento `visibilitychange` lo fa il motore (in Chromium, `BrowserViewRenderer::IsClientVisible()` risponde
falso se la vista è in pausa), e non è una promessa scritta. È nella lista delle cose da provare sul telefono. Se
un giorno non fosse più vero, il guasto sarebbe un doppio avviso in quei momenti, non un avviso mancato.

## Voce e timer

La voce parte con l'app e resta pronta. `voce` risponde `voce-non-pronta` finché il motore non c'è, e non
mette frasi in coda: una frase in ritardo è peggio del silenzio. `voce-stato` risponde subito con lo stato di
quel momento; la pagina che riceve `pronta: false` lo richiede più tardi.

`timer` sostituisce il timer precedente: lo tiene su disco, mostra la notifica continua e silenziosa sul canale
«Recupero» e programma una sveglia. Quando suona, `RicevitoreSveglia` toglie il conto alla rovescia e, se l'app
non è in primo piano, mette l'avviso sul canale «Fine recupero» (suono e vibrazione), se lo ricorda per
`timer-esito` e avvia `ServizioVoce` per la frase. L'avviso va via quando l'app torna in primo piano.

Come la pagina usa il timer, e che cosa il guscio garantisce:

- l'`id` è «`<id del motore>@<fine>`»: ±15 cambia la fine e quindi l'id, e per il guscio è un altro timer, mai
  avvisato;
- al rientro la pagina chiede `timer-esito` **prima** di mandare `timer-ferma`. Il ricordo «ho avvisato» non lo
  cancellano né `timer-ferma` né un timer nuovo: resta finché un altro timer non avvisa a sua volta;
- `timer-ferma` arriva anche alla scadenza viva, a sveglia già scattata: non è un errore, risponde `ok`;
- una sveglia vecchia (di un timer fermato o sostituito) non fa niente, e nemmeno una che arriva più di un secondo
  prima della fine del timer corrente: Android non consegna sveglie in anticipo, quindi è quella di prima;
- `timer`, `timer-ferma` e la sveglia toccano il timer uno alla volta (`MemoriaTimer.unoAllaVolta`): i primi
  arrivano sul thread del ponte, la sveglia su quello principale, e quando un timer nasce nell'istante in cui scade
  il precedente (il recupero dopo un plank) non devono incrociarsi;
- Android sposta ad almeno 5 secondi da adesso ogni sveglia programmata per prima (è nel suo sorgente,
  `AlarmManagerService`, `MIN_FUTURITY`; la pagina di riferimento di `AlarmManager` non lo dice). Lo stesso timer
  rimandato negli ultimi 5 secondi non riprogramma quindi la sveglia; un timer nuovo che finisce fra meno di 5
  secondi (un −15 all'ultimo) a telefono bloccato avvisa fino a 5 secondi dopo;
- il conto alla rovescia in notifica si ripropone quando il permesso delle notifiche viene concesso e a ogni
  rientro nell'app: la pagina non rimanda un `timer` uguale all'ultimo;
- un avviso conta come dato (`timer-esito`) solo se la notifica è potuta uscire, cioè notifiche accese e canale
  «Fine recupero» non bloccato, oppure se c'era una frase da dire.

Perché un servizio per una frase di tre secondi: tiene vivo il processo finché il motore della voce parte e
finisce, e da Android 15 un'app che non è aperta può abbassare la musica delle altre solo da un servizio in
primo piano di tipo audio (`mediaPlayback`, dichiarato nel manifest col suo permesso). Da Android 12 un servizio
parte dal background solo dopo una sveglia **esatta** (`USE_EXACT_ALARM` da Android 13, `SCHEDULE_EXACT_ALARM`
su Android 12): senza, la frase si dice dal receiver, per i pochi secondi che Android gli lascia. La notifica col
suo suono parte in ogni caso prima della voce.

I test di timer e voce girano su Android 8, 12, 15 e 16 (`@Config(sdk = [26, 31, 35, 36])`): al primo giro
Robolectric scarica quelle versioni.

## File e stampa

Il file arriva dalla pagina come una sola stringa base64. Il nome si ripulisce sempre (solo il nome, mai una
cartella; via i caratteri vietati e quelli invisibili), il tipo anche, e un base64 rotto risponde `base64` senza
scrivere niente. Del contenuto non finisce nulla nei log.

- `file-salva` scrive in Download con MediaStore (Android 10+, nessun permesso): il file resta «in sospeso»
  finché non è scritto tutto, e se la scrittura si rompe sparisce. Un nome già usato Android lo numera, ma solo
  fino a 32 file uguali: oltre rifiuta, e il file prende nel nome data e ora (`storico.enc-20261226-183012.json`).
  Su Android 8 e 9 scrivere lì vorrebbe il permesso su tutta la memoria: si apre il foglio di condivisione e la
  risposta dice `"dove":"condivisione"`.
- `file-condividi` mette il file in `cache/condivisi/` e apre il foglio di condivisione. Le altre app lo leggono
  solo dal FileProvider (`FileCondivisi`, autorità `${applicationId}.file`, che mostra solo quella cartella), solo
  in lettura e solo per quella condivisione. `FileCondivisi` è una sottoclasse vuota di `FileProvider`: la
  documentazione di androidx dice che la classe usata direttamente «is not reliable and will causes crashes on
  some devices». I file più vecchi di un'ora si tolgono alla condivisione dopo. La risposta arriva quando
  il foglio si apre, non quando il file è arrivato.
- `stampa` chiama `PrintManager` dall'Activity, sul thread principale, con l'adattatore della WebView.

## Widget e scorciatoie

Il widget «Prossimo allenamento» (4×1, ridimensionabile) mostra ciò che la pagina manda con `widget`: riga
piccola, titolo, riga sotto, e a destra la stella col conteggio se c'è. I dati stanno nelle preferenze: Android
lo ridisegna ogni mezz'ora anche ad app chiusa, e confrontando la data locale con `data` passa da `oggi` a `poi`
da solo. `poi` la pagina lo calcola per il giorno dopo `data`: da quello dopo ancora il titolo resta, la riga
sotto («Settimana N di M · K serie») no, perché può essere quella vecchia; torna quando si riapre l'app. Senza
dati dice «Apri IronHorse». In una cella bassa toglie prima la riga sotto, poi quella piccola. Un
tocco apre l'app con l'azione `oggi`.

Le scorciatoie dell'icona (tocco lungo) sono «Oggi» e «Storico». Android apre le scorciatoie statiche svuotando
il task di destinazione: puntate su `MainActivity` butterebbero via la pagina con la seduta in corso. Per questo
arrivano a `Scorciatoia`, un'Activity invisibile in un task a parte che passa l'azione a `MainActivity` e si
chiude. `MainActivity` la riceve in `onCreate` o, se è già aperta, in `onNewIntent`, e manda alla pagina l'evento
`azione` dopo `pronto`. Nel file delle scorciatoie Android vuole il nome del pacchetto per esteso: il debug, che
si chiama `it.ironhorse.gym.debug`, ha la sua copia in `src/debug/res/xml/scorciatoie.xml` (un test controlla
che le due cambino solo lì).

## Indirizzi

Nella WebView resta solo ciò che comincia con l'indirizzo dell'app. Il resto si apre nel browser (`https`,
`mailto`, `tel`) o non si apre affatto. Un indirizzo che finisce in `.apk` non si carica mai nella WebView,
nemmeno se sta sotto l'indirizzo dell'app: va al browser, che lo scarica.

La pagina di download, l'APK e `versione.json` stanno in `…/barcellona-40/ironhorse/`, accanto a `gym/` e non
dentro: fuori dal service worker del sito (che sotto `/gym/` risponde con l'app a ogni indirizzo) e fuori
dall'indirizzo dell'app, quindi da un link o da `apri` vanno sempre al browser. È così che arriva l'aggiornamento:
l'avviso della pagina manda `apri` con `…/barcellona-40/ironhorse/ironhorse.apk`.

## Permessi

| permesso | perché |
|---|---|
| `INTERNET`, `ACCESS_NETWORK_STATE` | il sito; e sapere se c'è rete (`navigator.onLine`, eventi `online`/`offline`) |
| `VIBRATE` | `vibra` |
| `POST_NOTIFICATIONS` | le due notifiche del timer; si chiede con `chiedi-notifiche` |
| `USE_EXACT_ALARM`, `SCHEDULE_EXACT_ALARM` (fino ad Android 12L) | la sveglia di fine timer esatta (mai prima di 5 secondi da quando la si programma: vedi «Voce e timer») |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK` | il servizio che dice la frase ad app non aperta |
| `WAKE_LOCK` | tenere sveglio il telefono fra la sveglia e la frase (20 secondi al massimo) |
| `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION` | la pagina riconosce la palestra entro 150 metri; si chiede solo quando la pagina lo chiede |

Esportata c'è solo `MainActivity`. Niente copie dei dati fuori dal telefono (`allowBackup` spento e regole di
estrazione): nello spazio della WebView ci sono segreti.

## Cosa provare su un telefono

Niente di questo è mai girato su un telefono: i test usano i sostituti di Robolectric. In ordine di rischio:

0. Telefono con la PWA già installata: il link alla pagina di download (`…/barcellona-40/ironhorse/`) apre la
   pagina anche col sito già installato; scaricare e installare da lì.
1. Recupero avviato, schermo spento, musica di un'altra app accesa: a fine recupero notifica con suono e
   vibrazione, frase a voce, musica che scende e risale. Poi lo stesso dopo aver tolto l'app dai recenti.
2. Al rientro dopo quell'avviso: la notifica sparisce e la pagina non ripete suono, voce o «avviso perso».
3. Primo piano. Con l'app aperta e un recupero in corso, aprire il foglio di condivisione (o la finestra del
   permesso delle notifiche) e lasciarlo lì fino a fine recupero: deve arrivare **un solo** avviso, quello del
   guscio. Da `chrome://inspect`, a foglio aperto, `document.visibilityState` deve dire `hidden`.
4. App aperta e schermo acceso a fine recupero: suona solo la pagina, nessuna notifica di fine.
5. Notifica continua: cronometro che scende, cavallo in barra di stato, sparisce a fine recupero e con «ferma».
6. Export del backup: si apre il foglio di condivisione e il file arriva intero all'app scelta (provare anche con
   un archivio grande). Il backup salvato prima di un azzeramento finisce in Download: aprirlo dal gestore dei
   file. Poi import dello stesso file.
7. Stampa del report: si apre la finestra di stampa, «Salva come PDF» produce il PDF.
8. Widget: compare nel selettore con la sua anteprima, si mette sulla Home, mostra i dati dopo aver aperto
   l'app, un tocco apre l'app su Oggi, il giorno dopo mostra `poi`.
9. Scorciatoie: tocco lungo sull'icona, «Oggi» e «Storico», sia ad app chiusa sia ad app aperta con una seduta
   in corso (la pagina non deve ricaricarsi). Provare debug e release.
10. Senza rete: l'app già aperta una volta parte lo stesso; la sincronizzazione riparte da sola quando la rete
    torna.
11. Avviso di aggiornamento: «Scarica» apre il browser sull'APK, che si installa sopra la versione firmata con la
    stessa chiave.
12. Tasto e gesto Indietro, tastiera che stringe la pagina, barre di sistema e tacca, posizione (riconosce la
    palestra), splash.
13. Storico → Dati e backup → «⚡ Attiva»: i due bottoni «Apri GitHub…» aprono il browser; tornando all'app il
    foglio è ancora aperto e il codice si incolla.

Con `adb logcat -s IronHorse` un guasto compare col nome del pezzo, per esempio «sveglia, servizio: …».

## Icone

Le icone (livello adattivo, sagoma per le icone a tema, immagine dello splash) le genera `icone.mjs`, dalla
radice del repo. Il soggetto è il cavallo (`gym/public/cavallo.webp`); con `--anello` è quello dell'icona della
PWA (`gym/public/icon-512.png`). Con una cartella in più scrive anche le anteprime da guardare:

    node gym/android/icone.mjs [--anello] [cartella-per-le-anteprime]

L'icona piccola delle notifiche (`res/drawable/ic_notifica.xml`), la stella del widget e i segni delle
scorciatoie sono vettoriali, scritti a mano.
