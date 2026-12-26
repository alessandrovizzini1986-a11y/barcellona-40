# IronHorse 2.0 · la palestra di Ale (`gym/`)

App da sala in TypeScript + Vite, senza dipendenze di esercizio, pubblicata in `…/barcellona-40/gym/` insieme al sito.
Sostituisce la 1.0 a file unico (`public/gym/index.html`, congelata al commit `8bb76de`, copia in
`gym/tests/oracolo-v1/index.html`). Il contratto tecnico è `CONTRATTO.md` dei documenti di progetto; qui ci sono i
comandi, la procedura per una scheda nuova e il collaudo sul telefono.

## Requisiti

- **Node ≥ 22.18** (type stripping dei `.ts` attivo di default). Con un Node più vecchio gli script della palestra
  si fermano subito con «IronHorse: serve Node 22.18 o più recente (hai vX)…»: lo dice `gym/scripts/richiedi-node.mjs`,
  che è JavaScript classico apposta (Node 20 non arriverebbe nemmeno a leggere un `.ts`). Il sito da solo si costruisce
  con `npm run build:sito` anche con Node 20.
- Playwright in locale usa i browser di `/opt/pw-browsers` (`PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`, Chromium 1243
  = `@playwright/test` 1.63.0). WebKit c'è solo in CI.

## Comandi (dalla radice del repo)

| Comando | Cosa fa | Quando |
|---|---|---|
| `npm run gym:valida` | rifà l'estrazione dalla 1.0 congelata: S1 e S2 identiche, FIG e GUIDA come sovrainsieme | CI, dopo aver toccato i dati |
| `npm run typecheck` | `tsc -b gym` (app, test, node, sw) | sempre, CI |
| `npm run lint` | `eslint gym` | sempre, CI |
| `npm run test:gym` | Vitest, progetti `node` e `dom` (`*.dom.test.ts` in happy-dom) | sempre, CI |
| `npx vitest run --config gym/vitest.config.ts <area>` | solo i test di un'area (es. `integrazione`) | durante il lavoro |
| `npm run gym:oro` | rigenera gli oracoli dalla 1.0 congelata (Chromium locale) | a mano, solo se cambia un oracolo |
| `npm run build:sito` | solo il sito di Barcellona | sempre disponibile |
| `BASE_PATH=/barcellona-40/ npm run build` | sito + palestra (`dist/gym`) + `verifica-pubblicato` (nessun dato in chiaro) | prima degli E2E, CI |
| `BASE_PATH=/barcellona-40/ npm run test:e2e` | Playwright su `dist/gym` (`vite preview`, porta 4174), progetti `iphone`, `pixel`, `sw` | prima di un push, CI (2 shard) |
| `CI=1 npx playwright test -c gym/playwright.config.ts --project=webkit` | solo `e2e/integrazione/smoke.spec.ts` su WebKit | CI; in locale solo con WebKit installato |
| `npm run test:rigori` | test del sito (rigori) | invariati |
| `npm run dev:gym` / `npm run preview:gym` | server di sviluppo / anteprima della build | a mano |
| `npm run pubblica:gym -- <backup.json>` | cifra lo storico per Stefano (`storico.enc.json`); la chiave arriva da `IRONHORSE_CHIAVE` (`read -rs IRONHORSE_CHIAVE && export IRONHORSE_CHIAVE`), mai come argomento | a mano |

In locale gli E2E vanno lanciati con `--trace off` (`npm run test:e2e -- --trace off`). Il processo di Playwright
gira in UTC e il browser in `Europe/Rome`: negli spec le ore si scrivono con lo scarto (`…T18:00:00+01:00`, in estate
`+02:00`), oppure si lancia con `TZ=Europe/Rome`.

## Aggiungere una scheda

La Scheda 3 (23/11/2026 – 03/01/2027) è in `gym/src/data/scheda-3.json` (scelte di resa in `DA_VERIFICARE.md`).
Aggiungere la Scheda 4 non richiede codice:

1. creare `gym/src/data/scheda-4.json` con la forma `SchedaDef` (`gym/src/types.ts`): `id: 4`, `inizio`/`fine`/
   `settimane`, giorni ed esercizi con id **mai usati** nelle schede precedenti (lo storico li usa come chiave);
2. se servono pittogrammi o guide nuove, aggiungere **chiavi nuove** a `figure.json`/`guida.json` (quelle della 1.0
   non si cambiano: `gym:valida` lo controlla);
3. aggiungere i contributi muscolari dei nuovi esercizi a `gym/src/data/contributi.json` (senza, la mappa li elenca fra
   gli esclusi «senza mappa») e le righe «da verificare» in `DA_VERIFICARE.md`;
4. `npm run test:gym` (`validaCatalogo`, unicità degli id, nome del file = id) e `npm run gym:valida`;
5. commit `feat(gym): scheda 4` (per il changelog vale D-23, domanda 1 del contratto).

`scheda-1.json`, `scheda-2.json` e `scheda-3.json` non si toccano dopo le prime sedute: lo storico chiuso ne dipende.

