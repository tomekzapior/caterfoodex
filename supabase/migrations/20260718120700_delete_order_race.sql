-- Serialize delete_order() with status transitions on the same order row.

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

  select status into v_status
  from public.orders
  where id = p_order_id
  for update;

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

revoke execute on function public.delete_order(uuid)
  from public, anon, authenticated;
grant execute on function public.delete_order(uuid) to authenticated;

comment on function public.delete_order(uuid) is
  'Deletes draft orders after locking the row against concurrent status transitions.';
