-- Wycena zamówień, kontrola wersji i walidacja formularzy.
-- Nie zmieniamy historycznych kwot ani uprawnień przejściowych do kartotek.
-- NOT VALID chroni nowe zapisy także wtedy, gdy w demo pozostał starszy błędny wpis.
alter table public.orders add constraint orders_target_min check (target_fc_pct >= 1) not valid;
alter table public.order_items add constraint order_items_whole_quantity
  check (quantity = trunc(quantity)) not valid;

-- Reset wstawia ponownie te same identyfikatory i daty z szablonu.
-- Każde wstawienie dostaje świeżą wersję, także w obrębie jednej transakcji.
create function private.stamp_order_version() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  if tg_op = 'UPDATE' then
    new.updated_at := greatest(new.updated_at, old.updated_at + interval '1 microsecond');
  end if;
  return new;
end;
$$;
drop trigger trg_orders_touch on public.orders;
create trigger trg_orders_touch before insert or update on public.orders
for each row execute function private.stamp_order_version();

-- Blokada obejmuje też przejściowy bezpośredni zapis surowców i kategorii.
create function private.guard_units() returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_portion numeric;
begin
  if tg_table_name = 'ingredients' then
    if old.unit <> new.unit and exists (
      select 1 from public.dish_ingredients where ingredient_id = old.id
    ) then
      raise exception 'Nie można zmienić jednostki surowca użytego w recepturze. Dodaj nowy surowiec.';
    end if;
  elsif tg_table_name = 'categories' then
    if mod(new.default_portion_qty, 0.5) <> 0 and exists (
      select 1 from public.dishes where category_id = new.id and unit = 'piece'
    ) then
      raise exception 'Kategoria zawiera dania na sztuki. Podaj całe sztuki lub połówki.';
    end if;
  else
    if tg_op = 'UPDATE' and old.unit <> new.unit and exists (
      select 1 from public.order_items where dish_id = old.id
    ) then
      raise exception 'Nie można zmienić jednostki dania użytego w zamówieniu. Dodaj nowe danie.';
    end if;
    if new.unit = 'piece' then
      select default_portion_qty into v_portion from public.categories
      where id = new.category_id for share;
      if mod(v_portion, 0.5) <> 0 then
        raise exception 'Domyślna porcja kategorii dla dania na sztuki musi zawierać całe sztuki lub połówki.';
      end if;
    end if;
  end if;
  return new;
end;
$$;
create trigger trg_ingredient_unit before update of unit on public.ingredients
for each row execute function private.guard_units();
create trigger trg_dish_unit before insert or update of unit, category_id on public.dishes
for each row execute function private.guard_units();
create trigger trg_category_portion before update of default_portion_qty on public.categories
for each row execute function private.guard_units();

-- Dzielimy przed mnożeniem, jak w szablonie. Ustalona skala ilorazu
-- pozwala odtworzyć wynik w przeglądarce także przy ułamkach okresowych.
create function private.portion_price(
  p_cost numeric, p_yield numeric, p_portion numeric, p_target numeric, p_manual numeric
) returns table (unit_cost numeric, unit_price numeric)
language sql immutable set search_path = ''
as $$
  with portion as (
    select round(round(p_cost::numeric(44,30) / p_yield, 16) * p_portion, 4) as cost
  )
  select cost, coalesce(p_manual, round(cost::numeric(48,30) * 100 / p_target, 2)) from portion;
$$;

