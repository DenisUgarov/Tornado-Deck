# Tornado Deck для iPad

Нативная программа для iPad на iOS 12+ (проверена на iPad Air 1, iOS 12.5.8, 16.12.2026). Вид DEN E-Ink: чёрно-белый, без анимаций и теней, чтобы старому чипу A7 было легко.

## Как устроено
- `src/main.m` — оболочка на Objective-C: WKWebView, страница по своей схеме `denfx://app/`.
  Программа сама отдаёт странице `/wx/...` (погода AviationWeather.gov), `/state` (данные симулятора), `/dev` (заряд и связь с ПК).
- Данные MSFS идут **по USB-кабелю**: программа слушает порт 8778 на iPad (только 127.0.0.1), мост `Tornado Deck bridge.cmd` подключается к нему через службу Apple Mobile Device (usbmux) и раз в 2 с шлёт строку JSON. Брандмауэр не нужен.
- `page.mjs` — собирает `www/index.html` из `web/dist/kindle.html` (`KINDLE=1`, цель Safari 12) + `deck/kindle.css` и `deck/polyfill.js` (копии из DEN-EINK-CONTROL-CENTER/frontend/deck).
- `build.sh` — сборка без проекта Xcode (clang + упаковка .ipa). Только Xcode 16: сборки Xcode 26.4+ вылетают при запуске на iOS 12 (форум Apple, тема 820791). Скрипт проверяет `minos 12.0` и отсутствие chained fixups.

## Сборка
GitHub Actions `.github/workflows/ios.yml` (macos-15, Xcode 16.4) при пуше в ветку `ios`; результат — артефакт `Tornado-Deck-iPad.ipa` (без подписи).

## Установка
Подпись и установка: Sideloadly с отдельным техническим Apple ID (не основным). Бесплатная подпись действует 7 дней, Sideloadly продлевает её сам, если включено автообновление и iPad подключён к ПК. Первый раз на iPad: Settings → General → Device Management → Trust.

## Проверка с ПК (без рук)
Папка `F:\Projects\iPad-Old`: `devtools.py mount 12.4` (образ разработчика, до перезагрузки iPad), `devtools.py launch app.denflight.ipad`, `devtools.py shot файл.png`.
