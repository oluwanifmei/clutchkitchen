-- Clutch Kitchen database schema (PostgreSQL on Supabase)
-- Money is stored as whole naira (integer). Statuses are plain text with CHECK constraints.

create table categories (
  id serial primary key,
  name text not null,
  sort_order integer not null default 0
);

create table products (
  id serial primary key,
  category_id integer references categories(id),
  name text not null,
  description text,
  price integer not null check (price >= 0),
  image_url text,
  is_available boolean not null default true,
  is_featured boolean not null default false,
  created_at timestamptz not null default now()
);

create table customers (
  id serial primary key,
  name text not null,
  phone text not null,
  email text
);

create table orders (
  id serial primary key,
  order_number text unique not null,            -- also the bank transfer reference
  customer_id integer not null references customers(id),
  type text not null check (type in ('delivery','pickup')),
  address text,
  total integer not null check (total >= 0),    -- calculated by the backend only
  status text not null default 'received'
    check (status in ('received','confirmed','preparing','out_for_delivery','ready_for_pickup','completed','cancelled')),
  payment_status text not null default 'awaiting_payment'
    check (payment_status in ('awaiting_payment','proof_uploaded','paid','expired')),
  payment_proof_url text,
  payment_expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table order_items (
  id serial primary key,
  order_id integer not null references orders(id) on delete cascade,
  product_id integer not null references products(id),
  quantity integer not null check (quantity > 0),
  unit_price integer not null check (unit_price >= 0)   -- price at time of purchase
);

create table catering_packages (
  id serial primary key,
  name text not null,
  description text,
  guests_min integer,
  guests_max integer,
  price integer,
  is_active boolean not null default true
);

create table catering_requests (
  id serial primary key,
  customer_id integer not null references customers(id),
  package_id integer references catering_packages(id),   -- optional: custom requests leave it empty
  event_date date not null,
  guests integer not null check (guests > 0),
  location text,
  notes text,
  quote_amount integer,                                   -- set by the owner
  status text not null default 'new'
    check (status in ('new','quote_sent','accepted','deposit_paid','completed','declined')),
  created_at timestamptz not null default now()
);

create table admins (
  id serial primary key,
  email text unique not null,
  password_hash text not null,                            -- bcrypt hash, never plain text
  created_at timestamptz not null default now()
);

create table settings (
  id serial primary key,
  key text unique not null,
  value text
);

-- Keys the app expects in settings (owner fills these in the admin page):
-- bank_name, account_number, account_name, owner_whatsapp, opening_hours
insert into settings (key, value) values
  ('bank_name', ''), ('account_number', ''), ('account_name', ''),
  ('owner_whatsapp', ''), ('opening_hours', '');

create index on orders (status);
create index on orders (payment_status);
create index on products (category_id);

-- Only the server database role accesses these tables. No browser policies.
alter table categories enable row level security;
alter table products enable row level security;
alter table customers enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table catering_packages enable row level security;
alter table catering_requests enable row level security;
alter table admins enable row level security;
alter table settings enable row level security;
revoke all on categories, products, customers, orders, order_items, catering_packages,
  catering_requests, admins, settings from anon, authenticated;
