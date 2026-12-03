#!/bin/bash
# Builds dist/Studio-Desk.apk with the Android SDK that Android Studio installed (no Gradle needed).
# The signing key lives in studio-desk/private/ (never uploaded). Keep it: updates must be signed with the same key.
set -euo pipefail
cd "$(dirname "$0")"
SDK="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
export JAVA_HOME; export PATH="$JAVA_HOME/bin:$PATH"
BT="$SDK/build-tools/$(ls "$SDK/build-tools" | sort -V | tail -1)"
JAR="$SDK/platforms/$(ls "$SDK/platforms" | sort -V | tail -1)/android.jar"
VERSION_CODE=${VERSION_CODE:-1}; VERSION_NAME=${VERSION_NAME:-1.0}
OUT=../../dist; KS=../../private/android-release.keystore; KSPASS=../../private/android-keystore-password.txt
B=$(mktemp -d); mkdir -p "$B/res" "$B/gen" "$B/classes" "$OUT"
if [ ! -f "$KS" ]; then
  head -c 24 /dev/urandom | base64 | tr -d '/+=' > "$KSPASS"; chmod 600 "$KSPASS"
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$KS" -alias studiodesk -keyalg RSA -keysize 3072 -validity 10000 \
    -storepass "$(cat "$KSPASS")" -keypass "$(cat "$KSPASS")" -dname "CN=Studio Desk, O=creeze studio" >/dev/null 2>&1
  chmod 600 "$KS"
fi
"$BT/aapt2" compile --dir res -o "$B/res.zip"
"$BT/aapt2" link -o "$B/base.apk" -I "$JAR" --manifest AndroidManifest.xml --java "$B/gen" \
  --min-sdk-version 29 --target-sdk-version 34 --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" "$B/res.zip"
"$JAVA_HOME/bin/javac" --release 11 -nowarn -cp "$JAR" -d "$B/classes" $(find src "$B/gen" -name '*.java') 2>&1 | grep -v "^Note:" || true
"$BT/d8" --release --min-api 29 --lib "$JAR" --output "$B" $(find "$B/classes" -name '*.class')
(cd "$B" && zip -q -j base.apk classes.dex)
"$BT/zipalign" -f -p 4 "$B/base.apk" "$B/aligned.apk"
"$BT/apksigner" sign --ks "$KS" --ks-key-alias studiodesk --ks-pass "file:$KSPASS" --out "$OUT/Studio-Desk.apk" "$B/aligned.apk"
"$BT/apksigner" verify "$OUT/Studio-Desk.apk"
rm -rf "$B" "$OUT/Studio-Desk.apk.idsig"
echo "Built: $OUT/Studio-Desk.apk"
