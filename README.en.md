# CaterFoodex

Public portfolio demo: a manager's panel for a small catering company.
Priced ingredients, recipes, dishes, offer quoting and a financial report
in one tool. Every portion price is derived from recipe cost and a target
food cost, and reports are built from price snapshots stored in offers.

Written from scratch, with a full Supabase backend (PostgreSQL, RLS, RPC,
triggers, pg_cron). No company code, no production data: companies, dishes
and prices in the demo are fictional.

**Live demo: [caterfoodex.netlify.app](https://caterfoodex.netlify.app)**
· demo account shown on the login screen

Author: **Tomasz Zapiór** ·
[LinkedIn](https://www.linkedin.com/in/tomasz-zapi%C3%B3r)

[![CI](https://github.com/tomekzapior/caterfoodex/actions/workflows/ci.yml/badge.svg)](https://github.com/tomekzapior/caterfoodex/actions/workflows/ci.yml)

[Wersja polska](README.md)

![Dashboard: monthly result, pipeline and upcoming events](docs/screens/dashboard.jpg)

## The core idea: from a carrot's price to event margin

A catering manager quotes offers in Excel: copying ingredients, hunting
for prices, guarding margin by hand. This demo turns that process into a
single data chain:

- An **ingredient** has a net price per base unit (pcs / kg / l).
- A **recipe** is a list of ingredients with quantities; dish cost is
  recalculated by a database trigger whenever an ingredient price or a
  recipe changes.
- An **offer** prices portions through a **target food cost %** (industry
  standard 25-35%): price = portion cost / FC%. Any line can be
  overridden with a manual price.
- **Snapshots**: a sent offer keeps the prices from the day it was
  quoted. Fresh ingredient prices enter only via an explicit
  recalculation, and a confirmed order is frozen. Reports read snapshots
  only.
- **Forward-only statuses** (draft - quoted - confirmed - done),
  enforced in an RPC function rather than in the UI.

## What this project demonstrates

- Domain knowledge: B2B catering from the inside (food cost, recipe
  yield, offer quoting, event pipeline), modelled the way it actually
  works.
- A backend with teeth: RLS on every table (anon sees nothing), order
  writes exclusively through transactional RPC with status-transition
  validation, column-level grants (nobody can overwrite `food_cost` or a
  status via the API), `SECURITY DEFINER` with a pinned `search_path`.
- Running a public demo responsibly: nightly data reset (pg_cron), row
  limits in triggers, periodic demo-account password restore, keep-alive
  ping from GitHub Actions.
- A designed system, not a template: a paper/ink/copper OKLCH palette,
  two typographic voices, a custom logo mark, consistent states, empty
  screens that teach the flow.
- Testable logic: pricing calculations and report aggregations as pure
  functions, 20 Vitest tests wired into CI.

## Screens

| | |
|---|---|
| ![Kitchen](docs/screens/kitchen.jpg) Kitchen: dishes, recipe costs, statuses | ![Quoting](docs/screens/order-pricing.jpg) Quoting: line table, per-line FC, manual price |
| ![Report](docs/screens/report.jpg) Yearly report: revenue and category split | ![Offer](docs/screens/offer.jpg) Printable offer with a net / gross toggle |

## Touring the demo

Sign in with the demo account from the login screen. A sensible route:
**Kitchen** (change an ingredient price and watch dishes recalculate),
then **Orders** - create an offer: add lines from menu groups, tweak the
target food cost and watch the pricing summary, finally open the **offer
preview** with its net / gross toggle and print view. **Report** shows a
year of fictional history.

The demo is shared and public: entries are visible to other visitors
until the nightly reset, so no real data please.

## Design direction: paper, ink, copper

A fine restaurant's menu card meets a company logbook. Warm ivory paper
instead of white, dark brown ink instead of black, copper reserved for
actions, a blue stamp for confirmations.

- Headings: **Young Serif**; UI and numbers: **Schibsted Grotesk** with
  `tabular-nums` (amounts always with thousands spacing).
- Tokens as Tailwind v4 `@theme` in [`src/index.css`](src/index.css);
  breakpoints with the big-screen threshold at **1920 px** (laptops stay
  on the compact scale).
- KPI cards show whole numbers only; cents appear where a number is a
  document (offer, pricing summary).
- Motion is transform/opacity only and fully disabled by
  `prefers-reduced-motion`.

## Architecture

The SPA (React + Vite) talks to Supabase only through the `anon` key and
the user session. Reads go straight through PostgREST; every order write
goes through RPC functions in [`supabase/migrations`](supabase/migrations):
`create_order`, `update_order`, `set_order_status`, `delete_order`,
`recalc_order_prices`, `save_dish`. `dishes.food_cost` is maintained by
triggers. Data model and security decisions:
[`docs/supabase-guide.md`](docs/supabase-guide.md) (Polish).

## Stack

Vite · React 19 · TypeScript (strict) · Tailwind CSS v4 · Supabase
(PostgreSQL, Auth, RLS, RPC, pg_cron) · Recharts · Vitest · lucide-react ·
fonts via @fontsource.

## Running locally

```bash
npm install
cp .env.example .env.local   # fill in the URL and anon key of your own Supabase project
npm run dev                  # http://127.0.0.1:5173
```

Apply the schema from [`supabase/migrations`](supabase/migrations) in
timestamp order, then load demo data from
[`docs/seed-demo.sql`](docs/seed-demo.sql). The `anon` key is public by
design; security rests on RLS. Never commit `.env` or `.env.local`.

## Commands

```bash
npm run dev         # dev server
npm run typecheck   # tsc, strict mode
npm test            # vitest (pricing calculations + report aggregations)
npm run build       # typecheck + production build
```

## Tests

- [`src/lib/calc.test.ts`](src/lib/calc.test.ts): portion cost from
  recipe yield, price from target food cost, order totals matching the
  PRD example, FC thresholds, gross-offer VAT, NIP checksum, recipe
  status, amount formatting.
- [`src/lib/analytics.test.ts`](src/lib/analytics.test.ts): period
  boundaries, metrics counting only confirmed and completed orders,
  monthly revenue split by status, client ranking, pipeline,
  month-over-month change.

## Project documentation (Polish)

- [PRD](docs/prd.md)
- [Data layer and security](docs/supabase-guide.md)
- [Visual system](docs/design-guide.md)

## Note

This is not a copy of any company project. It is a public demo written
from scratch, inspired by a general class of B2B catering problems:
recipes, food cost, quoting and an order pipeline. Companies, dishes,
prices and tax IDs in the demo data are fictional.
