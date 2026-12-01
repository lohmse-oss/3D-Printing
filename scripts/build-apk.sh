#!/usr/bin/env bash
# Baut die Android-App (APK) aus der eigenständigen HTML.
#   Voraussetzungen: JDK 17+, Android SDK (ANDROID_HOME) mit platforms;android-34 und build-tools;34.0.0
#   Release-Signatur (empfohlen): P2S_KEYSTORE=/pfad/schluessel.jks P2S_KEYSTORE_PASSWORD=... [P2S_KEY_ALIAS=p2s]
#   Ohne Schlüssel entsteht eine debug-signierte APK (installierbar, aber nicht update-fest zwischen Rechnern).
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_HOME:?ANDROID_HOME nicht gesetzt (Android SDK)}"
echo "sdk.dir=$ANDROID_HOME" > android/local.properties

node build.js
VERSION=$(node -p "require('./package.json').version")
mkdir -p releases

cd android
if [ -n "${P2S_KEYSTORE:-}" ]; then
  ./gradlew --no-daemon -q assembleRelease
  SRC=app/build/outputs/apk/release/app-release.apk
else
  echo "Hinweis: kein P2S_KEYSTORE gesetzt -> debug-signierte APK"
  ./gradlew --no-daemon -q assembleDebug
  SRC=app/build/outputs/apk/debug/app-debug.apk
fi
cp "$SRC" "../releases/p2s-druck-coach-${VERSION}.apk"
echo "fertig: releases/p2s-druck-coach-${VERSION}.apk"
