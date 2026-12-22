# Zasady wyglądu - CaterFoodex

Opis wyglądu aplikacji w stanie z grudnia 2026. Wartości kolorów i rozmiarów są w `src/index.css` (blok `@theme`), ten dokument tłumaczy, do czego służą.

Kierunek: narzędzie do codziennej pracy managera. Gęste, spokojne, z kwotami ustawionymi równo. Jasny tryb, bez gradientów i bez ozdobników.

## 1. Logo

Sygnet to klosz do serwowania: wypełniona kopuła, miedziana kropka uchwytu, kreska tacy. Czytelny w 16 px jako ikona karty przeglądarki i w pasku bocznym. Nazwa „CaterFoodex” jest złożona krojem Young Serif. Pliki: `public/favicon.svg`, `src/components/Logo.tsx`.

## 2. Kolory

Kolory są zapisane w OKLCH. Szarości mają lekki zielony odcień, w aplikacji nie ma czystej bieli ani czerni.

| Grupa | Tokeny | Do czego |
|---|---|---|
| Tło i tekst | `bg`, `surface`, `sunken`, `ink`, `ink-muted`, `ink-faint`, `line` | tło strony, karty i okna, tła sekcji, trzy poziomy tekstu, linie |
| Pasek boczny | `rail`, `rail-raised`, `rail-line`, `rail-ink`, `rail-muted` | ciemnozielony pasek nawigacji i ekran logowania |
| Zieleń akcji | `pine`, `pine-deep`, `pine-tint`, `pine-line`, `pine-soft`, `on-pine` | przyciski główne, fokus, zaznaczenie, linki, słupki przychodu |
| Miedź | `copper`, `copper-bright` | logo, aktywna pozycja w pasku bocznym, dokument oferty |
| Wykres food cost | `slate` | słupki food cost w normie |
| Znaczenie | `olive`, `amber`, `brick`, `info` (każdy jako `-tint` i `-text`) | statusy, progi, błędy |

Zasady:

- Zieleń oznacza akcję, miedź markę. Miedź jest w logo, w pasku bocznym, przy asystencie na telefonie i w dokumencie oferty.
- Kolory znaczeniowe pojawiają się tylko tam, gdzie coś oceniają: status zamówienia, próg food cost, błąd.
- Status nigdy nie jest samym kolorem, zawsze ma podpis.

Statusy zamówień: szkic na tle `sunken`, wycenione bursztynowe, potwierdzone niebieskie (`info`), zrealizowane oliwkowe, anulowane wyszarzone.

Progi food cost: poniżej 35% w normie, od 35 do 45% bursztyn, powyżej 45% cegła.

## 3. Pismo i liczby

| Rola | Krój | Gdzie |
|---|---|---|
| Nagłówki | Young Serif 400 | tytuły ekranów, sekcji i okien, logo |
| Interfejs | Schibsted Grotesk (zmienny, 400-700) | tabele, formularze, przyciski, opisy |
| Cyfry w kolumnach | CaterFoodex Digits | klasa `.tabular-nums` |

Young Serif ma jedną grubość, więc hierarchię nagłówków buduje rozmiar.

Cyfry o równej szerokości są osobnymi plikami w `src/fonts`. Wariant tabelaryczny Schibsted Grotesk poszerza też przecinek, kropkę i dwukropek, przez co kwota wyglądała jak „3 544 , 45 zł”. Własny krój zawiera same cyfry (zakres `U+30-39`), reszta znaków pochodzi z kroju interfejsu. Cyfry wyjęto z Schibsted Grotesk, licencja OFL.

Zapis liczb: przecinek dziesiętny, odstęp co trzy cyfry, jednostka po liczbie (1 240,50 zł, 34,2%). W tabelach tekst jest wyrównany do lewej, kwoty do prawej, liczności do środka, a nagłówek kolumny tak samo jak jej dane.

## 4. Skala i układ

