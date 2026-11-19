-- Cart checkout: orders, their lines, coupons and newsletter sign-ups.

create table coupons (
  code        text primary key,                 -- stored uppercase
  percent     integer not null check (percent between 1 and 90),
  label       text not null default '',
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
-- Same welcome code as the live shop.
insert into coupons (code, percent, label) values ('AMOR-AL-ARTE-10', 10, 'Bienvenida');

create sequence order_number_seq start 1001;

create table orders (
  id               serial primary key,
  number           integer not null unique default nextval('order_number_seq'),
  token            text not null unique,           -- private link to the order page
  status           text not null check (status in ('awaiting_transfer', 'awaiting_payment', 'paid', 'payment_failed', 'cancelled')),
  payment_method   text not null check (payment_method in ('transferencia', 'mercadopago')),
  -- buyer
  name             text not null,
  email            text not null,
  phone            text not null,
  address          text not null,
  city             text not null,
  province         text not null,
  postal_code      text not null,
  notes            text not null default '',
  newsletter       boolean not null default false,
  -- money (ARS, whole pesos)
  subtotal         integer not null,
  discount_type    text not null check (discount_type in ('none', 'transfer', 'coupon')),
  discount_amount  integer not null default 0,
  coupon_code      text,
  shipping_mode    text not null check (shipping_mode in ('cordoba', 'coordinar')),
  shipping_cost    integer not null default 0,
  total            integer not null,
  -- Mercado Pago
  mp_preference_id text,
  mp_payment_id    text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index orders_status_idx on orders(status, created_at desc);

-- Name, artist and price are copied at purchase time, so later catalog changes don't alter the order.
create table order_items (
  id           serial primary key,
  order_id     integer not null references orders(id) on delete cascade,
  product_id   text not null,
  name         text not null,
  artist_slug  text not null,
  artist_name  text not null,
  unit_price   integer not null,
  quantity     integer not null check (quantity between 1 and 10)
);
create index order_items_order_idx on order_items(order_id);
create index order_items_artist_idx on order_items(artist_slug);

-- Status changes (who and when), shown in the panel.
create table order_events (
  id          serial primary key,
  order_id    integer not null references orders(id) on delete cascade,
  status      text not null,
  note        text not null default '',
  user_id     integer references admin_users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index order_events_order_idx on order_events(order_id);

create table newsletter_subscribers (
  email       text primary key,
  name        text not null default '',
  source      text not null default 'checkout',
  created_at  timestamptz not null default now()
);
