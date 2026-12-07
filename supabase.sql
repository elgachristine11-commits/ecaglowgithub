-- ECA GLOW - Skema database Supabase
-- Jalankan di Supabase Dashboard > SQL Editor > New query > Run

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  nama_lengkap text, no_hp text, alamat text,
  role text not null default 'pelanggan' check (role in ('admin','pelanggan')),
  created_at timestamptz default now()
);
create table categories (
  id bigint generated always as identity primary key,
  nama_kategori text not null
);
create table products (
  id bigint generated always as identity primary key,
  category_id bigint references categories(id) on delete set null,
  nama_produk text not null, deskripsi text,
  harga numeric not null check (harga >= 0),
  stok int not null default 0 check (stok >= 0),
  gambar_url text, created_at timestamptz default now()
);
create table orders (
  id bigint generated always as identity primary key,
  user_id uuid not null references profiles(id),
  total_harga numeric not null default 0,
  alamat_kirim text not null,
  status text not null default 'menunggu_pembayaran'
    check (status in ('menunggu_pembayaran','dikemas','dikirim','selesai','batal')),
  created_at timestamptz default now()
);
create table order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references orders(id) on delete cascade,
  product_id bigint not null references products(id),
  qty int not null check (qty > 0),
  harga_satuan numeric not null
);
create table payments (
  id bigint generated always as identity primary key,
  order_id bigint unique not null references orders(id) on delete cascade,
  metode text, bukti_url text,
  status text not null default 'menunggu' check (status in ('menunggu','valid','ditolak')),
  created_at timestamptz default now()
);

-- Profil otomatis saat user mendaftar
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id, nama_lengkap) values (new.id, new.raw_user_meta_data->>'nama');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

create function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and role = 'admin')
$$;