- Wymiary są w rem. Rozmiar bazowy rośnie razem z oknem od około 1664 px szerokości (`html { font-size }` zależy od szerokości i wysokości okna), więc na dużym monitorze interfejs się powiększa, zamiast zostawiać puste pole.
- Są dwa układy. Poniżej 1024 px szerokości okna działa układ na telefon i tablet, od 1024 px układ na komputer.
- Układ na komputer: pasek boczny po lewej, treść na całą pozostałą szerokość. Ekrany Pulpit, Zamówienia, Kuchnia i Klienci mają wysokość okna. Przewija się tabela wewnątrz karty, a jej nagłówek zostaje na górze.
- Układ na telefon i tablet: górny pasek z logo i asystentem, dolny pasek z czterema ekranami i menu. Listy są zwartymi kartami (jedna kolumna, od 640 px dwie), cała karta otwiera rekord. Okna zajmują cały ekran.
- Raport i kilka tabel reaguje na szerokość obszaru treści, a nie okna, bo pasek boczny można zwinąć. Służą do tego dwa progi w `@theme`: `@duo` (44rem, dwie kolumny) i `@desk` (70rem, siatka raportu na wysokość okna). Poniżej `@desk` raport układa się w dwie kolumny i strona się przewija.
- Nic nie przewija się w bok. Gdy brakuje miejsca, tabela chowa mniej ważną kolumnę (np. gości albo NIP), a kolumna z nazwą klienta się zwęża.

Promienie: 6 px (pola, przyciski, etykiety), 10 px (karty, tabele), 14 px (okna).

## 5. Elementy

Pasek boczny: ciemnozielony, z logo i podpisem autora. Pod logo jest przycisk zwijania, niżej pięć ekranów i asystent AI, na dole instrukcja, link do kodu i wylogowanie. Od 1280 px pasek jest rozwinięty i wybór zostaje zapamiętany. Na węższym oknie jest zwinięty do ikon, a rozwinięty nakłada się na treść i zwija po przejściu na inny ekran.

Góra ekranu na telefonie to jeden wiersz: tytuł (w Kuchni zakładki) i ikony akcji, czyli szukanie, filtr i dodawanie. Pole szukania rozwija się pod nim po dotknięciu lupy.

Dolny pasek na telefonie: Pulpit, Zamówienia, Kuchnia, Klienci i Menu. Menu wysuwa się od dołu i zawiera raport, asystenta, instrukcję, link do kodu i wylogowanie.

Instrukcja „Jak przetestować demo” otwiera się sama przy pierwszej wizycie w przeglądarce. Każdy krok prowadzi do swojego ekranu.

Przyciski: zwykle 36 px wysokości, na telefonie 40 px. Główny jest zielony, drugorzędny biały z obramowaniem, trzeci bez tła, a usuwanie ma tekst w kolorze cegły. Po kliknięciu przycisk lekko się wciska i rozchodzi się po nim fala od miejsca kliknięcia. Podczas zapisu przy etykiecie pojawia się wskaźnik.

Pola: zwykle 36 px wysokości, etykieta nad polem. Błąd formularza pokazuje się na czerwonym pasku pod nagłówkiem okna, widocznym bez przewijania. Pola liczb przyjmują przecinek i kropkę.

Tabele: na listach wiersz otwiera okno edycji i po najechaniu dostaje zielony odcień. Nagłówki są małe i pisane wersalikami.

Okna: formularze, asystent i instrukcja otwierają się w oknie nad rozmytym tłem. Strona pod spodem się nie przewija. Zamknięcie przez Esc, X albo kliknięcie poza oknem. W trakcie zapisu okno się nie zamyka.

Okno zamówienia ma stałą wysokość. Po lewej są pozycje, po prawej karta dań pogrupowana kategoriami, na dole podsumowanie i zmiana statusu. Dodane danie zostaje na liście z oznaczeniem, żeby nic się nie przesuwało. Wyszukiwarka dań, tu i w Kuchni, znajduje danie po nazwie albo całą kategorię.

Paski przewijania: cienkie, zielone, bez tła, takie same w całej aplikacji.

Wykresy: przychód w zieleni, food cost w szaroniebieskim, przekroczone progi w bursztynie i cegle. Karty z wykresami nie mają własnego przewijania. Na wąskim wykresie etykiety słupków tracą znak procentu, żeby się mieściły.

## 6. Ruch

Krótkie przejścia kolorów, wciśnięcie i fala na przyciskach. Nic nie podskakuje, a przewijanie nie sprężynuje na końcach. Ustawienie systemu „ogranicz ruch” wyłącza animacje.

## 7. Dostępność

- Fokus z klawiatury jest zawsze widoczny (zielona obwódka).
- W tabelach tekst pierwszej komórki jest przyciskiem z nazwą, np. „Otwórz zamówienie CF-2026-166”. Fokus na nim podświetla cały wiersz, a Enter otwiera rekord.
- Okna są natywnymi elementami `<dialog>`, więc fokus zostaje w oknie.
- Na telefonie przyciski akcji i pozycje nawigacji mają co najmniej 40 px wysokości.
- Sprawdzane szerokości: 360, 390, 768, 820, 1024, 1180, 1280, 1366, 1440, 1512 i 1920 px, w silnikach Chromium i WebKit.
