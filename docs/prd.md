# Wymagania produktu - CaterFoodex

## 1. Streszczenie

CaterFoodex to panel managera małej firmy cateringowej. Pięć głównych ekranów to Pulpit, Zamówienia, Kuchnia, Klienci i Raport. Na podstawie receptur i cen surowców można wycenić menu, przygotować ofertę i sprawdzić marżę. Asystent AI odpowiada na pytania o dane demo.

## 2. Kontakty

Tomasz Zapiór odpowiada za wymagania, projekt i wykonanie aplikacji.

## 3. Tło

Przy wycenie cateringu trzeba znać koszt całej receptury i jej uzysk, czyli ilość gotowego dania. Dopiero wtedy można policzyć koszt porcji o wybranej wielkości. Ten sam surowiec często występuje w kilku daniach. Zmiana jego ceny wpływa na nowe wyceny. Uzgodnione wcześniej kwoty powinny pozostać w zamówieniu.

## 4. Cel

Publiczne demo pozwala prześledzić wpływ ceny surowca na ofertę i wynik firmy.

- Po zmianie ceny surowca widać nowy koszt dań z tym składnikiem.
- Po zapisaniu szkicu można ponownie otworzyć zamówienie i przygotować ofertę netto lub brutto.
- Po potwierdzeniu zamówienie wchodzi do wyniku za okres, w którym przypada wydarzenie.
- Do porównania wyników służą raporty miesięczne i roczne oraz pytania do asystenta.

## 5. Segmenty

Odbiorcami projektu w portfolio są rekruterzy techniczni, potencjalni klienci i współpracownicy. Instrukcja w panelu prowadzi do miejsc, w których można sprawdzić działanie wyceny i raportu.

Użytkownikiem panelu jest manager małej firmy cateringowej. W trakcie rozmowy z klientem dobiera dania, ustala liczbę porcji i sprawdza, jak zmiana ceny wpływa na marżę. Po przyjęciu zamówienia potrzebuje listy najbliższych terminów i wyników za wybrany okres.

## 6. Propozycja wartości

- Receptura łączy ilości składników z cenami surowców. Po zmianie ceny baza przelicza dania, które zawierają ten surowiec.
- Docelowy udział kosztu surowców w wartości menu (food cost) wyznacza automatyczną cenę porcji. Dla wybranej pozycji można wpisać uzgodnioną cenę ręcznie.
- Zapisane pozycje zachowują koszt i cenę. W szkicu i wycenie można je przeliczyć według bieżących danych z kuchni.
- Pulpit oddziela oferty w toku od zamówień wliczanych do wyniku. Raport pozwala sprawdzić, którzy klienci i które dania przynoszą największy przychód.

## 7. Rozwiązanie

### 7.1 Obsługa panelu

Aplikacja działa po polsku. Formularz logowania pozwala uzupełnić dane konta demo jednym przyciskiem. Po zalogowaniu otwiera się Pulpit. Jeśli przeglądarka udostępnia pamięć lokalną, przy pierwszym wejściu do panelu pojawia się instrukcja „Jak przetestować demo”. Przeglądarka zapamiętuje jej zamknięcie.

Od 1 024 px szerokości okna nawigacja ma postać zwijanego paska bocznego. Od 1 280 px pasek jest domyślnie rozwinięty i zapamiętuje wybór. Poniżej 1 024 px cztery pierwsze ekrany są na dolnym pasku. Menu zawiera Raport, asystenta, instrukcję, link do kodu i wylogowanie. Formularze zajmują wtedy cały ekran.

Wycena zaczyna się od wyboru klienta, terminu i dań. Zapis szkicu zamyka formularz. Po ponownym otwarciu zamówienia można wyświetlić ofertę w nowej karcie. Przed podglądem trzeba zapisać albo odrzucić zmiany. Oznaczenie zamówienia jako wycenionego to osobna czynność.

Asystent AI działa w oknie panelu. Można wybrać przykładowe pytanie lub wpisać własne, o długości 3-300 znaków. Okno pokazuje odpowiedzi i liczbę pozostałych pytań, pobieraną z serwera przy każdym otwarciu. Historia jest przypisana do sesji w karcie przeglądarki. Model otrzymuje bieżące pytanie i dane przygotowane przez funkcję serwerową. Nie dostaje historii rozmowy ani notatek z bazy. Nie zmienia zamówień.

### 7.2 Ekrany i funkcje

#### Ekran 1. Pulpit

- Cztery wskaźniki bieżącego miesiąca obejmują przychód, marżę, food cost i liczbę zamówień. Punktem odniesienia jest poprzedni miesiąc.
- Pod wynikiem widać liczbę i wartość zamówień osobno dla szkiców, wycen, potwierdzeń i realizacji.
- Najbliższe terminy obejmują szkice, wyceny i zamówienia potwierdzone od dziś, także po końcu miesiąca. Wybór terminu otwiera zamówienie.
- Z Pulpitu można dodać klienta lub zamówienie.

