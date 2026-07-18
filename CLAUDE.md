# CaterFoodex - kontekst projektu

Aplikacja portfolio: panel managera małej firmy cateringowej. Pięć ekranów: dashboard, zamówienia (oparte o ofertę dań), kuchnia (surowce, receptury i dania w jednym miejscu), klienci, raport. Jedna rola: manager. Wzorowana na Fi Catering App, celowo uproszczona. Branding własny (logo, kolory, czcionki), niezwiązany z FI Group.

## Stack

React + Vite + TypeScript + Tailwind v4 (SPA za loginem).
Hosting: Netlify. Repo: GitHub. Baza i auth: Supabase (Postgres, RLS; Storage i Edge Functions w MVP nieużywane, poza warunkowym proxy NIP).

## Komendy

- `npm run dev` - lokalny dev na 127.0.0.1:5173, hot reload
- `npm run build` - build produkcyjny (przed commitem)

## Konwencje

Reguły projektu siedzą w `.claude/rules/`: stack i architektura (stack.md), bezpieczeństwo Supabase (supabase-rls.md), skalowanie Tailwind (tailwind.md), styl tekstów PL (styl-pl.md). Trzymaj się ich.

## Dokumentacja

Źródło prawdy o produkcie: `docs/prd.md`. System wizualny: `docs/design-guide.md`. Warstwa danych: `docs/supabase-guide.md`. Materiały wizualne i ustalenia: `docs/design/` (logo, example, screenshots, meetings, brandbook).

## Korzystanie ze skilli

Przy zadaniach produktowych, badawczych, biznesowych, designerskich i dokumentacyjnych korzystaj z zainstalowanych skilli zamiast robić to ręcznie. Pełna mapa: `docs/skills-map.md`. Skróty według fazy:
- Produkt i PRD: create-prd, user-stories, shape, prioritize-features
- Discovery i research: interview-script, user-personas, customer-journey-map, pre-mortem
- Biznes i GTM: lean-canvas, value-proposition, market-sizing, pricing-strategy, gtm-strategy
- Design i UI: shape, frontend-design, impeccable, layout, typeset, colorize, responsive-design, critique, polish
- Teksty i legal: grammar-check, release-notes, privacy-policy
- Dane: sql-queries, dummy-dataset

## Styl tekstów

Wszystkie teksty PL (UI, docs, copy) w stylu anti-AI: bez em-dash, bez słów typu kluczowy/istotny/przełomowy, bez schematu "**Nagłówek:** opis", konkretnie, bezosobowo. Pełna lista w `.claude/rules/styl-pl.md`.
