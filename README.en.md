# CaterFoodex

A manager's panel for a small catering company: priced ingredients,
recipes, order quoting, a report and an AI assistant that answers questions
about the company's data. A public portfolio demo; the clients and orders
are made up. The interface is in Polish.

**Live demo: [caterfoodex.netlify.app](https://caterfoodex.netlify.app)**

Author: Tomasz Zapiór, [LinkedIn](https://www.linkedin.com/in/tomasz-zapi%C3%B3r)

[![CI](https://github.com/tomekzapior/caterfoodex/actions/workflows/ci.yml/badge.svg)](https://github.com/tomekzapior/caterfoodex/actions/workflows/ci.yml)

[Wersja polska](README.md)

![Dashboard: monthly result, orders by status and upcoming dates](docs/screens/dashboard.jpg)

## How to look around

Five minutes is enough.

1. Open the [demo](https://caterfoodex.netlify.app), click "Wpisz dane
   demo" (fill in the demo account) and "Zaloguj" (sign in). A short guide
   opens on the first visit; later it is in the side rail, or in the menu
   on a phone.
2. In "Kuchnia" (kitchen) open any ingredient and change its price. The
   cost of every dish that uses it is recalculated.
3. In "Zamówienia" (orders) click "Nowe zamówienie", pick a client and add
   dishes from the dish list. Change the target food cost and watch the
   portion price and the margin. In a saved order, "Podgląd oferty" opens
   a printable offer with net or gross amounts.
4. "Raport" shows a full year in numbers and how sales change from month
   to month.
5. Open "Asystent AI" and ask, for example, "Kto był największym klientem
   w tym roku?" (who was the biggest client this year?).

The demo is shared. Other visitors see what you enter until the nightly
reset, so do not enter real data.

## AI assistant

The manager asks in a plain sentence and gets an answer calculated from the
company's data: which month was the best, how many orders are waiting for
confirmation, what the food cost was in May.

![AI assistant: a question about the biggest client and an answer with the amount](docs/screens/assistant.jpg)

How it works:

- The question goes to a Supabase Edge Function
  ([`supabase/functions/assistant`](supabase/functions/assistant)). The
  Gemini API key lives only there and never reaches the browser.
- The function reads data with the signed-in user's permissions, so it
  follows the same access rules as the app.
- The model does not calculate the reports. It receives ready totals from
  the module that feeds the report screen
  ([`src/lib/analytics.ts`](src/lib/analytics.ts)), so the amounts in the
  answers come from the same calculations as the report.
- Order and client notes are never sent to the model. E-mail addresses and
  phone numbers are removed from names typed in by users, and the model
  treats those names as data only.

How the free model quota is protected:

- The database enforces the limits in one locked transaction: 5 questions
  per session, 15 per day from one network and, by default, 250 per day in
  total ([migration](supabase/migrations/20261221130000_assistant_limits.sql)
  and [the current thresholds](supabase/migrations/20261222160000_assistant_limits_5_15.sql)).
  The total is half of the free model's daily limit.
- When the model returns an error, the question goes back to the pool.
- The counter in the window comes from the server, so reloading the page
  or opening a new tab does not reset it.
- The network address is stored as a salted hash and usage details are
  deleted after 7 days.
- A question has at most 300 characters, and the assistant declines
  off-topic requests in one sentence.

The function is covered by 30 tests: limits, refunds after an error, model
responses and the data prepared for the model.

## What this project shows

- Catering knowledge from the inside. A portion price comes from the recipe
  cost and the target food cost (ingredient cost as a share of the price,
  usually 25-35%). A change in an ingredient price recalculates dish costs
  in the database, and any line can be overridden with a manual price. The
  browser and the database use the same arithmetic, so the amount before
  and after saving matches to the grosz.
- Prices as of the quote date. A sent offer keeps its prices, new ingredient
  prices come in only after "Przelicz według aktualnych cen" (recalculate),
  and once an order is confirmed its lines and prices no longer change.
  The report is built from the prices stored in orders.
- The database enforces the rules; the interface only repeats them. The
  app tables have RLS, a signed-out visitor sees nothing, and every write
  goes through a function with validation ([`supabase/migrations`](supabase/migrations)). An order
  status only moves forward: draft, quoted, confirmed, done. A quoted or
  confirmed order can still be cancelled.
- A public demo that is hard to break. Data returns to its initial state
  every night, tables have row limits, writes from one address are limited
  to 60 per 5 minutes, and the demo password is restored every 10 minutes.
  Netlify cuts off an address that sends more than 60 requests a minute.
- A profanity filter in the database and in the forms. Database triggers
  reject swear words in every text field, including ones written around
  the app and masked with digits, dots or repeated letters. The same rule
  runs in the forms and on the assistant question
  ([`src/lib/profanity.ts`](src/lib/profanity.ts),
  [migration](supabase/migrations/20261222140000_profanity_guard.sql)).
  Tests check that the database and browser versions give the same result
  and that culinary words such as "shiitake" pass.
- Data that always looks current. The reset moves order dates along with
  the calendar and keeps the weekdays, so the dashboard has upcoming dates
  and the report has a full year with seasonality.
- A custom look, no template. A dark green side rail, a light cool
  background, green for actions, copper in the logo and in the offer
  document. Amounts line up in tables thanks to custom fixed-width digits
  ([`src/fonts`](src/fonts)).
- Two layouts. On a computer: a collapsible side rail and screens that use
  the full window width, from a laptop to a 2560 px monitor. Below 1024 px:
  bottom navigation, lists as cards and a single top row with action icons.
- Logic under test: 337 tests in eight files, run in CI. Some of them
  start a real in-memory PostgreSQL database built from the migrations.

## Demo limitations

- There is one shared account. Everyone sees everyone's changes until the
  nightly reset reverts them.
- The assistant has a question limit and can be wrong, so its window
  reminds you to check important numbers in the report. It receives ready
  totals for the current and the previous year.
- An order has a version check: a save from a stale tab is rejected.
  Clients and the kitchen have none, so the later save wins there.
- An old offer shows the client name stored in the order but the client's
  current address, tax ID and contact details. The report splits past
  sales by the current dish categories.
- The gross amount in an offer is the sum of rounded portion prices with
  VAT, so it can differ from tax calculated on the total.
- The profanity filter knows selected Polish and English words and their
  simple masked spellings. It does not judge context, so it will not catch
  an insult written in ordinary words.
- A version for a real company would need separate accounts with roles,
  a change history and backups.

## Screens

| | |
|---|---|
| ![Order](docs/screens/order-pricing.jpg) Order: lines, the menu and the quote summary | ![Kitchen](docs/screens/kitchen.jpg) Kitchen: dishes with portion cost and recipe state |
| ![Report](docs/screens/report.jpg) Yearly report: revenue, food cost and the monthly table | ![Offer](docs/screens/offer.jpg) Printable offer with net or gross amounts |

## Tech stack

React 19, TypeScript in strict mode, Vite, Tailwind CSS 4, React Router,
Supabase (PostgreSQL, Auth, RLS, RPC functions, pg_cron, Edge Functions),
Gemini API, Recharts, Vitest, PGlite in tests, lucide-react icons, fonts
from Fontsource.

## Running locally

You need Node.js 22.12 or newer and your own Supabase project.

```bash
npm ci
cp .env.example .env.local   # fill in the project URL and the anon key
npm run dev                  # http://127.0.0.1:5173
```

Database: run the files from [`supabase/migrations`](supabase/migrations)
in order, create the demo account, turn off sign-ups and load
[`docs/seed-demo.sql`](docs/seed-demo.sql). The `anon` key is public by
design; access is guarded by RLS.

Assistant: deploy the `assistant` function and set its `GEMINI_API_KEY`
and `ASSISTANT_IP_SALT` secrets. Without them the rest of the app works
and the assistant does not answer.

Step-by-step installation from scratch is described in the
[data layer notes](docs/supabase-guide.md) (in Polish).

Other commands:

```bash
npm run typecheck   # type check
npm test            # tests
npm run build       # production build
```

## Tests

- `src/lib/calc.test.ts`: portion cost from recipe yield, price from the
  target food cost, rounding that matches the database, order totals, VAT
  in the offer, the NIP (tax ID) checksum.
- `src/lib/api.test.ts`: number input with a comma or a dot, save error
  messages, the order version sent on save.
- `src/lib/analytics.test.ts`: period boundaries, results only from
  confirmed and completed orders, client ranking, month-over-month change.
- `src/lib/profanity.test.ts`: swear words and their masking, culinary
  words, every text in the demo data, parity with the database filter.
- `supabase/functions/assistant/handler.test.ts`: sign-in, limits, refund
  after a model error, one retry after a temporary error.
- `supabase/functions/assistant/context.test.ts`: totals equal to the
  report, no notes in the data for the model, contact details removed.
- `src/lib/assistant.test.ts`: handling of answers and errors in the
  browser.
- `src/lib/search.test.ts`: dish search by name or by a whole category,
  inflected category names, spelling without Polish diacritics.

## More

Project documents are in Polish.

- [Product requirements](docs/prd.md)
- [Data layer and security](docs/supabase-guide.md)
- [Write rate limit](docs/security-rate-limit.md)
- [Dashboard and report metrics](docs/metrics-dashboard.md)
- [Design guide](docs/design-guide.md)
