# CosikowaAplikacjaNaTelefon

Dotykowy panel do sterowania komputerem z Windows 10/11 x64. Wersja USB instaluje aplikację Pulpit4.apk i otwiera ją na Androidzie w poziomie. PC przesyła odczyty i odbiera polecenia przez kabel danych.

## Uruchomienie przez USB

**Start jednym kliknięciem.** Pobierz i uruchom [Pulpit4-USB.exe](https://github.com/CIuniuniuniu/CosikowaAplikacjaNaTelefon/raw/refs/heads/pobierz-windows/Pulpit4-USB.exe). Instalator uruchamia panel z profilu użytkownika i dodaje do menu Start opcje „Uruchom panel” i „Zatrzymaj panel”. Telefon wymaga włączonego i autoryzowanego debugowania USB.

Alternatywnie możesz użyć paczki ZIP:

1. Rozpakuj paczkę **Pulpit4-USB-Windows-x64.zip** na PC.
2. Włącz debugowanie USB na telefonie, podłącz kabel danych i zaakceptuj klucz komputera.
3. Uruchom **START-USB.exe**. Skrypt korzysta z zainstalowanego ADB albo proponuje jednorazowe pobranie Android SDK Platform-Tools. Otworzy pełnoekranową aplikację telefonu i poczeka na ponowne połączenie po odpięciu kabla.
4. Opcjonalny **AUTOSTART-USB.cmd** włącza lub wyłącza uruchamianie po zalogowaniu do Windows. Do działania może być potrzebne odblokowanie telefonu.

Panel ma cztery główne widoki – Muzyka, Na co dzień, Zegar i Discord. Zdobycie aktualnej pogody i odtwarzanie muzyki z internetu wymaga dostępu do sieci. Podstawowe sterowanie działa lokalnie przez USB. Pełna instrukcja znajduje się w [USB.txt](WindowsUSB/USB.txt).

[Pobierz wersję USB dla Androida i Windows x64](https://github.com/CIuniuniuniu/CosikowaAplikacjaNaTelefon/blob/pobierz-windows/Pulpit4-USB-Windows-x64.zip)

Dotychczasowe okno panelu Windows nadal uruchamia się przez Pulpit4.exe. Jego konfigurację opisuje [START.txt](START.txt).

### Discord RPC na Windows

Uruchom aplikację Discord na komputerze. Na telefonie wybierz **Ustawienia → Discord → Połącz z Discordem na PC**. W oknie Windows wklej bieżący tajny klucz klienta aplikacji Pulpit44 (ID `1580715236959457323`) z zakładki OAuth2 i zatwierdź zgodę w Discordzie. W aplikacji deweloperskiej musi być zapisane przekierowanie `http://127.0.0.1:8765/callback`. Kod zgody wraca przez lokalne RPC. Nie trzeba uruchamiać serwera na porcie 8765 ani kopiować linku.

Klucz klienta trafia wyłącznie do wymiany kodu w Discordzie. Po potwierdzeniu sesji panel zapisuje token dostępu w `%LOCALAPPDATA%\Pulpit4\discord.dat`, zaszyfrowany przez Windows dla bieżącego użytkownika. Po wygaśnięciu ponów parowanie. Aby odłączyć konto, cofnij zgodę w autoryzowanych aplikacjach Discorda i po zatrzymaniu panelu usuń plik discord.dat. Nie udostępniaj klucza ani tokenu w zgłoszeniach błędów.

### Rozmowa na Discordzie

Po pierwszej rozmowie telefon zapamiętuje lokalnie ID i nazwę ostatniego kanału. Aby wybrać inny, wklej link do kanału lub jego ID. Zielony status oznacza połączenie z aplikacją Discord. Czerwona słuchawka rozłącza rozmowę. Panel pobiera dostępne awatary z CDN Discorda, a przy braku zdjęcia pokazuje inicjał.

W **Ustawienia → Personalizacja → Zegar** przełącznik „Sterowanie Discordem podczas rozmowy” włącza lub wyłącza przyciemnione przyciski mikrofonu, słuchawek i rozłączania. Domyślnie pojawiają się tylko podczas rozmowy, niezależnie od muzyki. Telefon zapamiętuje wybór.

### iPad przez sieć domową

Pobierz [START-IPAD.exe](https://raw.githubusercontent.com/CIuniuniuniu/CosikowaAplikacjaNaTelefon/pobierz-windows/START-IPAD.exe) na komputer z Windows x64. iPad i PC muszą być w tej samej podsieci IPv4. Używaj zaufanej sieci domowej, bo panel przesyła dane przez HTTP bez szyfrowania.

1. Uruchom EXE, wybierz połączenie komputera z routerem i kliknij **Uruchom panel**.
2. Jeśli pojawi się pytanie zapory Windows, zezwól na dostęp w sieci prywatnej.
3. Na iPadzie otwórz Safari, wpisz wyświetlony adres wraz z portem 43872 i przepisz osiem cyfr z PC.
4. Pozostaw okno panelu otwarte. Nowy kod odłącza poprzednią kartę, a zamknięcie okna na komputerze kończy udostępnianie.

Starsze Safari automatycznie dostaje uproszczone widoki muzyki, statystyk i skrótów, zegara oraz rozmowy Discord. Pełna personalizacja wymaga nowszego Safari.

### Wizualizator Spotify

Wybierz **Ustawienia → Personalizacja → Na co dzień → Pasek muzyki → Wizualizator Spotify** i włącz pasek muzyki. W uproszczonej wersji iPada przełącznik znajduje się bezpośrednio w ustawieniach w sekcji „Na co dzień”. Opcja jest domyślnie wyłączona i zapisywana lokalnie.

Słupki pokazują historię poziomu dźwięku sesji aplikacji Spotify.exe bieżącego użytkownika Windows. Panel odczytuje tylko poziomy szczytowe sesji przez Windows Core Audio (NAudio). Nie używa mikrofonu ani pomiaru całego wyjścia. Spotify w przeglądarce i odtwarzanie na innym urządzeniu przez Spotify Connect nie generują słupków. Podczas ciszy, po pauzie lub przy braku miejsca słupki znikają.

### Edycja widoku „Na co dzień”

Otwórz **Ustawienia → Edytuj układ kafelków**. Przeciągnij kafelek do jednej z dwóch kolumn albo na całą szerokość nad lub pod nimi. Możesz też stuknąć kafelek i wskazać miejsce. **Zapisz** zachowuje układ na tym urządzeniu. **Domyślny** przywraca układ początkowy po zapisaniu. W edytorze widać też kafelki ukryte. Po jego zamknięciu Discord pojawia się tylko podczas rozmowy.

Na telefonie **Personalizacja → Na co dzień → Rozmiar pierścieni** zmienia ich średnicę względem dostępnego miejsca. Panel dobiera liczbę rzędów automatycznie.

Na okładce, opisie lub tle odtwarzacza oraz paska muzyki przesuń palec w lewo do następnego utworu, w prawo do poprzedniego, a dotknięciem wstrzymaj lub wznów odtwarzanie. Suwak i panel dźwięku zachowują własne sterowanie.

## Studio na telefonie i iPadzie

[Monitoring, mikser, lokalny asystent AI i kreator własnych paneli](docs/Studio.md)

## Wiadomości na telefonie

[Messenger na Androidzie, prywatność i wyciszenie banerów w Brave](docs/Messenger.md)

## Panel USB 1.9.2 na Androidzie

Podłącz telefon przez USB i uruchom [instalator Windows x64](https://github.com/CIuniuniuniu/CosikowaAplikacjaNaTelefon/raw/refs/heads/pobierz-windows/Pulpit4-USB.exe). W ustawieniach panelu zobaczysz **USB 1.9.2**. Ta aktualizacja działa po stronie komputera. Jeśli masz już APK z wersji 1.9, program użyje go bez ponownej instalacji.

### Dynamiczna wyspa Discorda

W **Ustawienia → Personalizacja → Zegar → Górny pasek** włącz pasek i wybierz **Dynamiczna wyspa · Discord**. W trybie **Auto · 8 s** po dołączeniu do rozmowy obok zegara pojawią się przyciski mikrofonu, słuchawek i rozłączenia. Po ośmiu sekundach bezczynności przyciski się schowają. Dotknij nazwy kanału lub ikony Discorda, żeby je przywrócić. Możesz też wybrać, czy wyspa ma zaczynać rozmowę zwinięta czy rozwinięta.

Wyspa zwalnia miejsce po kafelku rozmowy w widoku **Na co dzień**. Działa też w **Muzyce** i w **Zegarze**, jeśli włączysz w nim sterowanie Discordem. Dotknięcie godziny nadal otwiera prognozę. Na wąskim ekranie wyspa tymczasowo chowa pogodę lub godzinę, żeby zrobić miejsce na przyciski. Domyślnie wyspa jest wyłączona.

### Szybkie sterowanie na co dzień

- **Mikser** otwiera się po dotknięciu głośnika obok ustawień w widoku „Na co dzień”. W ustawieniach włącz **Mikser dźwięku** oraz **Mikser obok ustawień**. U góry wybierasz wyjście Windows. Poniżej możesz zmienić głośność PC i aplikacji na tym wyjściu albo je wyciszyć. Osobne wyjście do rozmów i urządzenia wybrane bezpośrednio w aplikacjach pozostają bez zmian.
- **Monitor sieci** włączysz w **Personalizacja → Na co dzień → Widoczne kafelki**. Domyślnie jest ukryty. Pasek pokazuje pobieranie i wysyłanie w Mb/s na aktywnej karcie sieciowej PC, w tym ruch lokalny. Opcjonalny pomiar opóźnienia wysyła ping do 1.1.1.1 co 5 sekund podczas wyświetlania kafelka. Kreska oznacza brak pomiaru.
- **Prognoza dla Niska** otwiera się po dotknięciu górnego paska z pogodą lub pogody na ekranie zegara. Wybierz 24 godziny albo 7 dni. Przesuń karty palcem, żeby zobaczyć kolejne godziny. PC pobiera dane z Open-Meteo i przechowuje je w pamięci. Przy utracie połączenia oznacza zapisaną prognozę i wyświetla ją maksymalnie przez trzy godziny od pobrania.

### Garaż

Otwórz **Ustawienia → Personalizacja → Garaż**. Przesuń palcem po podglądzie, aby zmienić auto, albo użyj strzałek. Podgląd można zatrzymać lub powiększyć. Telefon automatycznie zapisuje wybór.

- **Auto** obejmuje srebrną Toyotę Avensis T25, BMW E90, Lexusa IS 500, Fiata Pandę I, Mazdę MX-5 NA, Porsche 911 Turbo i Golfa II GTI. Zmienisz podświetlenie, włączysz rotację co 20 sekund i wybierzesz lakier dla aut poza Toyotą.
- **Trasa** pozwala wybrać neonowe miasto, pustynię, Alpy, wybrzeże, Tokio, orbitę lub las. Kolory scenerii podążają za okładką lub ręcznie wybranym kolorem panelu.
- **Ruch** daje wybór stylu jazdy, tempa i efektów. W zakładce **Trasa** można ograniczyć płynność do 15 klatek na sekundę.

Aby wyświetlać animację na pulpicie, włącz kafelek **Messenger** w widoku **Na co dzień**. Jeśli zamiast auta masz zwierzaka, w garażu wybierz **Pokaż w pustym Messengerze**. Po 30 sekundach pustej skrzynki pojawi się animacja bez dźwięku. Nowa wiadomość przywróci listę podglądów. Animacja działa lokalnie i nie otrzymuje treści wiadomości.

## Zmiany w panelu USB 1.8

- **Personalizacja → Zegar → W zegarze**. Podczas rozmowy u góry pojawiają się mikrofon, słuchawki i rozłączanie. Możesz zostawić same przyciski, pokazać awatary albo dodać nazwę kanału. Zachowujemy dotychczasowe ustawienie widoczności paska.
- **Personalizacja → Na co dzień → Pasek muzyki**. Włącz wizualizator Spotify, wybierz czułość, styl i położenie. W wąskiej kolumnie z przyciskami paski przechodzą pod tytuł. Wykres przedstawia zmiany poziomu dźwięku aplikacji Spotify na Windows. Nie korzysta z mikrofonu, przeglądarki ani dźwięku innych aplikacji.
- **Personalizacja → Na co dzień → Układ i skróty**. Wybierz pasek lub kolumnę z muzyką. Możesz od razu cofnąć ostatni wybór. Własny układ nadal ustawisz przez przeciąganie kafelków.
- **Personalizacja → Wygląd**. Wybierz tło, zaokrąglenie, odstępy, animacje i podpisy skrótów. Ustawienia zapisują się lokalnie. Wyszukiwarka przyjmuje również słowa bez polskich znaków.
- **Ustawienia → Automatyzacje**. Opcjonalnie ustaw widok startowy, zegar po bezczynności i godziny przyciemnienia. Dotknięcie cyfr zegara przywraca poprzedni ekran. Przyciski rozmowy i muzyki działają bez wychodzenia z zegara. Możesz też włączyć zmianę widoku po rozpoczęciu odtwarzania lub rozmowy. Rozmowa ma pierwszeństwo, pauza krótsza niż pięć sekund nie przełącza widoku. Ręczny wybór zatrzymuje automatyczne przełączanie dla trwającej rozmowy i bieżącego odtwarzania.

## Tekst utworu i układ na Androidzie

W ustawieniach wybierz **Personalizacja → Na co dzień → Widoczne kafelki → Tekst utworu**. Kafelek jest domyślnie włączony. Gdy Spotify zmienia utwór w widoku **Na co dzień**, komputer automatycznie szuka tekstu w LRCLIB. Wysyła tytuł, wykonawcę i zależnie od zapytania album oraz długość nagrania. Uwzględnia różne zapisy artystów gościnnych i sprawdza czas utworu, aby odróżnić wersje nagrania.

Jeśli LRCLIB jest niedostępny lub nie ma dopasowania, komputer pyta też api.lyrics.ovh o wykonawcę i tytuł. To źródło zwraca zwykły tekst bez synchronizacji. Po pierwszym niepowodzeniu panel ponawia próbę po 30 sekundach. Jeśli nadal brakuje tekstu, sprawdza ponownie co dwie minuty, o ile utwór nadal jest wybrany. Gdy Windows jeszcze nie podaje czasu nagrania, panel sprawdza tytuł, wykonawców i dostępne dane albumu. Po uzyskaniu czasu ponawia dopasowanie. Wyłącz kafelek, aby zatrzymać wyszukiwanie.

Dotknij kafelka, aby rozwinąć tekst. Dotknięcie wersu przewija odtwarzanie, jeśli LRCLIB udostępnia czas wersu i Spotify pozwala na przewijanie. Teksty bez czasów można przewijać ręcznie. Dostępność i synchronizacja zależą od nagrania.

W grupie **Pasek muzyki** ustaw **Położenie panelu muzyki → Lewa kolumna**. W edytorze układu przeciągnij **Tekst utworu** do prawej kolumny. Kiedy jest tam sam, wypełnia jej wysokość. Pozostałe kafelki możesz wyłączyć w ustawieniach.

Po 30 sekundach pustej skrzynki Messengera domyślnie pojawia się Avensis T25. Dotknięcie podglądu usuwa go z telefonu, a kosz usuwa wszystkie lokalne podglądy bez potwierdzenia. Wiadomości na koncie pozostają bez zmian.
