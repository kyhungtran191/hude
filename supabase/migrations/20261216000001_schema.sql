-- HUDE: bảng dữ liệu. Tiền là số nguyên VND.
create extension if not exists pgcrypto with schema extensions;

create table settings (
  id boolean primary key default true check (id),
  venue_name text not null default 'HUDE',
  address text not null default '',
  phone text not null default '',
  open_hours text not null default '',
  wifi_name text not null default '',
  wifi_password text not null default '',
  bank_bin text not null default '' check (bank_bin ~ '^(\d{6})?$'),
  bank_name text not null default '',
  bank_account text not null default '' check (bank_account ~ '^[0-9A-Za-z]{0,19}$'),
  bank_holder text not null default '',
  day_cutoff_hour int not null default 5 check (day_cutoff_hour between 0 and 12),
  song_limit int not null default 2 check (song_limit between 0 and 20),
  vnd_per_point int not null default 10000 check (vnd_per_point > 0),
  point_value int not null default 500 check (point_value >= 0)
);
insert into settings default values;

create table staff (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  role text not null check (role in ('owner','cashier','waiter','bar','kitchen','stage')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table tables (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  area text not null default '',
  seats int not null default 4 check (seats > 0),
  token text not null unique default encode(extensions.gen_random_bytes(9), 'hex'),
  active boolean not null default true,
  sort int not null default 0
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort int not null default 0,
  active boolean not null default true
);

create table menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references categories(id) on delete restrict,
  name text not null,
  description text not null default '',
  price int not null check (price >= 0),
  station text not null default 'bar' check (station in ('bar','kitchen')),
  image_url text,
  available boolean not null default true,
  active boolean not null default true,
  sort int not null default 0
);

create table option_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  min_select int not null default 0 check (min_select >= 0),
  max_select int not null default 1 check (max_select >= 1 and max_select >= min_select),
  sort int not null default 0
);
create table options (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references option_groups(id) on delete cascade,
  name text not null,
  price_delta int not null default 0 check (price_delta >= 0),
  sort int not null default 0
);
create table item_option_groups (
  item_id uuid not null references menu_items(id) on delete cascade,
  group_id uuid not null references option_groups(id) on delete cascade,
  primary key (item_id, group_id)
);

create table customers (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (phone ~ '^0\d{9}$'),
  name text not null default '',
  points int not null default 0 check (points >= 0),
  created_at timestamptz not null default now()
);
-- Tách riêng để không vai trò nào đọc được PIN, kể cả bản mã hóa.
create table customer_secrets (
  customer_id uuid primary key references customers(id) on delete cascade,
  pin_hash text not null,
  failed int not null default 0,
  locked_until timestamptz
);

create table shifts (
  id uuid primary key default gen_random_uuid(),
  opened_by uuid not null references staff(id),
  opened_at timestamptz not null default now(),
  opening_cash int not null check (opening_cash >= 0),
  closed_by uuid references staff(id),
  closed_at timestamptz,
  counted_cash int check (counted_cash >= 0),
  expected_cash int,
  note text not null default ''
);
create unique index one_open_shift on shifts ((true)) where closed_at is null;

create table shows (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  performer text not null default '',
  description text not null default '',
  starts_at timestamptz not null,
  published boolean not null default true
);

create table reservations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  phone text not null check (phone ~ '^0\d{9}$'),
  party_size int not null check (party_size between 1 and 50),
  starts_at timestamptz not null,
  note text not null default '' check (length(note) <= 500),
  status text not null default 'requested' check (status in ('requested','confirmed','seated','cancelled','no_show')),
  table_id uuid references tables(id),
  handled_by uuid references staff(id),
  source_hash text,
  created_at timestamptz not null default now()
);
create index on reservations (starts_at);

-- Lượt khách: từ lúc mở bàn đến lúc trả tiền.
create table table_sessions (
  id uuid primary key default gen_random_uuid(),
  bill_no bigint generated always as identity unique,
  table_id uuid not null references tables(id),
  status text not null default 'pending' check (status in ('pending','open','closed')),
  join_code text,
  join_failed int not null default 0,
  join_locked_until timestamptz,
  guest_count int not null default 1 check (guest_count between 1 and 100),
  customer_id uuid references customers(id),
  reservation_id uuid references reservations(id),
  created_at timestamptz not null default now(),
  opened_at timestamptz,
  opened_by uuid references staff(id),
  discount_percent int not null default 0 check (discount_percent between 0 and 100),
  discount_amount int not null default 0 check (discount_amount >= 0),
  discount_reason text not null default '',
  points_to_redeem int not null default 0 check (points_to_redeem >= 0),
  closed_at timestamptz,
  closed_by uuid references staff(id),
  close_reason text check (close_reason in ('paid','walkout','merged','rejected')),
  close_note text not null default '',
  merged_into uuid references table_sessions(id),
  -- chốt lại khi đóng bill
  business_date date,
  subtotal int,
  discount int,
  points_discount int,
  total int
);
create unique index one_live_session_per_table on table_sessions (table_id) where status <> 'closed';
create index on table_sessions (business_date);

