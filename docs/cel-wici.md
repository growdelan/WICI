# Cel rozwoju WICI

/cel Na gałęzi codex/wici-premium przejrzyj cały projekt WICI, zaplanuj i wprowadź przekrojowe ulepszenia jakości, wyglądu i funkcjonalności. Stwórz spójne, przyjemne w obsłudze stanowisko na komputer i telefon. Dopracuj mapę i wszystkie rodziny warstw, komunikaty, wyszukiwanie, Analizę i monitoring, źródła, asystenta, sceny 3D i animacje lotów. Zadbaj o wydajność, dostępność, rzetelność danych oraz działanie offline. Sprawdź najważniejsze ścieżki w przeglądarce i testach, popraw znalezione regresje, opisz wynik i ograniczenia.

## Przegląd i plan odbioru

Przegląd dotyczy wersji 0.41.0. Podstawą są kod, instrukcje integracji, testy i próby w odizolowanym demie. Wspólne mechanizmy powinny obsługiwać także kolejne źródła dodawane do katalogu.

1. **Nawigacja i mapa.** W Sytuacji i Analizie nawigacja zmienia miejsce. Na telefonie trzeba przewinąć całą listę, żeby dojść do mapy. Ujednolicić nagłówek i oba motywy, pokazać od razu mapę, poprawić hierarchię kart, podpisy, skalę i czytelność obszarów. Umożliwić skupienie na mapie i powrót do regionu.
2. **Odkrywanie danych.** Kilkadziesiąt opcji jest ukrytych w grupach. Udostępnić z klawiatury i dotyku lokalne wyszukiwanie miejsc, komunikatów, widoków i warstw. Dodać szybkie zestawy do typowych zadań, wgląd w aktywne warstwy i możliwość cofnięcia zmian. Objąć pogodę, powodzie, powietrze, pożary, satelity, transport, łączność i pozostałe źródła bez zmiany ich warunków dostępu.
3. **Praca analityczna.** Ułatwić przejście do katalogu, osi czasu, grafu, teczek, obszarów, reguł i zdarzeń. Umożliwić zabranie wyników do dalszej pracy z informacją o czasie i pochodzeniu. Zachować rozróżnienie między danymi bieżącymi i historycznymi.
4. **Stan danych.** Oddzielić działanie demo od awarii. Uporządkować diagnostykę źródeł i pokazać dane częściowe, błędy oraz brak wyników. Ograniczyć zbędne odświeżenia i transfer bez wydłużania okresu ważności pomiarów.
5. **Ruch i sceny 3D.** Zapewnić dostęp do scen bez błądzenia po warstwach. Dodać przykładowy lot offline, poprawić model, kamerę, animację i przewijanie. Przerwy w danych pozostają przerwami. Odróżnić parametry wyliczone i symulacje od pomiarów.
6. **Odbiór.** Przejść ścieżki w obu motywach na szerokim i wąskim ekranie. Sprawdzić klawiaturę, preferencję ograniczenia ruchu, brak sieci w demo, błędy i powrót z dialogów. Uruchomić testy Python, JavaScript i testy przeglądarkowe, w tym WebGL. Opisać zmiany i zakres weryfikacji.

## Co się zmieniło

