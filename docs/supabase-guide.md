# Warstwa danych CaterFoodex

Supabase obsługuje logowanie, bazę PostgreSQL i funkcję Edge `assistant`. Aplikacja czyta tabele przez interfejs danych Supabase (Data API). Każdy zapis danych biznesowych z aplikacji przechodzi przez zdalne wywołanie funkcji bazy (RPC).

## Dostęp do danych

Demo ma wspólne dane. Każde konto z rolą `authenticated` widzi te same zamówienia, klientów i zawartość kuchni. Wyjątkiem jest profil. Wyłączenie publicznej rejestracji wymaga osobnego ustawienia w Supabase Auth.

| Schemat | Zawartość | Ochrona |
|---|---|---|
| `public` | Osiem tabel aplikacji | Reguły dostępu do wierszy (RLS) na każdej tabeli. Rola `authenticated` ma tylko `SELECT`. Dla `profiles` obowiązuje warunek `id = auth.uid()` |
| `private` | Trzy tabele liczników i funkcje pomocnicze | RLS na trzech tabelach. Brak dostępu do schematu dla `anon` i `authenticated` |
| `seed_backup` | Siedem tabel szablonu o takich samych nazwach jak w `public`, bez `profiles` | Bez RLS. Rolom `PUBLIC`, `anon` i `authenticated` odebrano uprawnienia do schematu i tabel |

Rola `anon` nie ma dostępu do tabel ani funkcji aplikacji. Logowanie działa osobno przez Auth. Przeglądarka korzysta z publicznego klucza projektu i sesji użytkownika. Wylogowanie ma zakres `local`, więc nie kończy innych sesji na wspólnym koncie.

Rola `authenticated` nie może bezpośrednio dodawać, zmieniać ani usuwać wierszy. Nie może też zmienić własnego profilu ani użyć sekwencji numerów zamówień. Dziesięć funkcji zapisu działa z uprawnieniami właściciela (`SECURITY DEFINER`), ma pustą ścieżkę `search_path` i sprawdza `auth.uid()`. Trzy osobne wywołania do obsługi limitu pytań są dostępne tylko dla `service_role`. Obie role mogą wykonać kontrolę wstępną `check_write_rate_limit()`.

## Tabele aplikacji

Każda tabela w `public` ma identyfikator `id` typu `uuid`. Poza profilem domyślną wartość nadaje `gen_random_uuid()`. Typ `unit_type` obejmuje sztukę (`piece`), kilogram (`kilo`) i litr (`liter`). Ilości składników podaje się w jednostkach surowców, uzysk i wielkość porcji w jednostce dania.

| Tabela | Pola i ograniczenia | Limit wierszy |
|---|---|---:|
| `profiles` | `id` odpowiada `auth.users.id`. Usunięcie konta usuwa profil. Opcjonalne `full_name` do 120 znaków. Wymagany czas utworzenia `created_at` | Jeden profil na konto |
| `categories` | Unikalna nazwa do 80 znaków. Opcjonalny kolor w formacie `#RRGGBB`. Całkowity `sort_order` domyślnie 0. Opcjonalne `default_portion_qty numeric(8,3)` większe od zera | 30 |
| `ingredients` | Unikalna nazwa do 120 znaków, jednostka, nieujemna cena netto za jednostkę `price numeric(10,4)`, `is_active` i `updated_at` | 300 |
| `dishes` | Nazwa do 160 znaków, wymagana kategoria, jednostka i `is_active`. Dodatni uzysk `yield_qty numeric(10,3)` domyślnie 1. Nieujemny koszt całej receptury `food_cost numeric(12,4)` domyślnie 0 | 150 |
| `dish_ingredients` | Wymagane danie i surowiec. Para `dish_id` i `ingredient_id` musi być unikalna. Tabela dopuszcza `quantity numeric(10,4)` od zera, funkcja zapisu wymaga wartości dodatniej | 2 500 łącznie, do 300 składników w zapisie dania |
| `clients` | Nazwa do 200 znaków, `is_active` i `created_at`. Opcjonalny numer identyfikacji podatkowej (NIP) musi być unikalny i mieć 10 cyfr. E-mail do 160 znaków, telefon do 40, adres do 400, notatka do 2 000 | 200 |
| `orders` | Nagłówek zamówienia z unikalnym numerem `order_number`, klientem, terminem i statusem | 500 |
| `order_items` | Każda pozycja wskazuje zamówienie przez `order_id` i danie przez `dish_id` | 5 000 łącznie, do 100 na zamówienie |

