create table public.customer_accounts (
 id uuid primary key default gen_random_uuid(),
 email text unique not null check(email=lower(email)),
 full_name text not null,
 password_hash text not null,
 created_at timestamptz not null default now()
);
create table public.account_sessions (
 digest text primary key,
 customer_id uuid references public.customer_accounts on delete cascade,
 admin_id integer references public.admins on delete cascade,
 admin_version integer,
 expires_at timestamptz not null,
 check ((admin_id is null) <> (customer_id is null)),
 check ((admin_id is null) = (admin_version is null))
);
create index account_sessions_expiry on public.account_sessions(expires_at);
alter table public.customer_accounts enable row level security;
alter table public.account_sessions enable row level security;
revoke all on public.customer_accounts,public.account_sessions from public,anon,authenticated;
grant select,insert on public.customer_accounts to ck_backend;
grant select,insert,delete on public.account_sessions to ck_backend;
create policy account_read on public.customer_accounts for select to ck_backend using(true);
create policy account_create on public.customer_accounts for insert to ck_backend with check(true);
create policy session_read on public.account_sessions for select to ck_backend using(true);
create policy session_create on public.account_sessions for insert to ck_backend with check(true);
create policy session_remove on public.account_sessions for delete to ck_backend using(true);
