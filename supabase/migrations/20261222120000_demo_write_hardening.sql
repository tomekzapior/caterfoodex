-- Konto demo odczytuje dane wspólne. Zapisy przechodzą przez funkcje.
revoke create on schema public from public, anon, authenticated;
revoke all on public.profiles, public.categories, public.ingredients, public.dishes,
  public.dish_ingredients, public.clients, public.orders, public.order_items
  from public, anon, authenticated;
revoke all on sequence public.order_number_seq from public, anon, authenticated;
revoke update (full_name) on public.profiles from public, anon, authenticated;
revoke insert (name, category_id, unit, yield_qty, is_active),
       update (name, category_id, unit, yield_qty, is_active)
  on public.dishes from public, anon, authenticated;
grant select on public.profiles, public.categories, public.ingredients, public.dishes,
  public.dish_ingredients, public.clients, public.orders, public.order_items
  to authenticated;

drop policy if exists profiles_update_own on public.profiles;
alter policy profiles_select on public.profiles using (id = (select auth.uid()));
drop policy if exists categories_insert on public.categories;
drop policy if exists categories_update on public.categories;
drop policy if exists ingredients_insert on public.ingredients;
drop policy if exists ingredients_update on public.ingredients;
drop policy if exists dishes_insert on public.dishes;
drop policy if exists dishes_update on public.dishes;
drop policy if exists dish_ingredients_insert on public.dish_ingredients;
drop policy if exists dish_ingredients_update on public.dish_ingredients;
drop policy if exists dish_ingredients_delete on public.dish_ingredients;
drop policy if exists clients_insert on public.clients;
drop policy if exists clients_update on public.clients;

revoke all on schema seed_backup from public, anon, authenticated;
revoke all on all tables in schema seed_backup from public, anon, authenticated;
alter table private.write_rate_limits enable row level security;

-- Rok zdarzenia i początek kolejnego roku muszą mieścić się w czterech cyfrach.
-- PostgreSQL uznaje numeric 'NaN' za większe od zwykłych liczb.
alter table public.orders
  drop constraint if exists orders_demo_event_date,
  drop constraint if exists orders_demo_delivery,
  add constraint orders_demo_event_date check (event_date between date '1000-01-01' and date '9998-12-31'),
  add constraint orders_demo_delivery check (delivery_price <> 'NaN'::numeric);
alter table public.order_items
  drop constraint if exists order_items_demo_numbers,
  add constraint order_items_demo_numbers check (
    quantity <> 'NaN'::numeric and portion_qty <> 'NaN'::numeric
    and manual_price_unit is distinct from 'NaN'::numeric
    and food_cost_unit <> 'NaN'::numeric and selling_price_unit <> 'NaN'::numeric
  );

-- Ten sam licznik dla całej tabeli. Po blokadzie osobne zapytanie widzi poprzedni zapis.
create or replace function public.check_demo_row_limit()
returns trigger
language plpgsql security definer set search_path = ''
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
    when 'orders' then 500
  end;
  perform pg_advisory_xact_lock(hashtextextended('caterfoodex.limit.' || tg_table_name, 0));
  execute format('select count(*) from public.%I', tg_table_name) into v_count;
  if v_count >= v_limit then
    if tg_table_name = 'orders' then
      raise exception 'Limit demo: maksymalnie 500 zamówień';
    end if;
    raise exception 'Limit demo dla tabeli % wynosi %', tg_table_name, v_limit;
  end if;
  return new;
end;
$$;

-- Kontrola w create_order jest wstępna. Tu następuje ostateczna decyzja pod blokadą.
drop trigger if exists trg_limit_orders on public.orders;
create trigger trg_limit_orders before insert on public.orders
for each row execute function public.check_demo_row_limit();

-- Nieudane zapisy też zużywają numery. Od 1000 lpad obcinał końcówkę.
create or replace function public.next_order_number()
returns text
language sql security definer set search_path = '' set timezone = 'Europe/Warsaw'
as $$
  select 'CF-' || to_char(now(), 'YYYY') || '-' || lpad(n, greatest(3, length(n)), '0')
  from (select nextval('public.order_number_seq')::text as n) s;
$$;

-- Odrzuć pola techniczne, tablice i błędne typy przed uzupełnieniem rekordu.
create or replace function private.check_demo_input(payload jsonb, fields jsonb)
returns void
language plpgsql set search_path = ''
as $$
begin
  if jsonb_typeof(payload) is distinct from 'object' or payload = '{}'::jsonb then
    raise exception 'Nieprawidłowe dane zapisu';
  end if;
  if exists (
    select 1 from jsonb_each(payload) as p(field, val)
    where not (fields ? field)
       or jsonb_typeof(val) not in ('null', fields ->> field)
  ) then
    raise exception 'Nieprawidłowe pole lub typ danych';
  end if;
