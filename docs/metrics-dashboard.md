# Wskaźniki pulpitu i raportu

O przypisaniu zamówienia do okresu decyduje termin wydarzenia (`orders.event_date`). Zakres obejmuje pierwszy dzień okresu i kończy się przed pierwszym dniem kolejnego. Bieżącą datę wyznacza strefa `Europe/Warsaw`.

## Dane i obliczenia

Wynik obejmuje zamówienia potwierdzone (`confirmed`) i zrealizowane (`done`), także z przyszłym terminem w wybranym okresie. Szkice (`draft`) i wyceny (`quoted`) trafiają do ofert w toku. Oba ekrany pomijają zamówienia anulowane (`cancelled`).

Kwoty są w złotych netto. Dla każdego zamówienia funkcja [`orderTotals`](../src/lib/calc.ts) oblicza osobno dwie sumy z zapisanych pozycji `order_items`.

- Wartość menu to suma iloczynów `quantity × selling_price_unit`.
- Koszt surowców to suma iloczynów `quantity × food_cost_unit`. Koszt porcji ma cztery miejsca po przecinku.

Obie sumy zaokrągla się do groszy na poziomie zamówienia. Do wartości menu dochodzi cena dostawy z `orders.delivery_price`. Aplikacja nie odejmuje wewnętrznego kosztu transportu. [Wynik okresu](../src/lib/analytics.ts) powstaje z sum kwot zamówień. Procenty oblicza się z tych sum. Przy zerowym mianowniku funkcja zwraca 0.

## Osiem wskaźników raportu

| Wskaźnik | Sposób liczenia w wybranym okresie |
|---|---|
| Przychód | Wartość menu z dostawą |
| Marża | Przychód pomniejszony o koszt surowców. Udział procentowy to marża podzielona przez przychód z dostawą i pomnożona przez 100 |
| Food cost | Koszt surowców podzielony przez wartość menu bez dostawy i pomnożony przez 100 |
| Koszt surowców | Suma kosztów zamówień po zaokrągleniu każdego z nich do groszy |
| Zamówienia | Liczba potwierdzonych i zrealizowanych zamówień |
| Średnia wartość | Przychód podzielony przez liczbę zamówień, z zaokrągleniem do groszy |
| Goście | Suma `orders.guest_count` dla zamówień w wyniku. Brak liczby gości daje 0 |
| Oferty w toku | Łączna wartość z dostawą oraz liczba szkiców i wycen. Ta karta korzysta z osobnego zbioru zamówień |

[Karty raportu](../src/components/reports/ReportKpiGrid.tsx) pokazują kwoty w pełnych złotych i procenty bez części ułamkowej. O kolorze decyduje food cost przed zaokrągleniem. Poniżej 35% poziom jest dobry, od 35% do 45% włącznie wymaga obserwacji, powyżej 45% jest wysoki. Aplikacja nie wysyła powiadomień.

## Pulpit

[Pulpit](../src/pages/DashboardPage.tsx) pokazuje przychód, marżę, food cost i liczbę zamówień za bieżący miesiąc. Porównanie obejmuje cały poprzedni miesiąc. Jeśli nie było w nim potwierdzeń ani realizacji, zamiast porównania widać komunikat o braku danych.

Zmianę food cost podaje się w punktach procentowych. Dla pozostałych wskaźników różnicę dzieli się przez wartość bezwzględną poprzedniego wyniku i mnoży przez 100. Gdy poprzednia wartość wynosiła zero, kolejne zero daje zmianę 0%, a inna wartość oznacza nowy wynik.

Pod wynikiem widać osobno liczbę i wartość szkiców, wycen, zamówień potwierdzonych i zrealizowanych z terminem w tym miesiącu. Bez potwierdzeń i realizacji pojawia się komunikat zamiast czterech kart. Przy pustej bazie zamówień cały panel wyników zastępuje informacja o braku danych.

Lista najbliższych zamówień obejmuje szkice, wyceny i potwierdzenia z terminem od dziś, także po końcu miesiąca. Kolejność zależy od daty i godziny. Przy sortowaniu brak godziny oznacza 23:59. Od szerokości 1 024 px widać do 12 terminów, poniżej tego progu do 6. Wybór terminu otwiera zamówienie. Skróty prowadzą do formularzy nowego zamówienia i klienta.

## Raport

[Wybór okresu](../src/pages/ReportsPage.tsx) obejmuje lata i miesiące z co najmniej jednym potwierdzonym lub zrealizowanym zamówieniem. Same szkice i wyceny nie wystarczą. Domyślnie otwiera się bieżący rok, a gdy nie ma go na liście, najnowszy dostępny. Bez wyników pojawia się komunikat.

- [Rok](../src/components/reports/ReportYearView.tsx) obejmuje dwa wykresy słupkowe za 12 miesięcy. Przychód dzieli się na realizacje i potwierdzenia (prognozę). Drugi wykres pokazuje food cost z linią na poziomie 35%. Obok są udziały kategorii menu, ranking klientów i zestawienie miesięczne. W zestawieniu przychód jest w tysiącach złotych netto. Gwiazdka oznacza udział prognozy. Na wąskim ekranie miesiące z wynikami zajmują osobne wiersze.
- [Miesiąc](../src/components/reports/ReportMonthView.tsx) zaczyna się po wskaźnikach od zamówień według daty. Na wąskim ekranie widać karty, na szerszym tabelę. Wybór rekordu prowadzi do zamówienia. Dalej są rankingi klientów i dań.

[Rankingi](../src/components/reports/HorizontalBars.tsx) pokazują do pięciu pozycji według malejącego przychodu. Paski powstają w HTML. Pełne nazwy są w atrybucie `title`. Skrócone nazwy klientów w tabeli i kategorii w legendzie nie mają takiej podpowiedzi.

| Podział | Grupowanie i zakres kwot |
|---|---|
| Klienci | Według `client_id`, z dostawą. Nazwa pochodzi z pierwszego napotkanego zamówienia w grupie |
| Dania | Według pary `dish_id` i zapisanej nazwy `dish_name`, bez dostawy. Po zmianie nazwy jedno danie może wystąpić dwa razy |
| Kategorie | Według bieżącej kategorii dania, bez dostawy. Zmiana kategorii wpływa też na podział wcześniejszej sprzedaży |
