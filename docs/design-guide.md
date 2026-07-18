# Design guide - CaterFoodex

System wizualny aplikacji. Źródło prawdy dla kolorów, typografii, odstępów i komponentów. Branding autorski, budowany od zera (folder docs/design/ pusty, brak brandbooka). Kontekst designu: `.impeccable.md` w root.

Głos marki w trzech słowach: apetyczny, rzeczowy, warsztatowy. Kierunek: karta dań dobrej restauracji spotyka dziennik pokładowy firmy. Papier, atrament, miedź. Light mode.

## 1. Logo

Koncept sygnetu: cloche pełna. Wypełniona atramentem kopuła klosza do serwowania, miedziana kropka uchwytu na szczycie, pozioma kreska tacy pod spodem. Mocna sylwetka, czytelna w 16 px (favicon) i w 32 px (sidebar). Ostateczny wybór Tomka 2026-07-18, po krótkiej przymiarce do talerza-wykresu (odrzucone warianty: cloche-C, talerz-wykres, monogram CF, garnek z parą; podgląd w docs/design/logo/warianty-2026-07-18.html).

Wordmark: CaterFoodex złożony z Young Serif 400, w kolorze atramentu, bez dwukolorowania. Sygnet + wordmark w poziomie, odstęp 12 px, wyrównanie do optycznego środka.

Zasady: sygnet działa samodzielnie jako favicon i avatar; na tłach miedzianych wersja ivory; minimalny margines ochronny = wysokość kropki uchwytu. Plik docelowy: `docs/design/logo/` (SVG powstanie przy etapie brandingu, wg tego opisu).

## 2. Paleta

Źródło prawdy: OKLCH (Tailwind v4 przyjmuje natywnie). Hex podane orientacyjnie do podglądu.

Tła i tekst:

| Token | OKLCH | ~Hex | Rola |
|---|---|---|---|
| bg | oklch(0.972 0.008 85) | #f7f4ec | tło aplikacji, ciepły papier |
| surface | oklch(0.99 0.004 85) | #fdfcf9 | karty, tabele, modale |
| sunken | oklch(0.945 0.010 80) | #efeadd | tła sekcji, wiersze zebra, inputy disabled |
| ink | oklch(0.25 0.015 50) | #3a322c | tekst główny |
| ink-muted | oklch(0.45 0.015 50) | #6f645c | tekst drugorzędny, etykiety |
| ink-faint | oklch(0.60 0.012 55) | #998d84 | metadane, placeholdery (tylko duży tekst lub nie-tekst) |
| border | oklch(0.88 0.012 75) | #dcd5c8 | obramowania, separatory |

Akcenty:

| Token | OKLCH | ~Hex | Rola |
|---|---|---|---|
| copper | oklch(0.55 0.12 45) | #a8613c | akcent główny: przyciski primary, aktywna pozycja nawigacji, focus ring, logo |
| copper-deep | oklch(0.48 0.13 45) | #8f4e2e | hover/active przycisków primary |
| copper-tint | oklch(0.94 0.030 55) | #f6e5d8 | tła zaznaczeń, hover wierszy, tint aktywnej nawigacji |
| stamp | oklch(0.48 0.10 255) | #3d5f94 | niebieski atrament stempla: status potwierdzone, linki |

Semantyczne (pary tint + tekst, oba w tym samym hue):

| Rola | Tło (tint) | Tekst |
|---|---|---|
| sukces / oliwka | oklch(0.94 0.035 140) | oklch(0.42 0.09 140) |
| ostrzeżenie / bursztyn | oklch(0.95 0.045 80) | oklch(0.46 0.10 70) |
| błąd / cegła | oklch(0.94 0.030 30) | oklch(0.45 0.14 30) |
| info / stempel | oklch(0.94 0.025 255) | oklch(0.42 0.09 255) |

Reguły: neutrale tintowane w stronę ciepłego hue marki (nigdy czysty szary, czysta biel ani czerń). Waga wizualna 60/30/10: papier / atrament i bordery / miedź. Kolor ocenia, nie dekoruje: miedź na jedną akcję primary per widok, semantyczne tylko przy znaczeniu (statusy, progi FC). Zakazy twarde: gradient text, paski border-left/right > 1 px jako akcent, glassmorphism, cyan i fiolet.

Mapowanie statusów zamówień (badge = tint + ciemny tekst w tym samym hue):
- szkic: sunken + ink-muted
- wycenione: bursztyn
- potwierdzone: stempel
- zrealizowane: oliwka
- anulowane: sunken + ink-faint

Progi food cost %: do 35 oliwka, 35-45 bursztyn, powyżej 45 cegła.

## 3. Typografia

