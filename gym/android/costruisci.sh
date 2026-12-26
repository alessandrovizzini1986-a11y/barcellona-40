#!/usr/bin/env bash
# Costruisce l'APK di IronHorse.
#   ./costruisci.sh [debug|release] [URL]
# URL (facoltativo) è il sito che la WebView carica. Senza, vale il sito pubblicato: è così che si fa il release
# di produzione. Per provare contro un server locale:
#   ./costruisci.sh debug http://localhost:4173/barcellona-40/gym/      (http passa solo in debug e solo verso localhost)
# L'APK release esce NON firmato e già allineato: si firma dopo con firma/firma.sh (vedi firma/LEGGIMI.md).
set -euo pipefail
cd "$(dirname "$0")"

variante="${1:-debug}"
url="${2:-}"
case "$variante" in
  debug)   compito=assembleDebug;   apk=app/build/outputs/apk/debug/app-debug.apk ;;
  release) compito=assembleRelease; apk=app/build/outputs/apk/release/app-release-unsigned.apk ;;
  *) echo "uso: $0 [debug|release] [URL]" >&2; exit 2 ;;
esac
# Il release lascia passare solo https: con un indirizzo http non caricherebbe mai niente.
if [ "$variante" = release ] && [ -n "$url" ] && [ "${url#https://}" = "$url" ]; then
  echo "il release carica solo https: $url" >&2; exit 2
fi

# L'SDK: ANDROID_HOME, oppure sdk.dir in local.properties, oppure il posto dove lo mette il README.
if [ -z "${ANDROID_HOME:-}" ] && [ ! -f local.properties ] && [ -d /home/user/android-sdk ]; then
  export ANDROID_HOME=/home/user/android-sdk
fi

# Dove Maven Central risponde «429 Too Many Requests»: SPECCHIO_MAVEN=1 ./costruisci.sh …
specchio=()
if [ -n "${SPECCHIO_MAVEN:-}" ]; then specchio=(--init-script gradle/specchio-maven.init.gradle.kts); fi

./gradlew ${specchio[@]+"${specchio[@]}"} ":app:$compito" ${url:+"-PurlApp=$url"}
echo "$variante → ${url:-il sito pubblicato}"
ls -l "$apk"
