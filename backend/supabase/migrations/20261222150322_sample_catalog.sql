insert into categories (name,sort_order) values ('Shawarma',1),('Toast',2),('Small chops',3);
insert into products(category_id,name,description,price,image_url,is_featured)
select c.id,v.title,v.description,v.price,v.photo,v.featured from (values
('Shawarma','Chicken shawarma','Grilled chicken, crunchy slaw and garlic sauce',3500,'/10.jpg',true),
('Shawarma','Double beef shawarma','Peppered beef, two sausages and house sauce',4500,'/3.jpg',false),
('Toast','Egg & cheese toast','Golden toast, folded eggs and melted cheese',2200,'/22.jpg',false),
('Small chops','Puff-puff','Six warm bites with a dusting of sugar',1200,'/33.jpg',true)
) as v(category,title,description,price,photo,featured) join categories c on c.name=v.category;
insert into catering_packages(name,description,guests_min) values
('The lunch break','Chicken shawarma, toasted egg sandwiches and a sweet finish of puff-puff.',10),
('The birthday spread','A mix of chicken and double beef wraps with puff-puff to share.',25),
('The big gathering','Shawarma, toasties and trays of puff-puff with portions tailored to your crowd.',50);
grant select on products,categories,catering_packages to anon;
create policy visible_products on products for select to anon using (is_available);
create policy visible_categories on categories for select to anon using (true);
create policy visible_packages on catering_packages for select to anon using (is_active);

