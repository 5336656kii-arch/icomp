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

-- 002: Atomik tranzaksiya RPC funksiyalari va kassir katalogi funksiyalari

-- 1. Kassir uchun tovar qidirish (purchase_price ko'rsatilmaydi, faqat o'z filiali qoldig'i bilan)
create or replace function public.get_cashier_catalog(p_search text default '')
returns table (
  id uuid,
  name text,
  barcode text,
  category text,
  selling_price numeric(14, 2),
  stock_quantity integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_role text;
  v_branch_id uuid;
  v_active boolean;
  v_query text := trim(coalesce(p_search, ''));
begin
  if v_user_id is null then
    raise exception 'Avtorizatsiya talab qilinadi';
  end if;

  select p.role, p.branch_id, p.is_active
  into v_role, v_branch_id, v_active
  from public.profiles p
  where p.id = v_user_id;

  if not found or not v_active then
    raise exception 'Foydalanuvchi faol emas';
  end if;

  if v_role = 'cashier' and v_branch_id is null then
    raise exception 'Kassirga filial biriktirilmagan';
  end if;

  return query
  select
    pr.id,
    pr.name,
    pr.barcode,
    pr.category,
    pr.selling_price,
    coalesce(inv.quantity, 0)::integer as stock_quantity
  from public.products pr
  left join public.inventory inv
    on inv.product_id = pr.id
   and inv.branch_id = v_branch_id
  where pr.is_active = true
    and (
      v_query = ''
      or pr.barcode = v_query
      or pr.name ilike '%' || v_query || '%'
      or pr.category ilike '%' || v_query || '%'
    )
  order by (pr.barcode = v_query) desc, pr.name asc
  limit 50;
end;
$$;

-- 2. Kassir uchun shtrix-kod bo'yicha aniq tovar olish
create or replace function public.get_cashier_product_by_barcode(p_barcode text)
returns table (
  id uuid,
  name text,
  barcode text,
  category text,
  selling_price numeric(14, 2),
  stock_quantity integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_role text;
  v_branch_id uuid;
  v_active boolean;
  v_barcode text := trim(coalesce(p_barcode, ''));
begin
  if v_user_id is null then
    raise exception 'Avtorizatsiya talab qilinadi';
  end if;

  select p.role, p.branch_id, p.is_active
  into v_role, v_branch_id, v_active
  from public.profiles p
  where p.id = v_user_id;

  if not found or not v_active then
    raise exception 'Foydalanuvchi faol emas';
  end if;

  if v_role = 'cashier' and v_branch_id is null then
    raise exception 'Kassirga filial biriktirilmagan';
  end if;

  return query
  select
    pr.id,
    pr.name,
    pr.barcode,
    pr.category,
    pr.selling_price,
    coalesce(inv.quantity, 0)::integer as stock_quantity
  from public.products pr
  left join public.inventory inv
    on inv.product_id = pr.id
   and inv.branch_id = v_branch_id
  where pr.is_active = true
    and pr.barcode = v_barcode
  limit 1;
end;
$$;

-- 3. Kassir uchun o'z filialining oldingi sotuvlari ro'yxati (qaytarish va chek qayta chiqarish uchun)
create or replace function public.get_cashier_sales(p_search text default '')
returns table (
  id uuid,
  receipt_number bigint,
  payment_method text,
  total_amount numeric(14, 2),
  cash_received numeric(14, 2),
  change_amount numeric(14, 2),
  status text,
  created_at timestamptz,
  cashier_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_role text;
  v_branch_id uuid;
  v_active boolean;
  v_search text := trim(coalesce(p_search, ''));
begin
  if v_user_id is null then
    raise exception 'Avtorizatsiya talab qilinadi';
  end if;

  select p.role, p.branch_id, p.is_active
  into v_role, v_branch_id, v_active
  from public.profiles p
  where p.id = v_user_id;

  if not found or not v_active then
    raise exception 'Foydalanuvchi faol emas';
  end if;

  if v_role <> 'cashier' and v_role <> 'admin' then
    raise exception 'Ruxsat yo''q';
  end if;

  return query
  select
    s.id,
    s.receipt_number,
    s.payment_method,
    s.total_amount,
    s.cash_received,
    s.change_amount,
    s.status,
    s.created_at,
    pr.full_name as cashier_name
  from public.sales s
  join public.profiles pr on pr.id = s.cashier_id
  where (v_role = 'admin' or s.branch_id = v_branch_id)
    and (
      v_search = ''
      or s.receipt_number::text ilike '%' || v_search || '%'
    )
  order by s.created_at desc
  limit 40;
end;
$$;

-- 4. Kassir uchun bitta sotuv tafsilotlari (unit_purchase_price ko'rsatilmaydi)
create or replace function public.get_cashier_sale_detail(p_sale_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_role text;
  v_branch_id uuid;
  v_active boolean;
  v_sale record;
  v_items jsonb;
begin
  if v_user_id is null then
    raise exception 'Avtorizatsiya talab qilinadi';
  end if;

  select p.role, p.branch_id, p.is_active
  into v_role, v_branch_id, v_active
  from public.profiles p
  where p.id = v_user_id;

  if not found or not v_active then
    raise exception 'Foydalanuvchi faol emas';
  end if;

  select
    s.*,
    b.name as branch_name,
    b.address as branch_address,
    b.phone as branch_phone,
    pr.full_name as cashier_name
  into v_sale
  from public.sales s
  join public.branches b on b.id = s.branch_id
  join public.profiles pr on pr.id = s.cashier_id
  where s.id = p_sale_id;

  if not found then
    raise exception 'Sotuv topilmadi';
  end if;

  if v_role = 'cashier' and v_sale.branch_id <> v_branch_id then
    raise exception 'Boshqa filial sotuvini ko''rish mumkin emas';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', si.id,
        'product_id', si.product_id,
        'product_name', si.product_name,
        'barcode', si.barcode,
        'quantity', si.quantity,
        'returned_quantity', si.returned_quantity,
        'available_to_return', si.quantity - si.returned_quantity,
        'unit_price', si.unit_price,
        'line_total', si.line_total
      )
      order by si.product_name asc
    ),
    '[]'::jsonb
  )
  into v_items
  from public.sale_items si
  where si.sale_id = p_sale_id;

  return jsonb_build_object(
    'id', v_sale.id,
    'receipt_number', v_sale.receipt_number,
    'branch_id', v_sale.branch_id,
    'branch_name', v_sale.branch_name,
    'branch_address', v_sale.branch_address,
    'branch_phone', v_sale.branch_phone,
    'cashier_name', v_sale.cashier_name,
    'payment_method', v_sale.payment_method,
    'total_amount', v_sale.total_amount,
    'cash_received', v_sale.cash_received,
    'change_amount', v_sale.change_amount,
    'status', v_sale.status,
    'created_at', v_sale.created_at,
    'items', v_items
  );
end;
$$;

-- 5. Ombor kirimi (faqat admin)
create or replace function public.intake_stock(
  p_branch_id uuid,
  p_product_id uuid,
  p_quantity integer,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_role text;
  v_active boolean;
  v_product record;
  v_new_qty integer;
  v_intake_id uuid;
begin
  if v_user_id is null then
    raise exception 'Avtorizatsiya talab qilinadi';
  end if;

  select p.role, p.is_active into v_role, v_active
  from public.profiles p
  where p.id = v_user_id;

  if not found or not v_active or v_role <> 'admin' then
    raise exception 'Ruxsat yo''q: faqat admin kirim qila oladi';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Miqdor 0 dan katta bo''lishi kerak';
  end if;

  perform 1 from public.branches where id = p_branch_id;
  if not found then
    raise exception 'Filial topilmadi';
  end if;

  select id, name, purchase_price into v_product
  from public.products
  where id = p_product_id;

  if not found then
    raise exception 'Tovar topilmadi';
  end if;

  insert into public.inventory (branch_id, product_id, quantity)
  values (p_branch_id, p_product_id, p_quantity)
  on conflict (branch_id, product_id)
  do update set
    quantity = public.inventory.quantity + excluded.quantity,
    updated_at = now()
  returning quantity into v_new_qty;

  insert into public.stock_intakes (branch_id, product_id, quantity, purchase_price, note, created_by)
  values (p_branch_id, p_product_id, p_quantity, v_product.purchase_price, nullif(trim(p_note), ''), v_user_id)
  returning id into v_intake_id;

  insert into public.stock_movements (
    branch_id, product_id, movement_type, quantity_change, quantity_after, reference_id, note, user_id
  )
  values (
    p_branch_id,
    p_product_id,
    'intake',
    p_quantity,
    v_new_qty,
    v_intake_id,
    coalesce(nullif(trim(p_note), ''), 'Ombor kirimi'),
    v_user_id
  );

  return jsonb_build_object(
    'intake_id', v_intake_id,
    'branch_id', p_branch_id,
    'product_id', p_product_id,
    'quantity_added', p_quantity,
    'quantity_after', v_new_qty
  );
end;
$$;

-- 6. Filiallar o'rtasida ko'chirish (faqat admin)
create or replace function public.create_transfer(
  p_from_branch_id uuid,
  p_to_branch_id uuid,
  p_items jsonb,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_role text;
  v_active boolean;
  v_transfer_id uuid;
  v_transfer_number bigint;
  v_item record;
  v_product_name text;
  v_from_qty integer;
  v_to_qty integer;
begin
  if v_user_id is null then
    raise exception 'Avtorizatsiya talab qilinadi';
  end if;

  select p.role, p.is_active into v_role, v_active
  from public.profiles p
  where p.id = v_user_id;

  if not found or not v_active or v_role <> 'admin' then
    raise exception 'Ruxsat yo''q: faqat admin ko''chirish bajara oladi';
  end if;

  if p_from_branch_id is null or p_to_branch_id is null or p_from_branch_id = p_to_branch_id then
    raise exception 'Chiqim va kirim filiallari har xil bo''lishi shart';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Kamida bitta tovar tanlang';
  end if;

  insert into public.transfers (from_branch_id, to_branch_id, note, created_by)
  values (p_from_branch_id, p_to_branch_id, nullif(trim(p_note), ''), v_user_id)
  returning id, transfer_number into v_transfer_id, v_transfer_number;

  -- Bir xil tovarlarni jamlab, deadlock bo'lmasligi uchun product_id bo'yicha tartiblaymiz
  for v_item in
    select
      (x.product_id)::uuid as product_id,
      sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as x(product_id uuid, quantity integer)
    group by (x.product_id)::uuid
    order by (x.product_id)::uuid
  loop
    if v_item.quantity is null or v_item.quantity <= 0 then
      raise exception 'Ko''chirish miqdori 0 dan katta bo''lishi kerak';
    end if;

    select name into v_product_name from public.products where id = v_item.product_id;
    if not found then
      raise exception 'Tovar topilmadi';
    end if;

    -- Manba filial qoldig'ini qulflash
    select quantity into v_from_qty
    from public.inventory
    where branch_id = p_from_branch_id and product_id = v_item.product_id
    for update;

    if not found or v_from_qty < v_item.quantity then
      raise exception 'Qoldiq yetarli emas: % (mavjud: %, so''ralgan: %)',
        v_product_name, coalesce(v_from_qty, 0), v_item.quantity;
    end if;

    update public.inventory
    set quantity = quantity - v_item.quantity, updated_at = now()
    where branch_id = p_from_branch_id and product_id = v_item.product_id
    returning quantity into v_from_qty;

    insert into public.inventory (branch_id, product_id, quantity)
    values (p_to_branch_id, v_item.product_id, v_item.quantity)
    on conflict (branch_id, product_id)
    do update set
      quantity = public.inventory.quantity + excluded.quantity,
      updated_at = now()
    returning quantity into v_to_qty;

    insert into public.transfer_items (transfer_id, product_id, quantity)
    values (v_transfer_id, v_item.product_id, v_item.quantity);

    insert into public.stock_movements (
      branch_id, product_id, movement_type, quantity_change, quantity_after, reference_id, note, user_id
    ) values (
      p_from_branch_id, v_item.product_id, 'transfer_out', -v_item.quantity, v_from_qty,
      v_transfer_id, coalesce(nullif(trim(p_note), ''), 'Filialga ko''chirish #' || v_transfer_number), v_user_id
    );

    insert into public.stock_movements (
      branch_id, product_id, movement_type, quantity_change, quantity_after, reference_id, note, user_id
    ) values (
      p_to_branch_id, v_item.product_id, 'transfer_in', v_item.quantity, v_to_qty,
      v_transfer_id, coalesce(nullif(trim(p_note), ''), 'Filialdan qabul #' || v_transfer_number), v_user_id
    );
  end loop;

  return jsonb_build_object(
    'transfer_id', v_transfer_id,
    'transfer_number', v_transfer_number
  );
end;
$$;

-- 7. Sotuv yaratish (kassir faqat o'z filialida sotadi, bitta tranzaksiyada qoldiq kamayadi)
create or replace function public.create_sale(
  p_payment_method text,
  p_cash_received numeric(14, 2) default null,
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_profile record;
  v_branch record;
  v_sale_id uuid;
  v_receipt_number bigint;
  v_total numeric(14, 2) := 0;
  v_change numeric(14, 2) := null;
  v_cash_received numeric(14, 2) := null;
  v_item record;
  v_product record;
  v_current_qty integer;
  v_after_qty integer;
  v_line_total numeric(14, 2);
  v_created_at timestamptz;
  v_result_items jsonb := '[]'::jsonb;
begin
  if v_user_id is null then
    raise exception 'Avtorizatsiya talab qilinadi';
  end if;

  select id, full_name, role, branch_id, is_active
  into v_profile
  from public.profiles
  where id = v_user_id;

  if not found or not v_profile.is_active then
    raise exception 'Foydalanuvchi faol emas';
  end if;

  if v_profile.role <> 'cashier' or v_profile.branch_id is null then
    raise exception 'Sotuv faqat filialga biriktirilgan kassir orqali amalga oshiriladi';
  end if;

  if p_payment_method not in ('cash', 'card') then
    raise exception 'To''lov turi noto''g''ri';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Savat bo''sh';
  end if;

  select id, name, address, phone into v_branch
  from public.branches
  where id = v_profile.branch_id;

  if not found then
    raise exception 'Filial topilmadi';
  end if;

  -- Avval barcha satrlarni tekshirib, inventory qatorlarini bir xil tartibda qulflaymiz
  for v_item in
    select
      (x.product_id)::uuid as product_id,
      sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as x(product_id uuid, quantity integer)
    group by (x.product_id)::uuid
    order by (x.product_id)::uuid
  loop
    if v_item.quantity is null or v_item.quantity <= 0 then
      raise exception 'Tovar soni 0 dan katta bo''lishi kerak';
    end if;

    select id, name, barcode, selling_price, purchase_price, is_active
    into v_product
    from public.products
    where id = v_item.product_id;

    if not found or not v_product.is_active then
      raise exception 'Tovar topilmadi yoki faol emas';
    end if;

    select quantity into v_current_qty
    from public.inventory
    where branch_id = v_profile.branch_id and product_id = v_item.product_id
    for update;

    if not found or v_current_qty < v_item.quantity then
      raise exception 'Omborda qoldiq yetarli emas: % (mavjud: %, kerak: %)',
        v_product.name, coalesce(v_current_qty, 0), v_item.quantity;
    end if;

    v_line_total := round((v_product.selling_price * v_item.quantity)::numeric, 2);
    v_total := v_total + v_line_total;
  end loop;

  if p_payment_method = 'cash' then
    if p_cash_received is null or p_cash_received < v_total then
      raise exception 'Berilgan naqd pul jami summadan kam';
    end if;
    v_cash_received := round(p_cash_received::numeric, 2);
    v_change := round((v_cash_received - v_total)::numeric, 2);
  end if;

  insert into public.sales (
    branch_id, cashier_id, payment_method, total_amount, cash_received, change_amount, status
  ) values (
    v_profile.branch_id, v_user_id, p_payment_method, v_total, v_cash_received, v_change, 'completed'
  )
  returning id, receipt_number, created_at into v_sale_id, v_receipt_number, v_created_at;

  for v_item in
    select
      (x.product_id)::uuid as product_id,
      sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as x(product_id uuid, quantity integer)
    group by (x.product_id)::uuid
    order by (x.product_id)::uuid
  loop
    select id, name, barcode, selling_price, purchase_price
    into v_product
    from public.products
    where id = v_item.product_id;

    v_line_total := round((v_product.selling_price * v_item.quantity)::numeric, 2);

    update public.inventory
    set quantity = quantity - v_item.quantity, updated_at = now()
    where branch_id = v_profile.branch_id and product_id = v_item.product_id
    returning quantity into v_after_qty;

    insert into public.sale_items (
      sale_id, branch_id, product_id, product_name, barcode, quantity,
      unit_price, unit_purchase_price, line_total
    ) values (
      v_sale_id, v_profile.branch_id, v_product.id, v_product.name, v_product.barcode,
      v_item.quantity, v_product.selling_price, v_product.purchase_price, v_line_total
    );

    insert into public.stock_movements (
      branch_id, product_id, movement_type, quantity_change, quantity_after, reference_id, note, user_id
    ) values (
      v_profile.branch_id, v_product.id, 'sale', -v_item.quantity, v_after_qty,
      v_sale_id, 'Sotuv #' || v_receipt_number, v_user_id
    );

    v_result_items := v_result_items || jsonb_build_object(
      'product_id', v_product.id,
      'product_name', v_product.name,
      'barcode', v_product.barcode,
      'quantity', v_item.quantity,
      'unit_price', v_product.selling_price,
      'line_total', v_line_total
    );
  end loop;

  return jsonb_build_object(
    'id', v_sale_id,
    'receipt_number', v_receipt_number,
    'branch_id', v_branch.id,
    'branch_name', v_branch.name,
    'branch_address', v_branch.address,
    'branch_phone', v_branch.phone,
    'cashier_name', v_profile.full_name,
    'payment_method', p_payment_method,
    'total_amount', v_total,
    'cash_received', v_cash_received,
    'change_amount', v_change,
    'created_at', v_created_at,
    'items', v_result_items
  );
end;
$$;

-- 8. Tovarni qaytarish (qisman yoki to'liq, bitta tranzaksiyada qoldiqni tiklaydi)
create or replace function public.process_return(
  p_sale_id uuid,
  p_items jsonb,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_profile record;
  v_sale record;
  v_return_id uuid;
  v_return_number bigint;
  v_total_refund numeric(14, 2) := 0;
  v_item record;
  v_si record;
  v_line_refund numeric(14, 2);
  v_after_qty integer;
  v_unreturned_count integer;
begin
  if v_user_id is null then
    raise exception 'Avtorizatsiya talab qilinadi';
  end if;

  select id, full_name, role, branch_id, is_active
  into v_profile
  from public.profiles
  where id = v_user_id;

  if not found or not v_profile.is_active then
    raise exception 'Foydalanuvchi faol emas';
  end if;

  if v_profile.role not in ('cashier', 'admin') then
    raise exception 'Ruxsat yo''q';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Qaytariladigan tovarlar tanlanmagan';
  end if;

  select * into v_sale
  from public.sales
  where id = p_sale_id
  for update;

  if not found then
    raise exception 'Sotuv topilmadi';
  end if;

  if v_profile.role = 'cashier' and v_sale.branch_id <> v_profile.branch_id then
    raise exception 'Boshqa filial sotuvini qaytarish mumkin emas';
  end if;

  insert into public.returns (sale_id, branch_id, processed_by, total_refund, reason)
  values (p_sale_id, v_sale.branch_id, v_user_id, 0, nullif(trim(p_reason), ''))
  returning id, return_number into v_return_id, v_return_number;

  for v_item in
    select
      (x.sale_item_id)::uuid as sale_item_id,
      sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as x(sale_item_id uuid, quantity integer)
    group by (x.sale_item_id)::uuid
    order by (x.sale_item_id)::uuid
  loop
    if v_item.quantity is null or v_item.quantity <= 0 then
      raise exception 'Qaytarish soni 0 dan katta bo''lishi kerak';
    end if;

    select * into v_si
    from public.sale_items
    where id = v_item.sale_item_id and sale_id = p_sale_id
    for update;

    if not found then
      raise exception 'Sotuv satri topilmadi';
    end if;

    if v_item.quantity > (v_si.quantity - v_si.returned_quantity) then
      raise exception 'Qaytarish soni sotilgan sondan oshib ketdi: % (qolgan: %)',
        v_si.product_name, (v_si.quantity - v_si.returned_quantity);
    end if;

    v_line_refund := round((v_si.unit_price * v_item.quantity)::numeric, 2);
    v_total_refund := v_total_refund + v_line_refund;

    update public.sale_items
    set returned_quantity = returned_quantity + v_item.quantity
    where id = v_si.id;

    insert into public.return_items (
      return_id, sale_item_id, branch_id, product_id, quantity,
      unit_price, unit_purchase_price, line_total
    ) values (
      v_return_id, v_si.id, v_sale.branch_id, v_si.product_id, v_item.quantity,
      v_si.unit_price, v_si.unit_purchase_price, v_line_refund
    );

    insert into public.inventory (branch_id, product_id, quantity)
    values (v_sale.branch_id, v_si.product_id, v_item.quantity)
    on conflict (branch_id, product_id)
    do update set
      quantity = public.inventory.quantity + excluded.quantity,
      updated_at = now()
    returning quantity into v_after_qty;

    insert into public.stock_movements (
      branch_id, product_id, movement_type, quantity_change, quantity_after, reference_id, note, user_id
    ) values (
      v_sale.branch_id, v_si.product_id, 'return', v_item.quantity, v_after_qty,
      v_return_id, coalesce(nullif(trim(p_reason), ''), 'Qaytarish #' || v_return_number || ' (Chek #' || v_sale.receipt_number || ')'), v_user_id
    );
  end loop;

  update public.returns
  set total_refund = v_total_refund
  where id = v_return_id;

  select count(*) into v_unreturned_count
  from public.sale_items
  where sale_id = p_sale_id
    and quantity > returned_quantity;

  update public.sales
  set status = case when v_unreturned_count = 0 then 'returned' else 'partially_returned' end
  where id = p_sale_id;

  return jsonb_build_object(
    'return_id', v_return_id,
    'return_number', v_return_number,
    'sale_id', p_sale_id,
    'total_refund', v_total_refund
  );
end;
$$;

-- Funksiya chaqirish huquqlarini faqat autentifikatsiya qilingan foydalanuvchilarga berish
revoke all on function public.get_cashier_catalog(text) from public, anon;
grant execute on function public.get_cashier_catalog(text) to authenticated;

revoke all on function public.get_cashier_product_by_barcode(text) from public, anon;
grant execute on function public.get_cashier_product_by_barcode(text) to authenticated;

revoke all on function public.get_cashier_sales(text) from public, anon;
grant execute on function public.get_cashier_sales(text) to authenticated;

revoke all on function public.get_cashier_sale_detail(uuid) from public, anon;
grant execute on function public.get_cashier_sale_detail(uuid) to authenticated;

revoke all on function public.intake_stock(uuid, uuid, integer, text) from public, anon;
grant execute on function public.intake_stock(uuid, uuid, integer, text) to authenticated;

revoke all on function public.create_transfer(uuid, uuid, jsonb, text) from public, anon;
grant execute on function public.create_transfer(uuid, uuid, jsonb, text) to authenticated;

revoke all on function public.create_sale(text, numeric, jsonb) from public, anon;
grant execute on function public.create_sale(text, numeric, jsonb) to authenticated;

revoke all on function public.process_return(uuid, jsonb, text) from public, anon;
grant execute on function public.process_return(uuid, jsonb, text) to authenticated;

-- 003: Boshlang'ich 2 ta filialni qo'shish (idempotent)
insert into public.branches (name, address, phone)
values
  ('1-filial (Markaziy)', 'Toshkent sh., Chilonzor tumani', '+998 90 000 00 01'),
  ('2-filial (Yunusobod)', 'Toshkent sh., Yunusobod tumani', '+998 90 000 00 02')
on conflict (name) do nothing;
