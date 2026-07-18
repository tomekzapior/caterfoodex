# CaterFoodex

Publiczne demo portfolio: panel managera małej firmy cateringowej. Surowce
z cenami, receptury, dania, wyceny ofert i raport finansowy w jednym
narzędziu. Cena każdej porcji liczy się z kosztu receptury i docelowego
food cost, a raporty powstają ze snapshotów cen zapisanych w ofertach.

Projekt napisany od zera, z pełnym backendem Supabase (PostgreSQL, RLS,
RPC, triggery, pg_cron). Bez firmowego kodu, bez produkcyjnych danych:
firmy, dania i ceny w demo są fikcyjne.

**Żywe demo: [caterfoodex.netlify.app](https://caterfoodex.netlify.app)**
· konto demo widoczne na ekranie logowania

Autor: **Tomasz Zapiór** ·
[LinkedIn](https://www.linkedin.com/in/tomasz-zapi%C3%B3r)

[![CI](https://github.com/tomekzapior/caterfoodex/actions/workflows/ci.yml/badge.svg)](https://github.com/tomekzapior/caterfoodex/actions/workflows/ci.yml)

[English version](README.en.md)

![Dashboard: wynik miesiąca, pipeline i najbliższe eventy](docs/screens/dashboard.jpg)

## Sedno pomysłu: od ceny marchewki do marży na evencie

Manager cateringu wycenia oferty w Excelu: przepisuje składniki, szuka cen,
pilnuje marży ręcznie. To demo pokazuje ten proces jako jeden łańcuch danych:

- **Surowiec** ma cenę netto za jednostkę (szt / kg / l).
- **Receptura** to składniki z gramaturami; koszt dania przelicza trigger
  w bazie przy każdej zmianie ceny surowca lub receptury.
- **Oferta** wycenia porcje przez **docelowy food cost %** (standard
  branżowy 25-35%): cena = koszt porcji / FC%. Pozycje można nadpisać
  ceną ręczną.
- **Snapshoty**: wysłana oferta trzyma ceny z dnia wyceny. Nowe ceny
  surowców wchodzą tylko przez jawne przeliczenie, a po potwierdzeniu
  zamówienie jest zamrożone. Raport liczy się wyłącznie ze snapshotów.
- **Statusy tylko do przodu** (szkic - wycenione - potwierdzone -
  zrealizowane), wymuszone w funkcji RPC, nie w interfejsie.

## Co pokazuje ten projekt

- Znajomość domeny: catering B2B od środka (food cost, uzysk receptury,
  wycena ofert, pipeline eventów), zamodelowany tak, jak działa naprawdę.
- Backend z zębami: RLS na każdej tabeli (anon nie widzi nic), zapis
  zamówień wyłącznie przez transakcyjne RPC z walidacją przejść statusów,
  granty kolumnowe (nikt nie nadpisze `food_cost` ani statusu z API),
  `SECURITY DEFINER` z przypiętym `search_path`.
- Utrzymanie publicznego demo: nocny reset danych (pg_cron), limity
  wierszy w triggerach, cykliczne przywracanie hasła konta demo, ping
  keep-alive z GitHub Actions.
- Zaprojektowany system, nie szablon: paleta papier/atrament/miedź w
  OKLCH, dwa głosy typograficzne, autorski sygnet, spójne stany, puste
  ekrany, które uczą przepływu.
- Testowalna logika: kalkulacje wyceny i agregacje raportów jako czyste
  funkcje, 20 testów Vitest w CI.

## Ekrany

| | |
|---|---|
| ![Kuchnia](docs/screens/kitchen.jpg) Kuchnia: dania, koszty receptur, statusy | ![Wycena](docs/screens/order-pricing.jpg) Wycena: tabela pozycji, FC per pozycja, cena ręczna |
| ![Raport](docs/screens/report.jpg) Raport roczny: przychód i rozkład po kategoriach | ![Oferta](docs/screens/offer.jpg) Oferta do druku z przełącznikiem netto / brutto |

## Jak zwiedzać demo

Zaloguj się kontem demo z ekranu logowania. Sensowna trasa: **Kuchnia**
(zmień cenę surowca i zobacz, jak przeliczają się dania), potem
**Zamówienia** - nowa oferta: dodaj pozycje z grup menu, zmień docelowy
food cost i obserwuj rachunek wyceny, na końcu **Podgląd oferty** z
przełącznikiem netto / brutto i drukiem. **Raport** pokazuje rok pełen
fikcyjnej historii.

Demo jest wspólne i publiczne: wpisy widzą inni odwiedzający aż do
nocnego resetu, więc bez prawdziwych danych.

## Kierunek designu: papier, atrament, miedź

Karta dań dobrej restauracji spotyka dziennik pokładowy firmy. Ciepły
papier ivory zamiast bieli, ciemny brązowy atrament zamiast czerni,
miedź zarezerwowana dla akcji, niebieski stempel dla potwierdzeń.

- Nagłówki: **Young Serif**; interfejs i liczby: **Schibsted Grotesk**
  z `tabular-nums` (kwoty zawsze ze spacją tysięcy).
- Tokeny jako Tailwind v4 `@theme` w [`src/index.css`](src/index.css);
  breakpointy z progiem dużego ekranu na **1920 px** (laptopy zostają na
  kompaktowej skali).
- Karty KPI bez groszy i miejsc po przecinku; grosze tylko tam, gdzie
  liczba jest dokumentem (oferta, rachunek wyceny).
- Ruch tylko transform/opacity, wyłączany przez `prefers-reduced-motion`.

## Architektura

SPA (React + Vite) rozmawia z Supabase wyłącznie przez klucz `anon` i
sesję użytkownika. Odczyty idą prosto z PostgREST, każdy zapis zamówień
przez funkcje RPC w [`supabase/migrations`](supabase/migrations):
`create_order`, `update_order`, `set_order_status`, `delete_order`,
`recalc_order_prices`, `save_dish`. `dishes.food_cost` utrzymują triggery.
Model danych i decyzje bezpieczeństwa: [`docs/supabase-guide.md`](docs/supabase-guide.md).

## Stack

Vite · React 19 · TypeScript (strict) · Tailwind CSS v4 · Supabase
(PostgreSQL, Auth, RLS, RPC, pg_cron) · Recharts · Vitest · lucide-react ·
fonty z @fontsource.

## Uruchomienie lokalne

```bash
npm install
cp .env.example .env.local   # uzupełnij URL i anon key własnego projektu Supabase
npm run dev                  # http://127.0.0.1:5173
```

Schemat bazy stawiasz migracjami z [`supabase/migrations`](supabase/migrations)
(kolejno, po timestampach), dane demo wgrywa [`docs/seed-demo.sql`](docs/seed-demo.sql).
Klucz `anon` jest z założenia publiczny; bezpieczeństwo stoi na RLS.
Nigdy nie commituj `.env` ani `.env.local`.

## Komendy

```bash
npm run dev         # serwer deweloperski
npm run typecheck   # tsc, tryb strict
npm test            # vitest (kalkulacje wyceny + agregacje raportów)
npm run build       # typecheck + build produkcyjny
```

## Testy

- [`src/lib/calc.test.ts`](src/lib/calc.test.ts): koszt porcji z uzysku,
  cena z docelowego food cost, sumy zamówienia z przykładu w PRD, progi
  FC, VAT oferty brutto, suma kontrolna NIP, status receptury,
  formatowanie kwot.
- [`src/lib/analytics.test.ts`](src/lib/analytics.test.ts): granice
  okresów, wskaźniki tylko z potwierdzonych i zrealizowanych, rozbicie
  przychodu na statusy per miesiąc, ranking klientów, pipeline, zmiana
  procentowa miesiąc do miesiąca.

## Dokumentacja projektu

- [PRD](docs/prd.md)
- [Warstwa danych i bezpieczeństwo](docs/supabase-guide.md)
- [System wizualny](docs/design-guide.md)

## Nota

To nie jest kopia żadnego projektu firmowego. To publiczne demo napisane
od zera, inspirowane ogólną klasą problemów gastronomii B2B: recepturami,
food cost, wycenami i pipeline zamówień. Firmy, dania, ceny i NIP-y w
danych demo są fikcyjne.
