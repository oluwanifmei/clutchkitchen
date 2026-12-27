insert into public.settings(key,value) values('delivery_fees','{"UI":800,"Within Agbowo":800,"Bodija":1500,"Ojoo":1500,"Ajibode":1500,"Dugbe":2200}');
create policy delivery_fee_read on public.settings for select to ck_backend using(key='delivery_fees');
create policy delivery_fee_edit on public.settings for update to ck_backend using(key='delivery_fees') with check(key='delivery_fees');
alter table public.delivery_addresses drop constraint delivery_addresses_zone_check;
alter table public.delivery_addresses add constraint delivery_addresses_area_check check(zone in ('UI','Within Agbowo','Bodija','Ojoo','Ajibode','Dugbe')) not valid;
