# Studio na telefonie i iPadzie

Zainstaluj pełną wersję dla Windows x64. Nowe usługi wymagają nowego programu na PC. W panelu otwórz **Ustawienia → Studio · monitoring i AI**. Krzyżyk wraca do poprzedniego widoku. W ustawieniach głównych możesz wyłączyć zakładkę miksera.

## Źródła pomiarów

- Windows udostępnia procent użycia procesora, GPU, pamięci i dysku. Wykresy gromadzą do 50 ostatnich próbek w czasie pracy panelu.
- [Libre Hardware Monitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/releases) musi działać na tym samym komputerze i udostępniać czujniki WMI w przestrzeni `root\LibreHardwareMonitor`. Zależnie od sprzętu i uprawnień lista obejmuje temperatury, pobór mocy, obroty, taktowania, pamięć i transfer. Wybierz kategorię z listy nad kafelkami. Panel nie wymaga serwera WWW Libre Hardware Monitor.
- Dla FPS uruchom RivaTuner Statistics Server (RTSS) oraz obsługiwaną grę. Panel czyta najświeższy wpis aplikacji ze wspólnej pamięci RTSS v2. Przy wielu grach pomiar może dotyczyć innego procesu niż okno na pierwszym planie.
- Kafelki temperatury i mocy preferują czujniki pakietu CPU i rdzenia lub płytki GPU, a przy braku dopasowania pokazują największy pasujący odczyt. Kafelek wentylatora podaje najwyższe obroty. Odczyty mocy dotyczą poszczególnych podzespołów. Pomiar całego zestawu przy gniazdku wymaga osobnego miernika. Kreska oznacza brak pomiaru.

## Mikser

Steruje poziomem i wyciszeniem aktywnych wyjść i wejść oraz sesji odtwarzania Windows. Ta sama aplikacja może mieć kilka sesji. Zmiany dotyczą systemu Windows. Panel nie przesyła nagrań. Wyłączenie zakładki w ustawieniach ukrywa interfejs, bez cofania uprawnień sparowanego urządzenia.

## AI

**Statystyki** pokazują dzisiaj, 7 lub 30 dni kalendarzowych. Dotknij modelu, aby zobaczyć liczbę tokenów wejściowych, tokeny z pamięci podręcznej, wyjście i rozumowanie. Nazwa „Nieznany model” oznacza brak nazwy w kontekście tury. Dotknij słupka dnia, aby zobaczyć sumę.

Dane pochodzą z maksymalnie 512 ostatnio zmienianych plików JSONL w sessions i archived_sessions lokalnego katalogu Codex oraz z odpowiedzi Ollama otrzymanych w Studio na tym urządzeniu. Pulpit 4 wysyła do panelu agregaty bez treści rozmów Codex. Brak plików, wyłączony zapis historii lub przerwanie generacji mogą zaniżyć wynik. Nie obejmuje to innych komputerów, historii witryny ChatGPT ani całej organizacji API.

W **AI → Stawki** wpisz ceny w USD za milion tokenów osobno dla każdego modelu. Koszt to suma cen zwykłego wejścia po odjęciu cache, wejścia z cache i całego wyjścia. Tokeny rozumowania są częścią wyjścia. Symbol ≥ sygnalizuje brak części stawek. Lokalna Ollama ma domyślnie zerowy koszt API. Wycena nie uwzględnia prądu, opłat narzędzi, rabatów ani progów długości kontekstu. Zmiana stawek przelicza cały wybrany okres. Stawki i agregaty Ollama są lokalne i nie wchodzą do kodu udostępniania.

Limity Codex korzystają z lokalnego odczytu aplikacji, w tym odczytu archiwalnego, gdy bieżący jest niedostępny. Zasady rozliczeń ChatGPT i Codex mogą się różnić.

Do rozmowy pobierz [Ollama](https://ollama.com/download/windows) na PC i zainstaluj lokalny model, na przykład `ollama pull qwen3:4b`. Po pobraniu modelu uruchom ponownie zakładkę AI. Panel kontaktuje się z usługą na 127.0.0.1 na porcie 11434. Wybieraj lokalne modele. Stosuj tę funkcję tylko w zaufanej sieci i na zaufanym urządzeniu. iPad korzysta z HTTP w sieci lokalnej.

Model dostaje pytanie i skróty ostatnich trzech wymian. Zaznaczenie **Dołącz pomiary PC** dodaje bieżące odczyty z nazwami urządzeń i czujników. Wcześniejsze odpowiedzi mogą je zawierać. **Wyczyść** usuwa kontekst rozmowy z panelu. Licznik obejmuje tokeny wygenerowanych odpowiedzi od ostatniego wyczyszczenia lub odświeżenia. Model nie wykonuje poleceń. Ostrzeżenia w sekcji stanu PC opierają się na progach 90% i 85°C, które nie stanowią diagnozy awarii.

## Moje panele

1. Wybierz szablon Gra, Praca lub AI albo dotknij **＋ Panel**. Możesz zapisać maksymalnie 12 paneli po 24 widżety w pamięci danego urządzenia.
2. W trybie **Edytuj** zmień nazwę, motyw i zestaw widżetów. Przytrzymaj uchwyt ⠿ i przeciągnij na inny kafelek. Przycisk 1×, 2× lub 4× zmienia szerokość. Wpisz symbol lub emoji w pole ikony.
3. **Udostępnij → Kopiuj kod** kopiuje konfigurację jednego panelu. Wyślij ją wybranym osobom dowolnym kanałem. Zawiera nazwę, motyw, rodzaje, rozmiary, kolejność i symbole widżetów. Nie wpisuj prywatnych danych w nazwach. Dołączone dane nie obejmują odczytów, historii AI, kluczy ani poleceń. Jeśli schowek jest niedostępny, zaznacz i skopiuj tekst ręcznie.
4. Wklej kod w tym samym oknie i wybierz **Importuj**. Powstanie oddzielny panel. Nie ma automatycznej publikacji ani centralnego katalogu.
