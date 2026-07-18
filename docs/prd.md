# PRD - CaterFoodex

## 1. Streszczenie

CaterFoodex to aplikacja portfolio: panel managera małej firmy cateringowej. Pięć ekranów (dashboard, zamówienia, kuchnia, klienci, raport), jedna rola. Przenosi z Fi Catering App esencję logiki domenowej (łańcuch kosztu surowiec - receptura - danie - oferta z food cost), a tnie cały balast operacyjny (role, wielodniowość, rozliczenia, logistykę dostaw). Dokument po audycie adversarialnym (Codex, 2026-07-18).

## 2. Kontakty

Tomasz Zapiór: product owner, projekt i wykonanie. Projekt solo, bez innych interesariuszy.

## 3. Tło

Fi Catering App działa produkcyjnie w FI Group: 13 ekranów, 4 role, 18 tabel, integracje (ORS, Biała Lista MF, PDF-y, rozliczenia faktur). Nie nadaje się do publicznego pokazania: dane firmowe, branding FIG, skala niepotrzebna do demonstracji kompetencji.

CaterFoodex powstaje jako samodzielna, publiczna wersja pokazowa z własnym brandingiem i danymi demo. Rdzeń wartości zostaje ten sam: manager wycenia ofertę cateringową w minuty, z kosztem surowców liczonym z receptur na żywo, zamiast ręcznej kalkulacji w Excelu.

## 4. Cel

Pokazać w portfolio kompletną aplikację full-stack z realną logiką domenową: nie CRUD-demo, tylko działający proces biznesowy od surowca do raportu przychodów.

Mierniki sukcesu:
- 5 ekranów działających na produkcji (Netlify + Supabase), logowanie na konto demo
- pełny przepływ: surowiec z ceną - receptura - danie z food cost - oferta - zamówienie - raport, bez martwych przycisków; oferta ma podgląd do druku
- baza seedowana danymi demo (ok. 40-60 surowców, 20-30 dań, 8-12 klientów, 30+ zamówień w historii), żeby raporty i dashboard wyglądały na żywą firmę
- oglądający rozumie co robi apka w pierwsze 2-3 minuty bez instrukcji

## 5. Segmenty

Odbiorca realny: osoby oglądające portfolio Tomka (rekruterzy, potencjalni klienci, współpracownicy techniczni). Oceniają w kilka minut, na telefonie albo laptopie, bez czytania kodu.

Persona produktowa (dla kogo apka udaje, że istnieje): manager małej firmy cateringowej, kilkadziesiąt zamówień miesięcznie. Dziś wycenia w Excelu: przepisuje składniki, szuka cen, pilnuje food cost ręcznie. Ograniczenia: pracuje sam, nie ma czasu na wdrożenia, potrzebuje wyceny w trakcie rozmowy z klientem.

## 6. Propozycja wartości

Dla persony managera:
- wycena oferty w minuty: wybiera dania, podaje liczbę porcji, ceny liczą się z docelowego food cost
- koszt surowców każdej pozycji i całego zamówienia na żywo, z aktualnych cen
- zmiana ceny surowca przelicza koszty wszystkich dań, bez ręcznego szukania gdzie składnik występuje
- jeden widok pipeline: co jest szkicem, co wycenione, co potwierdzone, co zrealizowane
- raport miesięczny bez zbierania danych: przychód, marża, food cost %, top klienci

Dla portfolio: dowód, że autor rozumie domenę (catering B2B od środka, wycena przez docelowy food cost), potrafi ją zamodelować (Postgres, RLS, triggery, RPC, snapshoty cen) i dowieźć produkcyjny frontend (React + TS + Tailwind).

## 7. Rozwiązanie

### 7.1 UX

SPA za loginem. Stały sidebar (niezależny od scrolla) z 5 pozycjami + wylogowanie; na tablecie zwinięty do ikon, na telefonie szuflada. Formularze w modalach; na ekranach poniżej md modal zamówienia działa pełnoekranowo. Krytyczny przepływ (oferta od zera) ma działać przy szerokości 360 px. Język UI: polski. Waluta: PLN, kwoty netto.

Przepływ główny: manager dostaje zapytanie od klienta - tworzy zamówienie (szkic) - dodaje pozycje z listy dań, ceny liczą się z docelowego food cost - otwiera podgląd oferty i przekazuje klientowi (druk / PDF systemowy / kopiowanie podsumowania), oznacza jako wycenione - klient potwierdza (potwierdzone) - kuchnia realizuje (zrealizowane). Raport i dashboard liczą się z tych samych danych.

