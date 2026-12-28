create schema ck_push;
revoke all on schema ck_push from public,anon,authenticated;
grant usage on schema ck_push to ck_backend;
create table ck_push.identity_key (
  singleton boolean primary key default true check(singleton),
  public_key text not null, private_key text not null
);
create table ck_push.devices (
  endpoint text primary key, admin_id integer not null references public.admins(id) on delete cascade,
  version integer not null, keys jsonb not null
);
alter table ck_push.identity_key enable row level security;
alter table ck_push.devices enable row level security;
grant select,insert on ck_push.identity_key to ck_backend;
grant select,insert,update,delete on ck_push.devices to ck_backend;
create policy backend_keys on ck_push.identity_key for all to ck_backend using(true) with check(true);
create policy backend_devices on ck_push.devices for all to ck_backend using(true) with check(true);
