alter table public.orders add column account_id uuid references public.customer_accounts(id) on delete set null;
create index orders_account_history on public.orders(account_id,id desc) where account_id is not null;
