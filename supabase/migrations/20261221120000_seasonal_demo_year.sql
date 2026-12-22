-- Use the same calendar year for numbers issued by create_order and by the reset,
-- including the first hour of 1 January in Poland when UTC is still in December.
alter function public.next_order_number() set timezone = 'Europe/Warsaw';

create or replace function public.reset_demo_data()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set timezone = 'Europe/Warsaw'
as $$
declare
  v_today date := now()::date;
  v_year int := extract(year from v_today);
  -- Whole weeks preserve weekends. The calendar drifts by 1-2 days per year.
  v_days int := 364 * (v_year - 2026);
  v_count int;
begin
  -- Always take the template lock before locking public tables, as in the seed.
  lock table seed_backup.categories in access share mode;
  truncate public.order_items, public.orders, public.dish_ingredients,
           public.dishes, public.ingredients, public.categories, public.clients;
  insert into public.categories select * from seed_backup.categories;
  insert into public.ingredients select * from seed_backup.ingredients;
  insert into public.dishes select * from seed_backup.dishes;
  insert into public.dish_ingredients select * from seed_backup.dish_ingredients;
  insert into public.clients select * from seed_backup.clients;

  with events as (
    select o.*, o.event_date + v_days as event_day, uuid_send(o.id) as seed
    from seed_backup.orders o
    where o.event_date + v_days between make_date(v_year - 1, 1, 1) and v_today + 60
  ), bookings as (
    select e.*,
      case
        when status = 'cancelled' then 'cancelled'
        when event_day < v_today then 'done'
        when event_day <= v_today + 14 then 'confirmed'
        else (array['draft', 'quoted', 'confirmed'])[1 + get_byte(seed, 0) % 3]
      end::public.order_status as stage,
      -- Usually 10-45 days' notice. Distant bookings must already exist and
      -- have room for a quote and confirmation before today's midnight.
      (least(event_day - (10 + get_byte(seed, 1) % 36),
             v_today - (4 + get_byte(seed, 2) % 7))
       + time '08:00' + get_byte(seed, 3) * interval '2 minutes')::timestamptz as booked
    from events e
  ), history as (
    select b.*,
      row_number() over (partition by extract(year from booked) order by booked, id) as seq,
      case when stage <> 'draft' then booked + interval '1 day' end as quoted,
      case when stage in ('confirmed', 'done') then booked + interval '3 days' end as confirmed,
      case when stage = 'done' then
        (event_day + coalesce(event_time, time '12:00') + interval '3 hours')::timestamptz
      end as completed,
      case when stage = 'cancelled' then booked + interval '3 days' end as cancelled
    from bookings b
  )
  insert into public.orders (
    id, order_number, client_id, client_name, event_date, event_time, guest_count,
    target_fc_pct, delivery_price, status, notes, created_by,
    created_at, updated_at, quoted_at, confirmed_at, done_at, cancelled_at
  )
  select id, 'CF-' || to_char(booked, 'YYYY') || '-' || lpad(seq::text, 3, '0'),
         client_id, client_name, event_day, event_time, guest_count,
         target_fc_pct, delivery_price, stage, notes, created_by,
         booked, coalesce(completed, cancelled, confirmed, quoted, booked),
         quoted, confirmed, completed, cancelled
  from history;

  insert into public.order_items
  select i.* from seed_backup.order_items i
  join public.orders o on o.id = i.order_id;

  perform public.restore_demo_credentials();
  select count(*) into v_count from public.orders
  where created_at >= make_date(v_year, 1, 1);
  -- With no orders yet this year the first nextval must return 1.
  perform setval('public.order_number_seq', greatest(v_count, 1), v_count > 0);
end;
$$;

revoke execute on function public.reset_demo_data() from public, anon, authenticated;

select public.reset_demo_data();
