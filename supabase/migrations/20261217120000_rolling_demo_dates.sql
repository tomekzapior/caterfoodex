-- Rolling demo dates: the frozen seed describes the state as of 2026-07-18.
-- Every reset shifts order dates by the number of days that passed since then,
-- so the dashboard always shows recent results, upcoming events and a pipeline.
-- seed_backup stays untouched; only the copy written to public.orders is moved.

create or replace function public.reset_demo_data()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_days integer := (now() at time zone 'Europe/Warsaw')::date - date '2026-07-18';
  v_shift interval := make_interval(days => v_days);
begin
  truncate public.order_items, public.orders, public.dish_ingredients,
           public.dishes, public.ingredients, public.categories, public.clients;
  insert into public.categories select * from seed_backup.categories;
  insert into public.ingredients select * from seed_backup.ingredients;
  insert into public.dishes select * from seed_backup.dishes;
  insert into public.dish_ingredients select * from seed_backup.dish_ingredients;
  insert into public.clients select * from seed_backup.clients;
  insert into public.orders (
    id, order_number, client_id, client_name, event_date, event_time, guest_count,
    target_fc_pct, delivery_price, status, notes, created_by,
    created_at, updated_at, quoted_at, confirmed_at, done_at, cancelled_at
  )
  select
    id,
    'CF-' || to_char(created_at + v_shift, 'YYYY') || '-' || right(order_number, 3),
    client_id, client_name, event_date + v_days, event_time, guest_count,
    target_fc_pct, delivery_price, status, notes, created_by,
    created_at + v_shift, updated_at + v_shift, quoted_at + v_shift,
    confirmed_at + v_shift, done_at + v_shift, cancelled_at + v_shift
  from seed_backup.orders;
  insert into public.order_items select * from seed_backup.order_items;
  perform setval('public.order_number_seq', 36);
  perform public.restore_demo_credentials();
end;
$$;

revoke execute on function public.reset_demo_data() from public, anon, authenticated;

-- Apply immediately instead of waiting for the nightly job.
select public.reset_demo_data();
