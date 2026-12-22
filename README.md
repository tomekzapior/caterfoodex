# CaterFoodex

Panel managera małej firmy cateringowej: surowce z cenami, receptury,
wyceny zamówień, raport i asystent AI, który odpowiada na pytania o dane
firmy. Publiczne demo do portfolio, klienci i zamówienia są wymyśleni.

**Demo online: [caterfoodex.netlify.app](https://caterfoodex.netlify.app)**

Autor: Tomasz Zapiór, [LinkedIn](https://www.linkedin.com/in/tomasz-zapi%C3%B3r)

[![CI](https://github.com/tomekzapior/caterfoodex/actions/workflows/ci.yml/badge.svg)](https://github.com/tomekzapior/caterfoodex/actions/workflows/ci.yml)

[English version](README.en.md)

![Pulpit: wynik miesiąca, zamówienia według statusu i najbliższe terminy](docs/screens/dashboard.jpg)

## Jak to obejrzeć

Wystarczy pięć minut.

1. Otwórz [demo](https://caterfoodex.netlify.app), kliknij „Wpisz dane
   demo” i „Zaloguj”. Przy pierwszym wejściu otworzy się krótka instrukcja,
   potem jest w pasku bocznym, a na telefonie w menu.
2. W „Kuchni” otwórz dowolny surowiec i zmień jego cenę. Koszt dań z tym
   surowcem przeliczy się sam.
3. W „Zamówieniach” kliknij „Nowe zamówienie”, wybierz klienta i dodaj
   dania z karty dań. Zmień docelowy food cost i zobacz, jak zmienia się
   cena porcji i marża. W zapisanym zamówieniu „Podgląd oferty” otwiera
   dokument do druku z kwotami netto albo brutto.
4. „Raport” pokazuje cały rok w liczbach i sezonowość sprzedaży w
   kolejnych miesiącach.
5. Otwórz „Asystenta AI” i zapytaj na przykład: „Kto był największym
   klientem w tym roku?”.

Demo jest wspólne. Wpisane dane widzą inni odwiedzający do nocnego resetu,
więc nie wpisuj prawdziwych.

## Asystent AI

Manager pyta zwykłym zdaniem i dostaje odpowiedź policzoną z danych firmy:
który miesiąc był najlepszy, ile zamówień czeka na potwierdzenie, jaki był
food cost w maju.

![Asystent AI: pytanie o największego klienta i odpowiedź z kwotą](docs/screens/assistant.jpg)

Jak to działa:

- Pytanie trafia do funkcji Edge w Supabase
  ([`supabase/functions/assistant`](supabase/functions/assistant)). Klucz
  do modelu Gemini leży tylko tam, przeglądarka nigdy go nie dostaje.
- Funkcja czyta dane z uprawnieniami zalogowanego użytkownika, więc
  obowiązują ją te same reguły dostępu co aplikację.
- Model nie liczy raportów sam. Dostaje gotowe sumy z modułu, z którego
  korzysta ekran „Raport” ([`src/lib/analytics.ts`](src/lib/analytics.ts)),
  więc kwoty w odpowiedziach pochodzą z tych samych wyliczeń co raport.
- Notatki zamówień i klientów w ogóle nie trafiają do modelu. Z nazw
  wpisanych przez użytkowników usuwane są adresy e-mail i numery telefonów,
  a model traktuje je wyłącznie jako dane.

Jak chroniony jest darmowy limit modelu:

- Limity pilnuje baza, w jednej transakcji z blokadą: 5 pytań na sesję,
  15 dziennie z jednej sieci i domyślnie 250 dziennie łącznie
  ([migracja](supabase/migrations/20261221130000_assistant_limits.sql)
  i [obecne progi](supabase/migrations/20261222160000_assistant_limits_5_15.sql)).
  Łączny limit to połowa dziennego limitu darmowego modelu.
- Gdy model zwróci błąd, pytanie wraca do puli.
- Licznik w oknie pochodzi z serwera, więc odświeżenie strony ani nowa
  karta go nie zerują.
- Adres sieci jest zapisywany jako skrót z solą, a szczegóły użycia znikają
  po 7 dniach.
- Pytanie ma najwyżej 300 znaków, a na tematy spoza firmy asystent
  odmawia jednym zdaniem.

Funkcję sprawdza 30 testów: limity, zwrot pytania po błędzie, odpowiedzi
modelu i budowa danych dla modelu.

## Co pokazuje ten projekt

- Znajomość cateringu od środka. Cena porcji wynika z kosztu receptury i
  docelowego food cost (koszt surowców jako procent ceny, zwykle 25-35%).
  Zmiana ceny surowca przelicza koszt dań w bazie, a pozycję można
  nadpisać ceną ręczną. Przeglądarka i baza liczą tą samą arytmetyką, więc
  kwota przed zapisem i po zapisie zgadza się co do grosza.
- Ceny z dnia wyceny. Wysłana oferta trzyma swoje ceny, nowe ceny surowców
  wchodzą tylko po kliknięciu „Przelicz według aktualnych cen”, a po
  potwierdzeniu pozycje i ceny zamówienia już się nie zmieniają. Raport
  liczy się z cen zapisanych w zamówieniach.
- Reguł pilnuje baza, interfejs je tylko powtarza. Tabele aplikacji mają
  RLS, niezalogowany nie widzi nic, a każdy zapis przechodzi przez funkcję
  z walidacją
  ([`supabase/migrations`](supabase/migrations)). Status zamówienia idzie
  tylko do przodu: szkic, wycenione, potwierdzone, zrealizowane. Wycenione
  i potwierdzone można jeszcze anulować.
- Publiczne demo, które trudno zepsuć. Dane wracają do stanu początkowego
  co noc, tabele mają limity wierszy, zapisy z jednego adresu limit 60 na
  5 minut, a hasło konta demo jest przywracane co 10 minut. Netlify
  odcina adres, który wysyła ponad 60 żądań na minutę.
- Filtr wulgaryzmów w bazie i w formularzach. Wyzwalacze w bazie
  odrzucają przekleństwa w każdym polu tekstowym, także wpisane z
  pominięciem aplikacji i zamaskowane cyframi, kropkami albo powtórzonymi
  literami. Ta sama reguła działa w formularzach i w pytaniu do asystenta
  ([`src/lib/profanity.ts`](src/lib/profanity.ts),
  [migracja](supabase/migrations/20261222140000_profanity_guard.sql)).
  Testy sprawdzają, że wersja w bazie i w przeglądarce dają ten sam wynik
  i że filtr przepuszcza słowa kuchenne, np. „shiitake” i „kurki”.
- Dane, które zawsze wyglądają na bieżące. Reset przesuwa daty zamówień
  razem z kalendarzem i zachowuje dni tygodnia, więc pulpit ma najbliższe
  terminy, a raport pełny rok z sezonowością.
- Własny wygląd bez gotowego szablonu. Ciemnozielony pasek boczny, jasne
  chłodne tło, zieleń dla akcji, miedź w logo i w dokumencie oferty.
  Kwoty w tabelach stoją równo dzięki własnym cyfrom o stałej szerokości
  ([`src/fonts`](src/fonts)).
- Dwa układy. Na komputerze pasek boczny, który można zwinąć, i ekrany na
  całą szerokość okna, od laptopa po monitor 2560 px. Poniżej 1024 px
  dolna nawigacja, listy jako karty i jeden wiersz z ikonami akcji u góry.
- Logika pod testami: 337 testów w ośmiu plikach, uruchamianych w CI.
  Część z nich stawia w pamięci prawdziwą bazę PostgreSQL z migracji.

## Ograniczenia demo

- Konto jest jedno i wspólne. Każdy widzi zmiany innych, dopóki nocny
  reset ich nie cofnie.
- Asystent ma limit pytań i może się pomylić, dlatego okno przypomina, żeby
  ważne liczby sprawdzić w raporcie. Gotowe sumy dostaje za bieżący i
  poprzedni rok.
- Zamówienie ma kontrolę wersji: zapis ze starej karty jest odrzucany.
  Klienci i kuchnia jej nie mają, tam wygrywa późniejszy zapis.
- Dawna oferta pokazuje nazwę klienta zapisaną w zamówieniu, ale jego
  bieżący adres, NIP i kontakt. Raport dzieli dawną sprzedaż według
  obecnych kategorii dań.
- Kwota brutto w ofercie jest sumą zaokrąglonych cen porcji z VAT, więc
  może różnić się od podatku policzonego od sumy.
- Filtr wulgaryzmów zna wybrane polskie i angielskie słowa oraz ich prostą
  maskowaną pisownię. Nie ocenia kontekstu, więc nie rozpozna obrazy
  napisanej zwykłymi słowami.
- Wersja dla prawdziwej firmy wymagałaby osobnych kont z rolami, historii
  zmian i kopii zapasowych.

## Ekrany

| | |
|---|---|
| ![Zamówienie](docs/screens/order-pricing.jpg) Zamówienie: pozycje, karta dań i podsumowanie wyceny | ![Kuchnia](docs/screens/kitchen.jpg) Kuchnia: dania z kosztem porcji i stanem receptury |
| ![Raport](docs/screens/report.jpg) Raport roczny: przychód, food cost i zestawienie miesięcy | ![Oferta](docs/screens/offer.jpg) Oferta do druku z kwotami netto albo brutto |

## Technologie

React 19, TypeScript w trybie strict, Vite, Tailwind CSS 4, React Router,
Supabase (PostgreSQL, Auth, RLS, funkcje RPC, pg_cron, Edge Functions),
Gemini API, Recharts, Vitest, PGlite w testach, ikony lucide-react, kroje
pisma z Fontsource.

## Uruchomienie

Potrzebny jest Node.js 22.12 lub nowszy i własny projekt Supabase.

```bash
npm ci
cp .env.example .env.local   # wpisz adres projektu i klucz anon
npm run dev                  # http://127.0.0.1:5173
```

Baza: uruchom po kolei pliki z [`supabase/migrations`](supabase/migrations),
załóż konto demo, wyłącz rejestrację i wczytaj
[`docs/seed-demo.sql`](docs/seed-demo.sql). Klucz `anon` jest jawny z
założenia, dostępu pilnuje RLS.

Asystent: opublikuj funkcję `assistant` i ustaw jej sekrety
`GEMINI_API_KEY` oraz `ASSISTANT_IP_SALT`. Bez tego reszta aplikacji
działa, a asystent nie odpowiada.

Pełna instrukcja instalacji od zera, krok po kroku, jest w
[opisie warstwy danych](docs/supabase-guide.md).

Pozostałe polecenia:

```bash
npm run typecheck   # kontrola typów
npm test            # testy
npm run build       # wersja produkcyjna
```

## Testy

- `src/lib/calc.test.ts`: koszt porcji z uzysku receptury, cena z
  docelowego food cost, zaokrąglenia zgodne z bazą, sumy zamówienia, VAT
  w ofercie, suma kontrolna NIP.
- `src/lib/api.test.ts`: wpisywanie liczb z przecinkiem i kropką,
  komunikaty błędów zapisu, wersja zamówienia przy zapisie.
- `src/lib/analytics.test.ts`: granice okresów, wyniki tylko z zamówień
  potwierdzonych i zrealizowanych, ranking klientów, zmiana miesiąc do
  miesiąca.
- `src/lib/profanity.test.ts`: wulgaryzmy i ich maskowanie, słowa kuchenne,
  wszystkie teksty z danych demo, zgodność z filtrem w bazie.
- `supabase/functions/assistant/handler.test.ts`: logowanie, limity, zwrot
  pytania po błędzie modelu, ponowienie po chwilowym błędzie.
- `supabase/functions/assistant/context.test.ts`: sumy zgodne z raportem,
  brak notatek w danych dla modelu, usuwanie danych kontaktowych.
- `src/lib/assistant.test.ts`: obsługa odpowiedzi i błędów po stronie
  przeglądarki.
- `src/lib/search.test.ts`: wyszukiwanie dań po nazwie albo po całej
  kategorii, odmiana nazw kategorii, pisownia bez polskich znaków.

## Więcej

- [Wymagania produktu](docs/prd.md)
- [Warstwa danych i bezpieczeństwo](docs/supabase-guide.md)
- [Limit zapisów](docs/security-rate-limit.md)
- [Wskaźniki pulpitu i raportu](docs/metrics-dashboard.md)
- [Zasady wyglądu](docs/design-guide.md)