| Rola | Font | Wagi | Zastosowanie |
|---|---|---|---|
| Display | Young Serif | 400 (jedyna) | nagłówki ekranów i sekcji, logo, liczby KPI na dashboardzie |
| UI | Schibsted Grotesk (variable) | 400-700 | cały interfejs: tabele, formularze, przyciski, body |

Instalacja: `@fontsource/young-serif` + `@fontsource-variable/schibsted-grotesk`. Fallbacki: Georgia, serif / system-ui, "Segoe UI", sans-serif. Young Serif ma jedną wagę: hierarchia nagłówków wyłącznie rozmiarem, to świadomy wybór.

Skala (fixed rem, app UI, ratio 1.25):

| Token | px | Zastosowanie |
|---|---|---|
| text-xs | 12 | metadane, etykiety kolumn tabel (uppercase, letter-spacing 0.04em) |
| text-sm | 14 | tekst tabel, pola formularzy, przyciski |
| text-base | 16 | body, treść modali |
| text-lg | 20 | nagłówki sekcji i modali (Young Serif) |
| text-xl | 25 | tytuł ekranu (Young Serif) |
| text-2xl | 32 | liczby KPI (Young Serif lub Schibsted 700) |
| text-3xl | 40 | tylko 2xl: (>=1920), np. KPI na dużym monitorze |

Zasady liczb: wszystkie kwoty, ilości i procenty z `font-variant-numeric: tabular-nums`, wyrównane do prawej w tabelach, jednostka za liczbą (1 240,50 zł; 34,2%). Format polski: przecinek dziesiętny, spacja tysięcy. Interlinia: 1.5 body, 1.2 nagłówki, +0.05 na ciemnych tłach (przyciski primary). Line length max 70ch w tekstach ciągłych. Uppercase tylko krótkie etykiety, nigdy body.

## 4. Spacing, promienie, cienie

Skala 4pt: 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 96. Sibling spacing przez `gap`, nie marginesy. Rytm: ciasno wewnątrz grup (8-12), szeroko między sekcjami (32-48); nagłówek sekcji bliżej swojej treści niż poprzedniej sekcji.

Promienie: 6 px (inputy, badge, przyciski), 10 px (karty, tabele), 14 px (modale). Bez pill-buttons.

Cienie ciepłe (brąz, niska alfa), dwa poziomy:
- karta: `0 1px 2px oklch(0.25 0.015 50 / 0.06), 0 1px 3px oklch(0.25 0.015 50 / 0.04)`
- modal/dropdown: `0 4px 12px oklch(0.25 0.015 50 / 0.10), 0 12px 32px oklch(0.25 0.015 50 / 0.08)`
Karty na papierze trzymają się głównie borderem, cień to szept. Bez glow.

## 5. Breakpointy

| Token | Próg | Kontekst |
|---|---|---|
| sm | 640 | telefon poziomo |
| md | 768 | tablet: sidebar zwija się do ikon |
| lg | 1024 | laptop: pełny layout, skala kompaktowa |
| xl | 1280 | laptop szeroki |
| 2xl | 1920 | monitor zewnętrzny: dopiero tu największa typografia i odstępy |

Reguła Tomka: laptopy (1366-1536) zostają na kompaktowej skali; `2xl:` podbija KPI do text-3xl i luzuje pionowe odstępy. Mobile: sidebar jako szuflada, tabele przechodzą w karty (adaptacja, nie amputacja). Grid kart: `repeat(auto-fit, minmax(280px, 1fr))`. Container queries do komponentów, viewport do layoutu.

## 6. Komponenty i stany

Sidebar: stały (fixed, niezależny od scrolla), 240 px, tło surface, border prawy. Logo u góry, 5 pozycji + wyloguj na dole. Pozycja: ikona (lucide 20 px) + etykieta, text-sm 500. Aktywna: copper-tint tło + tekst copper + ikona copper, radius 6. Hover: sunken. Od md w dół: zwinięty do 56 px (ikony), na telefonie szuflada.

Przyciski (wysokość 36 px, text-sm 500, radius 6, padding 12-16):
- primary: copper, tekst oklch(0.98 0.005 85); hover copper-deep; jeden na widok
- secondary: surface, border, tekst ink; hover sunken
- ghost: bez tła, tekst ink-muted; hover sunken + ink
- danger: styl secondary z tekstem cegły; destrukcja zawsze z potwierdzeniem
Stany: focus-visible ring 2 px copper z offsetem 2; disabled: opacity 0.5, bez zmiany koloru; loading: spinner zamiast etykiety, szerokość zachowana.

Pola formularzy: wysokość 36 px, surface, border, radius 6; focus: border copper + ring jak wyżej; błąd: border cegła + komunikat text-xs pod polem (co poprawić, nie "błąd"); etykieta text-xs ink-muted nad polem. Selecty i wyszukiwarka dań w tym samym języku wizualnym.

