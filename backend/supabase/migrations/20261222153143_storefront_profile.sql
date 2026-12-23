insert into public.settings(key,value) values ('public_phone',''),('public_whatsapp',''),('location',''),('opening_hours',''),('service_areas',''),('story','') on conflict(key) do nothing;
grant select(key,value),update(value) on public.settings to ck_backend;
create policy backend_public_profile on public.settings to ck_backend using (key in ('public_phone','public_whatsapp','location','opening_hours','service_areas','story')) with check(key in ('public_phone','public_whatsapp','location','opening_hours','service_areas','story'));
grant insert,update on public.catering_packages to ck_backend;
grant usage on sequence public.catering_packages_id_seq to ck_backend;
create policy backend_package_insert on public.catering_packages for insert to ck_backend with check(true);
create policy backend_package_update on public.catering_packages for update to ck_backend using(true) with check(true);