revoke execute on function private.stamp_order_version(), private.guard_units(),
  private.portion_price(numeric, numeric, numeric, numeric, numeric)
  from public, anon, authenticated, service_role;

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
  if (payload ->> 'default_portion_qty')::numeric <> round((payload ->> 'default_portion_qty')::numeric, 3) then
    raise exception 'Podaj porcję z dokładnością do trzech miejsc po przecinku';
  end if;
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
  if (payload ->> 'price')::numeric <> round((payload ->> 'price')::numeric, 4) then
    raise exception 'Podaj cenę z dokładnością do czterech miejsc po przecinku';
  end if;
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
  v_qty numeric;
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
  if (payload ->> 'yield_qty')::numeric <> round((payload ->> 'yield_qty')::numeric, 3) then
    return jsonb_build_object('error', 'Podaj uzysk z dokładnością do trzech miejsc po przecinku');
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
    if v_qty is null or v_qty <= 0 or v_qty <> round(v_qty, 4) then
      return jsonb_build_object('error', 'Podaj dodatnią ilość składnika z dokładnością do czterech miejsc po przecinku');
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
    insert into public.dishes (name, category_id, unit, yield_qty, is_active)
    values (
      trim(payload ->> 'name'),
      (payload ->> 'category_id')::uuid,
      (payload ->> 'unit')::public.unit_type,
      (payload ->> 'yield_qty')::numeric,
      coalesce((payload ->> 'is_active')::boolean, true)
    )
    returning id into v_dish_id;
  end if;

  insert into public.dish_ingredients (dish_id, ingredient_id, quantity)
  select v_dish_id, (row_data ->> 'ingredient_id')::uuid, (row_data ->> 'quantity')::numeric
  from jsonb_array_elements(payload -> 'recipe') as row_data;

  return jsonb_build_object('success', true, 'dish_id', v_dish_id);
exception when others then
  return jsonb_build_object('error', sqlerrm, 'code', sqlstate);
end;
$$;

