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
