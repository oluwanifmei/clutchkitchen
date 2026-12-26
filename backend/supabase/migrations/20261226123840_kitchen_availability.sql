insert into public.settings(key,value)
values ('kitchen_availability','{"revision":0,"paused":false,"automatic":false,"minutes":null,"days":[null,null,null,null,null,null,null]}')
on conflict(key) do nothing;
create policy kitchen_availability_read on public.settings for select to ck_backend using(key='kitchen_availability');
create policy kitchen_availability_edit on public.settings for update to ck_backend using(key='kitchen_availability') with check(key='kitchen_availability');
