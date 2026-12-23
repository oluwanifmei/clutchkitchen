alter table public.admins add column session_version integer not null default 0;
grant update(password_hash,session_version) on public.admins to ck_backend;
create policy backend_change_password on public.admins for update to ck_backend using (true) with check (true);