## Collaudo sul telefono

Quello che gli E2E non possono provare (iOS vero, schermo, voce, condivisione, telefoni di fascia bassa). Da fare a
ogni versione che tocca timer, schermo, condivisione o vista trainer; annotare versione del sistema e del browser.

**PWA, timer, schermo, voce** (bp-2 §15.3)

- [ ] M1 · iPhone iOS ≥ 18.4, app installata: Inizia, spunta, telefono fermo sulla panca per 3 min → schermo acceso,
      VAI a fine recupero; dopo un cambio d'app e il ritorno lo schermo resta acceso senza toccare.
- [ ] M2 · iPhone in risparmio energetico, come M1 → annotare se il lock viene rifiutato («Tocca lo schermo…»).
- [ ] M3 · iPhone: voce con l'interruttore silenzioso acceso e spento, con musica in cuffia → si sente? La musica si
      abbassa e riprende?
- [ ] M4 · Android Chrome installata: tutte le vibrazioni e il galoppo sono riconoscibili.
- [ ] M5 · iPhone 18.x e 26.x, solo se si valuta `APTICA_SWITCH_IOS`: tic al tocco sì o no per versione.
- [ ] M6 · iPhone e Android in modalità aereo: l'app installata si apre; «Aggiorna» dal banner non resta bloccato.
- [ ] M7 · entrambi: pubblicata una versione nuova → banner, «Aggiorna», «Versione app» cambiata in Dati.
- [ ] M8 · entrambi: spunta, telefono bloccato, sblocco dopo la fine → nessuna voce in ritardo, banner con l'ora giusta.
- [ ] M9 · telefono di Stefano: link `trainer.html#k=…` da WhatsApp, poi offline → vista trainer; offline la copia
      salvata con l'avviso.

**Uso in sala** (bp-3 §14.3)

- [ ] Una mano sola e mani sudate: tastierino, «✓ Conferma & Recupera», Focus Bar.
- [ ] Leggibilità sotto le luci della palestra.
- [ ] iPhone con regione Italia: nessuna tastiera di sistema, la virgola giusta nei carichi (8,75).
- [ ] VoiceOver e TalkBack sul cassetto: nomi dei tasti, valore letto («22,5 chili per lato»).
- [ ] Schermo che resta acceso durante un recupero di 3′.

**Privacy e condivisione** (bp-5 §9.9)

- [ ] M-PQ-01 · tempo di decifratura a 600.000 iterazioni sul telefono di Stefano e su quello di Alessandro
      (Diagnostica: «decifra: N ms»); sopra i 2 s se ne parla.
- [ ] M-PQ-02 · link su WhatsApp: anteprima con `og-trainer.jpg`; apertura dal browser interno di WhatsApp (Android) e da
      Safari (iOS): il `#k=` arriva.
- [ ] M-PQ-03 · condivisione di `storico.enc.json` dall'app installata, su iOS e Android.
- [ ] M-PQ-04 · import di un backup cifrato dall'app File di iOS e da Google Drive.
- [ ] M-PQ-05 · incollare il link di Stefano copiato da WhatsApp nel campo del ripristino (spazi, a capo).
- [ ] M-PQ-06 · il gestore password propone di salvare la passphrase del backup (Portachiavi, Google Password Manager).
- [ ] M-PQ-07 · anteprima aperta da `http://<ip-locale>` → messaggio «Questo browser non può decifrare…» (atteso).

**Della 2.0** (contratto §7.5)

- [ ] M-IH-01 · «Pubblica per Stefano» e «Briefing» su Android: foglio di condivisione o Download, e nel secondo caso la
      riga «Su Android il file finisce in Download: allegalo a mano su WhatsApp.»; stesso giro su iOS.
- [ ] M-IH-02 · vista trainer da `trainer.html#k=…` su un Android di fascia bassa (WebView di WhatsApp) e su iOS 16.x.
- [ ] M-IH-03 · recupero col telefono bloccato: nessun suono; al rientro il banner «Recupero finito alle …».
- [ ] M-IH-04 · azzeramento su iOS con l'anteprima del file non salvata: la copia «pre-azzeramento» si ripristina da
      Dati → Copie di sicurezza.

**App Android** (il guscio in `gym/android`, che carica questo sito e gli mette davanti `window.IronHorseNativo`)

Negli E2E il guscio è un doppio finto (`tests/fabbrica/ponte-finto.ts`): sul telefono vero resta da provare tutto ciò
che passa dal ponte.

- [ ] A1 · recupero a telefono bloccato: la notifica col conto alla rovescia, e a fine recupero notifica con suono,
      vibrazione e frase a voce (la musica si abbassa); al rientro nessun suono in ritardo e nessun «recupero perso».
- [ ] A2 · notifiche negate: al primo recupero il foglio «Ti avviso quando finisce il recupero» (anche dalla «Modalità
      trainer» a schermo pieno: il foglio le sta sopra); sotto «☀ Schermo» la riga dice che l'avviso arriva solo a voce
      (o che non arriva, se sul telefono manca la voce) e «Attiva le notifiche» apre la richiesta di Android. Tolte
      dalle impostazioni di Android e tornati nell'app, la riga cambia da sola. A notifiche attive la riga dice che a
      telefono bloccato arrivano la fine del recupero e della tenuta, non EMOM e AMRAP.
