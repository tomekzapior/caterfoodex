# CaterFoodex: kontrakt metryk

Specyfikacja Etapu 4. Wszystkie wyniki są liczone ze snapshotów `order_items` według daty eventu (`orders.event_date`), a nie daty utworzenia rekordu.

## Zakres danych

- Wyniki finansowe obejmują wyłącznie statusy `confirmed` i `done`.
- `draft` i `quoted` są pokazywane osobno jako pipeline. Nie wchodzą do przychodu ani marży.
- `cancelled` jest pomijany w Dashboardzie i Raporcie.
- Przychód = suma `quantity × selling_price_unit` + `delivery_price`.
- Koszt surowców = suma `quantity × food_cost_unit`.
- Food cost % = koszt surowców / przychód z pozycji, bez dostawy.
- Marża = przychód z dostawą - koszt surowców. Marża % = marża / przychód z dostawą.

## Hierarchia metryk

North Star dla widoku zarządczego: przychód netto z potwierdzonych i zrealizowanych eventów w wybranym okresie. Pokazuje wartość pracy, która przeszła z wyceny do realizacji.

| Warstwa | Metryka | Dokładna definicja | Źródło | Prezentacja | Cel / próg |
|---|---|---|---|---|---|
| North Star | Przychód | Pozycje + dostawa, status `confirmed` lub `done`, data eventu w okresie | `orders`, `order_items` | duża liczba, słupki w czasie | porównywać miesiąc do miesiąca; brak sztucznego celu w demo |
| Input | Liczba zamówień | Liczba rekordów `confirmed` + `done` w okresie | `orders` | liczba | trend wzrostowy |
| Input | Średnia wartość | Przychód / liczba zamówień | `orders`, `order_items` | liczba | porównywać między okresami |
| Input | Pipeline wycen | Liczba i wartość `draft` oraz `quoted` w okresie | `orders`, `order_items` | dwa segmenty / karty | spadek liczby starych szkiców wymaga reakcji operacyjnej |
| Health | Food cost % | Koszt surowców / przychód z pozycji × 100 | snapshoty `order_items` | KPI + linia w czasie | <35% dobry, 35-45% do obserwacji, >45% wysoki |
| Business | Marża | Przychód z dostawą - koszt surowców | `orders`, `order_items` | KPI zł i % | dodatnia; spadek okres do okresu wymaga sprawdzenia cen |
| Business | Top klienci | Przychód pogrupowany po `client_id` | `orders`, `order_items` | poziome słupki | informacyjne, bez alertu |
| Business | Top dania | Przychód pozycji pogrupowany po `dish_id` i snapshotowej nazwie | `order_items` | poziome słupki | informacyjne, bez alertu |

## Układ

Dashboard pokazuje bieżący miesiąc: cztery KPI, najbliższe aktywne eventy, pipeline według statusu i szybkie akcje. Raport ma przełącznik rok / miesiąc, wybór okresu, pięć KPI oraz wykresy przychodu, food cost %, top klientów i top dań.

Na telefonie kolejność jest liniowa: KPI, wykres główny, pozostałe wykresy i tabele. Wykresy nie mogą wymagać poziomego przewijania; skrócone etykiety mają pełną wartość w tooltipie.

## Częstotliwość i alerty

- Dashboard: kontrola operacyjna codziennie, szczególnie nadchodzące eventy i pipeline.
- Raport: przegląd miesięczny oraz porównanie miesięcy w roku.
- Alerty są wizualne, bez zewnętrznych powiadomień w MVP. Food cost 35-45% używa tonu ostrzegawczego, a >45% tonu alarmowego.
- Brak danych nie jest zerowym wynikiem biznesowym: widok pokazuje opisany empty state i umożliwia zmianę okresu.
