-- Public RPC layer: the only write path for orders/order_items.
-- Convention: security definer + pinned search_path, execute only for authenticated,
-- returns jsonb {success: true, ...} or {error: '...'}.

create or replace function public.next_order_number()
returns text
language sql
security definer
set search_path = public, pg_temp
as $$
  select 'CF-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.order_number_seq')::text, 3, '0');
$$;

-- Validates and inserts items for an order. Raises on invalid input.
create or replace function public.build_order_items(p_order_id uuid, p_items jsonb, p_target_fc_pct numeric)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item jsonb;
  v_dish public.dishes%rowtype;
  v_portion numeric(8,3);
  v_qty numeric(10,2);
  v_manual numeric(12,2);
  v_fc_unit numeric(12,4);
  v_selling numeric(12,2);
  v_incomplete boolean;
  v_count int := 0;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Zamówienie musi mieć co najmniej jedną pozycję';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_dish from public.dishes where id = (v_item ->> 'dish_id')::uuid;
    if not found then
      raise exception 'Danie nie istnieje';
    end if;
    if not v_dish.is_active then
      raise exception 'Danie % jest nieaktywne', v_dish.name;
    end if;

    select (not exists (select 1 from public.dish_ingredients di where di.dish_id = v_dish.id))
        or exists (select 1 from public.dish_ingredients di where di.dish_id = v_dish.id and di.quantity <= 0)
        or exists (
             select 1 from public.dish_ingredients di
             join public.ingredients i on i.id = di.ingredient_id
             where di.dish_id = v_dish.id and not i.is_active)
    into v_incomplete;
    if v_incomplete or v_dish.food_cost <= 0 then
      raise exception 'Danie % nie ma kompletnej receptury', v_dish.name;
    end if;

    v_qty := (v_item ->> 'quantity')::numeric;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Pozycja % wymaga dodatniej liczby porcji', v_dish.name;
    end if;

    v_portion := coalesce(
      (v_item ->> 'portion_qty')::numeric,
      (select c.default_portion_qty from public.categories c where c.id = v_dish.category_id)
    );
    if v_portion is null or v_portion <= 0 then
      raise exception 'Pozycja % wymaga wielkości porcji', v_dish.name;
    end if;

    v_manual := (v_item ->> 'manual_price_unit')::numeric;
    if v_manual is not null and v_manual <= 0 then
      raise exception 'Cena ręczna pozycji % musi być dodatnia', v_dish.name;
    end if;

    v_fc_unit := round(v_dish.food_cost / v_dish.yield_qty * v_portion, 4);
    v_selling := coalesce(v_manual, round(v_fc_unit / (p_target_fc_pct / 100), 2));

    insert into public.order_items
      (order_id, dish_id, dish_name, quantity, portion_qty, food_cost_unit, selling_price_unit, manual_price_unit, notes)
    values
      (p_order_id, v_dish.id, v_dish.name, v_qty, v_portion, v_fc_unit, v_selling, v_manual,
       nullif(v_item ->> 'notes', ''));
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

