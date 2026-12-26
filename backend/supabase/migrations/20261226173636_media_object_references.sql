lock table public.kitchen_images,public.kitchen_stories in access exclusive mode;
do $$ begin
  if exists(select 1 from public.kitchen_images) or exists(select 1 from public.kitchen_stories) then
    raise exception 'Copy and verify existing media before applying this empty-table migration';
  end if;
end $$;
alter table public.kitchen_images drop column content, add column object_key uuid unique not null;
alter table public.kitchen_stories drop column content, add column object_key uuid unique not null;
grant update(object_key) on public.kitchen_images to ck_backend;

create table public.ck_media_cleanup (
  bucket text not null check(bucket in ('ck-stories','ck-receipts','ck-menu')),
  object_key uuid primary key,
  created_at timestamptz not null default now()
);
alter table public.ck_media_cleanup enable row level security;
revoke all on public.ck_media_cleanup from public,anon,authenticated;
grant select,insert,delete on public.ck_media_cleanup to ck_backend;
create policy cleanup_backend on public.ck_media_cleanup for all to ck_backend using(true) with check(true);

create function public.enqueue_old_media() returns trigger language plpgsql security invoker set search_path='' as $$
declare bucket_name text;
begin
  if tg_op='UPDATE' and old.object_key=new.object_key then return null; end if;
  if tg_table_name='kitchen_stories' then bucket_name:='ck-stories';
  elsif old.order_id is null then bucket_name:='ck-menu';
  else bucket_name:='ck-receipts'; end if;
  insert into public.ck_media_cleanup(bucket,object_key) values(bucket_name,old.object_key) on conflict do nothing;
  return null;
end $$;
revoke execute on function public.enqueue_old_media() from public,anon,authenticated;
create trigger clean_story after delete or update of object_key on public.kitchen_stories for each row execute function public.enqueue_old_media();
create trigger clean_image after delete or update of object_key on public.kitchen_images for each row execute function public.enqueue_old_media();
