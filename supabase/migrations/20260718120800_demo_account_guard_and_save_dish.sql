-- Audit follow-up:
-- 1. Shared demo account can be hijacked via auth updateUser (password change).
--    GoTrue has no hook to block it on this plan, so a pg_cron job restores the
--    demo credentials every 10 minutes (and the nightly reset does the same).
-- 2. Dish + recipe writes were two separate requests; save_dish makes them atomic.

create or replace function public.restore_demo_credentials()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update auth.users
  set encrypted_password = extensions.crypt('CaterDemo2026', extensions.gen_salt('bf')),
      email_change = '',
      email_change_token_new = '',
      email_change_token_current = '',
      phone_change = '',
      banned_until = null
  where email = 'demo@caterfoodex.pl';
end;
$$;

revoke execute on function public.restore_demo_credentials() from public, anon, authenticated;

do $$
begin
  perform cron.unschedule('caterfoodex-demo-credentials');
exception when others then
  null;
end;
$$;
select cron.schedule('caterfoodex-demo-credentials', '*/10 * * * *',
  $$select public.restore_demo_credentials()$$);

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
  perform public.restore_demo_credentials();
end;
$$;

revoke execute on function public.reset_demo_data() from public, anon, authenticated;

-- Atomic dish + recipe write. payload:
-- { id?: uuid, name, category_id, unit, yield_qty, is_active?, recipe: [{ingredient_id, quantity}] }
create or replace function public.save_dish(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_dish_id uuid;
  v_row jsonb;
  v_qty numeric;
begin
  if auth.uid() is null then
    return jsonb_build_object('error', 'Brak autoryzacji');
  end if;

  if coalesce(trim(payload ->> 'name'), '') = '' then
    return jsonb_build_object('error', 'Podaj nazwę dania');
  end if;
  if (payload ->> 'yield_qty')::numeric is null or (payload ->> 'yield_qty')::numeric <= 0 then
    return jsonb_build_object('error', 'Uzysk receptury musi być większy od zera');
  end if;
  if payload -> 'recipe' is null or jsonb_typeof(payload -> 'recipe') <> 'array' then
    return jsonb_build_object('error', 'Receptura ma nieprawidłowy format');
  end if;

  for v_row in select * from jsonb_array_elements(payload -> 'recipe') loop
    v_qty := (v_row ->> 'quantity')::numeric;
    if v_qty is null or v_qty <= 0 then
      return jsonb_build_object('error', 'Każdy składnik potrzebuje ilości większej od zera');
    end if;
    if not exists (select 1 from public.ingredients i where i.id = (v_row ->> 'ingredient_id')::uuid) then
      return jsonb_build_object('error', 'Składnik receptury nie istnieje');
    end if;
  end loop;

  if payload ->> 'id' is not null then
    v_dish_id := (payload ->> 'id')::uuid;
    update public.dishes set
      name = trim(payload ->> 'name'),
      category_id = (payload ->> 'category_id')::uuid,
      unit = (payload ->> 'unit')::public.unit_type,
      yield_qty = (payload ->> 'yield_qty')::numeric,
      is_active = coalesce((payload ->> 'is_active')::boolean, is_active)
    where id = v_dish_id;
    if not found then
      return jsonb_build_object('error', 'Danie nie istnieje');
    end if;
    delete from public.dish_ingredients where dish_id = v_dish_id;
  else
    insert into public.dishes (name, category_id, unit, yield_qty)
    values (
      trim(payload ->> 'name'),
      (payload ->> 'category_id')::uuid,
      (payload ->> 'unit')::public.unit_type,
      (payload ->> 'yield_qty')::numeric
    )
    returning id into v_dish_id;
  end if;

  insert into public.dish_ingredients (dish_id, ingredient_id, quantity)
  select v_dish_id, (row_data ->> 'ingredient_id')::uuid, (row_data ->> 'quantity')::numeric
  from jsonb_array_elements(payload -> 'recipe') as row_data;

  return jsonb_build_object('success', true, 'dish_id', v_dish_id);
exception when others then
  return jsonb_build_object('error', sqlerrm);
end;
$$;

revoke execute on function public.save_dish(jsonb) from public, anon;
grant execute on function public.save_dish(jsonb) to authenticated;
