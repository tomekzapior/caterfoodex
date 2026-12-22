-- Etap 3 follow-up: preserve quote snapshots during normal edits and tighten order invariants.
-- This migration is intentionally additive/idempotent; it replaces RPC bodies without
-- rewriting the original migration and adds one narrow RPC for internal notes.

create or replace function public.build_order_items(
  p_order_id uuid,
  p_items jsonb,
  p_target_fc_pct numeric
)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item jsonb;
  v_item_id uuid;
  v_dish_id uuid;
  v_dish public.dishes%rowtype;
  v_existing public.order_items%rowtype;
  v_has_existing boolean;
  v_previous_target numeric(5,2);
  v_portion numeric(8,3);
  v_qty numeric(10,2);
  v_manual numeric(12,2);
  v_fc_unit numeric(12,4);
  v_selling numeric(12,2);
  v_notes text;
  v_incomplete boolean;
  v_seen_ids uuid[] := array[]::uuid[];
  v_count int := 0;
begin
  if p_target_fc_pct is null or p_target_fc_pct <= 0 or p_target_fc_pct > 100 then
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

    select * into v_dish from public.dishes where id = v_dish_id;
    if not found then
      raise exception 'Danie nie istnieje';
    end if;

    -- Existing rows keep their commercial snapshot. Current recipe validation is
    -- required only when a new row enters the quote and during explicit recalc.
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
    if v_qty is null or v_qty <= 0 then
      raise exception 'Pozycja % wymaga dodatniej liczby porcji', v_dish.name;
    end if;

    begin
      v_portion := coalesce(
        (v_item ->> 'portion_qty')::numeric,
        case when v_has_existing then v_existing.portion_qty else null end,
        (select c.default_portion_qty from public.categories c where c.id = v_dish.category_id)
      );
    exception when others then
      raise exception 'Pozycja % wymaga prawidłowej wielkości porcji', v_dish.name;
    end;
    if v_portion is null or v_portion <= 0 then
      raise exception 'Pozycja % wymaga wielkości porcji', v_dish.name;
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
    if v_manual is not null and v_manual <= 0 then
      raise exception 'Cena ręczna pozycji % musi być dodatnia', v_dish.name;
    end if;

    if v_item ? 'notes' then
      v_notes := nullif(v_item ->> 'notes', '');
    elsif v_has_existing then
      v_notes := v_existing.notes;
    else
      v_notes := null;
    end if;

    if v_has_existing then
      -- Scale the historical unit-cost basis when the portion changes. This keeps
      -- ingredient-price changes out of a normal edit while retaining correct units.
      if v_portion = v_existing.portion_qty then
        v_fc_unit := v_existing.food_cost_unit;
      else
        v_fc_unit := round(
          (v_existing.food_cost_unit / v_existing.portion_qty) * v_portion,
          4
        );
      end if;
    else
      v_fc_unit := round(v_dish.food_cost / v_dish.yield_qty * v_portion, 4);
    end if;

    if v_manual is not null then
      v_selling := v_manual;
    elsif v_has_existing
      and v_existing.manual_price_unit is null
      and p_target_fc_pct = v_previous_target
      and v_portion = v_existing.portion_qty then
      v_selling := v_existing.selling_price_unit;
    else
      v_selling := round(v_fc_unit / (p_target_fc_pct / 100), 2);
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

create or replace function public.update_order(p_order_id uuid, payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.orders%rowtype;
  v_client public.clients%rowtype;
  v_target numeric(5,2);
  v_guest int;
  v_items jsonb;
begin
  if auth.uid() is null then
    return jsonb_build_object('error', 'Brak autoryzacji');
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;
  if not found then
    return jsonb_build_object('error', 'Zamówienie nie istnieje');
  end if;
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
  if v_target <= 0 or v_target > 100 then
    return jsonb_build_object('error', 'Docelowy food cost musi być w przedziale 1-100');
  end if;

  v_guest := case
    when payload ? 'guest_count' then nullif(payload ->> 'guest_count', '')::int
    else v_order.guest_count
  end;
  if v_order.status in ('quoted', 'confirmed', 'done') and v_guest is null then
    return jsonb_build_object('error', 'Liczba gości jest wymagana dla tego statusu');
  end if;

  v_items := case when payload ? 'items' then payload -> 'items' else null end;

  -- A target change always reprices automatic rows, even if a caller omitted items.
  -- The generated payload carries persisted ids, so build_order_items uses snapshots.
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
  return jsonb_build_object('error', sqlerrm);
end;
$$;

create or replace function public.update_order_notes(
  p_order_id uuid,
  p_internal_notes text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('error', 'Brak autoryzacji');
  end if;
  if char_length(p_internal_notes) > 2000 then
    return jsonb_build_object('error', 'Notatki mogą mieć maksymalnie 2000 znaków');
  end if;
  if not exists (select 1 from public.orders where id = p_order_id) then
    return jsonb_build_object('error', 'Zamówienie nie istnieje');
  end if;

  update public.orders
  set notes = nullif(btrim(p_internal_notes), '')
  where id = p_order_id;

  return jsonb_build_object('success', true, 'order_id', p_order_id);
exception when others then
  return jsonb_build_object('error', sqlerrm);
end;
$$;

create or replace function public.set_order_status(p_order_id uuid, p_new_status text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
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

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;
  if not found then
    return jsonb_build_object('error', 'Zamówienie nie istnieje');
  end if;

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
  return jsonb_build_object('error', sqlerrm);
end;
$$;

create or replace function public.recalc_order_prices(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.orders%rowtype;
  v_invalid_dish text;
  v_updated int;
begin
  if auth.uid() is null then
    return jsonb_build_object('error', 'Brak autoryzacji');
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;
  if not found then
    return jsonb_build_object('error', 'Zamówienie nie istnieje');
  end if;
  if v_order.status not in ('draft', 'quoted') then
    return jsonb_build_object('error', 'Przeliczyć można tylko szkic i wycenione');
  end if;
  if not exists (select 1 from public.order_items where order_id = p_order_id) then
    return jsonb_build_object('error', 'Zamówienie nie ma pozycji do przeliczenia');
  end if;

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

  update public.order_items oi set
    food_cost_unit = round(d.food_cost / d.yield_qty * oi.portion_qty, 4),
    selling_price_unit = coalesce(
      oi.manual_price_unit,
      round(
        (d.food_cost / d.yield_qty * oi.portion_qty) / (v_order.target_fc_pct / 100),
        2
      )
    )
  from public.dishes d
  where oi.order_id = p_order_id and d.id = oi.dish_id;
  get diagnostics v_updated = row_count;

  return jsonb_build_object('success', true, 'updated_items', v_updated);
exception when others then
  return jsonb_build_object('error', sqlerrm);
end;
$$;

revoke execute on function public.build_order_items(uuid, jsonb, numeric)
  from public, anon, authenticated;
revoke execute on function public.update_order_notes(uuid, text) from public, anon;
grant execute on function public.update_order_notes(uuid, text) to authenticated;

comment on function public.update_order_notes(uuid, text) is
  'Edits only internal order notes; financial and status fields remain frozen.';

