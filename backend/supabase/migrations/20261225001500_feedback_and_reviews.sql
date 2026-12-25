-- Customer feedback, reviews & owner alert contact settings
-- Reviews stay private (is_approved = false) until the owner approves them in Admin -> Reviews.

create table if not exists public.feedback (
  id serial primary key,
  customer_name text not null check (char_length(trim(customer_name)) between 1 and 80),
  order_reference text check (order_reference is null or char_length(order_reference) <= 60),
  rating integer not null check (rating between 1 and 5),
  topic text not null default 'food'
    check (topic in ('food', 'delivery', 'service', 'catering', 'website', 'other')),
  message text not null check (char_length(trim(message)) between 2 and 1000),
  is_approved boolean not null default false,
  owner_reply text check (owner_reply is null or char_length(owner_reply) <= 600),
  created_at timestamptz not null default now()
);

create index if not exists feedback_approved_idx on public.feedback (is_approved, created_at desc);

alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;

grant select, insert on public.feedback to ck_backend;
grant update (is_approved, owner_reply) on public.feedback to ck_backend;
grant usage on sequence public.feedback_id_seq to ck_backend;

create policy backend_feedback_all on public.feedback
  to ck_backend
  using (true)
  with check (true);

-- Owner alert destination settings (editable in Admin -> Business info)
insert into public.settings (key, value) values
  ('owner_email', ''),
  ('owner_whatsapp', '')
on conflict (key) do nothing;

create policy backend_owner_alerts_read on public.settings
  for select to ck_backend
  using (key in ('owner_email', 'owner_whatsapp'));

create policy backend_owner_alerts_edit on public.settings
  for update to ck_backend
  using (key in ('owner_email', 'owner_whatsapp'))
  with check (key in ('owner_email', 'owner_whatsapp'));
