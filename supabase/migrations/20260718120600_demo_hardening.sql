-- Bound order-item payloads independently of the RPC implementation.
-- The trigger raises before the 101st item of one order or the 5001st item globally;
-- an RPC exception handler then rolls the whole order write back atomically.

create or replace function public.check_order_item_limits()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order_item_count bigint;
  v_total_item_count bigint;
begin
  -- Serialize limit checks across orders so concurrent RPCs cannot cross the global cap.
  perform pg_advisory_xact_lock(hashtext('caterfoodex.order_items.limit')::bigint);

  select count(*) into v_order_item_count
  from public.order_items
  where order_id = new.order_id;

  if v_order_item_count >= 100 then
    raise exception using
      errcode = 'check_violation',
      message = 'Zamówienie może mieć maksymalnie 100 pozycji';
  end if;

  select count(*) into v_total_item_count
  from public.order_items;

  if v_total_item_count >= 5000 then
    raise exception using
      errcode = 'check_violation',
      message = 'Limit demo: maksymalnie 5000 pozycji zamówień';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_limit_order_items on public.order_items;
create trigger trg_limit_order_items
before insert on public.order_items
for each row execute function public.check_order_item_limits();

revoke execute on function public.check_order_item_limits()
  from public, anon, authenticated;

comment on function public.check_order_item_limits() is
  'Caps order_items at 100 per order and 5000 globally for the public demo.';
