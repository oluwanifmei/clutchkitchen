create table public.kitchen_offers (
 id uuid primary key default gen_random_uuid(),
 title text not null check (char_length(trim(title)) between 1 and 60),
 kind text not null check(kind in ('promotion','code','combo')),
 code text unique,
 percent boolean not null,
 amount integer not null check(amount>0 and (not percent or amount<100)),
 minimum integer not null default 0 check(minimum>=0),
 first_id integer references public.products(id),
 second_id integer references public.products(id),
 starts date not null,
 ends date not null check(ends>=starts),
 enabled boolean not null default false,
 check ((kind='code')=(code is not null)),
 check (kind<>'combo' or (first_id is not null and second_id is not null and first_id<>second_id and not percent))
);
alter table public.kitchen_offers enable row level security;
revoke all on public.kitchen_offers from public,anon,authenticated;
grant select,insert,update,delete on public.kitchen_offers to ck_backend;
create policy backend_offers on public.kitchen_offers to ck_backend using(true) with check(true);
alter table public.orders add column discount integer not null default 0 check(discount>=0), add column offer_title text;
