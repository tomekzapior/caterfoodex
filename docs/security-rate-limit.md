# Data API write rate limit

Production status: deployed and verified on 2026-07-18.

The public demo limits successful `POST`, `PUT`, `PATCH`, and `DELETE`
requests handled by PostgREST to 60 requests from one client IP in any rolling
five-minute window. The guard is configured through `pgrst.db_pre_request` in
[`20260718120900_write_rate_limit.sql`](../supabase/migrations/20260718120900_write_rate_limit.sql).

## Trust boundary

The limiter uses `CF-Connecting-IP`, which is supplied by Supabase's Cloudflare
edge. `X-Forwarded-For` is intentionally ignored: a direct Data API client can
prepend an arbitrary value to that header. IPv4 addresses are counted as `/32`;
IPv6 privacy addresses from the same `/64` share a bucket.

The counter table is in the unexposed `private` schema. An advisory transaction
lock serializes checks for one IP, and pg_cron removes records older than five
minutes every five minutes. Trusted `service_role` maintenance bypasses the
public quota.

## Layered protection

One HTTP request can contain many rows, so this request limit does not replace
the table and RPC row caps. Both layers remain enabled, together with the
nightly demo reset.

PostgREST executes the pre-request check in the same database transaction as
the requested mutation. Consequently, the database counter is retained for
successful requests; a later RLS or constraint failure rolls it back. A gateway
or Edge Function backed by an external atomic store would be required to count
every rejected request as well.

## Production verification

- normal authenticated write: HTTP 204;
- two requests with different spoofed `X-Forwarded-For` values: one trusted IP
  bucket, no spoofed addresses stored;
- request 61 in the rolling window: HTTP 429 with `CFX_RATE_LIMIT` and
  `Retry-After`;
- first request after clearing the test window: HTTP 204;
- private table inaccessible to `anon` and `authenticated` roles;
- cleanup cron active on `*/5 * * * *`.

The production smoke test updated an existing field to its current value and
removed all temporary rate-limit records afterwards.
