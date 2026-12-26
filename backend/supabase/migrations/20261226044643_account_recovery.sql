alter table public.admins add column reset_digest text, add column reset_expires_at timestamptz;
alter table public.customer_accounts add column reset_digest text, add column reset_expires_at timestamptz;
create unique index admin_reset on public.admins(reset_digest) where reset_digest is not null;
create unique index customer_reset on public.customer_accounts(reset_digest) where reset_digest is not null;
grant select(reset_digest,reset_expires_at),update(reset_digest,reset_expires_at) on public.admins to ck_backend;
grant select(reset_digest,reset_expires_at),update(password_hash,reset_digest,reset_expires_at) on public.customer_accounts to ck_backend;
create policy account_recovery on public.customer_accounts for update to ck_backend using(true) with check(true);