end;
$$;
revoke all on function private.check_demo_input(jsonb, jsonb) from public, anon, authenticated, service_role;

-- p_id = null tworzy rekord. Przy edycji pominięte pola zachowują wartość.
create or replace function public.save_client(payload jsonb, p_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.clients%rowtype;
  v_sum int;
begin
  if auth.uid() is null then raise exception 'Brak autoryzacji'; end if;
  perform private.check_demo_input(payload, '{
    "name":"string", "nip":"string", "email":"string", "phone":"string",
    "address":"string", "notes":"string", "is_active":"boolean"
  }');
  if p_id is null then
    v.is_active := true;
  else
    select * into v from public.clients where id = p_id for update;
    if not found then raise exception 'Klient nie istnieje'; end if;
  end if;
  v := jsonb_populate_record(v, payload);
  if payload ? 'name' then v.name := btrim(v.name); end if;
  if v.name is null or v.name !~ '[^[:space:]]' then raise exception 'Podaj nazwę klienta'; end if;
  if v.is_active is null then raise exception 'Nieprawidłowy status klienta'; end if;
  if payload ? 'nip' and v.nip is not null then
    if v.nip !~ '^[0-9]{10}$' or v.nip = repeat(left(v.nip, 1), 10) then
      raise exception 'NIP jest nieprawidłowy';
    end if;
    select sum(w * substr(v.nip, i::int, 1)::int) into v_sum
    from unnest(array[6,5,7,2,3,4,5,6,7]) with ordinality as weights(w, i);
    if v_sum % 11 <> right(v.nip, 1)::int then raise exception 'NIP jest nieprawidłowy'; end if;
  end if;
  if p_id is null then
    insert into public.clients (name, nip, email, phone, address, notes, is_active)
    values (v.name, v.nip, v.email, v.phone, v.address, v.notes, v.is_active)
    returning * into v;
  else
    update public.clients set name = v.name, nip = v.nip, email = v.email, phone = v.phone,
      address = v.address, notes = v.notes, is_active = v.is_active
    where id = p_id returning * into v;
  end if;
  return to_jsonb(v);
end;
$$;

create or replace function public.save_category(payload jsonb, p_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.categories%rowtype;
begin
  if auth.uid() is null then raise exception 'Brak autoryzacji'; end if;
  perform private.check_demo_input(payload, '{
    "name":"string", "color":"string", "sort_order":"number", "default_portion_qty":"number"
  }');
  if p_id is null then
    v.sort_order := 0;
  else
    select * into v from public.categories where id = p_id for update;
    if not found then raise exception 'Kategoria nie istnieje'; end if;
  end if;
  v := jsonb_populate_record(v, payload);
  if payload ? 'name' then v.name := btrim(v.name); end if;
  if v.name is null or v.name !~ '[^[:space:]]' then raise exception 'Podaj nazwę kategorii'; end if;
  if v.default_portion_qty <= 0 or v.default_portion_qty = 'NaN'::numeric then
    raise exception 'Domyślna porcja musi być liczbą większą od zera';
  end if;
  if p_id is null then
    insert into public.categories (name, color, sort_order, default_portion_qty)
    values (v.name, v.color, v.sort_order, v.default_portion_qty)
    returning * into v;
  else
    update public.categories set name = v.name, color = v.color, sort_order = v.sort_order,
      default_portion_qty = v.default_portion_qty
    where id = p_id returning * into v;
  end if;
  return to_jsonb(v);
end;
$$;

create or replace function public.save_ingredient(payload jsonb, p_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.ingredients%rowtype;
begin
  if auth.uid() is null then raise exception 'Brak autoryzacji'; end if;
  perform private.check_demo_input(payload, '{
    "name":"string", "unit":"string", "price":"number", "is_active":"boolean"
  }');
  if (payload ->> 'price')::numeric < 0 then raise exception 'Cena musi być liczbą nieujemną'; end if;
  if p_id is null then
    v.is_active := true;
  else
    -- Cena i receptura przeliczają ten sam koszt dania.
    perform pg_advisory_xact_lock(hashtextextended('caterfoodex.food_cost', 0));
    select * into v from public.ingredients where id = p_id for update;
    if not found then raise exception 'Surowiec nie istnieje'; end if;
  end if;
  v := jsonb_populate_record(v, payload);
  if payload ? 'name' then v.name := btrim(v.name); end if;
  if v.name is null or v.name !~ '[^[:space:]]' then raise exception 'Podaj nazwę surowca'; end if;
  if v.price is null or v.price = 'NaN'::numeric then raise exception 'Cena musi być liczbą nieujemną'; end if;
  if p_id is null then
    insert into public.ingredients (name, unit, price, is_active)
    values (v.name, v.unit, v.price, v.is_active)
    returning * into v;
  else
    update public.ingredients set name = v.name, unit = v.unit, price = v.price, is_active = v.is_active
    where id = p_id returning * into v;
  end if;
  return to_jsonb(v);
end;
$$;

create or replace function public.save_dish(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dish_id uuid;
  v_row jsonb;
  v_qty numeric(10,4);
begin
  if auth.uid() is null then
    return jsonb_build_object('error', 'Brak autoryzacji');
  end if;

  perform private.check_demo_input(payload, '{
    "id":"string", "name":"string", "category_id":"string", "unit":"string",
    "yield_qty":"number", "is_active":"boolean", "recipe":"array"
  }');
  if coalesce(payload ->> 'name', '') !~ '[^[:space:]]' then
    return jsonb_build_object('error', 'Podaj nazwę dania');
  end if;
  if (payload ->> 'yield_qty')::numeric is null or (payload ->> 'yield_qty')::numeric <= 0 then
    return jsonb_build_object('error', 'Uzysk receptury musi być większy od zera');
  end if;
  if payload -> 'recipe' is null or jsonb_typeof(payload -> 'recipe') <> 'array' then
    return jsonb_build_object('error', 'Receptura ma nieprawidłowy format');
  end if;

  -- Pusta receptura ma w Kuchni status „brak”. Do zamówienia trafi dopiero po uzupełnieniu.
  if jsonb_array_length(payload -> 'recipe') > 300 then
    return jsonb_build_object('error', 'Receptura może mieć maksymalnie 300 różnych surowców');
  end if;
  for v_row in select * from jsonb_array_elements(payload -> 'recipe') loop
    perform private.check_demo_input(v_row, '{"ingredient_id":"string", "quantity":"number"}');
    v_qty := (v_row ->> 'quantity')::numeric;
    if v_qty is null or v_qty <= 0 then
      return jsonb_build_object('error', 'Każdy składnik potrzebuje ilości większej od zera');
    end if;
    if not exists (select 1 from public.ingredients i where i.id = (v_row ->> 'ingredient_id')::uuid) then
      return jsonb_build_object('error', 'Składnik receptury nie istnieje');
    end if;
  end loop;

  perform pg_advisory_xact_lock(hashtextextended('caterfoodex.food_cost', 0));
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

-- Istniejące funkcje używają pełnych nazw obiektów.
alter function public.create_order(jsonb) set search_path = '';
alter function public.update_order(uuid, jsonb) set search_path = '';
alter function public.update_order_notes(uuid, text) set search_path = '';
alter function public.set_order_status(uuid, text) set search_path = '';
alter function public.delete_order(uuid) set search_path = '';
alter function public.recalc_order_prices(uuid) set search_path = '';
alter function public.build_order_items(uuid, jsonb, numeric) set search_path = '';
alter function public.check_order_item_limits() set search_path = '';
alter function public.handle_new_user() set search_path = '';
alter function public.recalc_dish_food_cost(uuid) set search_path = '';
alter function public.trg_recalc_after_recipe_change() set search_path = '';
alter function public.trg_recalc_after_price_change() set search_path = '';
alter function public.trg_touch_updated_at() set search_path = '';
alter function public.restore_demo_credentials() set search_path = '';
alter function public.reset_demo_data() set search_path = '';

revoke execute on function public.next_order_number(), public.build_order_items(uuid, jsonb, numeric),
  public.check_order_item_limits(), public.check_demo_row_limit(), public.handle_new_user(),
  public.recalc_dish_food_cost(uuid), public.trg_recalc_after_recipe_change(),
  public.trg_recalc_after_price_change(), public.trg_touch_updated_at(),
  public.restore_demo_credentials(), public.reset_demo_data()
  from public, anon, authenticated, service_role;

revoke execute on function public.save_client(jsonb, uuid), public.save_category(jsonb, uuid),
  public.save_ingredient(jsonb, uuid), public.save_dish(jsonb), public.create_order(jsonb),
  public.update_order(uuid, jsonb), public.update_order_notes(uuid, text),
  public.set_order_status(uuid, text), public.delete_order(uuid), public.recalc_order_prices(uuid)
  from public, anon, service_role;
grant execute on function public.save_client(jsonb, uuid), public.save_category(jsonb, uuid),
  public.save_ingredient(jsonb, uuid), public.save_dish(jsonb), public.create_order(jsonb),
  public.update_order(uuid, jsonb), public.update_order_notes(uuid, text),
  public.set_order_status(uuid, text), public.delete_order(uuid), public.recalc_order_prices(uuid)
  to authenticated;

-- Anonimowe żądanie Data API kończy się już na kontroli wstępnej. Auth działa osobno.
revoke execute on function public.check_write_rate_limit() from public, anon;
notify pgrst, 'reload schema';