| Obszar | Co można zrobić | Jak to sprawdzić |
| --- | --- | --- |
| Mapa i komunikaty | Zmienić region, powiększyć samą mapę, zmierzyć odległość, wrócić do regionu i zmienić widoczność mozaiki ESA | Wyszukaj „lodz”, sprawdź źródło punktu, wróć do regionu, dodaj dwa odcinki i cofnij jeden |
| Wyszukiwanie i asystent | Znaleźć miejscowość bez polskich znaków, warstwę, narzędzie lub komunikat z wybranego zakresu. Korzystać z lokalnych poleceń bez mikrofonu | Otwórz lupę albo użyj Ctrl K lub ⌘ K. Wybierz wynik strzałkami i Enter. W panelu głosowym zobacz przykłady i przejście do wyszukiwania |
| Warstwy | Przeszukać 14 grup, sprawdzić stan wybranych warstw, dodać jeden z sześciu zestawów, zapisać własny wybór, cofnąć ostatnie dodanie | Włącz wiatr, dodaj zestaw Pogoda, zmień ręcznie opady i cofnij zestaw. Sprawdź, czy ręczny wybór pozostał |
| Pogoda, hydrologia, powietrze i pożary | Przesuwać czas prognozy i radaru z poziomu mapy, korzystać z zestawów Woda, Powietrze i Pożary | W demo wybierz prognozę. Historia radaru wymaga danych z tej usługi. Przy braku odczytu sprawdź stan w panelu |
| Satelity, łączność i pozostałe warstwy | Wyszukać źródło lub pole opisujące pomiar, przejść bezpośrednio do ustawień, odróżnić odczyt częściowy od niedostępnego | Wpisz Sentinel, GFM lub IODA. Porównaj stan i legendę w obu motywach |
| Transport i sceny | Otworzyć Lot 3D i Meteory z mapy. Zmienić kamerę, czas i tempo, obejrzeć profil wysokości oraz oszacowania ruchu. Płynnie zmieniać ustawienia kamer śledzenia autobusów i samolotów | W demo przełącz trzy widoki lotu, przesuń suwak i wróć do mapy. Dla zapisu z radarem czas i dostępność klatek podaje odtwarzacz |
| Analiza i monitoring | Otworzyć wybraną wersję publikacji, przypiąć obiekt do teczki, przejść do obszarów, reguł i zdarzeń. Pobrać bieżącą stronę lub węzły grafu w CSV | W szczegółach komunikatu wybierz Analizuj tę wersję. Sprawdź tytuł wersji, treść, teczkę oraz eksport |
| Źródła | Odróżnić źródła wyłączone od błędów i danych niepełnych. Zachować stan panelu przy odświeżaniu | Wybierz filtr Do sprawdzenia, potem Wyłączone. W demo wyłączenie odczytów sieciowych jest oczekiwane |

## Zakres odbioru

Próby wykonano w odizolowanym środowisku demonstracyjnym, w Chromium z symulowanymi rozmiarami ekranów oraz z odpowiedziami testowymi dla integracji. Testy obejmują nawigację klawiaturą, ograniczenie ruchu, powrót z dialogów, utratę źródła i opóźnione odpowiedzi. Porównanie kolorów w obu motywach obejmuje piksele całkowicie pokryte przez raster. Ułamkowe krawędzie kadru mogą zawierać tło mapy.

- Python przeszedł 1341 testów. Pozostały trzy ostrzeżenia bibliotek Starlette i Rasterio.
- Node przeszedł 423 testy jednostkowe i modułowe. Dodatkowo sprawdzono cykl życia samolotów, statków, autobusów, jakości pozycji i zobrazowań.
- W zestawach przeglądarkowych sprawdzono 104 przypadki interfejsu i integracji oraz 37 przypadków odtwarzania i scen 3D. Część scenariuszy uruchamiano ponownie po poprawkach. Hydrologię zweryfikowano też osobno po zsynchronizowaniu testu z trzema próbami odczytu po przerwaniu połączenia.
- Skrypty odbioru Atlasu oraz WICI Noc obejmują m.in. oba motywy w siedmiu szerokościach 320–1920 px. Nowe ścieżki sprawdza `scripts/check_studio_ui.cjs`, a symulację lotu jego wariant z `--webgl`.
- Dla trzech lokalnych plików granic PRG zmierzono łącznie 3 094 922 bajty bez kompresji oraz 1 024 537 bajtów z gzip. Cesium.js przesłano w 1 969 827 bajtach z 6 080 666. Kompresja obejmuje statyczne zasoby tekstowe, z pominięciem odpowiedzi API, obrazów i żądań zakresowych.
- W lokalnym pomiarze `scripts/benchmark_map.cjs` mediana aktualizacji 1000 niezmienionych punktów wyniosła 0,9 ms, a dla 500 autobusów 0,3 ms. To czasy aktualizacji interfejsu w jednym przebiegu na danych syntetycznych. Nie mierzą szybkości GPU ani opóźnień dostawców.

## Granice weryfikacji

Prace objęły wspólne mechanizmy wszystkich grup i najważniejsze ścieżki poszczególnych modułów. Zachowano wymagania dostawców, zasady włączania sieci i rozdzielenie baz demo oraz zwykłej. Nie sprawdzano dostępności zewnętrznych usług na żywo, płatnej rozmowy z usługą OpenAI, fizycznych telefonów ani innych silników przeglądarek. Wartości ruchu w odtwarzaczu są przybliżone. Próbna trasa to symulacja bez radaru. Mozaika ESA z 2021 roku służy wyłącznie orientacji przestrzennej. Zapisane zestawy warstw należą do profilu przeglądarki i adresu lokalnego WICI. Eksport CSV dotyczy bieżących wyników, bez prywatnych notatek i materiałów z teczek.
