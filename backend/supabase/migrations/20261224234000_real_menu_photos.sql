-- Upgrade official menu items from placeholder SVGs to real food photography
-- Safe to run multiple times (idempotent UPDATE only; preserves prices, options and order history).

update public.products set image_url = '/22.jpg'
where lower(name) like 'risky burger%small%';

update public.products set image_url = '/risky-burger.jpg'
where lower(name) like 'risky burger%medium%'
   or lower(name) like 'risky burger%big%';

update public.products set image_url = '/5.jpg'
where lower(name) in ('shawarma — no sausage', 'shawarma — 2 sausages');

update public.products set image_url = '/10.jpg'
where lower(name) = 'shawarma — 1 sausage';

update public.products set image_url = '/3.jpg'
where lower(name) = 'shawarma — extra filling';

update public.products set image_url = '/noodles.jpg'
where lower(name) = 'noodles — 2 packs + 1 egg';

update public.products set image_url = '/indomie.jpg'
where lower(name) in ('noodles — 1 pack', 'single egg');

update public.products set image_url = '/zobo.jpg'
where lower(name) like 'zobo%';
