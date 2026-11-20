# ЛР Автомобили Альфа

Независимая локальная программа для ООО «ЛР Автомобили»: ПК и Android 1.0.0.
Рабочая папка Windows: D:\ЛР Автомобили Альфа. Внутри: pc и android.
Старая CRM и приложения contract-app / contract-android не изменяются.

Основа договора: новый образец в pc/sources/contract-source.docx. НДС 7%, директор Хоменко Евгений Андреевич, ИНН 9701264713, КПП 770101001, ОГРН 1237700758690, расчётный счёт 40702810201890004900.
Постоянные юридические формулировки сохранены, включая исходные опечатки. Меняются только поля договора, клиента, менеджера и автомобиля. Неуказанные характеристики автомобиля остаются пустыми.

Новое согласие создаётся как редактируемый DOCX по pc/templates/consent.pdf. Заполняется только верхний блок. Нижние выбор, ФИО, подпись и дата остаются для ручного заполнения.

В блоке «Менеджер» один раз заполняются телефон и рабочая почта. Начальное значение почты — ZakazLisaRulit@yandex.ru. После «Новый договор» обе настройки сохраняются. Данные клиента очищаются. Каждый документ использует почту из поля managerEmail.

Зелёные SVG, PNG и ICO отличают программу. Номер версии виден в шапке: ПК берёт его из package.json, Android — из app/build.gradle. При изменении номера необходимо пересобрать приложение.

Изоляция:
- ПК: appId com.lr.automobiles.alfa.desktop; отдельный профиль LR-Automobiles-Alfa.
- Android: applicationId com.lr.automobiles.alfa; отдельное хранилище. Интернет и системное резервное копирование отключены.
- Старые черновики и клиентские данные автоматически не импортируются.

## Сборка ПК
В pc: npm ci; npm test; npm run dist.
EXE: pc/release/LR-Automobiles-Alfa-1.0.0-setup.exe и portable.exe.

## Сборка Android
В android: npm ci; npm run sync:windows; npm run build; npm test.
Затем powershell -ExecutionPolicy Bypass -File scripts\build.ps1.
Для первого релиза новой программы создайте её собственный ключ scripts\create-signing.ps1, только если signing.properties отсутствует. При следующих обновлениях используйте этот же ключ.
APK: android/release/LR-Automobiles-Alfa-Android-1.0.0.apk.

## Проверка документов
Python, python-docx и Poppler нужны только разработчику для сборки шаблонов, а не пользователям:
pc/scripts/build-contract-template.py — воспроизведение шаблона из нового исходника;
pc/scripts/build-consent-template.py — перенос текста согласия;
pc/scripts/verify-consent-source.py — точное сравнение текста согласия;
pc/scripts/verify-contract-source.py — проверка неизменяемого текста договора.
Обязательно визуально проверять обычные и длинные ФИО/адреса. EXE и APK не коммитить.
