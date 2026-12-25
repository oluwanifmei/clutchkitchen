create table public.kitchen_images (
  id uuid primary key default gen_random_uuid(),
  order_id integer unique references public.orders(id) on delete cascade,
  mime text not null check (mime in ('image/jpeg','image/png','image/webp')),
  content bytea not null check (octet_length(content) between 1 and 4194304),
  created_at timestamptz not null default now()
);
alter table public.kitchen_images enable row level security;
revoke all on public.kitchen_images from public, anon, authenticated;
grant select, insert, update (mime, content, created_at) on public.kitchen_images to ck_backend;
create policy kitchen_image_read on public.kitchen_images for select to ck_backend using (true);
create policy kitchen_image_add on public.kitchen_images for insert to ck_backend with check (true);
create policy kitchen_proof_replace on public.kitchen_images for update to ck_backend using (order_id is not null) with check (order_id is not null);