#### Ekran 2. Zamówienia

Lista obejmuje numer, termin, klienta, wartość netto i status. W tabeli są też kolumny daty utworzenia i liczby gości. Można filtrować po statusie i wyszukiwać po numerze lub nazwie klienta. Numer zawiera prefiks `CF`, rok złożenia i kolejną liczbę o długości co najmniej trzech cyfr.

Oferta i zamówienie korzystają z jednego rekordu.

- Do utworzenia szkicu potrzeba aktywnego klienta, daty i co najmniej jednej pozycji. Można podać godzinę, liczbę gości, cenę dostawy i notatki.
- Kolejne statusy to „Szkic”, „Wycenione”, „Potwierdzone” i „Zrealizowane”. Przejście do każdego z trzech ostatnich wymaga dodatniej całkowitej liczby gości. Nie można cofnąć statusu.
- Usunąć można tylko szkic. Anulowanie jest dostępne po wycenie lub potwierdzeniu. Po realizacji i anulowaniu nie ma dalszych przejść.
- Pozycje i kwoty można edytować w szkicu i wycenie. Później pozostaje edycja notatki wewnętrznej, także po anulowaniu.
- Zapis zmian, edycja notatki, zmiana statusu, przeliczenie i usunięcie szkicu wymagają aktualnej wersji zamówienia (`updated_at`). Po konflikcie trzeba otworzyć je ponownie.

Karta dań grupuje pozycje według kategorii. Wyszukiwarka znajduje danie po nazwie albo całą kategorię. Do wyboru są aktywne dania z kompletną recepturą i dodatnim kosztem. Dodane danie pozostaje na liście z oznaczeniem. Wymiana dania wymaga usunięcia pozycji i dodania nowej. Podsumowanie wyceny aktualizuje się w trakcie edycji.

##### Wycena

- Liczba porcji (`quantity`) jest dodatnią liczbą całkowitą. Przy dodawaniu dania formularz przyjmuje liczbę gości lub 1, jeśli pole jest puste.
- Wielkość porcji (`portion_qty`) pochodzi z kategorii. Gdy brakuje wartości domyślnej, formularz przyjmuje 1. Dla dań na sztuki obowiązuje krok 0,5. Wielkość porcji może mieć do trzech miejsc po przecinku.
- Dla nowej pozycji koszt receptury dzieli się przez uzysk. Iloraz zaokrągla się do 16 miejsc i mnoży przez wielkość porcji. Koszt porcji (`food_cost_unit`) zaokrągla się do czterech miejsc.
- Cena automatyczna to koszt porcji razy 100 podzielony przez docelowy food cost (`target_fc_pct`). Cel wynosi domyślnie 30%, a dozwolony zakres to 1-100%. Cena ma dwa miejsca po przecinku. Po zaokrągleniu koszt i cena muszą być dodatnie.
- Zmiana wielkości zapisanej porcji skaluje jej poprzedni koszt. Zmiana celu przelicza ceny automatyczne. Cena ręczna pozostaje do czasu jej zmiany lub przywrócenia trybu automatycznego.
- Akcja „Przelicz według aktualnych cen” ponownie sprawdza dania i receptury. Podstawia aktualne koszty również w pozycjach z ceną ręczną. Zapisana nazwa dania pozostaje bez zmian.
- Przychód netto to suma wartości pozycji i ceny dostawy. Koszt surowców to suma iloczynów liczby porcji i kosztu porcji, zaokrąglona do groszy dla całego zamówienia.
- Marża to przychód pomniejszony o koszt surowców. Marżę procentową liczy się względem przychodu z dostawą. Food cost to procentowy udział kosztu surowców w wartości samego menu. Poniżej 35% poziom jest dobry, od 35% do 45% włącznie wymaga obserwacji, powyżej 45% jest wysoki.

Przykład obliczeniowy z [testów wyceny](../src/lib/calc.test.ts) zakłada koszt 54 zł netto za 2,7 kg gulaszu. Porcja 0,3 kg kosztuje 6 zł netto. Przy celu 30% cena porcji wynosi 20 zł netto. Dla 50 porcji menu jest warte 1 000 zł netto, a surowce kosztują 300 zł netto. Dostawa za 100 zł netto podnosi przychód do 1 100 zł netto. Marża wynosi 800 zł netto, czyli około 72,7%. Food cost pozostaje na poziomie 30%.

##### Oferta

Dokument pokazuje nazwę klienta z zamówienia oraz bieżące dane kontaktowe, adres i numer identyfikacji podatkowej (NIP) z kartoteki. Zawiera termin, liczbę gości, pozycje i podsumowanie. Można przełączyć kwoty netto i brutto, skopiować podsumowanie lub otworzyć druk systemowy z możliwością zapisu do PDF. W anulowanej ofercie przyciski kopiowania i druku są wyłączone. Pod podsumowaniem, także na wydruku, jest informacja, że dokument pochodzi z demo, a dane są wymyślone.