Nazwy kategorii, surowca, dania i klienta są wymagane. Wartość domyślna `is_active` to `true`. Usunięcie dania usuwa jego recepturę, a usunięcie zamówienia usuwa pozycje. Baza chroni przed usunięciem kategorię przypisaną do dania, surowiec w recepturze oraz klienta i danie użyte w zamówieniu.

### Nagłówek zamówienia

- `client_id` wskazuje klienta. `client_name` przechowuje nazwę pobraną przy utworzeniu lub ostatnim wywołaniu `update_order`. Zmiana samej kartoteki nie aktualizuje tej nazwy.
- Wymagana data `event_date` mieści się w przedziale od `1000-01-01` do `9998-12-31`. Godzina `event_time` jest opcjonalna. Liczba gości `guest_count` może być pusta w szkicu. Podana wartość musi być dodatnią liczbą całkowitą.
- `target_fc_pct numeric(5,2)` określa docelowy udział kosztu surowców w wartości menu. Zakres wynosi 1-100%, domyślnie 30%. `delivery_price numeric(12,2)` to nieujemna cena dostawy netto, domyślnie 0.
- `status` ma typ `order_status`. Stan początkowy to `draft`. Pola `quoted_at`, `confirmed_at`, `done_at` i `cancelled_at` przechowują czasy zmian statusu.
- `notes` mieści do 2 000 znaków. `created_by` wskazuje profil i przy jego usunięciu przyjmuje `NULL`. `created_at` to czas utworzenia, a `updated_at` pełni też funkcję wersji.

### Pozycja zamówienia

- `dish_name` zachowuje nazwę z chwili dodania. Pozycja nie zawiera osobnej kopii jednostki ani kategorii dania.
- `quantity numeric(10,2)` oznacza dodatnią całkowitą liczbę porcji. `portion_qty numeric(8,3)` oznacza wielkość jednej porcji. Musi być dodatnia. Dla dań na sztuki funkcja dopuszcza wielokrotności 0,5.
- `food_cost_unit numeric(12,4)` i `selling_price_unit numeric(12,2)` przechowują koszt i cenę netto porcji. Tabela dopuszcza zero. Przy budowie pozycji obie kwoty po zaokrągleniu muszą być dodatnie.
- Dodatnie `manual_price_unit numeric(12,2)` oznacza cenę ręczną. `NULL` oznacza tryb automatyczny. Notatka `notes` mieści do 500 znaków.

Ograniczenia tabel odrzucają `NaN` w cenie dostawy i polach liczbowych pozycji. Dolną granicę celu i całkowitą liczbę porcji sprawdza się przy nowych zapisach i aktualizacjach. Oba ograniczenia mają w migracji opcję `NOT VALID`, więc ich dodanie nie wymaga sprawdzenia wcześniejszych wierszy.

## Wyzwalacze