### 7.2 Ekrany i funkcje

Ekran 1, Dashboard (startowy po zalogowaniu):
- KPI bieżącego miesiąca: przychód, marża, food cost %, liczba zamówień
- nadchodzące zamówienia (najbliższe daty eventów, status, klient, wartość)
- pipeline: liczby i wartości zamówień per status
- szybkie akcje: nowe zamówienie, nowy klient

Ekran 2, Zamówienia:
- lista zamówień: numer (CF-RRRR-NNN), data eventu, klient, liczba gości, wartość netto, status (badge), filtrowanie po statusie i wyszukiwanie
- oferta i zamówienie to ten sam rekord, różni je status; cykl: szkic - wycenione - potwierdzone - zrealizowane, zmiany tylko do przodu, przez dedykowaną akcję (nie przez edycję pola)
- anulować można od statusu wycenione wzwyż (do zrealizowane wyłącznie); szkic usuwa się fizycznie
- edycja pozycji możliwa w statusach szkic i wycenione; od potwierdzone pozycje i kwoty są zamrożone (edytowalne zostają notatki)
- modal zamówienia (serce apki): klient z listy, data i godzina eventu, liczba gości, notatki; pozycje: danie z wyszukiwarki (tylko dania aktywne z kompletną recepturą), liczba porcji, wielkość porcji w jednostce dania (domyślna z kategorii), koszt i cena jednostkowa liczone automatycznie, możliwość ceny ręcznej per pozycja
- podgląd oferty: dokument HTML z pozycjami, kwotami i danymi klienta, do druku przez window.print (systemowy zapis do PDF) i z akcją kopiowania podsumowania tekstowego; bez własnego generatora PDF
- podsumowanie w modalu na żywo: koszt surowców, przychód, marża zł i %, food cost % z progiem kolorystycznym, opcjonalna dostawa

Kalkulacja (definicje i wzory, obowiązują w całej apce):
- porcja: `portion_qty` jednostek dania (szt / kg / l), domyślnie z kategorii (`default_portion_qty`); `quantity` pozycji = liczba porcji
- koszt porcji: `food_cost_unit = dishes.food_cost / yield_qty x portion_qty` (yield_qty zawsze > 0, wymusza baza)
- cena automatyczna: `selling_price_unit = round(food_cost_unit / (target_fc_pct / 100), 2)`; `target_fc_pct` ustawiany per zamówienie, domyślnie 30 (docelowy food cost, standard branżowy 25-35)
- cena ręczna: `manual_price_unit` (null = tryb automatyczny); zmiana target_fc_pct i przeliczenia nie ruszają pozycji z ceną ręczną; jawna akcja "przywróć cenę automatyczną"; zmiana dania w pozycji resetuje do auto
- koszt pozycji = quantity x food_cost_unit; przychód pozycji = quantity x selling_price_unit
- przychód zamówienia = suma pozycji + delivery_price (kwota doliczana klientowi za dostawę, opcjonalna, domyślnie 0; wewnętrznego kosztu dostawy nie modelujemy)
- food cost % = koszt surowców / przychód z pozycji x 100, bez dostawy; przedziały: poniżej 35 dobry, 35-45 ok, powyżej 45 wysoki
- marża = przychód - koszt surowców (zł i % od przychodu)
- przykład: receptura gulaszu kosztuje 54 zł przy uzysku 2,7 kg; porcja 0,3 kg daje koszt porcji 6 zł; przy docelowym FC 30% cena porcji 20 zł; 50 porcji: koszt 300 zł, przychód 1000 zł, marża 700 zł (70%), FC 30%
- snapshoty: pozycja zapisuje food_cost_unit i selling_price_unit z momentu dodania; zapisane pozycje nie przeliczają się same po zmianie cen surowców; w szkicu i wycenionym dostępna jawna akcja "przelicz z aktualnych cen"; od potwierdzone snapshot ostateczny, raporty liczą wyłącznie z niego
- zaokrąglenia: ceny i kwoty pieniężne do 2 miejsc przy zapisie, koszty jednostkowe trzymane z dokładnością 4 miejsc, raport sumuje zapisane wartości pozycji
- walidacja zapisu: pozycja bez kompletnej receptury (koszt 0) blokuje zapis; status wyżej niż szkic wymaga liczby gości

