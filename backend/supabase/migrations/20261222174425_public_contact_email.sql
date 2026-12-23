insert into public.settings(key,value) values ('public_email','') on conflict(key) do nothing;
create policy backend_email_read on public.settings for select to ck_backend using (key='public_email');
create policy backend_email_edit on public.settings for update to ck_backend using (key='public_email') with check (key='public_email');