Tabele: nagłówek text-xs uppercase ink-muted, wiersze 44 px, separatory border, hover wiersza copper-tint, kwoty do prawej z tabular-nums. Bez zebry przy hover (jedno albo drugie, wybieramy hover). Wiersz klikalny otwiera modal edycji.

Karty: surface, border, radius 10, padding 16-24, cień poziomu karta. Bez kart w kartach, nie wszystko w karcie: sekcje na papierze rozdziela typografia i odstęp.

Modale (formularze: preferencja Tomka ponad inline): overlay oklch(0.25 0.015 50 / 0.35), panel surface radius 14, max-width wg treści (zamówienie 880 px, klient 560 px), nagłówek Young Serif text-lg, stopka z akcjami do prawej (primary skrajnie). Zamykanie: Esc, klik w overlay, X. Focus trap, powrót focusu po zamknięciu. Poniżej md modale pełnoekranowe (radius 0, stopka przyklejona do dołu); przepływ oferty ma działać przy 360 px.

Badge statusów: tint + ciemny tekst wg mapowania z sekcji 2, text-xs 500, radius 6, padding 4-8. Bez kropek-ikonek.

KPI na dashboardzie: bez szablonu hero-metric i bez sparkline-dekoracji. Kompozycja: etykieta text-xs uppercase, liczba Young Serif text-2xl ink, pod spodem porównanie tekstem (np. "vs poprzedni miesiąc: +8,4%") w semantycznym kolorze tylko gdy ocenia.

Empty states: uczą przepływu. Nowa baza prowadzi: najpierw surowce, potem receptura, potem oferta; każdy empty state ma jedną akcję primary prowadzącą dalej. Bez ilustracji-cliparty.

## 7. Motion

Czas 150-200 ms, easing ease-out (cubic-bezier(0.22, 1, 0.36, 1)). Animowane tylko transform i opacity. Modal: fade + scale 0.98 do 1. Hover: zmiana koloru 120 ms. Jedno porządne wejście widoku (stagger listy 20 ms/wiersz przy pierwszym renderze) zamiast mikrofajerwerków wszędzie. `prefers-reduced-motion`: wszystko do 0 ms. Bez bounce.

## 8. Dostępność

Kontrast AA wszędzie: ink na bg ~12:1, ink-muted ~7:1, copper na papierze ~4.6:1 (używać od 14 px 500 wzwyż), pary semantyczne projektowane na 4.5:1+. ink-faint nie do tekstu istotnego. Focus-visible zawsze widoczny (ring copper). Statusy nigdy samym kolorem: badge ma etykietę tekstową, progi FC mają liczbę. Nawigacja klawiaturą przez cały przepływ oferty. Touch targets min 40 px na mobile.

## 9. Tokeny Tailwind v4 (@theme, do scaffoldu)

```css
@import "tailwindcss";

@theme {
  --breakpoint-sm: 640px;
  --breakpoint-md: 768px;
  --breakpoint-lg: 1024px;
  --breakpoint-xl: 1280px;
  --breakpoint-2xl: 1920px;

  --font-display: "Young Serif", Georgia, serif;
  --font-sans: "Schibsted Grotesk Variable", system-ui, "Segoe UI", sans-serif;

  --color-bg: oklch(0.972 0.008 85);
  --color-surface: oklch(0.99 0.004 85);
  --color-sunken: oklch(0.945 0.010 80);
  --color-ink: oklch(0.25 0.015 50);
  --color-ink-muted: oklch(0.45 0.015 50);
  --color-ink-faint: oklch(0.60 0.012 55);
  --color-line: oklch(0.88 0.012 75);

  --color-copper: oklch(0.55 0.12 45);
  --color-copper-deep: oklch(0.48 0.13 45);
  --color-copper-tint: oklch(0.94 0.030 55);
  --color-stamp: oklch(0.48 0.10 255);

  --color-olive-tint: oklch(0.94 0.035 140);
  --color-olive-text: oklch(0.42 0.09 140);
  --color-amber-tint: oklch(0.95 0.045 80);
  --color-amber-text: oklch(0.46 0.10 70);
  --color-brick-tint: oklch(0.94 0.030 30);
  --color-brick-text: oklch(0.45 0.14 30);
  --color-info-tint: oklch(0.94 0.025 255);
  --color-info-text: oklch(0.42 0.09 255);

  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 14px;
}
```

## 10. Co dalej

Przy budowie ekranów: `frontend-design` / `impeccable craft` z tym guide jako kontekstem. Po zbudowaniu pierwszych ekranów: `critique` + `audit` (dostępność, kontrasty w praktyce) i korekta guide, jeśli praktyka coś zweryfikuje. SVG logo wg sekcji 1 przy etapie brandingu, zapis do `docs/design/logo/`.
