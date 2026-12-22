-- Internal functions and triggers: profile bootstrap, food cost recalculation, updated_at.

-- Profile row for every new auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.email))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- dishes.food_cost is derived data, maintained only here.
create or replace function public.recalc_dish_food_cost(p_dish_id uuid)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update public.dishes d
  set food_cost = coalesce((
    select sum(di.quantity * i.price)
    from public.dish_ingredients di
    join public.ingredients i on i.id = di.ingredient_id
    where di.dish_id = p_dish_id
  ), 0)
  where d.id = p_dish_id;
$$;

create or replace function public.trg_recalc_after_recipe_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' or tg_op = 'UPDATE' then
    perform public.recalc_dish_food_cost(new.dish_id);
  end if;
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and old.dish_id is distinct from new.dish_id) then
    perform public.recalc_dish_food_cost(old.dish_id);
  end if;
  return coalesce(new, old);
end;
$$;

create trigger trg_dish_ingredients_recalc
after insert or update or delete on public.dish_ingredients
for each row execute function public.trg_recalc_after_recipe_change();

create or replace function public.trg_recalc_after_price_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.recalc_dish_food_cost(di.dish_id)
  from (select distinct dish_id from public.dish_ingredients where ingredient_id = new.id) di;
  return new;
end;
$$;

create trigger trg_ingredients_price_recalc
after update of price on public.ingredients
for each row
when (old.price is distinct from new.price)
execute function public.trg_recalc_after_price_change();

create or replace function public.trg_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_orders_touch before update on public.orders
for each row execute function public.trg_touch_updated_at();

create trigger trg_ingredients_touch before update on public.ingredients
for each row execute function public.trg_touch_updated_at();
