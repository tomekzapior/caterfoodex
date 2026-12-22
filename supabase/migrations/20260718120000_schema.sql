-- CaterFoodex schema: enums, tables, indexes, sequence.
-- Source of truth: docs/supabase-guide.md

create type public.order_status as enum ('draft', 'quoted', 'confirmed', 'done', 'cancelled');
create type public.unit_type as enum ('piece', 'kilo', 'liter');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 120),
  created_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) <= 80),
  color text check (color ~ '^#[0-9A-Fa-f]{6}$'),
  sort_order int not null default 0,
  default_portion_qty numeric(8,3) check (default_portion_qty > 0)
);

create table public.ingredients (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) <= 120),
  unit public.unit_type not null,
  price numeric(10,4) not null check (price >= 0),
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.dishes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) <= 160),
  category_id uuid not null references public.categories (id) on delete restrict,
  unit public.unit_type not null,
  yield_qty numeric(10,3) not null default 1 check (yield_qty > 0),
  food_cost numeric(12,4) not null default 0 check (food_cost >= 0),
  is_active boolean not null default true
);

create table public.dish_ingredients (
  id uuid primary key default gen_random_uuid(),
  dish_id uuid not null references public.dishes (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete restrict,
  quantity numeric(10,4) not null check (quantity >= 0),
  unique (dish_id, ingredient_id)
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) <= 200),
  nip text unique check (nip ~ '^[0-9]{10}$'),
  email text check (char_length(email) <= 160),
  phone text check (char_length(phone) <= 40),
  address text check (char_length(address) <= 400),
  notes text check (char_length(notes) <= 2000),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  client_id uuid not null references public.clients (id) on delete restrict,
  client_name text not null,
  event_date date not null,
  event_time time,
  guest_count int check (guest_count > 0),
  target_fc_pct numeric(5,2) not null default 30 check (target_fc_pct > 0 and target_fc_pct <= 100),
  delivery_price numeric(12,2) not null default 0 check (delivery_price >= 0),
  status public.order_status not null default 'draft',
  notes text check (char_length(notes) <= 2000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  quoted_at timestamptz,
  confirmed_at timestamptz,
  done_at timestamptz,
  cancelled_at timestamptz
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  dish_id uuid not null references public.dishes (id) on delete restrict,
  dish_name text not null,
  quantity numeric(10,2) not null check (quantity > 0),
  portion_qty numeric(8,3) not null check (portion_qty > 0),
  food_cost_unit numeric(12,4) not null check (food_cost_unit >= 0),
  selling_price_unit numeric(12,2) not null check (selling_price_unit >= 0),
  manual_price_unit numeric(12,2) check (manual_price_unit > 0),
  notes text check (char_length(notes) <= 500)
);

create index idx_orders_event_date on public.orders (event_date);
create index idx_orders_status on public.orders (status);
create index idx_orders_client_id on public.orders (client_id);
create index idx_order_items_order_id on public.order_items (order_id);
create index idx_order_items_dish_id on public.order_items (dish_id);
create index idx_dish_ingredients_ingredient_id on public.dish_ingredients (ingredient_id);
create index idx_dishes_category_id on public.dishes (category_id);

create sequence public.order_number_seq;
