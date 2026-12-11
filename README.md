# CosikowaAplikacjaNaTelefon

Dotykowy panel do sterowania komputerem z Windows 10/11 x64. Wersja USB instaluje aplikację Pulpit4.apk i otwiera ją na Androidzie w poziomie. PC przesyła odczyty i odbiera polecenia przez kabel danych.

## Uruchomienie przez USB

**Start jednym kliknięciem.** Pobierz i uruchom [Pulpit4-USB.exe](https://github.com/CIuniuniuniu/CosikowaAplikacjaNaTelefon/raw/refs/heads/pobierz-windows/Pulpit4-USB.exe). Instalator uruchamia panel z profilu użytkownika i dodaje do menu Start opcje „Uruchom panel” i „Zatrzymaj panel”. Telefon wymaga włączonego i autoryzowanego debugowania USB.

Alternatywnie możesz użyć paczki ZIP:

1. Rozpakuj paczkę **Pulpit4-USB-Windows-x64.zip** na PC.
2. Włącz debugowanie USB na telefonie, podłącz kabel danych i zaakceptuj klucz komputera.
3. Uruchom **START-USB.exe**. Skrypt korzysta z zainstalowanego ADB albo proponuje jednorazowe pobranie Android SDK Platform-Tools. Otworzy pełnoekranową aplikację telefonu i poczeka na ponowne połączenie po odpięciu kabla.
4. Opcjonalny **AUTOSTART-USB.cmd** włącza lub wyłącza uruchamianie po zalogowaniu do Windows. Do działania może być potrzebne odblokowanie telefonu.

Muzyka, Na co dzień i Zegar to trzy przełączane widoki. Zdobycie aktualnej pogody i odtwarzanie muzyki z internetu wymaga dostępu do sieci. Podstawowe sterowanie działa lokalnie przez USB. Pełna instrukcja znajduje się w [USB.txt](WindowsUSB/USB.txt).

[Pobierz wersję USB dla Androida i Windows x64](https://github.com/CIuniuniuniu/CosikowaAplikacjaNaTelefon/blob/pobierz-windows/Pulpit4-USB-Windows-x64.zip)

Dotychczasowe okno panelu Windows nadal uruchamia się przez Pulpit4.exe. Jego konfigurację opisuje [START.txt](START.txt).
