alter table public.orders
  add column transfer_recipient jsonb,
  add column delivery_area text,
  add column transfer_verified_at timestamptz,
  add column transfer_verified_by integer;
grant update(transfer_verified_at,transfer_verified_by) on public.orders to ck_backend;
