-- Demo protection: row limits, seed backup, nightly reset via pg_cron.
-- This migration may run before the demo seed. It creates the backup structure;
-- docs/seed-demo.sql refreshes every seed_backup table after loading public data.

-- Row limits for tables writable directly by the demo account.
create or replace function public.check_demo_row_limit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit int;
  v_count bigint;
begin
  v_limit := case tg_table_name
    when 'categories' then 30
    when 'ingredients' then 300
    when 'dishes' then 150
    when 'dish_ingredients' then 2500
    when 'clients' then 200
    else null
  end;
  if v_limit is not null then
    execute format('select count(*) from public.%I', tg_table_name) into v_count;
    if v_count >= v_limit then
      raise exception 'Limit demo dla tabeli % wynosi %', tg_table_name, v_limit;
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_limit_categories before insert on public.categories
for each row execute function public.check_demo_row_limit();
create trigger trg_limit_ingredients before insert on public.ingredients
for each row execute function public.check_demo_row_limit();
create trigger trg_limit_dishes before insert on public.dishes
for each row execute function public.check_demo_row_limit();
create trigger trg_limit_dish_ingredients before insert on public.dish_ingredients
for each row execute function public.check_demo_row_limit();
create trigger trg_limit_clients before insert on public.clients
for each row execute function public.check_demo_row_limit();

-- Reset-source structure, invisible to API roles. In a migrations-then-seed flow
-- these tables start empty and docs/seed-demo.sql fills them at the end.
create schema if not exists seed_backup;
create table seed_backup.categories as select * from public.categories;
create table seed_backup.ingredients as select * from public.ingredients;
create table seed_backup.dishes as select * from public.dishes;
create table seed_backup.dish_ingredients as select * from public.dish_ingredients;
create table seed_backup.clients as select * from public.clients;
create table seed_backup.orders as select * from public.orders;
create table seed_backup.order_items as select * from public.order_items;

create or replace function public.reset_demo_data()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  truncate public.order_items, public.orders, public.dish_ingredients,
           public.dishes, public.ingredients, public.categories, public.clients;
  insert into public.categories select * from seed_backup.categories;
  insert into public.ingredients select * from seed_backup.ingredients;
  insert into public.dishes select * from seed_backup.dishes;
  insert into public.dish_ingredients select * from seed_backup.dish_ingredients;
  insert into public.clients select * from seed_backup.clients;
  insert into public.orders select * from seed_backup.orders;
  insert into public.order_items select * from seed_backup.order_items;
  perform setval('public.order_number_seq', 36);
end;
$$;

revoke execute on function public.check_demo_row_limit() from public, anon, authenticated;
revoke execute on function public.reset_demo_data() from public, anon, authenticated;

-- Order numbers continue after the seeded CF-2026-036.
select setval('public.order_number_seq', 36);

-- Nightly reset at 03:00 UTC.
create extension if not exists pg_cron;
do $$
begin
  perform cron.unschedule('caterfoodex-demo-reset');
exception when others then
  null;
end;
$$;
select cron.schedule('caterfoodex-demo-reset', '0 3 * * *', $$select public.reset_demo_data()$$);
