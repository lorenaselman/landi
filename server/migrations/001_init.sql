-- Landi catalog + image pipeline (PostgreSQL).

create table artists (
  slug        text primary key,              -- store path on the live site, e.g. 'botania'
  name        text not null,
  bio         text not null default '',
  image_url   text not null default '',
  store_url   text not null default '',
  instagram   text not null default '',       -- username without @
  updated_at  timestamptz not null default now()
);

create table products (
  id           text primary key,              -- slug on the live site
  name         text not null,
  price_label  text not null,                 -- as shown, e.g. 'Desde $ 75.000'
  price_ars    integer,                       -- numeric price (lowest when 'Desde')
  category     text not null default '',
  tags         text[] not null default '{}',
  status       text not null default '',      -- 'Disponible' | 'Por encargo' | 'Agotado'
  description  text not null default '',
  inspiration  text not null default '',
  url          text not null,
  artist_slug  text not null references artists(slug),
  position     integer not null,              -- order in the live shop listing
  updated_at   timestamptz not null default now()
);
create index products_artist_idx on products(artist_slug);

-- One row per original photo. `id` is a stable hash of the source URL.
create table product_images (
  id             text primary key,
  product_id     text not null references products(id) on delete cascade,
  position       integer not null,
  source_url     text not null,
  width          integer,
  height         integer,
  dominant_color text,                        -- '#rrggbb', shown before the photo loads
  blur_data_url  text,                        -- tiny WebP preview as a data: URL
  status         text not null default 'pending' check (status in ('pending', 'ready', 'failed')),
  last_error     text,
  fetched_at     timestamptz,
  unique (product_id, position)
);
create index product_images_status_idx on product_images(status);

-- Each resized WebP we have generated and stored on disk.
create table image_variants (
  image_id    text not null references product_images(id) on delete cascade,
  width       integer not null,
  format      text not null default 'webp',
  path        text not null,                  -- relative to the storage directory
  bytes       integer not null,
  created_at  timestamptz not null default now(),
  primary key (image_id, width, format)
);
