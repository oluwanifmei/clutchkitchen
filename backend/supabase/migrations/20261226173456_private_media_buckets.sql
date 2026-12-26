insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
select b,b,false,4194304,array['image/jpeg','image/png','image/webp'] ||
 case when b='ck-stories' then array['video/mp4','video/webm'] else array[]::text[] end
from unnest(array['ck-menu','ck-stories','ck-receipts']) b;

create table public.ck_media_access (
  singleton boolean primary key default true check(singleton),
  token text not null default (gen_random_uuid()::text || gen_random_uuid()::text)
);
alter table public.ck_media_access enable row level security;
revoke all on public.ck_media_access from public,anon,authenticated;
grant select on public.ck_media_access to ck_backend,service_role;
create policy read_media_access on public.ck_media_access for select to ck_backend using(true);
insert into public.ck_media_access default values;