W schemacie aplikacji i na tabeli kont działają 22 wyzwalacze. Tabela opisuje 15 z nich, pozostałe 7 to [filtr wulgaryzmów](#filtr-wulgaryzmów).

| Wyzwalacz | Kiedy działa i co zmienia |
|---|---|
| `on_auth_user_created` | Po utworzeniu konta w `auth.users` zakłada profil. Nazwę pobiera z `full_name` w metadanych lub z adresu e-mail |
| `trg_dish_ingredients_recalc` | Po dodaniu, zmianie lub usunięciu składnika przelicza koszt receptury. Przy przeniesieniu składnika obejmuje oba dania |
| `trg_ingredients_price_recalc` | Po zmianie ceny surowca przelicza każde danie, które go zawiera |
| `trg_ingredients_touch` | Przed aktualizacją surowca ustawia `updated_at` na `now()` |
| `trg_orders_touch` | Przed wstawieniem i aktualizacją zamówienia nadaje wersję przez `private.stamp_order_version()`. Przy aktualizacji czas rośnie co najmniej o mikrosekundę |
| `trg_ingredient_unit` | Blokuje zmianę jednostki surowca użytego w recepturze |
| `trg_dish_unit` | Blokuje zmianę jednostki dania użytego w zamówieniu. Przy dodaniu dania lub zmianie jednostki bądź kategorii sprawdza porcję domyślną. Dla dań na sztuki podana porcja musi być wielokrotnością 0,5 |
| `trg_category_portion` | Przy zmianie domyślnej porcji w kategorii z daniami na sztuki dopuszcza brak wartości lub wielokrotność 0,5 |
| `trg_limit_categories`, `trg_limit_ingredients`, `trg_limit_dishes`, `trg_limit_dish_ingredients`, `trg_limit_clients`, `trg_limit_orders` | Przed dodaniem wiersza `check_demo_row_limit()` blokuje równoległe sprawdzanie limitu tej tabeli. Po osiągnięciu limitu odrzuca kolejny wiersz |
| `trg_limit_order_items` | Przed dodaniem pozycji `check_order_item_limits()` pod wspólną blokadą sprawdza liczbę pozycji zamówienia i całej tabeli |

Funkcja `recalc_dish_food_cost` sumuje iloczyny ilości składnika i jego ceny. Pusta receptura kosztuje 0 zł netto. Zmiana kosztu w kuchni nie nadpisuje pozycji w zamówieniach. Stan receptury wyznacza [`recipeStatus`](../src/lib/calc.ts) w aplikacji.

## Funkcje zapisu

Dziesięć funkcji zapisu kartotek i zamówień znajduje się w schemacie `public`. Każda zwraca `jsonb`. Ich wywołania zawiera [moduł dostępu do danych](../src/lib/api.ts).

### Kartoteki i receptury

| Sygnatura | Działanie |
|---|---|
| `save_client(payload jsonb, p_id uuid)` | Zapisuje dane klienta. Dla podanego NIP-u sprawdza format i sumę kontrolną. Odrzuca ciąg dziesięciu jednakowych cyfr |
| `save_category(payload jsonb, p_id uuid)` | Zapisuje nazwę, kolor, kolejność i domyślną porcję z dokładnością do trzech miejsc po przecinku |
| `save_ingredient(payload jsonb, p_id uuid)` | Zapisuje nazwę, jednostkę, cenę z dokładnością do czterech miejsc i stan aktywności |
| `save_dish(payload jsonb)` | Zapisuje danie i całą recepturę w jednej transakcji. Pole `id` wewnątrz `payload` wskazuje edytowane danie |

W pierwszych trzech funkcjach przekazanie `null` jako `p_id` tworzy rekord. Przy edycji pominięte pola zachowują wartości. Wynikiem jest zapisany wiersz. Błąd przerywa operację wyjątkiem. Funkcja pomocnicza `private.check_demo_input` sprawdza dozwolone pola i typy danych kartotek.

W `save_dish` wymagane są nazwa, kategoria, jednostka, uzysk i tablica `recipe`. Każdy element zawiera `ingredient_id` i dodatnie `quantity`. Uzysk może mieć do trzech miejsc po przecinku, a ilość składnika do czterech. Tablica może być pusta. Zapis zastępuje dotychczasowe składniki. Funkcja zwraca `success` i `dish_id` albo `error` z opcjonalnym `code`.

Zapis receptury, aktualizacja surowca i jawne przeliczenie zamówienia korzystają ze wspólnej blokady transakcyjnej.

Wyszukiwanie po NIP-ie odbywa się w przeglądarce. Funkcja `lookupNip` wysyła numer i datę do wykazu podatników Ministerstwa Finansów. Nie korzysta w tym celu z funkcji Edge.

### Zamówienia

| Sygnatura | Działanie |
|---|---|
| `create_order(payload jsonb)` | Tworzy szkic dla aktywnego klienta z datą i co najmniej jedną pozycją. Zwraca `order_id` i `order_number` |
| `update_order(p_order_id uuid, payload jsonb, p_expected_updated_at timestamptz)` | Zmienia nagłówek i opcjonalnie pozycje w `draft` lub `quoted`. Pobiera nazwę z kartoteki klienta. Zwraca `order_id` |
| `update_order_notes(p_order_id uuid, p_internal_notes text, p_expected_updated_at timestamptz)` | Zmienia samą notatkę wewnętrzną w każdym statusie, także po anulowaniu. Zwraca `order_id` |
| `set_order_status(p_order_id uuid, p_new_status text, p_expected_updated_at timestamptz)` | Sprawdza przejście, zapisuje czas i zwraca nowy `status` |
| `recalc_order_prices(p_order_id uuid, p_expected_updated_at timestamptz)` | W `draft` i `quoted` przelicza koszty oraz ceny automatyczne według aktualnych receptur. Zwraca liczbę zmienionych pozycji `updated_items` |
| `delete_order(p_order_id uuid, p_expected_updated_at timestamptz)` | Usuwa wyłącznie szkic wraz z pozycjami |

Powodzenie oznacza `success: true`. Przy odmowie funkcja zwraca `error`, a przy przechwyconym wyjątku również `code`. Sam status odpowiedzi HTTP nie wystarcza do ustalenia wyniku zapisu.

Pięć operacji na istniejącym zamówieniu wymaga ostatnio odczytanej wartości `orders.updated_at`. Aplikacja przekazuje ją bez utraty mikrosekund. `private.lock_order` najpierw blokuje wiersz przez `FOR UPDATE`, potem porównuje wersje. Brak wiersza lub niezgodność wersji daje kod `CF001`. Trzeba ponownie odczytać zamówienie. Dotyczy to również wiersza odtworzonego po resecie pod tym samym identyfikatorem. Przeliczenie bez zmian nie podnosi wersji. Kartoteki nie mają takiej kontroli.

Przejścia prowadzą kolejno przez `draft`, `quoted`, `confirmed` i `done`. Z `quoted` i `confirmed` można przejść do `cancelled`. Każda zmiana statusu wymaga co najmniej jednej pozycji. Przejście do `quoted`, `confirmed` lub `done` wymaga też liczby gości. Stany `done` i `cancelled` są końcowe.

### Zapis i przeliczenie pozycji

Nagłówek w `payload` zawiera dane zamówienia, a `items` to tablica pozycji. Przy edycji podana tablica zastępuje poprzedni zestaw. `build_order_items` rozpoznaje zapisane pozycje po `id`. Nie pozwala powtórzyć identyfikatora, użyć pozycji innego zamówienia ani podmienić dania w istniejącej pozycji. Pominięcie całej tablicy zachowuje pozycje. Zmiana celu przelicza ceny automatyczne również przy zapisie samego nagłówka.

1. Nowa pozycja wymaga aktywnego dania z dodatnim kosztem i niepustą recepturą. Każdy składnik musi mieć dodatnią ilość i aktywny surowiec. Te same warunki obowiązują przy jawnym przeliczeniu.
2. Przy braku `portion_qty` funkcja wybiera kolejno zapisaną wielkość porcji, domyślną porcję kategorii lub 1. Dla nowej pozycji i jawnego przeliczenia podstawą są koszt receptury i uzysk. Przy zwykłej edycji podstawą są zapisany koszt porcji i jej poprzednia wielkość.
3. `private.portion_price` dzieli koszt przez uzysk lub poprzednią porcję. Zaokrągla iloraz do 16 miejsc, mnoży przez nową wielkość porcji i zaokrągla wynik do czterech miejsc. Cena automatyczna to koszt porcji razy 100 podzielony przez `target_fc_pct`, z zaokrągleniem do groszy.
4. Przy niezmienionym celu i porcji zwykła edycja zachowuje dotychczasową cenę automatyczną. Cena ręczna ma pierwszeństwo. Jawne przeliczenie aktualizuje również koszt pozycji z ceną ręczną, ale zostawia tę cenę.
5. Przy zapisie pozycji aplikacja przekazuje `expected_cost`, `expected_price` i `expected_unit`. Baza sama wylicza kwoty. Rozbieżność z podanymi wartościami daje `CF001` i cofa zapis zamówienia.

## Ochrona wspólnego demo

PostgREST wywołuje `public.check_write_rate_limit()` przed obsługą żądania. Dla metod `POST`, `PUT`, `PATCH` i `DELETE` obowiązuje limit 60 zatwierdzonych transakcji w ruchomym oknie 5 minut na adres IPv4 lub prefiks IPv6 `/64`. Źródłem adresu jest `CF-Connecting-IP`. Tabela `private.write_rate_limits` zawiera identyfikator, adres lub prefiks i czas żądania. [Opis limitu zapisów](security-rate-limit.md) wyjaśnia wyjątki i odpowiedzi serwera.

### Szablon i reset

[Skrypt danych demo](seed-demo.sql) zastępuje szablon w `seed_backup` i wywołuje `public.reset_demo_data()` w tej samej transakcji. Szablon zawiera 8 kategorii, 57 surowców, 30 dań, 209 składników receptur i 25 klientów. Zawiera też 352 zamówienia z 1 890 pozycjami. Liczba zamówień i pozycji widocznych w aplikacji zależy od dnia resetu.

Reset czyści siedem tabel biznesowych w `public` i odtwarza dane z szablonu. Nie zmienia profili, liczników ani samego szablonu. Datę odniesienia wyznacza strefa `Europe/Warsaw`.

- Termin przesuwa się o `364 × (bieżący rok - 2026)` dni. Pełne tygodnie zachowują dzień tygodnia, ale dzień miesiąca może się zmienić.
- Reset wybiera zamówienia z terminem od 1 stycznia poprzedniego roku do 60. dnia po resecie włącznie. Kopiuje wyłącznie pozycje tych zamówień.
- Anulowania z szablonu pozostają w mocy. Pozostałe wcześniejsze terminy otrzymują `done`. Od dziś do 14 dni naprzód włącznie obowiązuje `confirmed`. Dalszy termin otrzymuje `draft`, `quoted` lub `confirmed` zależnie od identyfikatora.
- Funkcja odtwarza daty złożenia i zmian statusu. W każdym roku złożenia numeruje zamówienia według czasu utworzenia i identyfikatora. Kolejna wartość sekwencji `order_number_seq` to liczba zamówień utworzonych w bieżącym roku powiększona o 1.

Dla nowych zamówień `next_order_number()` łączy `CF-`, bieżący rok w Warszawie i numer z sekwencji. Końcówka ma co najmniej trzy cyfry. Nieudana próba zapisu może zużyć numer.

### Konto i zadania cykliczne

`restore_demo_credentials()` działa tylko na istniejącym koncie o adresie `demo@caterfoodex.pl`. Ustawia ponownie hasło demo. Czyści pola `email_change`, `email_change_token_new`, `email_change_token_current`, `phone_change` i znosi blokadę `banned_until`. Nie tworzy konta i nie odnajduje go po zmianie adresu.

Godziny w tabeli dotyczą harmonogramu `pg_cron` w czasie uniwersalnym (UTC).

| Zadanie | Harmonogram | Działanie |
|---|---|---|
| `caterfoodex-demo-reset` | `0 3 * * *` | Codziennie o 03:00 odtwarza dane i wywołuje `restore_demo_credentials()` |
| `caterfoodex-demo-credentials` | `*/10 * * * *` | Co 10 minut przywraca dane logowania |
| `caterfoodex-write-rate-limit-cleanup` | `*/5 * * * *` | Co 5 minut usuwa wpisy o zapisach sprzed co najmniej 5 minut |
| `caterfoodex-assistant-cleanup` | `17 * * * *` | W 17. minucie każdej godziny przenosi użycia starsze niż 168 godzin do liczników sesji i usuwa liczniki sesji nieobecnych w `auth.sessions` |

## Asystent AI

Przeglądarka wysyła do [funkcji Edge `assistant`](../supabase/functions/assistant/handler.ts) bieżące pytanie w polu `question`. Funkcja obsługuje `POST`, `GET` i zapytania wstępne `OPTIONS`. `GET` zwraca liczbę pytań pozostałych w sesji, niczego nie nalicza i nie wywołuje modelu. Jeżeli żądanie zawiera nagłówek `Origin`, jego wartość musi być na liście `origins`.

1. Funkcja sprawdza token użytkownika przez `auth.getUser(token)` i odczytuje `session_id` ze zweryfikowanego tokenu. Pytanie po przycięciu musi mieć 3-300 znaków. Całe ciało żądania może mieć do 8 192 bajtów. Pytanie z wulgaryzmem funkcja odrzuca przed rezerwacją, więc nie zużywa ono limitu.
2. Z nagłówka `CF-Connecting-IP` ustala adres IPv4 lub sieć IPv6 `/64`. Dla licznika pytań oblicza skrót SHA-256 z prywatną solą. Brak poprawnego adresu przerywa obsługę.
3. Przed odczytem danych funkcja rezerwuje pytanie z uprawnieniami `service_role`. Na jedną sesję logowania przypada 5 pytań, na sieć 15 dziennie, a na całe demo domyślnie 250 dziennie. Doba zaczyna się o północy w Warszawie. Limit sesji nie odnawia się o północy.
4. Zamówienia z pozycjami, nazwy klientów oraz dania z kategoriami pobiera z uprawnieniami zalogowanego użytkownika. Porównuje liczbę pobranych zamówień, klientów i dań z liczebnością każdej z tych list w bazie.
5. Po otrzymaniu odpowiedzi zwraca tekst i liczbę pozostałych pytań w sesji. Po błędzie odczytu lub generowania odpowiedzi podejmuje do dwóch prób cofnięcia rezerwacji. Jeśli obie zawiodą, wpis zostaje.

### Liczniki pytań

`private.assistant_usage` przechowuje identyfikator rezerwacji, czas, identyfikatory konta i sesji oraz skrót sieci w postaci 64 znaków szesnastkowych. `private.assistant_session_counts` zawiera tylko `session_id` i liczbę starszych użyć `expired_count` w zakresie 1-5. Dzięki temu usunięcie szczegółów po siedmiu dniach nie odnawia limitu istniejącej sesji. Żadna z tych tabel nie zawiera treści rozmowy.

| Sygnatura | Wynik |
|---|---|
| `assistant_consume(p_user uuid, p_session uuid, p_ip_hash text, p_daily_limit int)` | Pod blokadą sprawdza limit sesji, sieci i całego demo. Zwraca `jsonb` z polami `allowed`, `reason`, `remaining_session` i `usage_id`. Przy odmowie podaje `session`, `ip` lub `global` |
| `assistant_refund(p_usage_id uuid)` | Pod tą samą blokadą usuwa konkretną rezerwację. Zwraca `void` |
| `assistant_remaining(p_session uuid)` | Zwraca liczbę pytań pozostałych w sesji (`int`). Niczego nie zapisuje |

### Dane przekazywane do modelu

[Moduł przygotowania danych](../supabase/functions/assistant/context.ts) korzysta z tych samych obliczeń co [raport](metrics-dashboard.md). [Wywołanie modelu](../supabase/functions/assistant/gemini.ts) zawiera instrukcję, zestawienie danych i bieżące pytanie.

- Wyniki za bieżący i poprzedni rok obejmują 24 miesiące oraz roczne rankingi klientów, dań i kategorii. Do wyniku wchodzą tylko `confirmed` i `done` według terminu. Kwoty w podsumowaniach okresów zaokrągla się do pełnych złotych netto, procenty do jednego miejsca.
- Do modelu trafiają też nazwy klientów, aktywne dania z kategoriami, liczby i wartości szkiców oraz wycen ze wszystkich terminów i do 10 najbliższych zamówień.
- Skrót zamówienia obejmuje numer, termin, nazwę klienta, status, liczbę gości, wartość netto, koszt surowców i ich udział w wartości menu. Lista może zawierać wszystkie statusy, także anulowania.
- Po przekroczeniu progu 60 000 jednostek kodowych UTF-16 funkcja pomija zamówienia sprzed początku tego samego miesiąca w poprzednim roku. Oznacza listy jako niepełne. W razie potrzeby usuwa całe wpisy z wybranych list. Sumy okresów pozostają bez zmian.

Funkcja nie pobiera notatek klientów, zamówień ani pozycji. Do zestawienia nie trafiają kolumny z adresem, NIP-em, telefonem i e-mailem. Pomijane są też identyfikatory konta i sesji oraz adres IP. Filtr zastępuje typowe adresy e-mail i numery telefonów w nazwach i pytaniu. Inne dane wpisane w tych polach mogą pozostać w tekście.

Historia w `sessionStorage` służy do odtworzenia rozmowy w karcie przeglądarki. Liczbę pozostałych pytań okno pobiera z serwera przy każdym otwarciu. Poprzednie pytania i odpowiedzi nie wchodzą do kolejnego żądania. Model nie ma funkcji do zmiany zamówień. Limit odpowiedzi wynosi 2 048 tokenów. Po odpowiedzi serwera z kodem 5xx funkcja ponawia żądanie raz po sekundzie.

## Filtr wulgaryzmów

Funkcja `private.contains_profanity(text)` rozpoznaje wybrane polskie i angielskie wulgaryzmy, także zapisane z cyframi zamiast liter, z separatorami między literami i z powtórzonymi literami. Wyzwalacz `trg_profanity` sprawdza tekst przed zapisem w siedmiu tabelach.

| Tabela | Sprawdzane pola |
|---|---|
| `clients` | `name`, `email`, `phone`, `address`, `notes` |
| `categories`, `ingredients`, `dishes` | `name` |
| `orders`, `order_items` | `notes` |
| `profiles` | `full_name` |

Przy trafieniu baza zwraca błąd `CF002` z komunikatem „Tekst zawiera niedozwolone słowo. Popraw go i zapisz ponownie.”. Przy zmianie wiersza wyzwalacz działa tylko wtedy, gdy zmienia się tekst. Nazwy klienta i dania kopiowane do zamówienia pochodzą z już sprawdzonych tabel.

Ta sama lista i te same reguły są w `src/lib/profanity.ts`, z którego korzystają formularze i funkcja `assistant`. Obie wersje trzeba zmieniać razem. Test `src/lib/profanity.test.ts` porównuje ich wyniki na bazie PostgreSQL uruchamianej w pamięci.

## Instalacja od zera

1. Utworzyć osobny, pusty projekt Supabase z Auth i Data API. Udostępnić schemat `public`. Pozostawić `private` i `seed_backup` poza Data API. Migracje i skrypt demo czyszczą dane aplikacji. Projekt powinien służyć wyłącznie temu demo.
2. Włączyć `pgcrypto` w schemacie `extensions`. Funkcja przywracania hasła używa `extensions.crypt` i `extensions.gen_salt`. Włączyć `pg_cron` i sprawdzić strefę harmonogramu. Migracja ochrony demo zawiera też `create extension if not exists pg_cron`.
3. W edytorze SQL projektu wykonać wszystkie 19 plików z [katalogu migracji](../supabase/migrations), każdy w całości, w kolejności rosnącej według nazwy. Pierwszy to `20260718120000_schema.sql`, ostatni to `20261222160000_assistant_limits_5_15.sql`. Nie wczytywać danych między migracjami. Sprawdzić cztery zadania w `cron.job`.
4. Po utworzeniu wyzwalacza profilu dodać w Supabase Auth potwierdzone konto `demo@caterfoodex.pl` z hasłem `CaterDemo2026`. Sprawdzić, czy w `public.profiles` powstał wiersz z identyfikatorem tego konta. Wyłączyć publiczną rejestrację. Pozostawić logowanie adresem e-mail i hasłem.
5. Wykonać cały [`seed-demo.sql`](seed-demo.sql). Skrypt sam uruchamia reset. Po wykonaniu sprawdzić liczby klientów i dań w `public` oraz liczby zamówień i pozycji w `seed_backup`.
6. Przygotować Node.js z linii 22 w wersji co najmniej 22.12.0. W katalogu projektu wykonać `npm ci`. Na podstawie [`.env.example`](../.env.example) utworzyć `.env.local`. Wpisać adres własnego projektu jako `VITE_SUPABASE_URL` i publiczny klucz `anon` jako `VITE_SUPABASE_ANON_KEY`. Te same dwie wartości są potrzebne przy budowie aplikacji na Netlify.
7. Uruchomić `npm run dev`. Po zalogowaniu otworzyć Pulpit i zapisać próbny szkic. Zapisy wymagają bramki przekazującej `CF-Connecting-IP` do Data API. Tego nagłówka wymaga też funkcja asystenta.
8. W [`handler.ts`](../supabase/functions/assistant/handler.ts) dostosować zbiór `origins` do własnego adresu strony. W repozytorium są `https://caterfoodex.netlify.app` oraz adresy HTTP dla `localhost` i `127.0.0.1` na portach `5173` i `5220`. Liczą się protokół, host i port. Po zmianie listy trzeba ponownie opublikować funkcję.
9. W środowisku funkcji Edge sprawdzić zmienne Supabase i ustawić sekrety z tabeli poniżej. Sekrety serwera nie mogą trafić do zmiennych `VITE_*`.
10. W narzędziu wiersza poleceń Supabase zalogować się przez `supabase login`. W katalogu głównym repozytorium uruchomić `supabase functions deploy assistant --project-ref <identyfikator-projektu>` z identyfikatorem własnego projektu. Funkcja korzysta z [`deno.json`](../supabase/functions/assistant/deno.json) i importów z [`src/lib`](../src/lib). Sam serwer Vite jej nie uruchamia. Sprawdzić odpowiedź i licznik pozostałych pytań w oknie asystenta.
11. Dla [zadania GitHub Actions](../.github/workflows/keep-alive.yml) włączyć wykonywanie przepływów w repozytorium. Dodać sekrety `VITE_SUPABASE_URL` i `VITE_SUPABASE_ANON_KEY`. Zadanie sprawdza `/auth/v1/health` o 08:00 UTC w nieparzyste dni miesiąca. Można je też uruchomić ręcznie. Ponowne włączenie harmonogramu korzysta z wbudowanego `github.token` z uprawnieniem `actions: write`.

### Zmienne funkcji Edge

| Nazwa | Wartość lub zastosowanie |
|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Wymagane do weryfikacji konta i odczytu danych w sesji użytkownika |
| `SUPABASE_SERVICE_ROLE_KEY` | Wymagany klucz serwisowy do rezerwacji i zwrotu pytań |
| `GEMINI_API_KEY` | Wymagany sekret do wywołania modelu |
| `ASSISTANT_IP_SALT` | Wymagana, niepusta, prywatna sól do obliczenia skrótu sieci. Dla własnego projektu wygenerować losową wartość |
| `GEMINI_MODEL` | Opcjonalna nazwa modelu. Domyślnie `gemini-3.5-flash-lite` |
| `ASSISTANT_DAILY_LIMIT` | Opcjonalny limit dzienny całego demo. Liczba całkowita od 1 do 2 147 483 647, domyślnie 250 |

Brak wymaganej konfiguracji w działającej funkcji daje `NOT_CONFIGURED` (HTTP 503). Brak funkcji lub błąd bramki może dać inny komunikat. Pozostałe ekrany nie wymagają połączenia z modelem.
