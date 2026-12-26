create table public.kitchen_stories(
 id uuid primary key default gen_random_uuid(),
 product_id integer not null references public.products(id) on delete cascade,
 caption text not null check(length(caption) between 1 and 60),
 mime text not null check(mime in ('image/jpeg','image/png','image/webp','video/mp4','video/webm')),
 content bytea not null check(octet_length(content) between 12 and 4194304),
 featured_at timestamptz not null default clock_timestamp()
);
alter table public.kitchen_stories enable row level security;
revoke all on public.kitchen_stories from public,anon,authenticated;
grant select,insert,update,delete on public.kitchen_stories to ck_backend;
create policy kitchen_backend on public.kitchen_stories for all to ck_backend using(true) with check(true);
