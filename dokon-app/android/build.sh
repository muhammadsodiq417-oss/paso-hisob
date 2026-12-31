#!/bin/bash
# dokon/ papkasidan PASO-Dokon-<versiya>.apk yasaydi (Gradle'siz). Versiya dokon/version.json dan olinadi.
#   ANDROID_JAR — android.jar (API 34+), D8 — d8.jar yoki r8.jar, KS va KSPASS — imzo kaliti va paroli fayllari (OMBORGA QO'SHILMAYDI)
#   ./build.sh <chiqadigan papka>
set -e
OUT=$(realpath -m "${1:?chiqadigan papka}"); cd "$(dirname "$0")"; : "${ANDROID_JAR:?}" "${D8:?}" "${KS:?}" "${KSPASS:?}"; unset JAVA_TOOL_OPTIONS
node ../versiya.mjs tekshir
VER=$(node -p "require('../../dokon/version.json').version"); KOD=$(node -p "const [a,b,c]='$VER'.split('.').map(Number);a*10000+b*100+c"); W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; mkdir -p "$W"/{assets/dokon,gen,cls,dex} "$OUT"
cp -r ../../dokon/. "$W/assets/dokon/"; rm -f "$W/assets/dokon/sw.js"; find "$W/assets" -name '*.md' -delete
"${AAPT2:-aapt2}" compile --dir res -o "$W/res.zip"
"${AAPT2:-aapt2}" link -o "$W/a.apk" -I "$ANDROID_JAR" --manifest AndroidManifest.xml --min-sdk-version 23 --target-sdk-version 34 --version-code "$KOD" --version-name "$VER" --java "$W/gen" -A "$W/assets" "$W/res.zip"
javac -nowarn -Xlint:-options -source 11 -target 11 -cp "$ANDROID_JAR" -d "$W/cls" java/uz/paso/dokon/*.java "$W"/gen/uz/paso/dokon/R.java
L=(--lib "$ANDROID_JAR"); unzip -l "$ANDROID_JAR" java/lang/Object.class >/dev/null 2>&1 || L+=(--lib "$(dirname "$(dirname "$(readlink -f "$(command -v javac)")")")")   # java.* sinflari bo'lmagan kutubxona bo'lsa — JDK dan
java -cp "$D8" com.android.tools.r8.D8 --release --min-api 23 "${L[@]}" --output "$W/dex" $(find "$W/cls" -name '*.class')
(cd "$W/dex" && zip -q ../a.apk classes.dex); "${ZIPALIGN:-zipalign}" -f 4 "$W/a.apk" "$W/b.apk"
F="$OUT/PASO-Dokon-$VER.apk"; "${APKSIGNER:-apksigner}" sign --min-sdk-version 23 --ks "$KS" --ks-pass "file:$KSPASS" --out "$F" "$W/b.apk"; rm -f "$F.idsig"
"${APKSIGNER:-apksigner}" verify --min-sdk-version 23 "$F"; ls -la "$F"
