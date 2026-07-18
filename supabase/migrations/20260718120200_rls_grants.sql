-- RLS + grants. Model: single shared demo tenant, one manager account, signup disabled.
-- anon: zero access. authenticated: read everything; writes only where safe.
-- orders/order_items: read-only via API, every write goes through RPC (validation + snapshots).
-- Column-level grants keep derived/protected columns (dishes.food_cost, orders.status) out of reach.

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.ingredients enable row level security;
alter table public.dishes enable row level security;
alter table public.dish_ingredients enable row level security;
alter table public.clients enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on public.profiles, public.categories, public.ingredients, public.dishes,
  public.dish_ingredients, public.clients, public.orders, public.order_items
to authenticated;

grant insert, update on public.categories to authenticated;
grant insert, update on public.ingredients to authenticated;
grant insert (name, category_id, unit, yield_qty, is_active),
      update (name, category_id, unit, yield_qty, is_active)
on public.dishes to authenticated;
grant insert, update, delete on public.dish_ingredients to authenticated;
grant insert, update on public.clients to authenticated;
grant update (full_name) on public.profiles to authenticated;

-- Policies (roles: authenticated only; anon has no policy and no grant).
create policy profiles_select on public.profiles for select to authenticated using (true);
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy categories_select on public.categories for select to authenticated using (true);
create policy categories_insert on public.categories for insert to authenticated with check (true);
create policy categories_update on public.categories for update to authenticated using (true) with check (true);

create policy ingredients_select on public.ingredients for select to authenticated using (true);
create policy ingredients_insert on public.ingredients for insert to authenticated with check (true);
create policy ingredients_update on public.ingredients for update to authenticated using (true) with check (true);

create policy dishes_select on public.dishes for select to authenticated using (true);
create policy dishes_insert on public.dishes for insert to authenticated with check (true);
create policy dishes_update on public.dishes for update to authenticated using (true) with check (true);

create policy dish_ingredients_select on public.dish_ingredients for select to authenticated using (true);
create policy dish_ingredients_insert on public.dish_ingredients for insert to authenticated with check (true);
create policy dish_ingredients_update on public.dish_ingredients for update to authenticated using (true) with check (true);
create policy dish_ingredients_delete on public.dish_ingredients for delete to authenticated using (true);

create policy clients_select on public.clients for select to authenticated using (true);
create policy clients_insert on public.clients for insert to authenticated with check (true);
create policy clients_update on public.clients for update to authenticated using (true) with check (true);

create policy orders_select on public.orders for select to authenticated using (true);
create policy order_items_select on public.order_items for select to authenticated using (true);
