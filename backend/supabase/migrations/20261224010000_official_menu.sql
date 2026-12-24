-- Official Clutch Kitchen menu & pricing (from approved Risky Burger, Shawarma, Noodles & Zobo menu cards)
-- Preserves old product rows (marks them unavailable instead of deleting) so historic order_items never break.

-- 1. Ensure the official categories exist; the customer UI applies its own display order.
insert into public.categories (name, sort_order)
select v.name, v.sort_order
from (values
  ('Risky Burger', 1),
  ('Shawarma', 2),
  ('Noodles', 3),
  ('Zobo', 4)
) as v(name, sort_order)
where not exists (
  select 1 from public.categories c where lower(c.name) = lower(v.name)
);

-- 2. Hide only the sample catalog rows; leave later admin-created products alone.
update public.products
set is_available = false
where lower(name) in (
  'chicken shawarma',
  'double beef shawarma',
  'egg & cheese toast',
  'puff-puff',
  'spicy indomie',
  'stir-fried spaghetti',
  'sausage roll'
);

-- 3. Insert the 12 official menu items (exact prices from menu cards)
-- Note: Zobo Medium is blank on the source menu card and is intentionally omitted until priced in Admin.
with official(category_name, name, description, price, image_url, is_featured, options) as (
  values
    -- Risky Burger
    ('Risky Burger', 'Risky Burger — Small Bread (¼)', 'Small bread (¼) with 1 egg included. Add extra egg (₦1,500 total), sausage or protein fillings. Extra cream & spice free on request.', 1100, '/risky-burger.svg', false,
      '{"choices":["Regular","Extra cream","Extra spice","Cream & spice"],"extras":{"Extra Egg":400,"Sausage":400,"Chicken Filling":1500,"Beef Suya Filling":1500},"sortOrder":1}'::jsonb),
    ('Risky Burger', 'Risky Burger — Medium Bread (⅓)', 'Medium bread (⅓) with 2 eggs included. Add extra egg (₦2,000 total), sausage or protein fillings. Extra cream & spice free on request.', 1600, '/risky-burger.svg', true,
      '{"choices":["Regular","Extra cream","Extra spice","Cream & spice"],"extras":{"Extra Egg":400,"Sausage":400,"Chicken Filling":1500,"Beef Suya Filling":1500},"sortOrder":2}'::jsonb),
    ('Risky Burger', 'Risky Burger — Big Bread (½)', 'Big bread (½) with 2 eggs included. Add extra egg (₦2,200 total), sausage or protein fillings. Extra cream & spice free on request.', 1800, '/risky-burger.svg', false,
      '{"choices":["Regular","Extra cream","Extra spice","Cream & spice"],"extras":{"Extra Egg":400,"Sausage":400,"Chicken Filling":1500,"Beef Suya Filling":1500},"sortOrder":3}'::jsonb),

    -- Shawarma
    ('Shawarma', 'Shawarma — No Sausage', 'Classic grilled shawarma wrap, no sausage. Extra cream is free on request.', 2000, '/10.jpg', false,
      '{"choices":["Regular","Extra cream"],"extras":{},"sortOrder":1}'::jsonb),
    ('Shawarma', 'Shawarma — 1 Sausage', 'Grilled shawarma wrap with 1 juicy sausage. Extra cream is free on request.', 2500, '/10.jpg', false,
      '{"choices":["Regular","Extra cream"],"extras":{},"sortOrder":2}'::jsonb),
    ('Shawarma', 'Shawarma — 2 Sausages', 'Grilled shawarma wrap loaded with 2 sausages. Extra cream is free on request.', 3000, '/10.jpg', true,
      '{"choices":["Regular","Extra cream"],"extras":{},"sortOrder":3}'::jsonb),
    ('Shawarma', 'Shawarma — Extra Filling', 'Loaded shawarma wrap packed with extra filling. Extra cream is free on request.', 4000, '/10.jpg', false,
      '{"choices":["Regular","Extra cream"],"extras":{},"sortOrder":4}'::jsonb),

    -- Noodles
    ('Noodles', 'Noodles — 1 Pack', 'One pack of freshly cooked noodles. Veggies, onions & extra spicy are FREE on request. Add eggs, proteins or plantain below.', 600, '/indomie.jpg', false,
      '{"choices":["Regular","Extra spicy","Veggies & onions","Spicy + veggies & onions"],"extras":{"Extra Noodle":500,"Extra Egg":400,"Sausage":400,"Shredded Chicken":1200,"Drumstick / Thigh":1500,"Plantain":500,"Smoked Fish":500,"Ponmo":500,"Turkey":3000,"Prawn":1000,"Beef":1000},"sortOrder":1}'::jsonb),
    ('Noodles', 'Noodles — 2 Packs + 1 Egg', 'Two packs of noodles with 1 egg included. Veggies, onions & extra spicy are FREE on request. Customize with proteins & sides.', 1500, '/indomie.jpg', true,
      '{"choices":["Regular","Extra spicy","Veggies & onions","Spicy + veggies & onions"],"extras":{"Extra Noodle":500,"Extra Egg":400,"Sausage":400,"Shredded Chicken":1200,"Drumstick / Thigh":1500,"Plantain":500,"Smoked Fish":500,"Ponmo":500,"Turkey":3000,"Prawn":1000,"Beef":1000},"sortOrder":2}'::jsonb),
    ('Noodles', 'Single Egg', 'One egg prepared fried or boiled — great on its own or alongside noodles.', 500, '/indomie.jpg', false,
      '{"choices":["Fried","Boiled"],"extras":{},"sortOrder":3}'::jsonb),

    -- Drinks (Zobo)
    ('Zobo', 'Zobo — Small', 'Chilled homemade spiced hibiscus drink (small bottle).', 250, '/zobo.svg', false,
      '{"choices":["Chilled"],"extras":{},"sortOrder":1}'::jsonb),
    ('Zobo', 'Zobo — Big', 'Chilled homemade spiced hibiscus drink (big bottle).', 500, '/zobo.svg', false,
      '{"choices":["Chilled"],"extras":{},"sortOrder":2}'::jsonb)
)
insert into public.products (category_id, name, description, price, image_url, is_available, is_featured, options)
select c.id, o.name, o.description, o.price, o.image_url, true, o.is_featured, o.options
from official o
join public.categories c on lower(c.name) = lower(o.category_name)
where not exists (
  select 1 from public.products p where lower(p.name) = lower(o.name)
);

update public.catering_packages set description=case name
  when 'The lunch break' then 'A lunch spread built around Risky Burger and Noodles, with chilled Zobo. Final menu and quote confirmed by the kitchen.'
  when 'The birthday spread' then 'Choose Risky Burger, Shawarma and Noodles, with chilled Zobo for your guests. Final menu and quote confirmed by the kitchen.'
  when 'The big gathering' then 'Build a crowd-sized spread from Risky Burger, Shawarma, Noodles and Zobo. Final portions and quote confirmed by the kitchen.'
  else description
end
where name in ('The lunch break','The birthday spread','The big gathering');
