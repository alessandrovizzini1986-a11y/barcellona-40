# La firma dell'app

Android accetta un aggiornamento solo se è firmato con lo stesso certificato della versione installata. Qui c'è
tutto ciò che serve per rifare la stessa firma da qualunque macchina, senza tenere segreti nel repo.

- `ironhorse-cert.pem` è il certificato pubblico (CN=IronHorse, valido fino al 2056). È stato generato una volta e
  **non va mai rigenerato**: Android confronta proprio questi byte.
  Impronta SHA-256: `3C:34:22:CC:8B:BC:FB:2D:6E:0F:60:91:FD:73:FE:E8:24:CF:84:4D:FB:E4:60:EE:B5:C2:B8:8A:B9:6E:47:5B`
- `deriva.mjs` ricava la chiave privata (ECDSA P-256) dalla chiave dell'app, cioè il valore `k` che il link del
  trainer aveva **a dicembre 2026**, con HKDF-SHA256. Stesso valore, stessa chiave di firma, sempre. Quel valore
  non sta nel repo.
- `firma.sh` firma il release, verifica firma e impronta, e solo dopo mette `ironhorse.apk` e `versione.json` in
  `public/ironhorse/` alla radice del repo. Il sito li pubblica in `…/barcellona-40/ironhorse/`, accanto alla
  pagina di download (`public/ironhorse/index.html`), fuori da `/gym/`: sotto `/gym/` risponde il service worker
  dell'app, che al posto della pagina e dell'APK darebbe l'app.

```
cd gym/android
./costruisci.sh release
IRONHORSE_CHIAVE=… ./firma/firma.sh "cosa cambia in questa versione"
```

## Pubblicare una versione nuova

1. Alza `versionCode` (e `versionName`) in `app/build.gradle.kts`. `firma.sh` si rifiuta di pubblicare un codice
   che non supera quello già in `versione.json`: l'app installata propone l'aggiornamento solo se il codice sale.
2. `./costruisci.sh release`, poi `firma.sh` come sopra.
3. Commit di `public/ironhorse/` e pubblicazione del sito. L'app installata legge `../ironhorse/versione.json`
   all'avvio e mostra l'avviso con «Scarica»; l'APK nuovo si installa sopra e i dati restano.

L'app non si disinstalla mai per aggiornarla: `allowBackup` è spento, disinstallare cancella tutti i dati.

## Se la chiave del link cambia

Nell'app c'è «Cambia chiave» (Storico → Dati e backup), che dà al trainer un link nuovo. La firma **non** segue
quel cambio: resta legata al valore di dicembre 2026. Chi cambia la chiave deve conservare il link vecchio
(basta la parte dopo `#k=`), altrimenti la firma non si può più rifare e l'unico aggiornamento possibile diventa
backup, disinstallazione e installazione da capo con una firma nuova.

Chi conosce quel link può ricavare la stessa chiave di firma. Un aggiornamento va comunque installato a mano dal
telefono: non esiste un canale che lo installi da solo.

## Prima del 2027: la verifica degli sviluppatori

Google ha annunciato che sui telefoni Android certificati le app andranno registrate da uno sviluppatore
verificato, con estensione a tutti i paesi dal 2027 (da ricontrollare sulle pagine ufficiali quando si avvicina
la data: i tempi e le eccezioni sono cambiati più volte). Per un'app usata da una persona sola è previsto un
conto gratuito a distribuzione limitata sulla Android Developer Console: lì si registra il pacchetto
`it.ironhorse.gym` con questa firma (l'impronta qui sopra). Serve la chiave di firma: farlo finché la si sa
derivare.
