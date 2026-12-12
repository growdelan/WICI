# WICI — sytuacja i ostrzeżenia

WICI to lokalna aplikacja do przeglądania oficjalnych komunikatów dotyczących Polski i dodatkowych danych na wspólnej mapie. Łączy publikacje IMGW, Regionalnego Systemu Ostrzegania (RSO), Rządowego Centrum Bezpieczeństwa (RCB) i Straży Granicznej z warstwami pogody, ruchu drogowego, pożarów, autobusów miejskich, samolotów, kolei i statków na Bałtyku.

**Na początek w v0.42.0** wybierz lupę w nagłówku albo naciśnij **⌘ K** na Macu lub **Ctrl K** w pozostałych systemach. Wpisz nazwę miejscowości, warstwy, narzędzia lub tytuł komunikatu. Podpowiedzi miejsc pochodzą z lokalnego rejestru PRNG. [Opis zmian i weryfikacji](docs/cel-wici.md)

Zakładka **Analiza** łączy katalog komunikatów, wodowskazów IMGW, stacji GIOŚ i obszarów PRG ze zsynchronizowaną mapą, tabelą, osią czasu i kartami obiektów. Obsługuje lokalną historię stacji oraz zapisane stanowiska. [Instrukcja stanowiska analitycznego](docs/analysis-workspace.md).

**Teczki analiz** gromadzą przypięte obiekty, notatki i zapisane kopie kart, historii oraz porównań. Materiał zachowuje źródło i kontekst czasu, pozostając dostępny po wygaśnięciu historii źródłowej. [Obsługa teczek](docs/analysis-dossiers.md).

**Graf powiązań** pokazuje relacje obiektów z obszarami, hierarchie regionów, alarmy i raporty pozycji. Rozwijaj sąsiadów, sprawdzaj pochodzenie połączeń i dodawaj uzasadnione relacje analityczne w teczce. Możesz zachować roboczy układ lub niezmienną kopię grafu. [Obsługa grafu i relacji](docs/analysis-relations.md).

**Własne obszary, reguły i zdarzenia (v0.35.0):** narysuj wielokąt, prostokąt lub koło, wybierz jeden z czterech szablonów i sprawdź historyczny podgląd. Skrzynka zachowuje podstawę wykrycia i osobną historię obsługi, z możliwością zapisania w teczce. Monitoring w tle wymaga jawnego wyboru i działającego serwera. [Obsługa i zasady wyzwalania](docs/analysis-monitoring.md).

**Teren i zabudowa 3D (v0.36.0):** oglądaj mapę ogólną oraz śledź samoloty i autobusy na podkładzie OpenStreetMap z terenem NMT / LiDAR GUGiK i uproszczonymi budynkami OSM. W Warszawie dostępne są też drzewa z miejskiej bazy. Kafle podążają za kadrem i zoomem, a poprzednie budynki pozostają widoczne podczas doładowywania. [Obsługa, źródła i ograniczenia widoku 3D](docs/scene3d.md).

**Płynniejsza mapa i Analiza (v0.36.1):** odświeżanie autobusów i przesuwanie czasu aktualizuje istniejące elementy mapy i tabeli. Odpowiedź API Analizy nie powiela obiektów mapy. Poprawiono też kolory stacji pokazywanych przez obszary, klikanie znaczników grafu i odtwarzanie obrysu regionu. [Pomiary wydajności i weryfikacja](docs/map-performance.md).

