-- ============================================================================
--  SMART SPEND — SCHEMA SUPABASE
-- ============================================================================
--  Cách dùng:
--    1. Vào Supabase Dashboard → SQL Editor → New query
--    2. Dán toàn bộ file này rồi bấm Run
--    3. Lấy Project URL + publishable key: menu trái → Connect (hoặc
--       Project Settings → API Keys). Khoá mới là sb_publishable_...,
--       khoá anon cũ (eyJ...) vẫn dùng được.
--    4. Tạo file .env.local ở thư mục gốc dự án:
--         VITE_SUPABASE_URL=https://xxxx.supabase.co
--         VITE_SUPABASE_ANON_KEY=sb_publishable_...
--    5. npm run build   (Vite tự đọc .env.local)
--    6. Nạp trang / đăng ký tài khoản → dữ liệu lưu trên Supabase, đồng bộ
--       được giữa mọi thiết bị.
--
--  BẢO MẬT: mọi bảng đều bật Row Level Security — người dùng chỉ đọc và ghi
--  được dòng dữ liệu có user_id = auth.uid(), tức là dữ liệu của chính họ.
--  Không dùng service_role key ở phía trình duyệt.
-- ============================================================================

-- ---------------------------------------------------------------- HẠNG MỤC
create table if not exists public.categories (
  id                text not null,
  user_id           uuid not null references auth.users(id) on delete cascade,
  name              text not null,
  kind              text not null default 'expense',
  icon              text not null default 'FaEllipsis',
  color             text not null default '#64748b',
  is_essential      boolean not null default false,
  is_discretionary  boolean not null default false,
  is_savings        boolean not null default false,
  is_salary         boolean not null default false,
  is_built_in       boolean not null default false,
  created_at        timestamptz not null default now(),
  synced_at         timestamptz not null default now(),
  -- Khoa chinh theo (user_id, id): id mac dinh (cat_food, wal_cash...) giong nhau o moi tai khoan
  primary key (user_id, id)
);

-- --------------------------------------------------------------------- VÍ
create table if not exists public.wallets (
  id                text not null,
  user_id           uuid not null references auth.users(id) on delete cascade,
  name              text not null,
  type              text not null default 'cash',
  icon              text not null default 'FaWallet',
  color             text not null default '#64748b',
  opening_balance   numeric not null default 0,
  is_built_in       boolean not null default false,
  created_at        timestamptz not null default now(),
  synced_at         timestamptz not null default now(),
  -- Khoa chinh theo (user_id, id): id mac dinh (cat_food, wal_cash...) giong nhau o moi tai khoan
  primary key (user_id, id)
);

-- ------------------------------------------------------------------ DỰ TRÙ
create table if not exists public.budgets (
  id                text not null,
  user_id           uuid not null references auth.users(id) on delete cascade,
  month             text not null,
  category_id       text not null,
  amount            numeric not null default 0,
  note              text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  synced_at         timestamptz not null default now(),
  -- Khoa chinh theo (user_id, id): id mac dinh (cat_food, wal_cash...) giong nhau o moi tai khoan
  primary key (user_id, id)
);

-- --------------------------------------------------------------- GIAO DỊCH
create table if not exists public.transactions (
  id                text not null,
  user_id           uuid not null references auth.users(id) on delete cascade,
  type              text not null default 'expense',
  category_id       text not null,
  wallet_id         text not null,
  amount            numeric not null default 0,
  date              text not null,
  time              text,
  note              text not null default '',
  attachment_ids    jsonb not null default '[]'::jsonb,
  created_at        timestamptz not null default now(),
  synced_at         timestamptz not null default now(),
  -- Khoa chinh theo (user_id, id): id mac dinh (cat_food, wal_cash...) giong nhau o moi tai khoan
  primary key (user_id, id)
);

-- -------------------------------------------------- CHI TIÊU CỐ ĐỊNH HÀNG THÁNG
create table if not exists public.recurrings (
  id                text not null,
  user_id           uuid not null references auth.users(id) on delete cascade,
  name              text not null,
  category_id       text not null,
  wallet_id         text not null,
  amount            numeric not null default 0,
  day_of_month      integer not null default 1,
  note              text,
  active            boolean not null default true,
  auto_post         boolean not null default false,
  created_at        timestamptz not null default now(),
  synced_at         timestamptz not null default now(),
  -- Khoa chinh theo (user_id, id): id mac dinh (cat_food, wal_cash...) giong nhau o moi tai khoan
  primary key (user_id, id)
);

-- ---------------------------------------------------------------- CÀI ĐẶT
create table if not exists public.settings (
  user_id           uuid primary key references auth.users(id) on delete cascade,
  settings          jsonb not null default '{}'::jsonb,
  synced_at         timestamptz not null default now()
);

-- ------------------------------------------------------------------- INDEX
create index if not exists categories_user_idx    on public.categories(user_id);
create index if not exists wallets_user_idx       on public.wallets(user_id);
create index if not exists budgets_user_idx       on public.budgets(user_id);
create index if not exists budgets_month_idx      on public.budgets(user_id, month);
create index if not exists transactions_user_idx  on public.transactions(user_id);
create index if not exists transactions_date_idx  on public.transactions(user_id, date);
create index if not exists recurrings_user_idx    on public.recurrings(user_id);

-- ------------------------------------------------- ROW LEVEL SECURITY (RLS)
alter table public.categories   enable row level security;
alter table public.wallets      enable row level security;
alter table public.budgets      enable row level security;
alter table public.transactions enable row level security;
alter table public.recurrings   enable row level security;
alter table public.settings     enable row level security;

drop policy if exists "huong duoc rieng" on public.categories;
create policy "huong duoc rieng" on public.categories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "huong duoc rieng" on public.wallets;
create policy "huong duoc rieng" on public.wallets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "huong duoc rieng" on public.budgets;
create policy "huong duoc rieng" on public.budgets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "huong duoc rieng" on public.transactions;
create policy "huong duoc rieng" on public.transactions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "huong duoc rieng" on public.recurrings;
create policy "huong duoc rieng" on public.recurrings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "huong duoc rieng" on public.settings;
create policy "huong duoc rieng" on public.settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ------------------------------------------------------------------ QUYỀN
grant select, insert, update, delete on public.categories   to authenticated;
grant select, insert, update, delete on public.wallets      to authenticated;
grant select, insert, update, delete on public.budgets      to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
grant select, insert, update, delete on public.recurrings   to authenticated;
grant select, insert, update, delete on public.settings     to authenticated;

-- ---------------------------------------------------------------------------
-- NANG CAP project da tao bang theo ban cu (khoa chinh chi co `id`):
-- Ban cu khien tai khoan thu hai tro di KHONG luu duoc (trung id cat_food,
-- wal_cash... voi tai khoan dau tien -> RLS chan). Chay 1 lan:
--
-- begin;
-- alter table public.categories   drop constraint categories_pkey,   add primary key (user_id, id);
-- alter table public.wallets      drop constraint wallets_pkey,      add primary key (user_id, id);
-- alter table public.budgets      drop constraint budgets_pkey,      add primary key (user_id, id);
-- alter table public.transactions drop constraint transactions_pkey, add primary key (user_id, id);
-- alter table public.recurrings   drop constraint recurrings_pkey,   add primary key (user_id, id);
-- commit;
-- (Da chay tren project vciyfugujvntudyhyzlr ngay 2026-12-15.)
