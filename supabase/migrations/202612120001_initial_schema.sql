-- 001: Kompyuter do'koni POS va ombor tizimi — asosiy jadvallar, indekslar va RLS
-- Barcha pul qiymatlari UZS (so'm) da saqlanadi.

create extension if not exists pgcrypto;

-- Ichki RLS yordamchi funksiyalar uchun yopiq sxema (PostgREST orqali ochiq emas)
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- 1. Filiallar (2 ta filial)
create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  address text,
  phone text,
  created_at timestamptz not null default now()
);

-- 2. Foydalanuvchi profillari (auth.users bilan 1:1 bog'liq)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  role text not null check (role in ('admin', 'cashier')),
  branch_id uuid references public.branches(id) on delete restrict,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_role_branch_check check (
    (role = 'admin' and branch_id is null) or
    (role = 'cashier' and branch_id is not null)
  )
);

create index if not exists profiles_branch_id_idx on public.profiles (branch_id);
create index if not exists profiles_role_active_idx on public.profiles (role, is_active);

-- 3. Tovarlar katalogi
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  barcode text not null unique,
  category text not null default 'Boshqa',
  purchase_price numeric(14, 2) not null check (purchase_price >= 0),
  selling_price numeric(14, 2) not null check (selling_price >= 0),
  min_stock integer not null default 0 check (min_stock >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists products_name_idx on public.products (name);
create index if not exists products_category_idx on public.products (category);

-- 4. Filial bo'yicha ombor qoldig'i (manfiy qoldiq taqiqlangan)
create table if not exists public.inventory (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  constraint inventory_branch_product_unique unique (branch_id, product_id)
);

create index if not exists inventory_product_id_idx on public.inventory (product_id);
create index if not exists inventory_branch_qty_idx on public.inventory (branch_id, quantity);

-- 5. Ombor kirimlari
create table if not exists public.stock_intakes (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  purchase_price numeric(14, 2) not null check (purchase_price >= 0),
  note text,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create index if not exists stock_intakes_branch_created_idx on public.stock_intakes (branch_id, created_at desc);
create index if not exists stock_intakes_product_id_idx on public.stock_intakes (product_id);
create index if not exists stock_intakes_created_by_idx on public.stock_intakes (created_by);

-- 6. Filiallar o'rtasida ko'chirishlar
create table if not exists public.transfers (
  id uuid primary key default gen_random_uuid(),
  transfer_number bigint generated always as identity (start with 1001) unique,
  from_branch_id uuid not null references public.branches(id) on delete restrict,
  to_branch_id uuid not null references public.branches(id) on delete restrict,
  note text,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint transfers_distinct_branches_check check (from_branch_id <> to_branch_id)
);

create index if not exists transfers_from_branch_idx on public.transfers (from_branch_id, created_at desc);
create index if not exists transfers_to_branch_idx on public.transfers (to_branch_id, created_at desc);
create index if not exists transfers_created_by_idx on public.transfers (created_by);

create table if not exists public.transfer_items (
  id uuid primary key default gen_random_uuid(),
  transfer_id uuid not null references public.transfers(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0)
);

create index if not exists transfer_items_transfer_id_idx on public.transfer_items (transfer_id);
create index if not exists transfer_items_product_id_idx on public.transfer_items (product_id);

-- 7. Sotuvlar va sotuv satrlari
create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  receipt_number bigint generated always as identity (start with 1001) unique,
  branch_id uuid not null references public.branches(id) on delete restrict,
  cashier_id uuid not null references public.profiles(id) on delete restrict,
  payment_method text not null check (payment_method in ('cash', 'card')),
  total_amount numeric(14, 2) not null check (total_amount >= 0),
  cash_received numeric(14, 2),
  change_amount numeric(14, 2),
  status text not null default 'completed' check (status in ('completed', 'partially_returned', 'returned')),
  created_at timestamptz not null default now(),
  constraint sales_payment_amounts_check check (
    (payment_method = 'card' and cash_received is null and change_amount is null) or
    (payment_method = 'cash' and cash_received is not null and cash_received >= total_amount and change_amount is not null and change_amount >= 0)
  )
);

create index if not exists sales_branch_created_idx on public.sales (branch_id, created_at desc);
create index if not exists sales_cashier_created_idx on public.sales (cashier_id, created_at desc);
create index if not exists sales_created_at_idx on public.sales (created_at desc);

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  product_name text not null,
  barcode text not null,
  quantity integer not null check (quantity > 0),
  returned_quantity integer not null default 0 check (returned_quantity >= 0 and returned_quantity <= quantity),
  unit_price numeric(14, 2) not null check (unit_price >= 0),
  unit_purchase_price numeric(14, 2) not null check (unit_purchase_price >= 0),
  line_total numeric(14, 2) not null check (line_total >= 0)
);