**Eksplorator Analizy (v0.37.0):** wyszukiwanie i filtry są nad listą wyników, centralną mapą i stałym panelem szczegółów. Karta obiektu pokazuje pomiar, historię oraz działania teczki i grafu, a dolna oś przedstawia historię wybranej stacji. Dostępne są też tabela, motyw nocny i układ mobilny. [Obsługa Eksploratora](docs/analysis-workspace.md#układ-eksploratora).

**Szybsze przetwarzanie i odświeżanie (v0.37.1):** zoptymalizowano odczyty katalogu, komunikatów, grafu i teczek, monitoring, API oraz dokładne testy geometrii. Atlas i warstwy transportu zachowują niezmienione elementy mapy. Poprawiono też dostępność zamknięcia okienka IODA na telefonie. Zachowane są precyzja danych, geometria, historia i częstotliwość odczytów. [Pomiary i weryfikacja](docs/performance-audit.md).

**Odtwarzanie lotów w 3D (v0.38.0).** Wybierz samolot na mapie lub wpisz jego ICAO, żeby obejrzeć ostatni dostępny odcinek nad Polską. Możesz cofać czas i śledzić samolot na tle opadów z chwili przelotu. Gdy brakuje historii, wybierz **Zbieraj od teraz**. [Instrukcja odtwarzania](docs/flight-replay.md).

**Noc meteorów nad Polską (v0.39.0).** Odtwórz 265 trajektorii z nocy 4/5 listopada 2026 r. i zobacz w zwolnieniu meteor nad Nysą. Możesz też wskazać własne miejsce obserwacji lub wczytać inną noc z archiwum Global Meteor Network. [Obsługa odtwarzacza meteorów](docs/meteors.md).

**Ortofotomapa w odtwarzaczu lotów 3D (v0.40.0).** Przybliż dowolne miejsce w Polsce na trasie lotu, żeby zobaczyć zdjęcia lotnicze GUGiK pod warstwą radaru. Ostatnio oglądane fragmenty wracają z pamięci, a bez internetu nadal możesz odtworzyć zapisany lot na lokalnym podkładzie. [Instrukcja odtwarzacza](docs/flight-replay.md).

**Asystent głosowy (v0.41.0).** Powiedz „Przybliż Wałbrzych”, a potem „Pokaż tam Forteczną 16”. Możesz też przełączać warstwy i porównywać dane województw na mapie. WICI pokazuje transkrypcję, wykonuje polecenie i wyświetla wynik tekstem. [Uruchomienie i przykładowe polecenia](#asystent-głosowy).

Obejrzyj [film prezentujący, czym jest WICI](https://www.youtube.com/watch?v=zIEp2ceINj4).

Opcjonalna warstwa NEPTUN rozszerza widok o Ukrainę: obszary alarmów oraz doniesienia o dronach, rakietach i innych zagrożeniach.

W **Analizie → Filtry → Kraj: Ukraina** dostępne są regiony, karty alarmów oraz porównanie do pięciu regionów na wspólnej mapie i osi czasu. Osobny przełącznik **Rejestruj historię alarmów Ukrainy** buduje lokalne archiwum od chwili włączenia; luki w odczytach pozostają widoczne. [Historia alarmów i porównanie regionów](docs/ukraine.md#analiza-historia-alarmów-i-porównanie-regionów-v0320).

WICI pozwala sprawdzić informacje dla wybranego dnia i województwa, otworzyć zapisaną treść i przejrzeć historię zmian komunikatu. Podstawowe funkcje działają lokalnie bez konta WICI i klucza OpenAI. Opcjonalny [asystent głosowy](#asystent-głosowy) pozwala sterować mapą i zadawać pytania o dane po polsku.

To pomocniczy przegląd publikacji: nie zapewnia pełnego obrazu sytuacji i nie zastępuje oficjalnych ostrzeżeń ani służb alarmowych.

Ta kopia rozpoczyna nową historię Git od wersji 0.29.0. Zakres przeglądu plików, wyniki kontroli i odrębne warunki zasobów opisuje [audyt przed publikacją](docs/license-audit.md).

## Szybki start

Potrzebujesz macOS lub Linux, przeglądarki oraz [uv](https://docs.astral.sh/uv/getting-started/installation/). Projekt wymaga **Pythona 3.12**; uv może pobrać go podczas instalacji zależności. Kod używa uniksowego `fcntl`, więc na Windows uruchamiaj go w WSL.

W terminalu:

```sh
git clone https://github.com/growdelan/WICI.git
cd WICI
uv sync --locked
uv run --locked python -m wici
```

Jeśli masz już repozytorium, zacznij od `uv sync --locked` w jego katalogu. Następnie otwórz **[http://127.0.0.1:8765](http://127.0.0.1:8765)**. Aplikacja nasłuchuje tylko lokalnie. Zatrzymasz ją przez **Ctrl+C** w terminalu.

**Podstawowe funkcje działają bez konfiguracji i bez kluczy API.** W trybie zwykłym potrzebny jest internet do pobierania publikacji i warstw sieciowych. Pierwsze komunikaty pojawią się po odczycie źródeł; postęp i błędy sprawdzisz w widoku „Źródła”.

Aby obejrzeć aplikację na danych demonstracyjnych, uruchom zamiast powyższej komendy:

```sh
uv run --locked python -m wici --demo
```

Demo używa danych syntetycznych dla bieżącej sytuacji. Z mapy otworzysz fikcyjny lot 3D i oznaczony rzeczywisty zapis nocy meteorów. Po zainstalowaniu zależności działa offline, zapisuje dane osobno i korzysta z tego samego adresu. Przed zmianą trybu zatrzymaj poprzednią instancję.

Sentinel-2: „Warstwy mapy → Sentinel-2 — przed / po” pozwala wskazać punkt w Polsce, wyszukać obserwacje L2A i porównać dwa wybrane terminy suwakiem RGB 10 m. Osobne zakresy dat dla „przed” i „po” umożliwiają porównanie różnych lat, np. 2020 i 2026; każdy zakres obejmuje do 366 dni. Obszar 2/4/6 km, maski jakości i NoData. Domyślnie pokazuje pełny zasięg katalogowy; częściowe obserwacje można odsłonić filtrem, a rzeczywiste braki obrazu są podane procentowo przy suwaku. Wymaga bezpłatnego klienta OAuth CDSE w lokalnej sekcji `[sources.sentinel2]`; demo zawiera jawnie syntetyczne obrazy i działa offline. [Konfiguracja i ograniczenia](docs/sentinel2.md), [raport implementacji](docs/sentinel2-implementation.md).

Sentinel-5P: osobna, domyślnie wyłączona warstwa regionalnych kolumn NO₂ / SO₂ i bezwymiarowego indeksu aerozolowego UVAI. Wybierz dzień UTC i obserwację, sprawdź jednostki, czas, jakość i pochodzenie; GIOŚ może pozostać włączony. To nie pomiar przy ulicy ani dowód emisji z zakładu. Włącz `[sources.sentinel5p]`; można użyć istniejącego klienta CDSE Sentinel-2 lub osobnej pary OAuth. Demo jest syntetyczne i offline. [Konfiguracja, jakość, ograniczenie profilu SO₂ i uwagi UVAI](docs/sentinel5p.md).

GFM: włącz „Warstwy mapy → Zalania satelitarne — Copernicus GFM”. Domyślny tryb automatycznie sprawdza Polskę (ostatnie 48 h, katalog co 10 min), stopniowo pokazuje grupy wykryć, a po przybliżeniu piksele 20 m. Archiwum i próba Kłodzka są dostępne osobno. Możesz jednocześnie włączyć wodowskazy i ostrzeżenia IMGW. Demo jawnie pokazuje brak danych GFM. [Instrukcja, ograniczenia i scenariusze weryfikacji](docs/gfm.md).

W polu **„Obszar danych”** wybierz województwo albo **„Cała Polska”**. Aplikacja zapamiętuje region, ogranicza indeksy GIOŚ i siatkę prognozy oraz pokazuje wyniki kolejnych źródeł niezależnie. W panelu **„Postęp warstw”** sprawdzisz stan każdej włączonej warstwy. Źródła udostępniające wyłącznie krajowy zestaw są filtrowane lokalnie. [Zakres, cache i ograniczenia](docs/regions.md).

## Co znajdziesz w aplikacji

| Funkcja | Co daje | Klucz API |
| --- | --- | --- |
| Komunikaty IMGW, RSO, RCB i Straży Granicznej | Lista publikacji, mapa obszarów, treść, daty i historia wersji | Nie |
| Mapa OpenStreetMap i granice PRG | Drogi, miejscowości, województwa i powiaty | Nie |
| Asystent głosowy | Polskie polecenia głosowe, nawigacja, obsługa warstw i porównania na mapie | Tak, OpenAI |
| Pogoda IMGW / Open-Meteo | Pomiary i prognozy wiatru oraz opadów, wybór godziny prognozy | Nie |
| Jakość powietrza GIOŚ | Godzinowe stężenia, punkty według oficjalnego indeksu, legenda i tabela wyników stacji | Nie |
| Sentinel-2 — przed / po | Dwie wybrane obserwacje RGB L2A 10 m, suwak i maski SCL; CDSE OAuth | Tak, backend |
| Sentinel-5P — atmosfera regionalna | Kolumny NO₂/SO₂, indeks UVAI, wybór dnia i obserwacji, jakość i pochodzenie | Tak, backend CDSE |
| Zalania satelitarne Copernicus GFM | Automatyczny przegląd Polski i piksele Sentinel-1, archiwum i jakość; osobno od Rapid Mapping | Nie |
| Hydrologia IMGW | Wodowskazy, pomiary z czasem odczytu i filtrowana lista ostrzeżeń hydrologicznych | Nie |
| Radar RainViewer | Animowana historia opadów | Nie |
| Wyładowania EUMETSAT | Satelitarna aktywność wyładowań, także wewnątrz chmur | Nie |
| Zagrożenie pożarowe EFFIS | Prognoza warunków pogodowych sprzyjających pożarom | Nie |
| IODA | Anomalie dostępności internetu: Polska, regiony i wybrane ASN; historia SQLite, sygnały i status źródła | Nie |
| NASA FIRMS | Satelitarne wykrycia pożarów i anomalii cieplnych w Polsce, okno 24/48 h | Tak, opcjonalny |
| Zobrazowania po katastrofach | Materiały Copernicus EMS dla wskazanego miejsca, daty, zasięgi i podglądy | Nie |
| Utrudnienia GDDKiA | Opisy utrudnień na drogach krajowych i znaczniki odcinków | Nie |
| Ruch drogowy TomTom | Płynność ruchu oraz nazwa i oznaczenia drogi po kliknięciu | Tak, opcjonalny |
| Kolej PolishTrainsGTFS | Stacje, kursy, opóźnienia, trasy i wyraźnie oznaczone szacowane pozycje | Nie |
| Autobusy: Szczecin, Kraków, Poznań, Warszawa | Bieżące pozycje, wybór miasta i linii, szczegóły oraz wiek danych | Tylko Warszawa |
| Samoloty adsb.fi | Bieżące pozycje i dostępne dane lotów nad Polską; cache i odświeżanie 10 s, użytek osobisty i niekomercyjny | Nie |
| Noc meteorów nad Polską | Trasy z Global Meteor Network, przyspieszony przegląd nocy i odtwarzanie pojedynczego przelotu w 3D z wybranego miejsca | Nie |
| Ukraina — alerty NEPTUN | Obszary alarmów oraz osobno doniesienia o dronach i innych zagrożeniach, z czasem i źródłem | Nie |
| Jakość pozycji / GNSS | Opcjonalne lokalne agregaty jakości ADS-B; pośredni sygnał, bez diagnozy przyczyny | Nie |
| Statki AISStream | Bieżące pozycje i dostępne dane jednostek na Bałtyku i w cieśninach duńskich z Kattegatem | Tak, opcjonalny |

Hydrologię włączysz w grupie **„Pogoda”**: „Wodowskazy” i „Ostrzeżenia hydrologiczne”. Kliknij punkt lub wybierz stację, aby zobaczyć stan wody, przepływ i temperaturę z osobnymi datami oraz oznaczeniem starych pomiarów. [Zakres i ograniczenia integracji](docs/hydrology.md).

Warstwę **„Jakość powietrza GIOŚ”** włączysz w grupie „Pogoda”. Wybierz stację, zanieczyszczenie i stanowisko, aby zobaczyć stężenie, jego wiek, oficjalny indeks i tabelę godzinową. Punkty są kolorowane według oficjalnego indeksu ogólnego, z legendą; brak lub nieaktualny indeks jest szary. Indeksy pobierane są tylko dla widocznych stacji i cache’owane przez 30 min. Bez klucza API; domyślnie wyłączona na mapie, demo offline. Źródło danych: GIOŚ - EKOINFONET. Państwowy Monitoring Środowiska. Wyniki niezweryfikowane, mogą ulec zmianie. [Dokumentacja integracji i testów](docs/gios.md).

Warstwy włączasz w panelu **„Warstwy”** nad mapą. Większość dodatkowych danych jest pobierana dopiero po włączeniu odpowiedniej warstwy na widocznej mapie. IODA zbiera dane w tle niezależnie od widoczności warstwy; FIRMS po skonfigurowaniu integracji.

Przełącznik **„Komunikaty i ostrzeżenia”** steruje licznikami publikacji, kolorowaniem obszarów i legendą. Lista publikacji pozostaje dostępna. W trybie IODA wspólny widok wymaga także zaznaczenia „Pokaż też komunikaty i ostrzeżenia na mapie”.

Przeglądarka zapamiętuje wybory wszystkich checkboxów, także opcje pomocnicze warstw i podkład 3D. Ustawienia wracają po odświeżeniu lub ponownym otwarciu tego samego adresu aplikacji. Filtr komunikatów udostępnianych dziś zachowuje wybór po powrocie z archiwum do dzisiejszego dnia. Gdy pamięć przeglądarki jest niedostępna, wybory działają do zamknięcia strony.

Dostęp bez klucza nie oznacza dowolnego zastosowania komercyjnego: publiczne API Open-Meteo jest przeznaczone do użytku niekomercyjnego, a darmowy radar RainViewer do użytku osobistego i edukacyjnego. Warunki i atrybucje źródeł zebrano w [dokumentacji źródeł](docs/sources.md) i [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

### Mapa ogólna — teren, budynki i drzewa w 3D

Przybliż miejsce i wybierz **Widok 3D** po prawej stronie mapy. Możesz przesuwać, przybliżać i obracać widok bez wybierania pojazdu. Teren Polski pochodzi z NMT / LiDAR GUGiK, bryły budynków z OSM przez OpenFreeMap, a drzewa z miejskiej Bazy Zieleni Warszawy. Wysokości budynków są przybliżone; dziedzińce i części budynków są zachowane. Brakujące wymiary drzew są jawnie szacowane. Te same dane otoczenia działają przy śledzeniu samolotów i autobusów. Bez kluczy i dodatkowych usług do uruchomienia; dane są pobierane kafelkami, z cache i limitami. **Wróć do 2D** przywraca dotychczasowe warstwy. [Obsługa, pokrycie, dokładność i warunki miasta](docs/scene3d.md).

### Samolot — śledzenie w 3D

Włącz warstwę **Samoloty** w Lotnictwie, kliknij świeżą pozycję z dostępną wysokością i wybierz **Podążaj w 3D**. Kamera zewnętrzna i pierwsza osoba poruszają się wraz z samolotem; powrót lub Escape zachowuje kadr i warstwy Atlasu. Silnik Cesium jest lokalny i nie wymaga kluczy. Podstawowy globus zawiera lokalne granice Polski; OpenStreetMap można włączyć osobno. Widok doładowuje teren NMT / LiDAR GUGiK, bryły budynków OSM i miejskie drzewa Warszawy; brak danych oznacza jawną powierzchnię zastępczą. Animacja korzysta z opóźnionych raportów i ograniczonej predykcji, a utrata świeżych danych zatrzymuje ruch. [Obsługa, dokładność i weryfikacja](docs/aircraft3d.md).

### Odtwarzanie lotu z radarem w 3D

**Lot 3D** na mapie uruchamia lokalną 20-minutową symulację bez radaru. Wystarczy przeglądarka z WebGL 2. Przyciski **Cała trasa**, **Podążaj** i **Orbita** mają skróty 1, 2 i 3. Zatrzymaj lot, przesuń kursor po profilu wysokości albo przejdź o 30 sekund w obie strony. Przyciski ze strzałkami na klawiaturze poza suwakiem przesuwają odtwarzanie o 10 sekund.

Prędkość względem ziemi i tempo wznoszenia to oszacowania z pobliskich pozycji. Przechylenie jest przybliżone, a rozmiar samolotu dopasowuje się do ekranu. W przerwach dłuższych niż 120 sekund model znika. Mozaika ESA z 2021 roku jest tłem geograficznym niezależnym od daty lotu.

Włącz **Sytuacja → Warstwy → Lotnictwo → Samoloty**, kliknij ikonę na mapie i wybierz **Odtwórz ostatni odcinek w 3D**. W tym samym panelu możesz wpisać sześć znaków ICAO i wybrać **Przygotuj odcinek 3D**. WICI wyszuka pozycje nad Polską i odpowiadające im klatki radaru. Jeśli brak wspólnej historii, wybierz **Zbieraj od teraz**. Po zamknięciu panelu postęp znajdziesz w Lotnictwie pod **Sprawdź stan**. Osobny przycisk **Otwórz zapisany lot z radarem w 3D** otwiera wcześniej przygotowane nagranie. [Obsługa odtwarzacza, zbieranie i znaczenie czasu](docs/flight-replay.md).

### Noc meteorów nad Polską

W **Sytuacja → Warstwy → Nocne niebo** wybierz **Odtwórz noc meteorów w 3D**. Przewiń całą noc albo wybierz **Meteor nad Nysą**, żeby obejrzeć w zwolnieniu 4,08 sekundy jego przelotu. Przełącz na **Z ziemi** i wskaż na mapie własne miejsce obserwacji. Dołączona noc z 4 na 5 listopada 2026 r. działa offline. Inne zakończone noce WICI pobiera na żądanie z Global Meteor Network. [Obsługa i pochodzenie obserwacji](docs/meteors.md).

### Samoloty i statki — zapis tras i odtwarzanie

W zakładce **Analiza** samoloty i statki mają własne karty, wyszukiwanie po identyfikatorach oraz trwałą listę obserwowanych. Możesz rozpocząć zapis w karcie i porównać do pięciu zapisanych tras na wspólnej mapie, osi czasu oraz wykresach prędkości i wysokości. Obserwowanie nie uruchamia nagrywania. [Obsługa, zakres danych i ograniczenia](docs/analysis-moving-objects.md).

Kliknij samolot lub statek i wybierz **„Śledź trasę”**. Wokół wybranego obiektu pojawią się znaczniki zaznaczenia, a na mapie będzie przyrastała jego zapisana trasa. W panelu **„Trasy obserwacji”** wybierzesz obserwację, przewiniesz czas suwakiem i odtworzysz ruch z wybraną prędkością. Powrót do trybu bieżącego pokazuje najnowszy zapis. Zatrzymanie zapisu zachowuje dotychczasową historię.

WICI zapisuje wybrane obiekty w lokalnej bazie także po wyłączeniu warstwy lub zamknięciu karty przeglądarki. **Proces WICI musi działać, a komputer pozostawać aktywny.** Aktywne obserwacje są wznawiane po restarcie; przerwy nie są uzupełniane wstecz. Przechowywane jest ostatnie **7 dni**, maksymalnie 20 aktywnych obserwacji jednocześnie. Śledzenie zaczyna się od wybrania obiektu i obejmuje dostępne pozycje samolotów nad Polską oraz statków w obsługiwanym obszarze Bałtyku. [Obsługa i ograniczenia historii](docs/tracking.md).

### Ukraina — alerty NEPTUN

Włącz **„Warstwy mapy → Ukraina → Ukraina — alerty NEPTUN”**. Widok obejmie Polskę i Ukrainę, pokaże granice obwodów i obszary alarmów. Osobne oznaczenia przedstawiają doniesienia o dronach, rakietach i innych zagrożeniach; kliknięcie pokazuje dostępne szczegóły i czas. Dane są bieżące, niezależne od dnia publikacji i województwa. Przycisk „Pokaż Polskę i Ukrainę” przywraca wspólny widok.

Klucz i rejestracja nie są potrzebne. Pobieranie odbywa się tylko przy włączonej warstwie na widocznej mapie. NEPTUN jest agregatorem z niepełnym pokryciem i możliwymi opóźnieniami; doniesienie nie potwierdza uderzenia, a brak wpisu nie oznacza bezpieczeństwa. Obowiązują oficjalne sygnały alarmowe. Demo pokazuje jawny brak danych tej warstwy. Wyłączenie integracji w konfiguracji: `[sources.ukraine] enabled = false`. [Badanie API, znaczenie oznaczeń i ograniczenia](docs/ukraine.md).

## Asystent głosowy

Uruchom WICI w trybie zwykłym. W górnym pasku wybierz **Asystent**, wklej klucz projektu OpenAI i wybierz **Użyj klucza**. Klucz wpisany w panelu pozostaje w pamięci lokalnego serwera do wybrania **Usuń klucz z pamięci** lub zatrzymania WICI. Wybierz **Rozpocznij rozmowę** i zezwól na dostęp do mikrofonu. Powiedz polecenie i zrób pauzę albo wybierz **Wyślij teraz**.

W panelu najpierw zobaczysz transkrypcję. Jeśli na mapie wybrano miasto, WICI podpowiada modelowi jego nazwę i nazwy dzielnic z lokalnej kopii PRNG. Następnie WICI wykonuje działania i wyświetla odpowiedź w historii rozmowy. Mikrofon wraca do nasłuchu po wyświetleniu wyniku. **Wycisz** wstrzymuje nasłuch. **Zakończ** lub zamknięcie panelu zatrzymuje rozmowę. Panel działa również w widoku lotu 3D.

### Czym można sterować w v0.42.0

| Obszar | Dostępne działania |
| --- | --- |
| Nawigacja | Otwórz Sytuację, Analizę lub Źródła. Wyszukaj miejscowość, dzielnicę, ulicę albo adres w Polsce. Przesuń mapę, przybliż ją lub wróć do poprzedniego kadru. |
| Warstwy mapy | Włączaj i wyłączaj 20 przełączników z panelu. Obejmują komunikaty, IODA, radar, wyładowania, wiatr, opady, GIOŚ, wodowskazy, ostrzeżenia hydrologiczne, Sentinel-2, Sentinel-5P, zalania GFM, zobrazowania po katastrofach, FIRMS, EFFIS, podkład OpenStreetMap, ruch TomTom, utrudnienia GDDKiA, autobusy i kolej. Możesz też zmieniać ustawienia dostępne dla danej warstwy, np. godzinę prognozy lub linię autobusową. |
| Pozostałe pozycje panelu | Wybierz rozpoznany rejs pasażerski lub otwórz odtwarzacz meteorów. Statki AIS można włączyć głosowo z filtrem typów cywilnych i wyłączyć głosowo w obu trybach. Dla alertów NEPTUN i jakości pozycji GNSS możesz zapytać o stan źródła. Ich warstwy włącza się ręcznie. |
| Analiza | Wyszukuj komunikaty, obszary PRG, wodowskazy IMGW i stacje GIOŚ. Otwórz kartę obiektu lub zapytaj o zmianę pomiaru w okresie, dla którego są próbki. |
| Porównania województw | Zapytaj o liczebność, a dla zbiorów z pomiarami także o średnią, minimum, maksimum lub próg. WICI może podać wynik tekstem, pokolorować mapę lub przybliżyć województwo z najwyższym wynikiem. |

Do porównań jest 11 zbiorów. Obejmują obserwowane samoloty, pomiary pogody, pierwszą godzinę prognozy, stacje hydrologiczne, aktywne ostrzeżenia hydrologiczne, stacje GIOŚ, utrudnienia GDDKiA, stacje kolejowe, wykrycia FIRMS, regionalne zdarzenia IODA i publikacje WICI. Zbiory GIOŚ i kolei pozwalają tu porównać liczbę stacji. Zapytaj „Jakie dane mogę porównać dla województw?”, żeby sprawdzić dostępność źródeł i miar w swojej konfiguracji.

### Przykładowe polecenia w jednej rozmowie

- „Przybliż Wałbrzych”, a potem „znajdź tam dzielnicę Podzamcze”. WICI zapamięta miasto, przybliży punkt dzielnicy i podpisze go na mapie. W zwykłym trybie pobiera wyniki z Państwowego Rejestru Nazw Geograficznych GUGiK. Ponowne zapytanie może wykorzystać wynik z ostatnich 10 minut. „Sprawdź jeszcze raz w aktualnym rejestrze” wymusza odczyt. Przy niedostępności GUGiK aplikacja podaje źródło zastępcze i korzysta z lokalnej kopii. [Źródło i zakres rejestru](THIRD_PARTY_NOTICES.md#wyszukiwanie-miejscowości-i-części-miast)
- „Pokaż ulicę Kasztelańską w Wałbrzychu”, a potem „pokaż tam Forteczną 16”. WICI wyszukuje ulicę lub punkt adresowy w GUGiK i zaznacza go na mapie. Przy adresie sprawdza także numer budynku. [Wyszukiwanie adresów i ulic GUGiK](https://services.gugik.gov.pl/uug/opis.html)
- „Porównaj na mapie województwa według średniej prędkości wiatru” albo „gdzie najwięcej stacji zmierzyło porywy powyżej 40 km/h?”. Asystent odczytuje katalog zbiorów i jednostek WICI, dobiera sposób liczenia i może pokolorować 16 województw lub przybliżyć lidera. Kolor szary oznacza brak pomiaru. Katalog podaje dostępne zbiory, źródła, jednostki, okresy obserwacji i działania dla uruchomionej konfiguracji. Porównania stacyjne dotyczą dostępnych pomiarów w chwili odczytu.
- „Porównaj na mapie województwa według średniej prognozowanej prędkości wiatru w pierwszej godzinie prognozy Open-Meteo”, „gdzie w ostatnich 48 godzinach FIRMS wykrył najwięcej anomalii cieplnych?” lub „porównaj liczbę stacji kolejowych w rozkładzie”. WICI przypisuje obserwacje do województw i pokazuje czas odczytu. Dla źródła wyłączonego, nieaktualnego lub z uciętym wynikiem podaje przyczynę braku rankingu.
- „Otwórz noc meteorów w 3D”, a potem „jak mogę sterować odtwarzaniem?”. Asystent odczytuje dostępne działania z otwartej sceny.
- „Pokaż województwo, nad którym jest najwięcej samolotów”. WICI porównuje pozycje z jednego krajowego odczytu adsb.fi według granic PRG i przybliża województwo z najwyższą liczbą obserwacji. Przy remisie podaje wszystkie prowadzące województwa.
- „Pokaż Nową Wieś w gminie Czaplinek”. WICI zawęża wyszukiwanie do gminy w całym rejestrze. Gdy kilka miejsc ma tę samą nazwę, asystent może zapytać o miasto lub gminę.
- „Włącz dodatkowo warstwę statków” zachowuje ustawienie filtra AIS. Przy zaznaczonym filtrze typów cywilnych WICI włączy warstwę i poda stan AISStream. Pełny widok włącza się ręcznie w panelu Bałtyk. Polecenie „włącz statki cywilne” pozwala jawnie wybrać filtr i włączyć warstwę. Dotychczasowy kadr i pozostałe warstwy zachowają swoje ustawienia. Osobne polecenie „Pokaż Bałtyk” ustawi mapę na obszar źródła.
- „Jakie warstwy są dostępne?”, „włącz radar opadów”, „ustaw jego widoczność na 40 procent”. Asystent odczytuje nazwy, dostępność, ustawienia i działania z panelu warstw. Może wyszukać opcję w bieżącej liście, np. linię autobusową po wybraniu miasta. Pytanie „co WICI ma dla Wisły?” przeszukuje katalog Analizy, a „pokaż kolejne wyniki” pobiera następną stronę.
- „Pokaż Dolny Śląsk, włącz wodowskazy i przybliż Kłodzko”. Potem „Znajdź wodowskaz w Kłodzku i sprawdź, jak zmienił się stan wody w ostatnich 24 godzinach”. Analiza korzysta z dostępnych próbek, podaje czas i jednostkę.
- „Pokaż rejsy w promieniu 30 kilometrów od Krakowa”. Potem „Wybierz pierwszy i podążaj za nim w 3D”, „Oddal kamerę” lub „Wróć do mapy”. Lista obejmuje świeże pozycje, które WICI potrafi przypisać do obsługiwanych linii pasażerskich. Podążanie wymaga wysokości i pozycji z ostatnich 30 sekund.
- „Odtwórz ostatni odcinek tego rejsu”. Gdy zapis jest dostępny, możesz powiedzieć „Pokaż całą trasę” lub „Przybliż lotnisko w Balicach”. Jeśli brakuje zapisu, polecenie „Zbieraj od teraz” wykorzystuje funkcję rejestrowania dostępną w odtwarzaczu.

Aby zachować klucz między uruchomieniami, ustaw zmienną środowiskową `OPENAI_API_KEY` przed startem albo dodaj poniższą sekcję do lokalnego pliku `config.local.toml`.

```toml
[assistant]
api_key = "TWÓJ_KLUCZ_API_OPENAI"
```

Rozmowa wymaga internetu. WICI wysyła nagranie polecenia do OpenAI, gdzie model `gpt-transcribe` rozpoznaje słowa. Domyślny model sterujący `gpt-6.1-terra` otrzymuje tekst rozmowy, kontekst mapy i wyniki narzędzi przez Responses API. Projekt API musi mieć dostęp do obu modeli. Tryb demonstracyjny działa offline. [Rozpoznawanie nagrań](https://developers.openai.com/api/docs/guides/speech-to-text) · [GPT-6.1 Terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra)

### Dodanie warstwy widocznej dla asystenta

W panelu `#layer-panel` oznacz główną kontrolkę warstwy atrybutem `data-wici-layer`. Podaj rodzaj danych, zasięg i znaczenie pól. Panel i asystent korzystają z tej samej deklaracji. Przykład warstwy pomiarowej:

```html
<section>
  <label><input id="lake-stations" type="checkbox" data-wici-layer="Jeziora"
    data-layer-kind="stacje pomiarowe" data-layer-area="Mazury"
    data-layer-fields="Temperatura wody na stacjach (°C), czas pomiaru"> Temperatura jezior</label>
  <label>Stacja <select id="lake-station"></select></label>
  <button type="button" id="lake-focus" data-assistant-action>Pokaż wybraną stację</button>
</section>
```

Asystent korzysta z tych samych zdarzeń co użytkownik. Odczytuje listę stacji po jej wypełnieniu przez moduł, respektuje stan kontrolek i widzi warstwę także po dodaniu jej do działającej strony. Umieść kontrolki w sekcji warstwy lub wewnątrz `data-layer-scope`. Przyciski wywoływane przez asystenta oznacz `data-assistant-action`. Warstwy z własnym odtwarzaczem mogą wskazać dialog przez `aria-controls`. Tryby `action`, `summary` i `specialist` pokazują działania i odczyty udostępnione dla danego widoku. Jeśli warstwa ma własny sposób włączania, oznacz jej główną kontrolkę `data-layer-toggle`. Podczas inicjalizacji mapy moduł przypisuje tej kontrolce funkcję `wiciSetEnabled(enabled)`, która aktualizuje panel i zwraca status źródła.

Jeśli źródło ma rekordy do porównań wojewódzkich, dodaj definicję `Dataset` w `src/wici/province_comparisons.py`. Pole `layers` wiąże zbiór z identyfikatorami kontrolek. Definicja określa odczyt danych, lokalizację oraz miary z jednostkami. Liczenie, średnia, minimum, maksimum, filtry progowe i prezentacja wyniku na mapie są wspólne. Warstwa udostępniająca same kafle może od razu zgłosić wybór daty, widoczność i odtwarzanie. Porównanie ilościowe jej pikseli wymaga udostępnienia miary przez moduł.

## Konfiguracja i klucze API

Konfigurację zapisuj w **`config.local.toml` w głównym katalogu projektu**. Plik jest pomijany przez Git. Klucze FIRMS, TomTom, AISStream i Warszawy są używane przez backend i nie trafiają do kodu przeglądarki. Nie publikuj pliku z kluczami.

Jeśli plik jeszcze nie istnieje, skopiuj wzór:

```sh
cp config.example.toml config.local.toml
```

Jeśli już go masz, edytuj istniejący plik. **Po zmianie konfiguracji uruchom aplikację ponownie.** Nie trzeba włączać wszystkich integracji — bez kluczy wyłączone pozostają tylko funkcje, które ich wymagają.

### NASA FIRMS — wykrycia pożarów

1. Otwórz oficjalny [formularz FIRMS MAP_KEY](https://firms.modaps.eosdis.nasa.gov/api/map_key/).
2. Wybierz „Get MAP_KEY”, podaj adres e-mail i wyślij formularz. NASA prześle bezpłatny klucz e-mailem.
3. W `config.local.toml` zmień istniejącą sekcję `[sources.firms]` na:

```toml
[sources.firms]
enabled = true
interval_seconds = 900
map_key = "TWOJ_KLUCZ_FIRMS"
```

Po restarcie sprawdź odczyt NASA FIRMS w „Źródłach” i włącz „Satelitarne wykrycia pożarów” na mapie. To wykrycia anomalii cieplnych, a nie potwierdzone interwencje straży pożarnej. Szczegóły: [FIRMS](docs/firms.md).

### TomTom — ruch drogowy i identyfikacja dróg

1. Załóż konto lub zaloguj się w [MyTomTom](https://my.tomtom.com/).
2. Otwórz „API & SDK Keys” i skopiuj klucz, np. domyślny „My first API key”. [Oficjalna instrukcja](https://docs.tomtom.com/platform/documentation/my-tomtom/how-to-get-a-tomtom-api-key) opisuje ten proces.
3. Upewnij się, że klucz ma dostęp do **Traffic API** i **Reverse Geocoding API** — aplikacja korzysta z usług TomTom Orbis Maps.
4. Uzupełnij istniejącą sekcję w `config.local.toml`:

```toml
[sources.tomtom]
enabled = true
api_key = "TWOJ_KLUCZ_TOMTOM"
```

Po restarcie włącz „Ruch drogowy TomTom”. Kliknięcie drogi pobierze jej nazwę i oznaczenia, jeśli dostawca je udostępnia.

WICI zatrzymuje pobieranie po 190 000 próbach pobrania kafelków i 19 000 próbach identyfikacji drogi miesięcznie (UTC). Liczniki obejmują tylko tę instalację. Dostępny plan, opłaty i łączne wykorzystanie klucza sprawdzaj w koncie oraz [cenniku TomTom](https://docs.tomtom.com/pricing). Ruch drogowy nie jest archiwizowany.

### AISStream — statki na Bałtyku

1. Otwórz [konto AISStream](https://aisstream.io/account) i zaloguj się przez GitHub.
2. W panelu konta wygeneruj klucz API i od razu go skopiuj — nowy klucz jest pokazywany tylko raz. [Dokumentacja AISStream](https://aisstream.io/documentation) opisuje zarządzanie kluczami i limity połączeń.
3. Uzupełnij istniejącą sekcję w `config.local.toml`:

```toml
[sources.ships]
enabled = true
api_key = "TWOJ_KLUCZ_AISSTREAM"
```

Po restarcie wybierz **„Warstwy mapy → Bałtyk → Statki AIS”**, a następnie „Pokaż Bałtyk”. Pozycje pojawiają się stopniowo wraz z napływem wiadomości; nie jest pobierana pełna lista statków na start. Bieżący zbiór pozostaje w pamięci; przycisk **„Śledź trasę”** w szczegółach wybranej jednostki rozpoczyna zapis jej historii w lokalnej bazie. Kolory według deklarowanego AIS: fioletowy — kod 35, morski — rozpoznane typy cywilne, szary — nieustalone. Brak kodu 35 nie oznacza, że jednostka jest cywilna. Paski oznaczają pozycje starsze niż 5 minut. Szczegóły: [statki AIS](docs/ships.md).

### Kolej — stacje, kursy i opóźnienia

Włącz **„Warstwy mapy → Kolej → Stacje, kursy i opóźnienia”**. Kliknij stację, a następnie kurs, aby zobaczyć trasę i postoje. Integracja działa bez klucza. Pierwsze wczytanie dużego rozkładu może potrwać kilkadziesiąt sekund; backend współdzieli cache między odczytami.

Fioletowe punkty oznaczają stacje; romby ze znakiem pociągu — **pozycje szacowane, nie GPS**. Szacunki odświeżają się co 15 sekund, pokazują wiek danych i znikają przy nieaktualnym źródle lub błędzie. Odwołane kursy i objazdy bez geometrii nie otrzymują pozycji. Brak aktualizacji kursu oznacza rozkład planowy, nie potwierdzoną punktualność. Szczegóły: [kolej](docs/trains.md).

### Autobusy miejskie — Szczecin, Kraków, Poznań i Warszawa

Włącz **„Warstwy mapy → Komunikacja miejska → Autobusy miejskie”**, wybierz miasto i naciśnij „Pokaż…” aby ustawić mapę. Filtr „Linia” ogranicza znaczniki; kliknięcie numeru linii pokazuje dostępne szczegóły pojazdu i wiek pozycji. Zmiana miasta resetuje filtr linii i usuwa poprzednie znaczniki.

W szczegółach świeżej pozycji wybierz **„Podążaj w 3D”**. Kamera zewnętrzna i pierwsza osoba podążają za autobusem na powierzchni doładowywanego NMT; opcjonalny OpenStreetMap można włączyć osobno. Brakujący kierunek kamery jest szacowany z kolejnych pozycji i oznaczony. Wspólny lokalny silnik 3D nie wymaga dodatkowych kluczy, a powrót zachowuje kadr Atlasu. [Obsługa, dokładność i ograniczenia](docs/buses3d.md).

Szczecin, Kraków i Poznań działają bez klucza. Pierwsze wczytanie Krakowa lub Poznania może potrwać dłużej, ponieważ WICI pobiera rozkład GTFS. Pobieranie działa tylko na widocznej mapie, bez zapisu historii. Szare znaczniki oznaczają pozycje starsze niż minutę lub problem odświeżania; po 2 minutach pozycje znikają. Warstwa obejmuje także trasy podmiejskie i jest niezależna od dnia publikacji oraz filtra województwa. W DEMO nie pobiera danych.

**Warszawa:** pobierz indywidualny klucz z [nowego portalu danych miejskich](https://dane.um.warszawa.pl/pl/key-api). W `config.local.toml` dodaj albo zmodyfikuj pojedynczą sekcję:

```toml
[sources.buses_warsaw]
enabled = true
api_key = "TWOJ_KLUCZ_NOWEGO_PORTALU"
```

Klucz starego `api.um.warszawa.pl` nie jest kluczem nowej integracji. Po zmianie konfiguracji uruchom aplikację ponownie. Brak klucza Warszawy nie blokuje pozostałych miast. `[sources.buses] enabled = false` wyłącza całą warstwę; osobne sekcje `buses_szczecin`, `buses_krakow`, `buses_poznan`, `buses_warsaw` pozwalają wyłączyć wybrane źródło.

Zakres szczegółów zależy od miasta: brak informacji o opóźnieniu oznacza brak danych, a nie potwierdzoną punktualność. [Źródła i ograniczenia autobusów](docs/buses.md).

### Zobrazowania po katastrofach

Włącz **„Warstwy mapy → Zobrazowania po katastrofach”**, a następnie wskaż miejsce na mapie lub użyj przycisku wyboru jej środka. WICI przeszuka katalog Copernicus EMS w otoczeniu miejsca. Wyniki pokazują źródło, datę wykonania, dostępny podgląd i przybliżony zasięg materiału. Gdy źródło nie podaje daty zdjęcia, widoczny jest brak daty; data opracowania mapy pozostaje osobna.

Copernicus udostępnia tu podglądy produktów kartograficznych dotyczących katastrof. Materiały mogą być archiwalne; warstwa jest niezależna od dnia publikacji i filtra województwa. Brak wyników nie potwierdza braku zdarzenia ani zdjęć. Pobieranie następuje po wyborze miejsca, bez klucza API; demo pozostaje bez sieci. Wyłączenie w konfiguracji: `[sources.imagery] enabled = false`. [Zakres i ograniczenia](docs/imagery.md).

### Pozostałe ustawienia

W [config.example.toml](config.example.toml) znajdziesz ustawienia portu, limitu rozmiaru odpowiedzi, timeoutu i aktywności źródeł. Przykładowo, aby zmienić port i wyłączyć samoloty, ustaw:

```toml
port = 8766

[sources.aircraft]
enabled = false
```

Ustawienia ogólne, takie jak `port`, wpisuj **przed sekcjami `[sources.…]`**. Każda sekcja może wystąpić w pliku tylko raz: modyfikuj istniejącą, zamiast dopisywać jej kopię. Nowy adres w tym przykładzie to `http://127.0.0.1:8766`.

## Jak korzystać z widoków

Przycisk **„WICI Noc”** w nagłówku przełącza między jasnym Atlasem i motywem nocnym; działa także klawiszami Enter i Spacja. Pierwszy start jest jasny. Przeglądarka zapamiętuje motyw — zmiana wyglądu zachowuje mapę, warstwy, filtry i otwarte szczegóły. Ponowne naciśnięcie przywraca Atlas. [Opis interfejsu i weryfikacji](docs/atlas-ui.md).

- W **Sytuacji** wybierz region, rodzaj i dzień. Licznik województwa otwiera listę komunikatów. W szczegółach publikacji znajdziesz źródło, historię oraz przycisk **Otwórz w Analizie**. Możesz również rozwinąć wcześniejszą wersję i wybrać **Analizuj tę wersję**.
- Na mapie przyciski pod skalą powiększenia pozwalają ukryć listę, wrócić do regionu, mierzyć łamaną i włączyć pełną mozaikę satelitarną. W pomiarze kliknij kolejne punkty. **Cofnij punkt** usuwa ostatni odcinek. **Esc** kończy pomiar.
- W **Warstwach** wyszukaj nazwę lub źródło. Kliknij nazwę, żeby przejść do pełnych ustawień. **Aktywne** pokazuje zaznaczone warstwy danych i stan odczytu. Wybrana warstwa może być niedostępna w demo lub wymagać konfiguracji.
- Gotowe zestawy dodają warstwy do obecnego wyboru. **Cofnij** wyłącza warstwy dodane przez ostatni zestaw, z pominięciem późniejszych zmian ręcznych. **Moje zestawy** przechowują nazwy oraz identyfikatory zaznaczonych warstw danych w przeglądarce. Ustawienia źródeł i położenie kamery są niezależne.
- Po wybraniu prognozy lub załadowaniu historii radaru zamknij panel warstw. Paski na mapie sterują tymi samymi odtwarzaczami. Godziny dotyczą Warszawy. Radar podaje czas widocznej klatki także podczas pobierania kolejnej.
- W **Analizie** przejdź do teczek, obszarów, reguł i zdarzeń ze skrótów lub menu narzędzi. Przycisk **CSV** pobiera widoczną stronę wyników albo węzły grafu. Plik zawiera źródło, strefę czasową, tryb, przedział oraz położenie kursora. Plik używa UTF-8 i separatora średnikowego. Wartości mogące uruchomić formuły otrzymują początkowy apostrof.
- W **Źródłach** sprawdź stan, ostatnie próby pobrania i zakres danych. Filtry oddzielają źródła wymagające uwagi od wyłączonych.
- W **archiwum** wybierz wcześniejszy dzień. Aplikacja nie pobiera brakujących dni. Bieżące warstwy ruchu, pogody, samolotów, kolei i statków są niezależne od dnia publikacji.

Domyślnie lista obejmuje publikacje i aktualizacje źródła z wybranego dnia w strefie Europe/Warsaw. Opcja „Także ostrzeżenia IMGW i komunikaty RSO udostępniane dziś z innych dni” rozszerza dzisiejszy widok. Zapisany dokument pokazuje aktualną lokalną wersję; wcześniejsze wersje otworzysz w szczegółach.

Licznik województwa służy nawigacji, a zaznaczony obszar komunikatu nie musi być miejscem zdarzenia. Brak punktów na mapie lub brak komunikatów nie potwierdza braku zagrożenia. Pokrycie i opóźnienia zależą od źródła.

## Dane i kopia zapasowa

- Tryb zwykły: `var/live/`, baza `var/live/app.sqlite3`.
- Demo: `var/demo/`, baza `var/demo/app.sqlite3`.
- Logi: podkatalog `logs/` odpowiedniego trybu, rotacja przez 14 dni.
- Szczegóły prób pobrania: 30 dni; historia komunikatów i obserwacji FIRMS nie jest automatycznie usuwana.
- Historia tras samolotów i statków: ostatnie 7 dni; aktywne obserwacje zapisane w tej samej bazie są wznawiane po restarcie.

Zbieranie danych działa tylko przy uruchomionej aplikacji. Po przerwie lub uśpieniu WICI wykonuje pojedyncze zaległe odświeżenie; źródła mogą już nie udostępniać wszystkich pominiętych publikacji. Błąd internetu nie kasuje zapisanych danych.

**Kopia zapasowa:** zatrzymaj aplikację i skopiuj cały katalog `var/live/`. Przywracaj go również przy zatrzymanej aplikacji. Nie kopiuj samego pliku SQLite podczas pracy. Konfigurację z kluczami zabezpiecz osobno, jeśli chcesz zachować ją w kopii.

Kontroluj rozmiar `var/`. Nie usuwaj plików `tomtom-usage.json` i `tomtom-road-usage.json` w trakcie miesiąca — przechowują lokalne liczniki wykorzystania API.

## Najczęstsze problemy

| Objaw | Co sprawdzić |
| --- | --- |
| Aplikacja nie startuje, port jest zajęty | Zatrzymaj wcześniejszą instancję przez Ctrl+C albo zmień `port` w konfiguracji. |
| Błąd odczytu konfiguracji | Sprawdź składnię TOML i powtórzone sekcje. Porównaj plik z `config.example.toml`. |
| Brak komunikatów | Sprawdź wybrany dzień i filtry, a następnie stan pobierania w „Źródłach”. Pusta lista nie musi oznaczać awarii. |
| Samoloty: błąd odświeżania | „Brak połączenia z lokalnym serwerem WICI” wymaga sprawdzenia działającej aplikacji. Komunikat o adsb.fi wskazuje timeout, błąd HTTP lub nieprawidłowe dane dostawcy; przyczyna trafia też do `var/live/logs/app.log`. Po błędzie backend czeka co najmniej 60 s (lub według Retry-After); ponowne lokalne odczyty nie przyspieszają pobierania źródła. |
| Warstwa wymagająca klucza jest niedostępna | Sprawdź `enabled = true`, właściwe pole klucza i restart po zmianie pliku. |
| Brak statków tuż po włączeniu warstwy | Wybierz „Pokaż Bałtyk” i poczekaj na napływ wiadomości. Pokrycie AIS jest niepełne. |
| Nie udało się wczytać widoku | Wybierz „Odśwież widok”. Po przerwanym ręcznym pobieraniu sprawdź stan źródła przed ponowieniem. |
| Brak podkładu mapy | Sprawdź internet i przełącznik OpenStreetMap; zapisane komunikaty i lokalne granice są dostępne niezależnie od kafelków. |

## Dla osób rozwijających projekt

W katalogu repozytorium:

```sh
uv run --locked pytest
uv run --locked ruff check .
```

Testy Python działają offline. Z dostępnym Node.js możesz również uruchomić testy interfejsu:

```sh
node --test tests/*.test.cjs
node tests/ships_ui.cjs
node tests/buses_ui.cjs
```

Nowe ścieżki możesz sprawdzić w Chromium z Playwright. Uruchom odizolowane demo i podaj jego adres w `WICI_UI_URL`. Przykład zakłada port 8765. Skrypt przerywa pracę poza lokalnym trybem demonstracyjnym.

```sh
WICI_UI_URL=http://127.0.0.1:8765 node scripts/check_studio_ui.cjs
WICI_UI_URL=http://127.0.0.1:8765 node scripts/check_studio_ui.cjs --webgl
node scripts/check_atlas_ui.cjs
node scripts/check_night_ui.cjs
uv run --locked python scripts/build_aircraft_model.py --check
```

Testy asystenta w Chromium obejmują przebieg rozmowy, wyszukiwanie na mapie, loty pasażerskie i zgodność przełączników z ręcznym kliknięciem. Wymagają Playwright, Chromium i modułu `pngjs`. Korzystają z izolowanego serwera i testowych odpowiedzi usług.

```sh
node --test --test-concurrency=1 tests/assistant*browser.cjs
```

Test hydrologii z pełnym `app.js`, jego harmonogramem i rzeczywistym Leaflet: `node --test tests/hydro_browser.cjs` (wymaga Playwright/Chromium; [szczegóły](docs/hydrology.md#regresje-interfejsu)). Uruchamia własny, odizolowany serwer demo.

Test przełącznika komunikatów i pamięci checkboxów: `node --test tests/preferences_browser.cjs` (Playwright/Chromium, własny serwer demo). Obejmuje odświeżanie strony i danych, zmianę dnia, tryb IODA oraz automatyczne przywrócenie wybranych warstw.

Dodatkowe narzędzia:

- `uv run --locked python scripts/check_sources.py` — jawny test dostępu do źródeł przez internet, bez zapisu do bazy; raport w ignorowanym `tmp/live-checks/`.
- `uv run --locked python scripts/verify_system.py` — test CLI i restartu z własnymi procesami demo; wymaga portu 8765 i zgodnej konfiguracji, raport w `tmp/live-checks/`.
- `uv run --locked python scripts/benchmark.py` — pomiar dla 10 000 rekordów.
- `node scripts/benchmark_map.cjs` — pomiar aktualizacji autobusów i mapy Analizy na danych syntetycznych (Playwright/Chromium); [zakres zmian i wyniki](docs/map-performance.md).
- [Audyt wydajności z 05.11.2026](docs/performance-audit.md) — usprawnienia SQL, API, geometrii, transportu i interfejsu, pomiary przed/po oraz polecenia odtworzenia benchmarków.
- `uv run --locked python scripts/prepare_synthetic_fixtures.py` oraz `scripts/prepare_imgw_pdf_fixtures.py` — odtworzenie syntetycznych próbek offline.

Opcjonalna grupa GIS (`geo`) służy odtwarzaniu geometrii. Granice mapy i biblioteka Leaflet są dołączone do projektu. Generator PDF korzysta z podstawowej zależności pypdf; grupa `pdf-check` została usunięta.

Dokładny zakres integracji opisują: [źródła](docs/sources.md), [pogoda](docs/weather.md), [radar](docs/radar.md), [wyładowania](docs/lightning.md), [EFFIS](docs/effis.md), [FIRMS](docs/firms.md) [kolej](docs/trains.md) i [statki AIS](docs/ships.md). Wymagania znajdują się w [PRD.md](PRD.md), stan wdrożenia i wyniki weryfikacji w [raporcie](docs/implementation-status.md), a wcześniejsze raporty w [archiwum](docs/archive/README.md).

## Problemy łączności internetowej — IODA

Osobna warstwa mapy (domyślnie wyłączona) pokazuje anomalie dostępności internetu wykryte przez IODA dla Polski, regionów i ograniczonej listy ASN powiązanych z Polską. Kolektor działa w tle podczas pracy aplikacji live, co 300 lub 600 s, zapisuje dane w SQLite i zachowuje historię po restarcie. Warstwa ma listę, szczegóły, poziom kraj/region/ASN, okno 24/48 h i wykresy BGP, aktywnych sond i teleskopu sieciowego. ASN pozostaje na liście bez fikcyjnej lokalizacji. Dane ASN mogą dotyczyć także innych krajów.

Konfiguracja `[sources.ioda]`: `enabled=true`, `interval_seconds=300` (lub `600`), `asns=[5617,12741,12912]` (do 8). Interwał odczytu nie jest częstotliwością pomiarów ani gwarancją czasu publikacji. API `/api/ioda` czyta wyłącznie zapisane dane. Wybrany dzień kończy okno IODA; filtr województwa wyklucza kraj, ASN i regiony bez zweryfikowanego mapowania.

Brak zdarzeń nie potwierdza prawidłowej dostępności. Brak pomiarów, nieaktualność i błędy są odrębnymi stanami. Źródła pokazują wiek odczytu i pomiarów niezależnie. IODA nie ustala przyczyny zdarzenia; warstwa nie przypisuje cyberataku i nie stanowi ostrzeżenia polskich służb. Demo jest syntetyczne i całkowicie offline. Retencja pomiarów/alertów 30 dni; historia jest lokalna i nie odtwarza dawnego stanu wiedzy. [Kontrakt, mapowanie, ograniczenia i weryfikacja](docs/ioda.md).

Źródło: [IODA — Georgia Tech Internet Intelligence Lab](https://ioda.inetintel.cc.gatech.edu). Copyright © 2021–2025 Georgia Tech Research Corporation. All Rights Reserved. Dane przetworzone do lokalnego widoku; nie przypisujemy im otwartej licencji.

Od 18.10.2026 testy IODA korzystają z autorskich, syntetycznych fixture. Skopiowaną specyfikację OpenAPI i rzeczywiste odpowiedzi usunięto z bieżącej wersji repozytorium, a dawny raport ograniczono do informacji o wykonanym sprawdzeniu i usunięciu danych. Dawnej historii Git nie przeniesiono do tej kopii; przygotowanie syntetycznych fixture nie nadaje praw do danych pobieranych podczas pracy live. [Pochodzenie fixture](tests/fixtures/ioda/README.md).

## Anomalie jakości pozycji / GNSS

Osobna, domyślnie wyłączona warstwa lotnicza agreguje deklarowaną jakość pozycji ADS-B. Nie potwierdza jammingu ani spoofingu i nie jest oficjalnym ostrzeżeniem. Komórki pokazują obszary obserwacji, nie nadajniki zakłóceń. Mały ruch, brak pozycji i błąd API nie są alarmem.

Aby zbierać próbki podczas działania aplikacji live, dodaj do `config.local.toml` poniższą sekcję i uruchom aplikację ponownie:

```toml
[position_quality]
enabled = true
interval_seconds = 60
retention_hours = 72
```

Wymagana jest również aktywna integracja `sources.aircraft`. Kolektor działa bez widocznej mapy i współdzieli klienta, cache oraz backoff z samolotami. Dozwolony interwał wynosi 60–300 s, zgodnie z oknami detekcji. Zapis kolektora działa w osobnym workerze i nie blokuje cache samolotów ani pętli API. Kolejka jest ograniczona; UI pokazuje oczekujące zapisy i pominięte snapshoty przy przeciążeniu lub awarii bazy. Zaznaczenie warstwy w UI tylko wyświetla dane. Historia SQLite powstaje od uruchomienia kolektora, przetrwa restart i podlega retencji; nie pobieramy brakującej historii. Demo zawiera wyłącznie scenariusz syntetyczny offline.

Mapa oferuje 24/48 h historii, wybór okna 5 min, filtr województwa i dnia (Europe/Warsaw), próbę różnych samolotów, dostępność pól i wiek danych. Zmiana dostawcy lub endpointu rozpoczyna osobny okres zbierania i nowe tło; restart z tym samym źródłem zachowuje okres. Historia sprzed migracji 011 ma nieustalone pochodzenie i pozostaje poza oceną oraz tłem. Detekcja wymaga co najmniej 5 maszyn w dwóch kolejnych oknach i co najmniej 6 wcześniejszych okien tła (około 40 min rozgrzewki przy wystarczającym ruchu). Brak wystarczającej próby, nieaktualne dane i błąd źródła są rozróżniane. Mapa domyślnie śledzi najnowsze zakończone okno; po ręcznym wyborze historii wrócisz do śledzenia przyciskiem „Najnowsze okno”.

[Metoda, audyt rzeczywistego endpointu, progi i ograniczenia](docs/position-quality.md) · [fixture i pochodzenie](tests/fixtures/aircraft/README.md). Bieżące źródło: [adsb.fi](https://adsb.fi/) — [użytek osobisty, niekomercyjny i atrybucja](https://github.com/adsbfi/opendata). Historia sprzed zmiany źródła może zawierać dane [ADSB.lol](https://www.adsb.lol/) / [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

## Licencja

Własny kod źródłowy WICI jest udostępniany na licencji [MIT](LICENSE), która pozwala również na zastosowania komercyjne. Niekomercyjny charakter projektu nie ogranicza tych uprawnień.

Biblioteki, dołączone zasoby oraz dane i usługi zewnętrznych dostawców podlegają odrębnym licencjom i warunkom opisanym w [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). MIT kodu WICI nie zastępuje tych warunków. W szczególności:

- Maska morska zawiera geometrię VLIZ IHO Sea Areas v3, której strona produktu wskazuje **CC BY-NC-SA 4.0**: użytek niekomercyjny, atrybucja, oznaczenie zmian i ShareAlike dla adaptacji. Nie potwierdzono zastosowania liberalniejszych warunków do tej wersji.
- Darmowe API Open-Meteo ma ograniczenia niekomercyjnego użycia usługi, mimo że same dane są na CC BY 4.0. Publiczne API RainViewer ma własne ograniczenia zastosowań, opisane w wykazie.
- Pozostałe komponenty mogą wymagać zachowania informacji o autorach, tekstów licencji, oznaczenia przetworzenia lub spełnienia obowiązków dotyczących źródeł.

Przy zastosowaniu komercyjnym należy zapewnić odpowiednie uprawnienia do wykorzystywanych zasobów i usług albo je usunąć, zastąpić lub wyłączyć daną integrację. Samo wyłączenie warstwy nie usuwa dołączonych plików z rozpowszechnianej paczki. Ograniczenia zewnętrznych materiałów nie stanowią ogólnego zakazu komercyjnego użycia własnego kodu WICI.

[Audyt licencji](docs/license-audit.md) opisuje odrębne warunki zasobów i zakres publikacji. 18.10.2026 zastąpiono pozostałe rzeczywiste próbki autorskimi danymi syntetycznymi, usunięto kopie dokumentów i OpenAPI oraz rzeczywiste dane z raportów i archiwum. Usunięto także zależność PyMuPDF; generator testowych PDF używa pypdf. Ta kopia rozpoczyna nową historię Git od sprawdzonego drzewa WICI 0.29.0, bez dawnych commitów, gałęzi i tagów. Warunki danych pobieranych live pozostają niezależne od MIT kodu.
