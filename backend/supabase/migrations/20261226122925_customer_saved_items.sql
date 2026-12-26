create table public.customer_favourites (
  account_id uuid not null references public.customer_accounts(id) on delete cascade,
  product_id integer not null references public.products(id) on delete cascade,
  primary key(account_id,product_id)
);
create table public.delivery_addresses (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.customer_accounts(id) on delete cascade,
  slot smallint not null check(slot between 1 and 5),
  label text not null check(char_length(trim(label)) between 1 and 32),
  address text not null check(char_length(trim(address)) between 1 and 240),
  zone text not null check(zone in ('Zone A','Zone B','Zone C')),
  unique(account_id,slot)
);
create unique index delivery_label on public.delivery_addresses(account_id,lower(label));
alter table public.customer_favourites enable row level security;
alter table public.delivery_addresses enable row level security;
revoke all on public.customer_favourites,public.delivery_addresses from public,anon,authenticated;
grant select,insert,delete on public.customer_favourites,public.delivery_addresses to ck_backend;
grant update(label,address,zone) on public.delivery_addresses to ck_backend;
create policy backend_favourites on public.customer_favourites to ck_backend using(true) with check(true);
create policy backend_addresses on public.delivery_addresses to ck_backend using(true) with check(true);
