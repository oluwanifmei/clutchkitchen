alter table public.orders
  drop constraint orders_payment_status_check,
  add constraint orders_payment_status_check check (payment_status in
    ('awaiting_payment','proof_uploaded','paid','expired','rejected','cancelled','refund_pending','refunded')),
  add column rejection_reason text,
  add column cancellation_reason text,
  add column refund_reason text,
  add column refund_reference text,
  add column refunded_at timestamptz,
  add column decision_by integer,
  add column proof_version integer not null default 0,
  add constraint order_refund_state check (
    (payment_status <> 'refund_pending' or status='cancelled') and
    (payment_status <> 'refunded' or (status in ('cancelled','completed') and refunded_at is not null and refund_reference is not null)));
grant update(rejection_reason,cancellation_reason,refund_reason,refund_reference,refunded_at,decision_by,proof_version) on public.orders to ck_backend;