create table session_devices (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references table_sessions(id) on delete cascade,
  device_hash text not null,
  approved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (session_id, device_hash)
);
create index on session_devices (device_hash);

create table orders (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references table_sessions(id) on delete cascade,
  device_hash text,
  placed_by uuid references staff(id),
  client_key uuid not null unique,
  status text not null check (status in ('awaiting','accepted','rejected')),
  note text not null default '' check (length(note) <= 300),
  created_at timestamptz not null default now(),
  accepted_at timestamptz
);
create index on orders (session_id);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  session_id uuid not null references table_sessions(id) on delete cascade,
  menu_item_id uuid references menu_items(id) on delete set null,
  name text not null,
  station text not null check (station in ('bar','kitchen')),
  options jsonb not null default '[]',
  note text not null default '' check (length(note) <= 200),
  unit_price int not null check (unit_price >= 0),
  qty int not null check (qty between 1 and 50),
  line_total int generated always as (unit_price * qty) stored,
  status text not null check (status in ('awaiting','queued','making','ready','served','cancelled')),
  cancel_reason text not null default '',
  created_at timestamptz not null default now(),
  queued_at timestamptz,
  making_at timestamptz,
  ready_at timestamptz,
  served_at timestamptz
);
create index on order_items (session_id);
create index on order_items (station, status);

create table payments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references table_sessions(id),
  shift_id uuid not null references shifts(id),
  method text not null check (method in ('cash','transfer')),
  amount int not null check (amount > 0),
  client_key uuid not null unique,
  received_by uuid not null references staff(id),
  created_at timestamptz not null default now(),
  voided_at timestamptz
);
create index on payments (session_id);
create index on payments (shift_id);

create table service_calls (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references table_sessions(id) on delete cascade,
  kind text not null check (kind in ('help','bill')),
  created_at timestamptz not null default now(),
  done_at timestamptz,
  done_by uuid references staff(id)
);
create unique index one_open_call on service_calls (session_id, kind) where done_at is null;

create table song_requests (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references table_sessions(id) on delete cascade,
  table_name text not null,
  title text not null check (length(title) between 1 and 120),
  artist text not null default '' check (length(artist) <= 120),
  message text not null default '' check (length(message) <= 200),
  status text not null default 'waiting' check (status in ('waiting','accepted','played','declined')),
  created_at timestamptz not null default now()
);

create table point_entries (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers(id) on delete cascade,
  session_id uuid references table_sessions(id),
  delta int not null,
  kind text not null check (kind in ('earn','redeem','adjust','reversal')),
  note text not null default '',
  created_by uuid references staff(id),
  created_at timestamptz not null default now()
);
create index on point_entries (customer_id);

create table audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  staff_id uuid references staff(id),
  action text not null,
  session_id uuid references table_sessions(id),
  detail jsonb not null default '{}'
);
create index on audit_log (at);

-- ---------- Phân quyền ----------
create function my_role() returns text language sql stable security definer
set search_path = public, pg_temp as
$$ select role from staff where id = auth.uid() and active $$;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;

  -- mọi nhân viên đều đọc được
  foreach t in array array['settings','staff','tables','categories','menu_items','option_groups','options',
    'item_option_groups','shows','table_sessions','orders','order_items','service_calls','song_requests'] loop
    execute format('grant select on %I to authenticated', t);
    execute format('create policy staff_read on %I for select to authenticated using ((select my_role()) is not null)', t);
  end loop;

  -- dữ liệu cá nhân và tiền: chỉ người cần dùng
  foreach t in array array['reservations','customers'] loop
    execute format('grant select on %I to authenticated', t);
    execute format('create policy front_read on %I for select to authenticated using ((select my_role()) in (''owner'',''cashier'',''waiter''))', t);
  end loop;
  foreach t in array array['payments','shifts','point_entries'] loop
    execute format('grant select on %I to authenticated', t);
    execute format('create policy cash_read on %I for select to authenticated using ((select my_role()) in (''owner'',''cashier''))', t);
  end loop;
  grant select on audit_log to authenticated;
  create policy owner_read on audit_log for select to authenticated using ((select my_role()) = 'owner');

  -- chủ quán sửa trực tiếp phần cấu hình; mọi thứ khác đi qua hàm
  foreach t in array array['categories','menu_items','option_groups','options','item_option_groups','shows','tables'] loop
    execute format('grant insert, update, delete on %I to authenticated', t);
    execute format('create policy owner_write on %I for all to authenticated using ((select my_role()) = ''owner'') with check ((select my_role()) = ''owner'')', t);
  end loop;
  grant update on settings to authenticated;
  create policy owner_write on settings for update to authenticated
    using ((select my_role()) = 'owner') with check ((select my_role()) = 'owner');
end $$;

alter publication supabase_realtime add table
  table_sessions, orders, order_items, service_calls, song_requests, reservations, menu_items, tables;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu', 'menu', true, 5242880, array['image/jpeg','image/png','image/webp']);
create policy menu_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'menu' and (select public.my_role()) = 'owner');
create policy menu_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'menu' and (select public.my_role()) = 'owner');
