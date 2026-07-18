-- Public demo abuse protection for the Data API (PostgREST).
-- Allow at most 60 successful modifying requests per client IP in any five-minute window.
-- Existing row caps remain the authoritative protection against bulk inserts.

create schema if not exists private;

revoke all on schema private from public, anon, authenticated;

create table private.write_rate_limits (
  id bigint generated always as identity primary key,
  ip inet not null,
  request_at timestamptz not null
);

create index write_rate_limits_ip_request_at_idx
on private.write_rate_limits (ip, request_at);

create index write_rate_limits_request_at_idx
on private.write_rate_limits (request_at);

revoke all on private.write_rate_limits from public, anon, authenticated;

create or replace function public.check_write_rate_limit()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_method text := upper(coalesce(current_setting('request.method', true), ''));
  v_path text := coalesce(current_setting('request.path', true), '');
  v_headers jsonb;
  v_jwt jsonb;
  v_ip_text text;
  v_ip inet;
  v_now timestamptz := clock_timestamp();
  v_request_count integer;
  v_oldest_request_at timestamptz;
  v_retry_after integer;
begin
  -- Do not expose the pre-request helper as a callable RPC endpoint.
  if v_path in ('rpc/check_write_rate_limit', '/rpc/check_write_rate_limit') then
    raise sqlstate 'PGRST' using
      message = jsonb_build_object(
        'code', 'CFX_NOT_FOUND',
        'message', 'Nie znaleziono zasobu')::text,
      detail = jsonb_build_object(
        'status', 404,
        'status_text', 'Not Found',
        'headers', jsonb_build_object())::text;
  end if;

  if v_method not in ('POST', 'PUT', 'PATCH', 'DELETE') then
    return;
  end if;

  v_jwt := coalesce(
    nullif(current_setting('request.jwt', true), '')::jsonb,
    '{}'::jsonb
  );

  -- Trusted server-side maintenance is not part of the public demo quota.
  if coalesce(v_jwt ->> 'role', '') = 'service_role' then
    return;
  end if;

  v_headers := coalesce(
    nullif(current_setting('request.headers', true), '')::jsonb,
    '{}'::jsonb
  );

  -- Supabase's Cloudflare edge supplies this header and rejects attempts to
  -- override it. X-Forwarded-For is deliberately not trusted here because a
  -- direct Data API client can prepend an arbitrary address.
  v_ip_text := btrim(coalesce(v_headers ->> 'cf-connecting-ip', ''));

  if v_ip_text = '' then
    raise sqlstate 'PGRST' using
      message = jsonb_build_object(
        'code', 'CFX_CLIENT_IP_REQUIRED',
        'message', 'Nie udało się zweryfikować adresu klienta')::text,
      detail = jsonb_build_object(
        'status', 400,
        'status_text', 'Bad Request',
        'headers', jsonb_build_object())::text;
  end if;

  begin
    v_ip := v_ip_text::inet;
  exception when invalid_text_representation then
    raise sqlstate 'PGRST' using
      message = jsonb_build_object(
        'code', 'CFX_CLIENT_IP_INVALID',
        'message', 'Nie udało się zweryfikować adresu klienta')::text,
      detail = jsonb_build_object(
        'status', 400,
        'status_text', 'Bad Request',
        'headers', jsonb_build_object())::text;
  end;

  -- Treat IPv6 privacy addresses from one network as one client.
  if family(v_ip) = 6 then
    v_ip := network(set_masklen(v_ip, 64))::inet;
  else
    v_ip := network(set_masklen(v_ip, 32))::inet;
  end if;

  -- Serialize requests for one IP so concurrent calls cannot cross the cap.
  perform pg_advisory_xact_lock(hashtextextended(v_ip::text, 0));

  select count(*)::integer, min(request_at)
  into v_request_count, v_oldest_request_at
  from private.write_rate_limits
  where ip = v_ip
    and request_at > v_now - interval '5 minutes';

  if v_request_count >= 60 then
    v_retry_after := greatest(
      1,
      ceil(extract(epoch from (v_oldest_request_at + interval '5 minutes' - v_now)))::integer
    );

    raise sqlstate 'PGRST' using
      message = jsonb_build_object(
        'code', 'CFX_RATE_LIMIT',
        'message', 'Za dużo operacji. Spróbuj ponownie za kilka minut.',
        'details', 'Limit publicznego demo to 60 zapisów z jednego adresu IP w ciągu 5 minut.')::text,
      detail = jsonb_build_object(
        'status', 429,
        'status_text', 'Too Many Requests',
        'headers', jsonb_build_object(
          'Retry-After', v_retry_after::text,
          'X-RateLimit-Limit', '60',
          'X-RateLimit-Window', '300'))::text;
  end if;

  insert into private.write_rate_limits (ip, request_at)
  values (v_ip, v_now);
end;
$$;

-- PostgREST calls the function after role impersonation. Its own RPC path is
-- rejected above, while the private counter table remains inaccessible.
revoke execute on function public.check_write_rate_limit() from public;
grant execute on function public.check_write_rate_limit() to anon, authenticated, service_role;

alter role authenticator
  set pgrst.db_pre_request = 'public.check_write_rate_limit';

notify pgrst, 'reload config';

do $$
begin
  perform cron.unschedule('caterfoodex-write-rate-limit-cleanup');
exception when others then
  null;
end;
$$;

select cron.schedule(
  'caterfoodex-write-rate-limit-cleanup',
  '*/5 * * * *',
  $$delete from private.write_rate_limits
    where request_at <= now() - interval '5 minutes'$$
);

comment on table private.write_rate_limits is
  'Successful modifying Data API requests retained for a five-minute sliding window.';

comment on function public.check_write_rate_limit() is
  'PostgREST pre-request guard: at most 60 successful modifying requests per IP in any five minutes.';
