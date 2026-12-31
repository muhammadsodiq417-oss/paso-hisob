#!/bin/bash
# Android ilovaning telefonsiz sinovlari.
#   ANDROID_JAR — android.jar (API 34) yoki shunga teng kutubxona
#   ROBO — Robolectric kutubxonalari papkasi (*.jar), ROBO_OPT — uning sozlamasi (masalan -Drobolectric.offline=true ...), APK — build.sh yasagan fayl: berilsa ilovaning o'zi ham sinaladi
set -e
cd "$(dirname "$0")"; W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
: "${ANDROID_JAR:?ANDROID_JAR kerak}"; if [ -z "$PROXY_OZIM" ]; then unset JAVA_TOOL_OPTIONS; fi
javac -nowarn -d "$W" -cp "$ANDROID_JAR" java/uz/paso/dokon/Veb.java test/VebSinov.java
java -cp "$W:$ANDROID_JAR" uz.paso.dokon.VebSinov
[ -n "$ROBO" ] || exit 0
mkdir -p "$W"/{apk,gen,com/android/tools}; unzip -q "$APK" 'assets/*' AndroidManifest.xml -d "$W/apk"
printf 'android_resource_apk=%s\nandroid_merged_assets=%s\nandroid_merged_manifest=%s\nandroid_custom_package=uz.paso.dokon\n' "$APK" "$W/apk/assets" "$PWD/AndroidManifest.xml" > "$W/com/android/tools/test_config.properties"
javac -nowarn -Xlint:none -d "$W" -cp "$ANDROID_JAR:$ROBO/*" java/uz/paso/dokon/*.java test/IlovaSinov.java
java ${ROBO_OPT} -cp "$W:$ROBO/*:$ANDROID_JAR" org.junit.runner.JUnitCore uz.paso.dokon.IlovaSinov
