alter table public.products add column options jsonb not null default '{}'::jsonb;
alter table public.order_items add column selection jsonb not null default '{}'::jsonb;
alter table public.orders add column delivery_fee integer not null default 0 check(delivery_fee>=0), add column notes text, add column provider text;
update public.products set options=case
 when image_url in ('/10.jpg','/3.jpg') then '{"choices":["Regular","Mild","Hot"],"extras":{"Extra sausage":500,"Cheese":400,"Garlic sauce":200}}'::jsonb
 when image_url='/22.jpg' then '{"choices":["Golden","Light","Crispy"],"extras":{"Extra egg":400,"Cheese":400,"Sausage":500}}'::jsonb
 else '{"choices":["Sugar","Plain","Cinnamon"],"extras":{"Chocolate drizzle":300,"Caramel dip":300}}'::jsonb end;
create index order_items_order_id on public.order_items(order_id);
create index order_items_product_id on public.order_items(product_id);
create index orders_customer_id on public.orders(customer_id);
create index requests_customer_id on public.catering_requests(customer_id);
create index requests_package_id on public.catering_requests(package_id);
