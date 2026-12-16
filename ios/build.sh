#!/bin/bash
# Сборка Tornado Deck для iPad без проекта Xcode: clang + ручная упаковка .app и .ipa.
# Запускается на macOS (GitHub Actions). Результат: ios/out/Tornado-Deck-iPad.ipa (без подписи, подписывает Sideloadly).
# Цель: iOS 12.0, arm64 (iPad Air 1, чип A7). Xcode 26.4+ на iOS 12 даёт вылет при запуске, поэтому берём Xcode 16.
set -euo pipefail
cd "$(dirname "$0")"
VERSION=$(node -p "require('../web/package.json').version")
BUILD=${BUILD_NUMBER:-1}
OUT=out; APP=$OUT/Payload/TornadoDeck.app
rm -rf "$OUT"; mkdir -p "$APP/www"
SDK=$(xcrun --sdk iphoneos --show-sdk-path)
echo "Xcode: $(xcodebuild -version | head -1), SDK: $SDK"
xcrun --sdk iphoneos clang -fobjc-arc -fmodules -O2 -arch arm64 -miphoneos-version-min=12.0 -isysroot "$SDK" \
  -framework UIKit -framework WebKit -framework Foundation -framework SystemConfiguration \
  -Wl,-no_fixup_chains \
  src/main.m -o "$APP/TornadoDeck"
sed -e "s/@@VERSION@@/${VERSION%%-*}/" -e "s/@@BUILD@@/$BUILD/" Info.plist > "$APP/Info.plist"
plutil -lint "$APP/Info.plist"
plutil -convert binary1 "$APP/Info.plist"
printf 'APPL????' > "$APP/PkgInfo"
cp www/index.html "$APP/www/index.html"
cp res/icon76.png  "$APP/AppIcon76x76~ipad.png"
cp res/icon152.png "$APP/AppIcon76x76@2x~ipad.png"
cp res/icon167.png "$APP/AppIcon83.5x83.5@2x~ipad.png"
# Проверка: минимальная версия iOS в самом файле программы и отсутствие chained fixups (их iOS 12 не понимает)
otool -l "$APP/TornadoDeck" | grep -A4 -E 'LC_BUILD_VERSION|LC_VERSION_MIN_IPHONEOS' | head -12
if otool -l "$APP/TornadoDeck" | grep -q LC_DYLD_CHAINED_FIXUPS; then echo "ОШИБКА: chained fixups, на iOS 12 не запустится"; exit 1; fi
codesign -f -s - "$APP"    # временная подпись «ad-hoc», настоящую ставит Sideloadly
(cd "$OUT" && zip -qr -X "Tornado-Deck-iPad.ipa" Payload)
ls -l "$OUT/Tornado-Deck-iPad.ipa"
