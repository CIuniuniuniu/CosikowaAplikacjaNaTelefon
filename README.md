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

### Discord RPC na Windows

Uruchom aplikację Discord na komputerze. Na telefonie wybierz **Ustawienia → Discord → Połącz z Discordem na PC**. W oknie Windows wklej bieżący tajny klucz klienta aplikacji Pulpit44 (ID `1580715236959457323`) z zakładki OAuth2 i zatwierdź zgodę w Discordzie. W aplikacji deweloperskiej musi być zapisane przekierowanie `http://127.0.0.1:8765/callback`. Kod zgody wraca przez lokalne RPC. Nie trzeba uruchamiać serwera na porcie 8765 ani kopiować linku.

Klucz klienta trafia wyłącznie do wymiany kodu w Discordzie. Po potwierdzeniu sesji panel zapisuje token dostępu w `%LOCALAPPDATA%\Pulpit4\discord.dat`, zaszyfrowany przez Windows dla bieżącego użytkownika. Po wygaśnięciu ponów parowanie. Aby odłączyć konto, cofnij zgodę w autoryzowanych aplikacjach Discorda i po zatrzymaniu panelu usuń plik discord.dat. Nie udostępniaj klucza ani tokenu w zgłoszeniach błędów.

### Rozmowa i podgląd transmisji

Po pierwszej rozmowie telefon zapamiętuje lokalnie ID i nazwę ostatniego kanału. Aby wybrać inny, wklej link do kanału lub jego ID. Zielony status oznacza połączenie z aplikacją Discord. Czerwona słuchawka rozłącza rozmowę. Panel pobiera dostępne awatary z CDN Discorda, a przy braku zdjęcia pokazuje inicjał.

RPC nie dostarcza obrazu Go Live. Otwórz oglądaną transmisję w osobnym oknie Discorda, dotknij ikony monitora na telefonie i wybierz to okno w systemowym oknie Windows. Wszystko widoczne w wybranym źródle trafi na telefon. Wybierz wyłącznie okno transmisji. Podgląd nie przesyła dźwięku. Pokazuje do 5 klatek/s, maksymalnie 800 × 480. Dotknięcie obrazu przełącza pełny ekran. Ponowne dotknięcie monitora, wyjście z widoku lub brak żądań przez 6 sekund kończy przechwytywanie.