-- Buat pesanan (atomik: cek stok, hitung total, kurangi stok)
create function buat_pesanan(p_alamat text, p_metode text, p_items jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_order bigint; v_total numeric := 0; it jsonb; v_prod products%rowtype; v_qty int;
begin
  if auth.uid() is null then raise exception 'Silakan login dulu'; end if;
  if jsonb_array_length(p_items) = 0 then raise exception 'Keranjang kosong'; end if;
  insert into orders(user_id, alamat_kirim) values (auth.uid(), p_alamat) returning id into v_order;
  for it in select * from jsonb_array_elements(p_items) loop
    v_qty := (it->>'qty')::int;
    select * into v_prod from products where id = (it->>'product_id')::bigint for update;
    if not found then raise exception 'Produk tidak ditemukan'; end if;
    if v_qty <= 0 or v_prod.stok < v_qty then raise exception 'Stok % tidak cukup', v_prod.nama_produk; end if;
    update products set stok = stok - v_qty where id = v_prod.id;
    insert into order_items(order_id, product_id, qty, harga_satuan) values (v_order, v_prod.id, v_qty, v_prod.harga);
    v_total := v_total + v_prod.harga * v_qty;
  end loop;
  update orders set total_harga = v_total where id = v_order;
  insert into payments(order_id, metode) values (v_order, p_metode);
  return v_order;
end $$;

-- Pelanggan mengirim bukti bayar
create function kirim_bukti(p_order_id bigint, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update payments set bukti_url = p_path, status = 'menunggu'
   where order_id = p_order_id
     and exists (select 1 from orders where id = p_order_id and user_id = auth.uid());
  if not found then raise exception 'Pesanan tidak ditemukan'; end if;
end $$;

-- Row Level Security
alter table profiles enable row level security;
alter table categories enable row level security;
alter table products enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table payments enable row level security;

create policy "profil sendiri/admin" on profiles for select using (id = auth.uid() or is_admin());
create policy "kategori publik" on categories for select using (true);
create policy "kategori admin" on categories for all using (is_admin()) with check (is_admin());
create policy "produk publik" on products for select using (true);
create policy "produk admin" on products for all using (is_admin()) with check (is_admin());
create policy "pesanan sendiri/admin" on orders for select using (user_id = auth.uid() or is_admin());
create policy "pesanan ubah admin" on orders for update using (is_admin());
create policy "item sendiri/admin" on order_items for select
  using (is_admin() or exists (select 1 from orders o where o.id = order_id and o.user_id = auth.uid()));
create policy "bayar sendiri/admin" on payments for select
  using (is_admin() or exists (select 1 from orders o where o.id = order_id and o.user_id = auth.uid()));
create policy "bayar ubah admin" on payments for update using (is_admin());

-- Storage bukti pembayaran (privat)
insert into storage.buckets (id, name, public) values ('bukti-bayar', 'bukti-bayar', false);
create policy "upload bukti sendiri" on storage.objects for insert to authenticated
  with check (bucket_id = 'bukti-bayar' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "lihat bukti sendiri/admin" on storage.objects for select to authenticated
  using (bucket_id = 'bukti-bayar' and ((storage.foldername(name))[1] = auth.uid()::text or is_admin()));

-- Data awal: produk SKIN1004 (harga contoh, sesuaikan dengan harga jual toko)
insert into categories(nama_kategori) values
 ('Ampoule & Serum'),('Toner'),('Pembersih'),('Pelembap'),('Tabir surya');

insert into products(category_id, nama_produk, deskripsi, harga, stok, gambar_url) values
 ((select id from categories where nama_kategori='Ampoule & Serum'),'SKIN1004 Madagascar Centella Ampoule 100ml','Ampoule centella untuk menenangkan kulit sensitif dan kemerahan',158000,30,'images/centella-ampoule-100ml.jpg'),
 ((select id from categories where nama_kategori='Ampoule & Serum'),'SKIN1004 Madagascar Centella Ampoule 30ml','Ukuran kecil untuk mencoba atau dibawa bepergian',78000,40,'images/centella-ampoule-30ml.jpg'),
 ((select id from categories where nama_kategori='Ampoule & Serum'),'SKIN1004 Centella Tone Brightening Capsule Ampoule 30ml','Ampoule pencerah untuk kulit kusam',75000,25,'images/tone-brightening-capsule-ampoule-30ml.jpg'),
 ((select id from categories where nama_kategori='Ampoule & Serum'),'SKIN1004 Centella Teca Ampoule 50ml','Ampoule untuk membantu menjaga skin barrier',113000,25,'images/teca-ampoule-50ml.jpg'),
 ((select id from categories where nama_kategori='Toner'),'SKIN1004 Madagascar Centella Toning Toner 210ml','Toner dengan PHA untuk membantu mengangkat sel kulit mati',120000,35,'images/centella-toning-toner-210ml.jpg'),
 ((select id from categories where nama_kategori='Toner'),'SKIN1004 Centella Hyalu-Cica Brightening Toner 210ml','Toner pelembap dan pencerah dengan hyaluronic acid',141000,30,'images/hyalu-cica-brightening-toner-210ml.jpg'),
 ((select id from categories where nama_kategori='Pembersih'),'SKIN1004 Madagascar Centella Ampoule Foam 125ml','Pembersih wajah berbusa lembut',89000,40,'images/ampoule-foam-125ml.jpg'),
 ((select id from categories where nama_kategori='Pembersih'),'SKIN1004 Madagascar Centella Light Cleansing Oil 200ml','Cleansing oil ringan pengangkat make up dan sunscreen',140000,20,'images/light-cleansing-oil-200ml.jpg'),
 ((select id from categories where nama_kategori='Pelembap'),'SKIN1004 Madagascar Centella Soothing Cream 75ml','Krim pelembap penenang kulit',120000,28,'images/centella-soothing-cream-75ml.jpg'),
 ((select id from categories where nama_kategori='Pelembap'),'SKIN1004 Centella Teca Cream 75ml','Krim untuk memperkuat skin barrier',133000,22,'images/teca-cream-75ml.jpg'),
 ((select id from categories where nama_kategori='Tabir surya'),'SKIN1004 Hyalu-Cica Water-Fit Sun Serum SPF50+ 50ml','Sunscreen bertekstur serum, ringan, tanpa white cast',135000,30,'images/hyalu-cica-water-fit-sun-serum-50ml.jpg');


-- AKUN CONTOH ECA GLOW (jalankan SETELAH schema.sql)
-- Admin   : username "admin" (email admin@ecaglow.com) / admin123
-- Pembeli : elga@gmail.com / elga123
-- Catatan: ganti password ini sebelum website dipublikasikan.

create extension if not exists pgcrypto;

do $$
declare
  v_admin uuid := gen_random_uuid();
  v_elga  uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token)
  values
   ('00000000-0000-0000-0000-000000000000', v_admin, 'authenticated', 'authenticated', 'admin@ecaglow.com',
    crypt('admin123', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
    '{"nama":"Admin Eca Glow"}', now(), now(), '', '', '', ''),
   ('00000000-0000-0000-0000-000000000000', v_elga, 'authenticated', 'authenticated', 'elga@gmail.com',
    crypt('elga123', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
    '{"nama":"Elga"}', now(), now(), '', '', '', '');

  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values
   (gen_random_uuid(), v_admin, v_admin::text, jsonb_build_object('sub', v_admin::text, 'email', 'admin@ecaglow.com'), 'email', now(), now(), now()),
   (gen_random_uuid(), v_elga,  v_elga::text,  jsonb_build_object('sub', v_elga::text,  'email', 'elga@gmail.com'),   'email', now(), now(), now());

  -- profil dibuat otomatis oleh trigger; jadikan akun pertama sebagai admin
  update profiles set role = 'admin' where id = v_admin;
end $$;