create or replace function public.create_order(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_client public.clients%rowtype;
  v_order_id uuid;
  v_number text;
  v_target numeric(5,2);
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
  if v_target <= 0 or v_target > 100 then
    return jsonb_build_object('error', 'Docelowy food cost musi być w przedziale 1-100');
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
  return jsonb_build_object('error', sqlerrm);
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
begin
  if auth.uid() is null then
    return jsonb_build_object('error', 'Brak autoryzacji');
  end if;

  select * into v_order from public.orders where id = p_order_id;
  if not found then
    return jsonb_build_object('error', 'Zamówienie nie istnieje');
  end if;
  if v_order.status not in ('draft', 'quoted') then
    return jsonb_build_object('error', 'Edycja możliwa tylko dla szkicu i wycenionego');
  end if;

  select * into v_client from public.clients
  where id = coalesce((payload ->> 'client_id')::uuid, v_order.client_id);
  if not found then
    return jsonb_build_object('error', 'Klient nie istnieje');
  end if;

  v_target := coalesce((payload ->> 'target_fc_pct')::numeric, v_order.target_fc_pct);
  if v_target <= 0 or v_target > 100 then
    return jsonb_build_object('error', 'Docelowy food cost musi być w przedziale 1-100');
  end if;

  update public.orders set
    client_id = v_client.id,
    client_name = v_client.name,
    event_date = coalesce((payload ->> 'event_date')::date, event_date),
    event_time = case when payload ? 'event_time' then (payload ->> 'event_time')::time else event_time end,
    guest_count = case when payload ? 'guest_count' then (payload ->> 'guest_count')::int else guest_count end,
    target_fc_pct = v_target,
    delivery_price = coalesce((payload ->> 'delivery_price')::numeric, delivery_price),
    notes = case when payload ? 'notes' then nullif(payload ->> 'notes', '') else notes end
  where id = p_order_id;

  if payload ? 'items' then
    delete from public.order_items where order_id = p_order_id;
    perform public.build_order_items(p_order_id, payload -> 'items', v_target);
  end if;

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

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    return jsonb_build_object('error', 'Zamówienie nie istnieje');
  end if;

  v_allowed := (v_order.status = 'draft' and v_new = 'quoted')
            or (v_order.status = 'quoted' and v_new in ('confirmed', 'cancelled'))
            or (v_order.status = 'confirmed' and v_new in ('done', 'cancelled'));
  if not v_allowed then
    return jsonb_build_object('error',
      format('Przejście %s -> %s jest niedozwolone', v_order.status, v_new));
  end if;

  if v_order.status = 'draft' and v_order.guest_count is null then
    return jsonb_build_object('error', 'Podaj liczbę gości przed wyceną');
  end if;
  if not exists (select 1 from public.order_items where order_id = p_order_id) then
    return jsonb_build_object('error', 'Zamówienie bez pozycji nie może zmienić statusu');
  end if;

  update public.orders set
    status = v_new,
    quoted_at    = case when v_new = 'quoted'    then now() else quoted_at end,
    confirmed_at = case when v_new = 'confirmed' then now() else confirmed_at end,
    done_at      = case when v_new = 'done'      then now() else done_at end,
    cancelled_at = case when v_new = 'cancelled' then now() else cancelled_at end
  where id = p_order_id;

  return jsonb_build_object('success', true, 'status', v_new);
exception when others then
  return jsonb_build_object('error', sqlerrm);
end;
$$;

create or replace function public.delete_order(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_status public.order_status;
begin
  if auth.uid() is null then
    return jsonb_build_object('error', 'Brak autoryzacji');
  end if;
  select status into v_status from public.orders where id = p_order_id;
  if not found then
    return jsonb_build_object('error', 'Zamówienie nie istnieje');
  end if;
  if v_status <> 'draft' then
    return jsonb_build_object('error', 'Usunąć można tylko szkic; resztę się anuluje');
  end if;
  delete from public.orders where id = p_order_id;
  return jsonb_build_object('success', true);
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
  v_updated int;
begin
  if auth.uid() is null then
    return jsonb_build_object('error', 'Brak autoryzacji');
  end if;
  select * into v_order from public.orders where id = p_order_id;
  if not found then
    return jsonb_build_object('error', 'Zamówienie nie istnieje');
  end if;
  if v_order.status not in ('draft', 'quoted') then
    return jsonb_build_object('error', 'Przeliczyć można tylko szkic i wycenione');
  end if;

  update public.order_items oi set
    food_cost_unit = round(d.food_cost / d.yield_qty * oi.portion_qty, 4),
    selling_price_unit = coalesce(
      oi.manual_price_unit,
      round((d.food_cost / d.yield_qty * oi.portion_qty) / (v_order.target_fc_pct / 100), 2))
  from public.dishes d
  where oi.order_id = p_order_id and d.id = oi.dish_id;
  get diagnostics v_updated = row_count;

  return jsonb_build_object('success', true, 'updated_items', v_updated);
exception when others then
  return jsonb_build_object('error', sqlerrm);
end;
$$;

-- Function privileges: nothing callable by anon; internals not callable by clients at all.
revoke execute on all functions in schema public from public, anon;
revoke execute on function public.next_order_number() from authenticated;
revoke execute on function public.build_order_items(uuid, jsonb, numeric) from authenticated;
revoke execute on function public.recalc_dish_food_cost(uuid) from authenticated;
grant execute on function public.create_order(jsonb) to authenticated;
grant execute on function public.update_order(uuid, jsonb) to authenticated;
grant execute on function public.set_order_status(uuid, text) to authenticated;
grant execute on function public.delete_order(uuid) to authenticated;
grant execute on function public.recalc_order_prices(uuid) to authenticated;
