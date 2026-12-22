-- Trzy pytania do asystenta na jedną sesję zamiast dwóch.
-- Dzienny limit łączny (250) przekazuje funkcja Edge, limit 6 pytań z jednej sieci bez zmian.

alter table private.assistant_session_counts
  drop constraint if exists assistant_session_counts_expired_count_check;
alter table private.assistant_session_counts
  add constraint assistant_session_counts_expired_count_check check (expired_count between 1 and 3);

create or replace function public.assistant_consume(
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

  if v_session_count >= 3 then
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
    'remaining_session', greatest(0, 3 - v_session_count), 'usage_id', v_id
  );
end;
$$;

revoke execute on function public.assistant_consume(uuid, uuid, text, int) from public, anon, authenticated;
grant execute on function public.assistant_consume(uuid, uuid, text, int) to service_role;
