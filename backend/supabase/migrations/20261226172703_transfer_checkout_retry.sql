alter table public.orders add column checkout_key text unique, add column checkout_payload text;
alter table public.orders add constraint orders_checkout_pair check (
  (checkout_key is null and checkout_payload is null) or
  (checkout_key is not null and checkout_payload is not null and length(checkout_key)=64 and length(checkout_payload)=64)
);
