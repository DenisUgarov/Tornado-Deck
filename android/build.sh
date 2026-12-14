#!/bin/bash
# Сборка APK без Gradle. Версия берётся из web/package.json. Ключ debug.keystore в git не попадает: без него обновления не установятся поверх.
set -e; cd "$(dirname "$0")"
S="${ANDROID_HOME:-$USERPROFILE/DevTools/android-sdk}"; S="$(cygpath -m "$S")"; B="$S/build-tools/36.0.0"; P="$S/platforms/android-36/android.jar"; J="$(cygpath -m "${JAVA_HOME:-$USERPROFILE/DevTools/jdk-21}")/bin"
V="$(sed -n 's/.*"version": "\(.*\)".*/\1/p' ../web/package.json | head -1)"; C="$(python -I ../version.py "$V")"
rm -rf out; mkdir -p out/classes
"$B/aapt2.exe" compile -o out/res.zip --dir res
"$B/aapt2.exe" link -o out/a.apk out/res.zip -I "$P" --manifest AndroidManifest.xml --version-code "$C" --version-name "$V" -A assets
"$J/javac.exe" -encoding UTF-8 -source 11 -target 11 -classpath "$P" -d out/classes src/app/denflight/*.java 2>&1 | grep -v warning || true
"$J/java.exe" -cp "$B/lib/d8.jar" com.android.tools.r8.D8 --min-api 26 --lib "$P" --output out $(find out/classes -name '*.class' | sed "s/\\$/\\$/g")
python -I - <<'P2'
import zipfile
with zipfile.ZipFile('out/a.apk','a',zipfile.ZIP_DEFLATED) as z: z.write('out/classes.dex','classes.dex')
P2
"$B/zipalign.exe" -f 4 out/a.apk out/b.apk
[ -f debug.keystore ] || "$J/keytool.exe" -genkeypair -keystore debug.keystore -storepass android -keypass android -alias d -keyalg RSA -validity 10000 -dname "CN=DEN Flight debug" 2>/dev/null
"$J/java.exe" -jar "$B/lib/apksigner.jar" sign --ks debug.keystore --ks-pass pass:android --out out/Tornado-Deck.apk out/b.apk
ls -l out/Tornado-Deck.apk
