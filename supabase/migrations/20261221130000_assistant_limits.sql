create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.assistant_usage (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default clock_timestamp(),
  user_id uuid not null,
  session_id uuid not null,
  ip_hash text not null check (ip_hash ~ '^[0-9a-f]{64}$')
);

-- A refreshed login can outlive the 7-day usage log. Retain only its count
-- while that session exists, never the old IP hash, user or timestamps.
create table private.assistant_session_counts (
  session_id uuid primary key,
  expired_count integer not null check (expired_count between 1 and 2)
);

alter table private.assistant_usage enable row level security;
alter table private.assistant_session_counts enable row level security;
revoke all on private.assistant_usage, private.assistant_session_counts
  from public, anon, authenticated, service_role;

create function public.assistant_consume(
  p_user uuid, p_session uuid, p_ip_hash text, p_daily_limit int
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_now timestamptz;
  v_midnight timestamptz;
  v_session_count int;
  v_ip_count int;
  v_total int;
  v_reason text;
  v_id uuid;
begin
  if p_user is null or p_session is null or p_ip_hash is null
     or p_ip_hash !~ '^[0-9a-f]{64}$' or p_daily_limit is null or p_daily_limit < 1 then
    raise exception 'Invalid assistant quota arguments' using errcode = '22023';
  end if;

  -- The daily quota is shared by every caller, including different IPs.
  -- At READ COMMITTED the query after the lock sees the previous reservation.
  perform pg_advisory_xact_lock(hashtextextended('caterfoodex.assistant_usage', 0));
  v_now := clock_timestamp();
  v_midnight := date_trunc('day', v_now, 'Europe/Warsaw');

  select count(*) filter (where session_id = p_session),
         count(*) filter (where created_at >= v_midnight and ip_hash = p_ip_hash),
         count(*) filter (where created_at >= v_midnight)
    into v_session_count, v_ip_count, v_total
    from private.assistant_usage;
  v_session_count := v_session_count + coalesce((
    select expired_count from private.assistant_session_counts where session_id = p_session
  ), 0);

  if v_session_count >= 2 then
    v_reason := 'session';
  elsif v_ip_count >= 6 then
    v_reason := 'ip';
  elsif v_total >= p_daily_limit then
    v_reason := 'global';
  else
    insert into private.assistant_usage (created_at, user_id, session_id, ip_hash)
    values (v_now, p_user, p_session, p_ip_hash)
    returning id into v_id;
    v_session_count := v_session_count + 1;
  end if;

  return jsonb_build_object(
    'allowed', v_id is not null, 'reason', v_reason,
    'remaining_session', greatest(0, 2 - v_session_count), 'usage_id', v_id
  );
end;
$$;

create function public.assistant_refund(p_usage_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('caterfoodex.assistant_usage', 0));
  delete from private.assistant_usage where id = p_usage_id;
end;
$$;

revoke execute on function public.assistant_consume(uuid, uuid, text, int),
  public.assistant_refund(uuid) from public, anon, authenticated;
grant execute on function public.assistant_consume(uuid, uuid, text, int),
  public.assistant_refund(uuid) to service_role;

-- pg_cron is already used by the demo reset and the Data API limiter.
select cron.schedule('caterfoodex-assistant-cleanup', '17 * * * *', $job$
  select pg_advisory_xact_lock(hashtextextended('caterfoodex.assistant_usage', 0));
  with expired as (
    delete from private.assistant_usage
    where created_at < now() - interval '168 hours'
    returning session_id
  )
  insert into private.assistant_session_counts as c (session_id, expired_count)
  select session_id, count(*)::int from expired group by session_id
  on conflict (session_id) do update
    set expired_count = c.expired_count + excluded.expired_count;

  delete from private.assistant_session_counts c
  where not exists (select 1 from auth.sessions s where s.id = c.session_id);
$job$);