create index if not exists sale_items_sale_id_idx on public.sale_items (sale_id);
create index if not exists sale_items_branch_id_idx on public.sale_items (branch_id);
create index if not exists sale_items_product_id_idx on public.sale_items (product_id);

-- 8. Qaytarishlar
create table if not exists public.returns (
  id uuid primary key default gen_random_uuid(),
  return_number bigint generated always as identity (start with 1001) unique,
  sale_id uuid not null references public.sales(id) on delete restrict,
  branch_id uuid not null references public.branches(id) on delete restrict,
  processed_by uuid not null references public.profiles(id) on delete restrict,
  total_refund numeric(14, 2) not null check (total_refund >= 0),
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists returns_sale_id_idx on public.returns (sale_id);
create index if not exists returns_branch_created_idx on public.returns (branch_id, created_at desc);
create index if not exists returns_processed_by_idx on public.returns (processed_by);

create table if not exists public.return_items (
  id uuid primary key default gen_random_uuid(),
  return_id uuid not null references public.returns(id) on delete cascade,
  sale_item_id uuid not null references public.sale_items(id) on delete restrict,
  branch_id uuid not null references public.branches(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  unit_price numeric(14, 2) not null check (unit_price >= 0),
  unit_purchase_price numeric(14, 2) not null check (unit_purchase_price >= 0),
  line_total numeric(14, 2) not null check (line_total >= 0)
);

create index if not exists return_items_return_id_idx on public.return_items (return_id);
create index if not exists return_items_sale_item_id_idx on public.return_items (sale_item_id);
create index if not exists return_items_branch_id_idx on public.return_items (branch_id);
create index if not exists return_items_product_id_idx on public.return_items (product_id);

-- 9. Qoldiq harakatlari audit jurnali (o'zgartirib bo'lmaydigan)
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  movement_type text not null check (movement_type in ('intake', 'sale', 'return', 'transfer_out', 'transfer_in')),
  quantity_change integer not null check (quantity_change <> 0),
  quantity_after integer not null check (quantity_after >= 0),
  reference_id uuid,
  note text,
  user_id uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create index if not exists stock_movements_branch_created_idx on public.stock_movements (branch_id, created_at desc);
create index if not exists stock_movements_product_created_idx on public.stock_movements (product_id, created_at desc);
create index if not exists stock_movements_type_created_idx on public.stock_movements (movement_type, created_at desc);
create index if not exists stock_movements_user_id_idx on public.stock_movements (user_id);

-- updated_at trigger funksiyasi
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at
  before update on public.products
  for each row execute function private.set_updated_at();

drop trigger if exists inventory_set_updated_at on public.inventory;
create trigger inventory_set_updated_at
  before update on public.inventory
  for each row execute function private.set_updated_at();

-- RLS yordamchi funksiyalari (private sxemada, faqat joriy foydalanuvchini tekshiradi)
create or replace function private.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
  );
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active = true
      and p.role = 'admin'
  );
$$;

create or replace function private.current_branch_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.branch_id
  from public.profiles p
  where p.id = (select auth.uid())
    and p.is_active = true
  limit 1;
$$;

revoke all on function private.is_active_user() from public, anon;
grant execute on function private.is_active_user() to authenticated;

revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

revoke all on function private.current_branch_id() from public, anon;
grant execute on function private.current_branch_id() to authenticated;

-- API ruxsatlari (anonim foydalanuvchilarga barcha jadvallar yopiq)
revoke all on all tables in schema public from public, anon;
grant select on
  public.branches,
  public.profiles,
  public.products,
  public.inventory,
  public.stock_intakes,
  public.transfers,
  public.transfer_items,
  public.sales,
  public.sale_items,
  public.returns,
  public.return_items,
  public.stock_movements