create or replace function public.build_order_items(
  p_order_id uuid,
  p_items jsonb,
  p_target_fc_pct numeric
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_item_id uuid;
  v_dish_id uuid;
  v_dish public.dishes%rowtype;
  v_existing public.order_items%rowtype;
  v_has_existing boolean;
  v_previous_target numeric(5,2);
  v_portion numeric;
  v_qty numeric;
  v_manual numeric;
  v_fc_unit numeric(12,4);
  v_selling numeric(12,2);
  v_notes text;
  v_incomplete boolean;
  v_seen_ids uuid[] := array[]::uuid[];
  v_count int := 0;
begin
  if p_target_fc_pct is null or p_target_fc_pct < 1 or p_target_fc_pct > 100 then
    raise exception 'Docelowy food cost musi być w przedziale 1-100';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Zamówienie musi mieć co najmniej jedną pozycję';
  end if;

  select target_fc_pct into v_previous_target
  from public.orders
  where id = p_order_id;
  if not found then
    raise exception 'Zamówienie nie istnieje';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    begin
      v_dish_id := (v_item ->> 'dish_id')::uuid;
    exception when others then
      raise exception 'Pozycja ma nieprawidłowy identyfikator dania';
    end;

    v_item_id := null;
    if nullif(v_item ->> 'id', '') is not null then
      begin
        v_item_id := (v_item ->> 'id')::uuid;
      exception when others then
        raise exception 'Pozycja ma nieprawidłowy identyfikator';
      end;
    end if;

    v_has_existing := false;
    if v_item_id is not null then
      if v_item_id = any(v_seen_ids) then
        raise exception 'Ta sama pozycja występuje w zamówieniu więcej niż raz';
      end if;

      select * into v_existing
      from public.order_items
      where id = v_item_id and order_id = p_order_id
      for update;
      v_has_existing := found;

      if not v_has_existing then
        raise exception 'Pozycja zamówienia nie istnieje';
      end if;
      if v_existing.dish_id <> v_dish_id then
        raise exception 'Nie można podmienić dania w zapisanej pozycji';
      end if;
    end if;

    select * into v_dish from public.dishes where id = v_dish_id for share;
    if not found then
      raise exception 'Danie nie istnieje';
    end if;

    -- Zapisane pozycje zachowują koszt historyczny do jawnego przeliczenia.
    if not v_has_existing then
      if not v_dish.is_active then
        raise exception 'Danie % jest nieaktywne', v_dish.name;
      end if;

      select (not exists (
               select 1 from public.dish_ingredients di where di.dish_id = v_dish.id
             ))
          or exists (
               select 1 from public.dish_ingredients di
               where di.dish_id = v_dish.id and di.quantity <= 0
             )
          or exists (
               select 1
               from public.dish_ingredients di
               join public.ingredients i on i.id = di.ingredient_id
               where di.dish_id = v_dish.id and not i.is_active
             )
      into v_incomplete;

      if v_incomplete or v_dish.food_cost <= 0 then
        raise exception 'Danie % nie ma kompletnej receptury', v_dish.name;
      end if;
    end if;

    begin
      v_qty := (v_item ->> 'quantity')::numeric;
    exception when others then
      raise exception 'Pozycja % wymaga prawidłowej liczby porcji', v_dish.name;
    end;
    if v_qty is null or v_qty <= 0 or v_qty > 99999999 or v_qty <> trunc(v_qty) then
      raise exception 'Pozycja % wymaga dodatniej całkowitej liczby porcji', v_dish.name;
    end if;

    begin
      v_portion := coalesce(
        (v_item ->> 'portion_qty')::numeric,
        case when v_has_existing then v_existing.portion_qty else null end,
        (select c.default_portion_qty from public.categories c where c.id = v_dish.category_id),
        1
      );
    exception when others then
      raise exception 'Pozycja % wymaga prawidłowej wielkości porcji', v_dish.name;
    end;
    if v_portion is null or v_portion <= 0 or v_portion > 99999.999 or v_portion <> round(v_portion, 3) then
      raise exception 'Pozycja % wymaga dodatniej porcji do trzech miejsc po przecinku', v_dish.name;
    end if;
    if v_dish.unit = 'piece' and mod(v_portion, 0.5) <> 0 then
      raise exception 'Porcja dania na sztuki musi zawierać całe sztuki lub połówki';
    end if;

    begin
      if v_item ? 'manual_price_unit' then
        v_manual := nullif(v_item ->> 'manual_price_unit', '')::numeric;
      elsif v_has_existing then
        v_manual := v_existing.manual_price_unit;
      else
        v_manual := null;
      end if;
    exception when others then
      raise exception 'Cena ręczna pozycji % jest nieprawidłowa', v_dish.name;
    end;
    if v_manual is not null and (v_manual <= 0 or v_manual > 9999999999.99 or v_manual <> round(v_manual, 2)) then
      raise exception 'Cena ręczna pozycji % musi być dodatnia i mieć najwyżej dwa miejsca po przecinku', v_dish.name;
    end if;

    if v_item ? 'notes' then
      v_notes := nullif(v_item ->> 'notes', '');
    elsif v_has_existing then
      v_notes := v_existing.notes;
    else
      v_notes := null;
    end if;

    select unit_cost, unit_price into v_fc_unit, v_selling
    from private.portion_price(
      case when v_has_existing then v_existing.food_cost_unit else v_dish.food_cost end,
      case when v_has_existing then v_existing.portion_qty else v_dish.yield_qty end,
      v_portion, p_target_fc_pct, v_manual
    );
    if v_has_existing and v_manual is null and v_existing.manual_price_unit is null
       and p_target_fc_pct = v_previous_target and v_portion = v_existing.portion_qty then
      v_selling := v_existing.selling_price_unit;
    end if;
    if v_fc_unit <= 0 or v_selling <= 0 then
      raise exception 'Koszt i cena porcji muszą być dodatnie po zaokrągleniu';
    end if;
    -- Porównanie z podglądem nie daje klientowi prawa do ustalenia kosztu.
    if (v_item ->> 'expected_cost')::numeric <> v_fc_unit
       or (v_item ->> 'expected_price')::numeric <> v_selling
       or v_item ->> 'expected_unit' <> v_dish.unit::text then
      raise sqlstate 'CF001' using message = 'Wycena dania zmieniła się w międzyczasie. Zamknij okno i otwórz je ponownie.';
    end if;

    if v_has_existing then
      update public.order_items set
        quantity = v_qty,
        portion_qty = v_portion,
        food_cost_unit = v_fc_unit,
        selling_price_unit = v_selling,
        manual_price_unit = v_manual,
        notes = v_notes
      where id = v_existing.id;
      v_item_id := v_existing.id;
    else
      insert into public.order_items
        (order_id, dish_id, dish_name, quantity, portion_qty, food_cost_unit,
         selling_price_unit, manual_price_unit, notes)
      values
        (p_order_id, v_dish.id, v_dish.name, v_qty, v_portion, v_fc_unit,
         v_selling, v_manual, v_notes)
      returning id into v_item_id;
    end if;

    v_seen_ids := array_append(v_seen_ids, v_item_id);
    v_count := v_count + 1;
  end loop;

  delete from public.order_items
  where order_id = p_order_id and not (id = any(v_seen_ids));

  return v_count;
end;
$$;

create or replace function public.create_order(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client public.clients%rowtype;
  v_order_id uuid;
  v_number text;
  v_target numeric;
begin
  if auth.uid() is null then
    return jsonb_build_object('error', 'Brak autoryzacji');
  end if;
  if (select count(*) from public.orders) >= 500 then
    return jsonb_build_object('error', 'Limit demo: maksymalnie 500 zamówień');
  end if;

  select * into v_client from public.clients where id = (payload ->> 'client_id')::uuid;
  if not found or not v_client.is_active then
    return jsonb_build_object('error', 'Klient nie istnieje albo jest nieaktywny');
  end if;
  if (payload ->> 'event_date') is null then
    return jsonb_build_object('error', 'Data eventu jest wymagana');
  end if;

  v_target := coalesce((payload ->> 'target_fc_pct')::numeric, 30);
  if v_target < 1 or v_target > 100 or v_target <> round(v_target, 2) then
    return jsonb_build_object('error', 'Docelowy food cost musi być w przedziale 1-100% i mieć najwyżej dwa miejsca po przecinku');
  end if;
  if (payload ->> 'delivery_price')::numeric <> round((payload ->> 'delivery_price')::numeric, 2) then
    return jsonb_build_object('error', 'Podaj cenę dostawy z dokładnością do dwóch miejsc po przecinku');
  end if;

  v_number := public.next_order_number();

  insert into public.orders
    (order_number, client_id, client_name, event_date, event_time, guest_count,
     target_fc_pct, delivery_price, status, notes, created_by)
  values
    (v_number, v_client.id, v_client.name,
     (payload ->> 'event_date')::date,
     (payload ->> 'event_time')::time,
     (payload ->> 'guest_count')::int,
     v_target,
     coalesce((payload ->> 'delivery_price')::numeric, 0),
     'draft',
     nullif(payload ->> 'notes', ''),
     auth.uid())
  returning id into v_order_id;

  perform public.build_order_items(v_order_id, payload -> 'items', v_target);

  return jsonb_build_object('success', true, 'order_id', v_order_id, 'order_number', v_number);
exception when others then
  return jsonb_build_object('error', sqlerrm, 'code', sqlstate);
end;
$$;

-- Wersję sprawdzamy dopiero po uzyskaniu blokady wiersza.
create function private.lock_order(p_order_id uuid, p_expected_updated_at timestamptz)
returns public.orders
language plpgsql set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise sqlstate 'CF001' using message = 'Zamówienie nie istnieje';
  end if;
  if v_order.updated_at is distinct from p_expected_updated_at then
    raise sqlstate 'CF001' using message =
      'Zamówienie zmieniło się w międzyczasie. Zamknij okno i otwórz je ponownie.';
  end if;
  return v_order;
end;
$$;
revoke execute on function private.lock_order(uuid, timestamptz) from public, anon, authenticated, service_role;

-- Bez starej sygnatury nie można pominąć kontroli wersji.
drop function public.update_order(uuid, jsonb), public.update_order_notes(uuid, text),
  public.set_order_status(uuid, text), public.recalc_order_prices(uuid), public.delete_order(uuid);

create or replace function public.update_order(p_order_id uuid, payload jsonb, p_expected_updated_at timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_client public.clients%rowtype;
  v_target numeric;
  v_guest int;
  v_items jsonb;
begin
  if auth.uid() is null then
    return jsonb_build_object('error', 'Brak autoryzacji');
  end if;

  v_order := private.lock_order(p_order_id, p_expected_updated_at);
  if v_order.status not in ('draft', 'quoted') then
    return jsonb_build_object(
      'error',
      'Edycja finansów jest możliwa tylko dla szkicu i wycenionego'
    );
  end if;

  select * into v_client
  from public.clients
  where id = coalesce((payload ->> 'client_id')::uuid, v_order.client_id);
  if not found then
    return jsonb_build_object('error', 'Klient nie istnieje');
  end if;

  v_target := coalesce((payload ->> 'target_fc_pct')::numeric, v_order.target_fc_pct);
  if v_target < 1 or v_target > 100 or v_target <> round(v_target, 2) then
    return jsonb_build_object('error', 'Docelowy food cost musi być w przedziale 1-100% i mieć najwyżej dwa miejsca po przecinku');
  end if;
  if (payload ->> 'delivery_price')::numeric <> round((payload ->> 'delivery_price')::numeric, 2) then
    return jsonb_build_object('error', 'Podaj cenę dostawy z dokładnością do dwóch miejsc po przecinku');
  end if;

  v_guest := case
    when payload ? 'guest_count' then nullif(payload ->> 'guest_count', '')::int
    else v_order.guest_count
  end;
  if v_order.status in ('quoted', 'confirmed', 'done') and v_guest is null then
    return jsonb_build_object('error', 'Liczba gości jest wymagana dla tego statusu');
  end if;

  v_items := case when payload ? 'items' then payload -> 'items' else null end;

  -- Zmiana celu przelicza ceny automatyczne także przy zapisie samego nagłówka.
  if v_items is null and v_target <> v_order.target_fc_pct then
    select jsonb_agg(
      jsonb_build_object(
        'id', oi.id,
        'dish_id', oi.dish_id,
        'quantity', oi.quantity,
        'portion_qty', oi.portion_qty,
        'manual_price_unit', oi.manual_price_unit,
        'notes', oi.notes
      ) order by oi.id
    )
    into v_items
    from public.order_items oi
    where oi.order_id = p_order_id;
  end if;

  if v_items is not null then
    perform public.build_order_items(p_order_id, v_items, v_target);
  end if;

  update public.orders set
    client_id = v_client.id,
    client_name = v_client.name,
    event_date = coalesce((payload ->> 'event_date')::date, event_date),
    event_time = case
      when payload ? 'event_time' then nullif(payload ->> 'event_time', '')::time
      else event_time
    end,
    guest_count = v_guest,
    target_fc_pct = v_target,
    delivery_price = coalesce((payload ->> 'delivery_price')::numeric, delivery_price),
    notes = case when payload ? 'notes' then nullif(payload ->> 'notes', '') else notes end
  where id = p_order_id;

  return jsonb_build_object('success', true, 'order_id', p_order_id);
exception when others then
  return jsonb_build_object('error', sqlerrm, 'code', sqlstate);
end;
$$;

create or replace function public.update_order_notes(
  p_order_id uuid,
  p_internal_notes text, p_expected_updated_at timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  if auth.uid() is null then
    return jsonb_build_object('error', 'Brak autoryzacji');
  end if;
  if char_length(p_internal_notes) > 2000 then
    return jsonb_build_object('error', 'Notatki mogą mieć maksymalnie 2000 znaków');
  end if;
  v_order := private.lock_order(p_order_id, p_expected_updated_at);

  update public.orders
  set notes = nullif(btrim(p_internal_notes), '')
  where id = p_order_id;

  return jsonb_build_object('success', true, 'order_id', p_order_id);
exception when others then
  return jsonb_build_object('error', sqlerrm, 'code', sqlstate);
end;
$$;

create or replace function public.set_order_status(p_order_id uuid, p_new_status text, p_expected_updated_at timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_new public.order_status;
  v_allowed boolean;
begin
  if auth.uid() is null then
    return jsonb_build_object('error', 'Brak autoryzacji');
  end if;

  begin
    v_new := p_new_status::public.order_status;
  exception when others then
    return jsonb_build_object('error', 'Nieznany status');
  end;

  v_order := private.lock_order(p_order_id, p_expected_updated_at);

  v_allowed := (v_order.status = 'draft' and v_new = 'quoted')
            or (v_order.status = 'quoted' and v_new in ('confirmed', 'cancelled'))
            or (v_order.status = 'confirmed' and v_new in ('done', 'cancelled'));
  if not v_allowed then
    return jsonb_build_object(
      'error',
      format('Przejście %s -> %s jest niedozwolone', v_order.status, v_new)
    );
  end if;

  if v_new in ('quoted', 'confirmed', 'done') and v_order.guest_count is null then
    return jsonb_build_object('error', 'Podaj liczbę gości przed zmianą statusu');
  end if;
  if not exists (select 1 from public.order_items where order_id = p_order_id) then
    return jsonb_build_object('error', 'Zamówienie bez pozycji nie może zmienić statusu');
  end if;

  update public.orders set
    status = v_new,
    quoted_at = case when v_new = 'quoted' then now() else quoted_at end,
    confirmed_at = case when v_new = 'confirmed' then now() else confirmed_at end,
    done_at = case when v_new = 'done' then now() else done_at end,
    cancelled_at = case when v_new = 'cancelled' then now() else cancelled_at end
  where id = p_order_id;

  return jsonb_build_object('success', true, 'status', v_new);
exception when others then
  return jsonb_build_object('error', sqlerrm, 'code', sqlstate);
end;
$$;

create or replace function public.recalc_order_prices(p_order_id uuid, p_expected_updated_at timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_invalid_dish text;
  v_updated int;
begin
  if auth.uid() is null then
    return jsonb_build_object('error', 'Brak autoryzacji');
  end if;

  v_order := private.lock_order(p_order_id, p_expected_updated_at);
  if v_order.status not in ('draft', 'quoted') then
    return jsonb_build_object('error', 'Przeliczyć można tylko szkic i wycenione');
  end if;
  if not exists (select 1 from public.order_items where order_id = p_order_id) then
    return jsonb_build_object('error', 'Zamówienie nie ma pozycji do przeliczenia');
  end if;

  perform pg_advisory_xact_lock(hashtextextended('caterfoodex.food_cost', 0));
  select d.name into v_invalid_dish
  from public.order_items oi
  join public.dishes d on d.id = oi.dish_id
  where oi.order_id = p_order_id
    and (
      not d.is_active
      or d.food_cost <= 0
      or not exists (
        select 1 from public.dish_ingredients di where di.dish_id = d.id
      )
      or exists (
        select 1 from public.dish_ingredients di
        where di.dish_id = d.id and di.quantity <= 0
      )
      or exists (
        select 1
        from public.dish_ingredients di
        join public.ingredients i on i.id = di.ingredient_id
        where di.dish_id = d.id and not i.is_active
      )
    )
  limit 1;

  if found then
    return jsonb_build_object(
      'error',
      format('Danie %s jest nieaktywne albo nie ma kompletnej receptury', v_invalid_dish)
    );
  end if;

  with prices as (
    select oi.id, p.unit_cost, p.unit_price
    from public.order_items oi
    join public.dishes d on d.id = oi.dish_id
    cross join lateral private.portion_price(
      d.food_cost, d.yield_qty, oi.portion_qty, v_order.target_fc_pct, oi.manual_price_unit
    ) p
    where oi.order_id = p_order_id
  )
  update public.order_items oi set
    food_cost_unit = p.unit_cost, selling_price_unit = p.unit_price
  from prices p where oi.id = p.id
    and (oi.food_cost_unit, oi.selling_price_unit) is distinct from (p.unit_cost, p.unit_price);
  get diagnostics v_updated = row_count;
  if v_updated > 0 then
    if exists (select 1 from public.order_items where order_id = p_order_id
               and (food_cost_unit <= 0 or selling_price_unit <= 0)) then
      raise exception 'Koszt i cena porcji muszą być dodatnie po zaokrągleniu';
    end if;
    update public.orders set updated_at = clock_timestamp() where id = p_order_id;
  end if;

  return jsonb_build_object('success', true, 'updated_items', v_updated);
exception when others then
  return jsonb_build_object('error', sqlerrm, 'code', sqlstate);
end;
$$;

create or replace function public.delete_order(p_order_id uuid, p_expected_updated_at timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  if auth.uid() is null then
    return jsonb_build_object('error', 'Brak autoryzacji');
  end if;

  v_order := private.lock_order(p_order_id, p_expected_updated_at);
  if v_order.status <> 'draft' then
    return jsonb_build_object('error', 'Usunąć można tylko szkic; resztę się anuluje');
  end if;

  delete from public.orders where id = p_order_id;
  return jsonb_build_object('success', true);
exception when others then
  return jsonb_build_object('error', sqlerrm, 'code', sqlstate);
end;
$$;

revoke execute on function public.update_order(uuid, jsonb, timestamptz),
  public.update_order_notes(uuid, text, timestamptz), public.set_order_status(uuid, text, timestamptz),
  public.recalc_order_prices(uuid, timestamptz), public.delete_order(uuid, timestamptz)
  from public, anon, service_role;
grant execute on function public.update_order(uuid, jsonb, timestamptz),
  public.update_order_notes(uuid, text, timestamptz), public.set_order_status(uuid, text, timestamptz),
  public.recalc_order_prices(uuid, timestamptz), public.delete_order(uuid, timestamptz)
  to authenticated;
notify pgrst, 'reload schema';
