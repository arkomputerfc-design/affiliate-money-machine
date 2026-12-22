-- Tanpa daftar kolom, hapus produk ikut mengosongkan user_id (NOT NULL) dan gagal.
alter table public.commission_records
  drop constraint if exists commission_records_product_id_user_id_fkey;
alter table public.commission_records
  add constraint commission_records_product_id_user_id_fkey
  foreign key (product_id, user_id) references public.products(id, user_id)
  on delete set null (product_id);
