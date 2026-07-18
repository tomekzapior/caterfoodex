# Supabase guide - CaterFoodex

Warstwa danych po audycie adversarialnym (Codex, 2026-07-18). Wzory kalkulacji i reguły biznesowe: docs/prd.md sekcja 7.2 (tu tylko ich fizyczne umocowanie).

## Stan wdrożenia (2026-07-18)

Projekt Supabase: CaterFoodex, region eu-north-1. Wykonane i przetestowane:
- migracje `supabase/migrations/20260718120000-120400` (schemat, triggery, RLS + granty, RPC, ochrona demo) wdrożone przez Management API
- seed `docs/seed-demo.sql` załadowany (8 kategorii, 50 surowców, 24 dania, 161 pozycji receptur, 10 klientów, 36 zamówień, 182 pozycje; FC zamówień 28-33,8%); jego ostatni krok odświeża `seed_backup`
- nocny reset `reset_demo_data()` kopiuje zamrożony `seed_backup` przez pg_cron o 03:00 UTC
- signup wyłączony; konto demo: demo@caterfoodex.pl / CaterDemo2026 (jawne z założenia, do umieszczenia na ekranie logowania)
- testy: anon 401 na tabelach i RPC; demo widzi dane; update `dishes.food_cost` i bezpośredni zapis `orders` odrzucane (403); cykl RPC create -> quoted -> (cofnięcie i delete odbite) -> cancelled działa, numeracja CF-2026-NNN kontynuuje po seedzie
- keep-alive: `.github/workflows/keep-alive.yml` pinguje REST root i auth health co 2 dni (wzorzec z fi-catering), żeby darmowy projekt się nie pauzował; po utworzeniu repo GitHub ustawić sekrety `VITE_SUPABASE_URL` i `VITE_SUPABASE_ANON_KEY`
- po audycie przedpublikacyjnym (2026-07-18): migracja `20260718120800` dodaje `restore_demo_credentials()` (cron co 10 min przywraca hasło konta demo - updateUser pozwalał przejąć wspólne konto; wpięte też w nocny reset) oraz transakcyjne `save_dish(payload)` (danie + receptura w jednej transakcji; front używa wyłącznie tego RPC). signOut w aplikacji ze scope local (globalny wylogowywał wszystkich z demo). Testy: save_dish zapis + rollback przy błędzie, login po restore haseł - przeszły na żywym API

## Schema

Enumy (natywne PG):
- `order_status`: `draft`, `quoted`, `confirmed`, `done`, `cancelled`
- `unit_type`: `piece`, `kilo`, `liter` (świadome ograniczenie MVP: receptury w jednostkach bazowych, bez przeliczników; rozszerzenie enuma = migracja, akceptujemy)

Tabele (wszystkie id uuid PK default gen_random_uuid(), chyba że napisano inaczej):

`profiles`
- `id` uuid PK = auth.users.id, `full_name` text, `created_at` timestamptz default now()
- wiersz tworzy trigger po insert na auth.users

`categories`
- `name` text not null unique, `color` text, `sort_order` int not null default 0
- `default_portion_qty` numeric(8,3) null check (> 0): domyślna wielkość porcji w jednostce dania

`ingredients`
- `name` text not null unique check (length <= 120), `unit` unit_type not null
- `price` numeric(10,4) not null check (>= 0): cena netto za jednostkę bazową
- `is_active` bool not null default true, `updated_at` timestamptz

`dishes`
- `name` text not null check (length <= 160), `category_id` uuid FK categories on delete restrict
- `unit` unit_type not null, `yield_qty` numeric(10,3) not null default 1 check (> 0): uzysk receptury
- `food_cost` numeric(12,4) not null default 0: koszt surowców całej receptury, utrzymywany WYŁĄCZNIE triggerem (bez grantu update na tę kolumnę)
- `is_active` bool not null default true

`dish_ingredients`
- `dish_id` uuid FK dishes on delete cascade, `ingredient_id` uuid FK ingredients on delete restrict
- `quantity` numeric(10,4) not null check (>= 0), unique (dish_id, ingredient_id)

