#!/usr/bin/env bash
# Firma il release e lo mette dove il sito lo pubblica: public/ironhorse/ alla radice del repo, cioè
# …/barcellona-40/ironhorse/, FUORI da /gym/ (lì comanda il service worker dell'app, che risponderebbe con l'app).
# Scrive anche versione.json, che l'app installata legge per proporre l'aggiornamento.
# La chiave privata non sta nel repo: si deriva ogni volta dalla chiave dell'app (vedi LEGGIMI.md).
# Uso, da gym/android:  IRONHORSE_CHIAVE=… ./firma/firma.sh ["note della versione"]
set -euo pipefail
qui="$(cd "$(dirname "$0")" && pwd)"
progetto="$(cd "$qui/.." && pwd)"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/home/user/android-sdk}}"
strumenti="$(ls -d "$sdk"/build-tools/* | sort -V | tail -1)"
grezzo="$progetto/app/build/outputs/apk/release/app-release-unsigned.apk"
uscita="$(cd "$progetto/../.." && pwd)/public/ironhorse"
impronta_attesa="3c3422cc8bbcfb2d6e0f6091fd73fee824cf844dfbe460eeb5c2b88ab96e475b"
errore() { echo "firma: $*" >&2; exit 1; }

[ -n "${IRONHORSE_CHIAVE:-}" ] || errore "manca IRONHORSE_CHIAVE"
[ -f "$grezzo" ] || errore "manca $grezzo: prima ./costruisci.sh release"

# Tutto in una cartella temporanea: in public/ironhorse arriva solo un APK già verificato.
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
node "$qui/deriva.mjs" "$tmp" >/dev/null || errore "non riesco a derivare la chiave"
"$strumenti/zipalign" -c -P 16 4 "$grezzo" || errore "il release non è allineato"
"$strumenti/apksigner" sign --key "$tmp/firma.pk8" --cert "$qui/ironhorse-cert.pem" --out "$tmp/ironhorse.apk" "$grezzo" \
  || errore "apksigner non ha firmato: la chiave non corrisponde al certificato (IRONHORSE_CHIAVE sbagliata?)"

# Android confronta il certificato a ogni aggiornamento: con un'impronta diversa l'APK non si installerebbe sopra.
"$strumenti/apksigner" verify "$tmp/ironhorse.apk" >/dev/null || errore "la firma non si verifica"
impronta="$("$strumenti/apksigner" verify --print-certs "$tmp/ironhorse.apk" | sed -n 's/^Signer #1 certificate SHA-256 digest: //p')"
[ "$impronta" = "$impronta_attesa" ] || errore "impronta diversa dall'attesa: $impronta"

info="$("$strumenti/aapt2" dump badging "$tmp/ironhorse.apk" | sed -n 1p)"
codice="$(sed -n "s/.*versionCode='\([0-9]*\)'.*/\1/p" <<<"$info")"
nome="$(sed -n "s/.*versionName='\([^']*\)'.*/\1/p" <<<"$info")"
[ -n "$codice" ] && [ -n "$nome" ] || errore "non leggo versionCode e versionName dall'APK"

# Un APK nuovo con lo stesso codice di quello già pubblicato non verrebbe mai proposto a chi ha l'app.
if [ -f "$uscita/versione.json" ] && [ -z "${STESSO_CODICE:-}" ]; then
  prima="$(node -e 'try{process.stdout.write(String(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).codice))}catch{}' "$uscita/versione.json")"
  if [ -n "$prima" ] && [ "$codice" -le "$prima" ]; then
    errore "versionCode $codice non supera quello pubblicato ($prima): alzalo in app/build.gradle.kts (o STESSO_CODICE=1 se nessuno ha ancora installato quello pubblicato)"
  fi
fi

mkdir -p "$uscita"
mv "$tmp/ironhorse.apk" "$uscita/ironhorse.apk"
node -e 'const [c,n,t]=process.argv.slice(1);process.stdout.write(JSON.stringify({codice:Number(c),nome:n,url:"ironhorse.apk",note:t},null,2)+"\n")' "$codice" "$nome" "${1:-}" > "$uscita/versione.json"
echo "firmato: $uscita/ironhorse.apk  (versione $nome, codice $codice, $(stat -c %s "$uscita/ironhorse.apk") byte)"