#### Ekran 3. Kuchnia

- Zakładka „Dania” obejmuje kategorię, jednostkę, uzysk, koszt receptury i jej stan. Jeśli kategoria ma domyślną porcję, można sprawdzić jej koszt. Edytor zapisuje danie razem z recepturą. Wyszukiwarka znajduje danie po nazwie albo całą kategorię.
- Danie bez składników ma oznaczenie „Brak receptury”. Receptura jest niekompletna, gdy ilość składnika wynosi zero lub surowiec jest nieaktywny. W pozostałych przypadkach jest kompletna. Dodatni koszt sprawdza się osobno.
- W zakładce „Surowce” podaje się cenę netto za sztukę, kilogram lub litr. Receptura używa jednostki surowca. Baza blokuje zmianę jednostki surowca użytego w recepturze oraz jednostki dania użytego w zamówieniu.
- Zakładka „Kategorie” pozwala ustawić nazwę, kolor, kolejność i domyślną wielkość porcji.

#### Ekran 4. Klienci

- Lista pokazuje dane kontaktowe oraz liczbę i wartość zamówień potwierdzonych i zrealizowanych. Powiązanie opiera się na identyfikatorze klienta.
- Karta zawiera nazwę, NIP, e-mail, telefon, adres i notatki. Po podaniu NIP-u można pobrać nazwę i dostępny adres z wykazu Ministerstwa Finansów. Zapytanie wychodzi bezpośrednio z przeglądarki.
- Historia zawiera też szkice i wyceny. Pomija anulowania. Klienta można dezaktywować i ponownie aktywować. Nieaktywny klient znika z wyboru w nowych zamówieniach. Historia pozostaje.

#### Ekran 5. Raport

- Dostępne są lata i miesiące z potwierdzonymi lub zrealizowanymi zamówieniami. O okresie decyduje termin wydarzenia.
- Osiem wskaźników to przychód, marża kwotowa i procentowa na jednej karcie, food cost, koszt surowców, liczba zamówień, średnia wartość zamówienia, goście i oferty w toku.
- Ostatnia karta łączy szkice i wyceny. Nie wchodzą one do wyniku. Raport pomija anulowania.
- Rok obejmuje słupki przychodu i food cost według miesięcy, podział menu na kategorie, ranking klientów i zestawienie miesięczne. Miesiąc pokazuje zamówienia oraz rankingi klientów i dań.
- [Wyniki](metrics-dashboard.md) korzystają z zapisanych cen i kosztów pozycji oraz dostawy i liczby gości z zamówienia. Podział na kategorie zależy od aktualnej kartoteki dań.

### 7.3 Technologia

Interfejs powstał w React i TypeScript z użyciem Vite i Tailwind CSS 4. Nawigację obsługuje React Router. Wykresy roczne korzystają z Recharts, rankingi z pasków w HTML. Konfiguracja hostingu Netlify wskazuje katalog `dist`.

Supabase obsługuje logowanie i bazę PostgreSQL. Tabele aplikacji mają reguły dostępu do wierszy (RLS). Zalogowany użytkownik ma bezpośrednio tylko prawo odczytu. Zapisy przechodzą przez funkcje bazy. Funkcja Edge asystenta korzysta z obliczeń raportu i przekazuje dane do modelu Gemini. [Opis warstwy danych](supabase-guide.md) zawiera zasady dostępu i instrukcję instalacji.

### 7.4 Założenia

- Demo przewiduje jedno wspólne konto managera. Rejestrację wyłącza się w ustawieniach projektu. Zmiany danych biznesowych są widoczne dla wszystkich zalogowanych.
- Szablon zawiera 8 kategorii, 57 surowców, 30 dań, 209 składników receptur i 25 klientów. Z 352 zamówień i 1 890 pozycji nocny reset wybiera dane według przesuniętych terminów.
- Obowiązują limity wierszy i [limit zapisów](security-rate-limit.md). Asystent przyjmuje do 5 pytań na sesję logowania, do 15 dziennie z jednej sieci i domyślnie do 250 dziennie dla całego demo.
- Baza i raporty operują kwotami netto w złotych. W ofercie brutto aplikacja dolicza podatek od towarów i usług (VAT) według stawek przyjętych w demo. Dla menu jest to 8%, a dla dostawy 23%. Cenę brutto porcji zaokrągla się przed pomnożeniem przez liczbę porcji.

## 8. Wydanie

Zakres wydania obejmuje logowanie, pięć ekranów panelu, ofertę do druku, instrukcję i asystenta. Demo korzysta ze wspólnej bazy z nocnym resetem.

Poza zakresem pozostają dodatkowe role, zamówienia wielodniowe, historia wersji ofert i rozliczenia. Aplikacja nie prowadzi magazynu, nie przelicza jednostek ani nie wyznacza kosztu trasy dostawy. Zapis do PDF zależy od funkcji drukowania w systemie.