`clients`
- `name` text not null check (length <= 200), `nip` text null unique check (nip ~ '^[0-9]{10}$'): znormalizowany do 10 cyfr
- `email`, `phone`, `address`, `notes` (check length <= 2000), `is_active` bool default true, `created_at`
- klientów się nie kasuje: brak grantu delete, FK w orders jako restrict, dezaktywacja przez is_active

`orders`
- `order_number` text not null unique: format CF-RRRR-NNN, nadawany w RPC z sekwencji
- `client_id` uuid not null FK clients on delete restrict, `client_name` text not null (snapshot)
- `event_date` date not null, `event_time` time null, `guest_count` int null check (> 0)
- `target_fc_pct` numeric(5,2) not null default 30 check (> 0 and <= 100)
- `delivery_price` numeric(12,2) not null default 0 check (>= 0): kwota doliczana klientowi, nie koszt wewnętrzny
- `status` order_status not null default 'draft'
- `notes` text check (length <= 2000), `created_by` uuid null FK profiles
- `created_at`, `updated_at`, `quoted_at`, `confirmed_at`, `done_at`, `cancelled_at` timestamptz (stemple ustawia RPC)

`order_items`
- `order_id` uuid not null FK orders on delete cascade, `dish_id` uuid not null FK dishes on delete restrict
- `dish_name` text not null (snapshot), `quantity` numeric(10,2) not null check (> 0): liczba porcji
- `portion_qty` numeric(8,3) not null check (> 0): wielkość porcji w jednostce dania
- `food_cost_unit` numeric(12,4) not null, `selling_price_unit` numeric(12,2) not null (snapshoty z zapisu)
- `manual_price_unit` numeric(12,2) null: null = cena automatyczna, wartość = override ręczny
- `notes` text check (length <= 500)
- trigger ochronny ogranicza tabelę do 100 pozycji na zamówienie i 5000 pozycji łącznie

## Triggery i funkcje wewnętrzne

- `recalc_dish_food_cost(dish_id)`: food_cost = suma quantity x price po dish_ingredients; wywoływana triggerami po insert/update/delete na dish_ingredients oraz po update ingredients.price (przelicza wszystkie dania ze zmienionym surowcem). Trigger, nie RPC: nie da się go ominąć bezpośrednim zapisem przez API.
- `check_order_item_limits()`: `BEFORE INSERT` serializuje kontrolę limitu i odrzuca 101. pozycję zamówienia albo 5001. pozycję globalnie; błąd w RPC cofa cały payload.
- Statusy receptur (kompletna / niekompletna / brak) liczone w zapytaniu (widok lub select z agregacją), nie przechowywane.

## RPC

Standard bezpieczeństwa każdej funkcji: SECURITY DEFINER + `set search_path = public, pg_temp`, nazwy w pełni kwalifikowane, na wejściu walidacja `auth.uid() is not null`, `revoke execute from public, anon`, `grant execute to authenticated`. Walidacja typów, statusów i wartości dodatnich po stronie SQL, nie tylko w UI. Zwrot `{success: true, ...}` albo `{error: '...'}`.

