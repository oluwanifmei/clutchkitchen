-- Enable manual bank transfer details and payment proof tracking for the backend API role.
insert into public.settings(key, value) values
  ('bank_name', ''),
  ('account_number', ''),
  ('account_name', '')
on conflict (key) do nothing;

create policy backend_bank_read on public.settings
  for select to ck_backend
  using (key in ('bank_name', 'account_number', 'account_name'));

create policy backend_bank_edit on public.settings
  for update to ck_backend
  using (key in ('bank_name', 'account_number', 'account_name'))
  with check (key in ('bank_name', 'account_number', 'account_name'));

grant update (payment_proof_url) on public.orders to ck_backend;