- [ ] A3 · voce: appena aperta l'app il pannello passa da «Suoni» a «Voce» senza toccare nulla; su un telefono senza
      la voce italiana compare la riga «Sul telefono manca la voce italiana…» e la voce parla lo stesso.
- [ ] A4 · file (backup in chiaro e cifrato, backup di fine seduta, briefing, dati grezzi dalla Diagnostica): il file è
      nella cartella Download, l'app dice «Salvato in Download ✔» e subito dopo si apre il foglio di condivisione.
      Chiuso il foglio senza mandare nulla, il messaggio resta vero. Il messaggio si legge anche col foglio di
      condivisione aperto?
- [ ] A5 · azzeramento dello storico: il backup «prima-del-reset» è nei Download prima che i dati spariscano.
- [ ] A6 · tasto Indietro: chiude una cosa alla volta (tour, foglio, tastierino, cronometro, guida, modalità trainer,
      pagina dello Storico, scheda), poi manda l'app in secondo piano senza chiuderla.
- [ ] A7 · widget e scorciatoie dell'icona: «Oggi» e «Storico» aprono la scheda giusta; il widget cambia quando la
      seduta comincia e quando si chiude, e dopo mezzanotte mostra il giorno dopo anche ad app chiusa.
- [ ] A8 · primo avvio con lo storico vuoto: «Porta qui il tuo storico»; per primo il file di backup (in chiaro, fatto
      al momento nella IronHorse di prima: porta tutto) scelto dal selettore di Android, poi il link del trainer
      incollato (porta solo le sedute chiuse).
- [ ] A9 · «Salva PDF» del report: la stampa di Android col foglio di stile della stampa.
- [ ] A10 · se la pagina si carica ma l'app non parte (dopo 10 secondi compare il riquadro di soccorso): «Scarica i
      dati» mette il file nei Download e il bottone lo dice.
- [ ] A11 · pubblicato un `versione.json` con un codice più alto nella cartella `ironhorse/` accanto a `gym/` (fuori
      dalla base del service worker; `url` relativo a `versione.json`): l'avviso sopra la barra delle schede, «Scarica»
      apre il file nel browser del telefono.
- [ ] A12 · memoria del telefono piena (o guscio che non riesce né a salvare né a condividere): l'export dice
      «Azione non riuscita: riprova.», l'azzeramento «Backup non riuscito: non ho cancellato nulla.», e nessun file
      risulta «scaricato».
- [ ] A13 · «Android System WebView» più vecchio della 111: al posto dell'app il riquadro che dice di aggiornarlo dal
      Play Store.

## Dove sta cosa

`src/types.ts` (tipi condivisi, non si modifica), `src/costanti.ts`, `src/catalogo/` e `src/data/` (le schede),
`src/persistenza/` (Archivio, IndexedDB, mirror `gym_v1`), `src/dominio/` (puro), `src/crypto/` e `src/condivisione/`,
`src/pwa/`, `src/sw/`, `src/timer/`, `src/schermo/`, `src/feedback/`, `src/ui/` (viste e stile), `src/app/` e
`src/main.ts` (composizione: servizi, avvio, contesto vivo, vista trainer, tour guidato dell'atleta e del trainer in `src/app/tour/`). Test Vitest in `tests/<area>/`,
E2E in `e2e/<area>/`.

`src/nativo/ponte.ts` è il ponte verso l'app Android (`gym/android`): l'unico punto che tocca `window.IronHorseNativo`,
con i messaggi del contratto, le capacità dichiarate dal guscio e la consegna dei file. È una foglia: lo usano `src/app/`,
`pwa/`, `feedback/`, `schermo/`, `timer/` e il salvagente; la UI no, riceve tutto dai Servizi. Nel browser l'oggetto non
c'è e ogni scelta ricade su ciò che fa il browser. Gli adattatori nativi stanno accanto a quelli del browser
(`feedback/voce.ts`, `feedback/aptica.ts`, `schermo/controllo-nativo.ts`, `pwa/file.ts`); in `src/app/` c'è ciò che
l'app ha in più del sito: `android.ts` (lo collega all'avvio, solo col ponte), `indietro.ts` (tasto Indietro),
`timer-nativo.ts` (il conto alla rovescia tenuto dal guscio), `notifiche-nativo.ts` (permesso delle notifiche),
`widget-nativo.ts` (dati del widget), `versione-app.ts` (avviso di una versione nuova dell'app: legge
`../ironhorse/versione.json`, la cartella accanto a `gym/` dove stanno anche la pagina di download e il file dell'app,
fuori dalla base del service worker). Stile in
`src/ui/stile/app-android.css`; test in `tests/nativo/` ed `e2e/nativo/`, col guscio finto di
`tests/fabbrica/ponte-finto.ts`.