to authenticated;

grant insert, update on public.branches, public.products to authenticated;
grant update on public.profiles to authenticated;

-- Barcha jadvallarda RLS yoqish
alter table public.branches enable row level security;
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.inventory enable row level security;
alter table public.stock_intakes enable row level security;
alter table public.transfers enable row level security;
alter table public.transfer_items enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.returns enable row level security;
alter table public.return_items enable row level security;
alter table public.stock_movements enable row level security;

-- RLS: branches
drop policy if exists "branches_select_policy" on public.branches;
create policy "branches_select_policy" on public.branches
  for select to authenticated
  using (
    (select private.is_admin())
    or ((select private.is_active_user()) and id = (select private.current_branch_id()))
  );

drop policy if exists "branches_admin_insert" on public.branches;
create policy "branches_admin_insert" on public.branches
  for insert to authenticated
  with check ((select private.is_admin()));

drop policy if exists "branches_admin_update" on public.branches;
create policy "branches_admin_update" on public.branches
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- RLS: profiles
drop policy if exists "profiles_select_policy" on public.profiles;
create policy "profiles_select_policy" on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or (select private.is_admin())
  );

drop policy if exists "profiles_admin_update" on public.profiles;
create policy "profiles_admin_update" on public.profiles
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- RLS: products (kelish narxi kassirlardan yashirilishi uchun faqat admin to'g'ridan-to'g'ri o'qiydi)
drop policy if exists "products_admin_select" on public.products;
create policy "products_admin_select" on public.products
  for select to authenticated
  using ((select private.is_admin()));

drop policy if exists "products_admin_insert" on public.products;
create policy "products_admin_insert" on public.products
  for insert to authenticated
  with check ((select private.is_admin()));

drop policy if exists "products_admin_update" on public.products;
create policy "products_admin_update" on public.products
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- RLS: inventory (yozish faqat atomik RPC orqali)
drop policy if exists "inventory_select_policy" on public.inventory;
create policy "inventory_select_policy" on public.inventory
  for select to authenticated
  using (
    (select private.is_admin())
    or ((select private.is_active_user()) and branch_id = (select private.current_branch_id()))
  );

-- RLS: stock_intakes, transfers, transfer_items, stock_movements (faqat admin ko'radi)
drop policy if exists "stock_intakes_admin_select" on public.stock_intakes;
create policy "stock_intakes_admin_select" on public.stock_intakes
  for select to authenticated
  using ((select private.is_admin()));

drop policy if exists "transfers_admin_select" on public.transfers;
create policy "transfers_admin_select" on public.transfers
  for select to authenticated
  using ((select private.is_admin()));

drop policy if exists "transfer_items_admin_select" on public.transfer_items;
create policy "transfer_items_admin_select" on public.transfer_items
  for select to authenticated
  using ((select private.is_admin()));

drop policy if exists "stock_movements_admin_select" on public.stock_movements;
create policy "stock_movements_admin_select" on public.stock_movements
  for select to authenticated
  using ((select private.is_admin()));

-- RLS: sales va returns (admin barchasini, kassir faqat o'z filialini ko'radi)
drop policy if exists "sales_select_policy" on public.sales;
create policy "sales_select_policy" on public.sales
  for select to authenticated
  using (
    (select private.is_admin())
    or ((select private.is_active_user()) and branch_id = (select private.current_branch_id()))
  );

drop policy if exists "returns_select_policy" on public.returns;
create policy "returns_select_policy" on public.returns
  for select to authenticated
  using (
    (select private.is_admin())
    or ((select private.is_active_user()) and branch_id = (select private.current_branch_id()))
  );

-- RLS: sale_items va return_items (unit_purchase_price himoyasi uchun to'g'ridan-to'g'ri jadval faqat adminga; kassir maxsus RPC orqali oladi)
drop policy if exists "sale_items_admin_select" on public.sale_items;
create policy "sale_items_admin_select" on public.sale_items
  for select to authenticated
  using ((select private.is_admin()));

drop policy if exists "return_items_admin_select" on public.return_items;
create policy "return_items_admin_select" on public.return_items
  for select to authenticated
  using ((select private.is_admin()));