Ekran 3, Kuchnia (surowce, receptury i dania w jednym miejscu):
- zakładka Dania: lista z kategorią, food cost całej receptury, kosztem porcji domyślnej (food_cost / yield_qty x default_portion_qty kategorii) i statusem receptury; modal dania: nazwa, kategoria, jednostka, yield_qty (uzysk receptury: na ile jednostek jest przepis), edytor receptury: składniki z ilościami w jednostkach bazowych, koszt liczony na żywo
- status receptury liczony, nie przechowywany: brak (zero składników), niekompletna (składnik z ilością 0 albo nieaktywny surowiec), kompletna (reszta); do zamówień wchodzą tylko dania aktywne z kompletną recepturą
- zakładka Surowce: lista z jednostką (szt / kg / l) i ceną netto; zmiana ceny przelicza food cost wszystkich dań z tym składnikiem (trigger w bazie)
- zakładka Kategorie: nazwa, kolor, domyślna wielkość porcji
- receptury w jednostkach bazowych (0,25 kg, nie 250 g); to świadome ograniczenie MVP, bez tabeli przeliczników
- bez importów Excel, bez historii cen, bez stanów magazynowych

Ekran 4, Klienci:
- lista: nazwa, NIP, kontakt, liczba i wartość zamówień (po client_id)
- modal klienta: nazwa, NIP, email, telefon, adres, notatki
- lookup po NIP z Białej Listy MF: auto-uzupełnienie nazwy i adresu; CORS zweryfikowany (2026-07-18), działa bezpośrednio z frontu bez proxy
- klientów się nie kasuje: dezaktywacja (is_active); nieaktywny nie podpowiada się w nowych zamówieniach, historia zostaje
- karta klienta: historia zamówień

Ekran 5, Raport:
- przełącznik okresu: rok / miesiąc
- KPI: przychód, marża zł i %, food cost %, liczba zamówień, średnia wartość zamówienia
- do raportu wchodzą statusy potwierdzone i zrealizowane; szkice i wycenione pokazywane osobno jako pipeline; anulowane pomijane wszędzie poza listą zamówień
- wykresy (recharts), w kolejności ważności: przychód miesięczny, food cost % w czasie, top klienci, top dania; przy presji czasu dwa pierwsze wystarczą na MVP
- wszystko liczone na żywo ze snapshotów zamówień, bez zamknięć miesięcy i celów

### 7.3 Technologia

React + Vite + TypeScript + Tailwind v4 (config CSS-first, próg big-screen 1920). Supabase: Postgres, Auth (email + hasło, konto demo, signup wyłączony), RLS na każdej tabeli. Zapis zamówień wyłącznie przez RPC (walidacja przejść statusów i snapshotów po stronie SQL), food_cost dań utrzymywany triggerem. Recharts do wykresów, lucide-react do ikon. Hosting Netlify. Szczegóły schematu i bezpieczeństwa: docs/supabase-guide.md.

### 7.4 Założenia

- baza to świadomie jeden współdzielony tenant demo z jednym kontem managera; nie ma izolacji między użytkownikami, bo nie ma drugiego użytkownika (signup wyłączony); test negatywny bezpieczeństwa = anon bez tokena widzi zero wierszy, także przez bezpośrednie żądania REST i RPC
- konto demo jest publiczne z prawem zapisu: ryzyko wandalizmu ograniczają nocny reset do seedu (pg_cron), limity długości pól i liczby wierszy w RPC oraz renderowanie wyłącznie jako tekst (React, bez dangerouslySetInnerHTML)
- dane demo są fikcyjne, ale realistyczne (polskie nazwy dań i firm, ceny rynkowe 2026)
- kwoty netto wystarczą; VAT i własny generator PDF poza zakresem MVP (podgląd oferty + druk systemowy pokrywa potrzebę)

## 8. Wydanie

Etapy, bez dat:

- Etap 1: scaffold Vite + Tailwind v4 + Supabase, schemat bazy z RLS, triggerami i RPC, auth, layout z sidebar
- Etap 2: ekran Kuchnia (surowce, kategorie, dania, receptury, przeliczanie food cost)
- Etap 3: ekran Klienci (CRUD + NIP lookup), ekran Zamówienia (modal z kalkulacją, statusy, podgląd oferty)
- Etap 4: Dashboard i Raport (KPI, wykresy)
- Etap 5: branding i polish (logo, kolory, typografia wg design-guide), seed danych demo, nocny reset, deploy Netlify

Wersja pierwsza kończy się na powyższym. Świadomie poza zakresem (kandydaci na później, nie obietnice): własny generator PDF, zamówienia wielodniowe, druga rola, status odrzucenia oferty, wersjonowanie ofert, koszty dostawy z tras, stany magazynowe, przeliczniki jednostek.