- `create_order(payload jsonb)`: walidacja pozycji (danie aktywne, kompletna receptura, koszt > 0), snapshoty wg wzorów z PRD 7.2, numer z sekwencji, insert order + items atomowo. Limit ochronny demo: odmowa, gdy zamówień > 500 (analogiczne capy w insertach klientów/dań/surowców).
- `update_order(p_order_id, payload)`: dozwolone tylko w draft/quoted; synchronizuje pozycje po `id`. Istniejące pozycje zachowują historyczną bazę food cost (zmiana porcji skaluje stary koszt), a zmiana target FC przelicza cenę auto z tego snapshotu. Bieżące ceny dotyczą wyłącznie nowych pozycji i jawnego przeliczenia.
- `update_order_notes(p_order_id, p_internal_notes)`: wąska edycja samych notatek wewnętrznych, dostępna również po zamrożeniu finansów w confirmed/done.
- `set_order_status(p_order_id, p_new_status)`: jedyna droga zmiany statusu. Przejścia: draft->quoted->confirmed->done, cancel z quoted/confirmed; nic wstecz, cancelled i done terminalne. Status powyżej draft wymaga guest_count. Ustawia stemple czasowe.
- `delete_order(p_order_id)`: fizyczne usunięcie wyłącznie draft.
- `recalc_order_prices(p_order_id)`: jawne przeliczenie snapshotów z aktualnych cen, tylko draft/quoted; przed zapisem waliduje aktywność dania i kompletność receptury, a ceny ręczne pozostawia bez zmian.

## RLS i granty

Model: świadomie jeden współdzielony tenant demo, jedno konto (signup wyłączony). Izolacji między użytkownikami nie ma, bo nie ma drugiego użytkownika. Test negatywny = anon (bez sesji) dostaje zero wierszy i zero wykonywalnych RPC, sprawdzane bezpośrednimi żądaniami REST/RPC, nie przez UI.

- Każda tabela: RLS włączone, żadnych policies dla anon, `revoke all from anon`.
- `categories`, `ingredients`, `dishes`, `clients`: select/insert/update dla authenticated przez policies; granty kolumnowe: na `dishes` update tylko (name, category_id, unit, yield_qty, is_active), `food_cost` poza grantem (tylko trigger); delete wyłącznie na `dish_ingredients` (edycja receptury); na `clients` i `categories` bez delete (FK restrict i tak chroni).
- `orders`, `order_items`: authenticated ma TYLKO select; insert/update/delete odwołane w całości, każdy zapis przez RPC (wymusza walidację przejść i snapshotów; klient API nie może np. cofnąć statusu ani podmienić food_cost_unit).
- `profiles`: select dla authenticated, update kolumnowo tylko (full_name), bez insert/delete (trigger).

## Auth

Jedna rola (manager). Logowanie mail + hasło przez Supabase Auth, signup wyłączony w ustawieniach projektu, konto demo zakładane ręcznie. Rate limiting Supabase na logowaniu. Trigger na auth.users tworzy wiersz w profiles.

Ochrona publicznego demo (konto z prawem zapisu): nocny reset kopiuje zamrożony `seed_backup`, limity długości pól są w CHECK, a limity wierszy w RPC i triggerach `BEFORE INSERT`. Frontend renderuje wyłącznie tekst (bez dangerouslySetInnerHTML), więc wstrzyknięty HTML nie wykona się.

## Storage

Nieużywany w MVP (brak uploadów).

## Edge Functions

Nieużywane w MVP. Lookup NIP (Biała Lista MF, wl-api.mf.gov.pl) idzie bezpośrednio z frontu: CORS zweryfikowany 2026-07-18 (API odbija Origin w Access-Control-Allow-Origin, metody GET/OPTIONS), proxy zbędne. Edge Function jako plan B, gdyby polityka API się zmieniła.

## Migracje i seed

Konwencja nazw: `YYYYMMDDHHMMSS_opis.sql`. Jedna zmiana na migrację. SQL po angielsku. Kolejność: enumy i tabele, triggery, RLS + granty, RPC, hardening demo.

Procedura wdrożenia: najpierw wszystkie migracje, potem jednorazowo `docs/seed-demo.sql`. Końcówka seedu odświeża wszystkie tabele `seed_backup` i ustawia `order_number_seq` na 36. Nocny `reset_demo_data()` nie uruchamia pliku seedującego; odtwarza publiczne tabele z tej zamrożonej kopii i ponownie ustawia sekwencję. Seed zawiera 6-8 kategorii, 40-60 surowców, 20-30 dań z kompletnymi recepturami, 8-12 fikcyjnych klientów i 30+ zamówień z ostatnich 4-6 miesięcy ze snapshotami policzonymi według PRD.
