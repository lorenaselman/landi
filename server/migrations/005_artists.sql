-- Creator profiles (like landiamano.com/creadores and /{slug}) and buyer reviews.

-- Imported from the live profile. Brand and techniques can be rewritten in the panel (the *_override
-- columns win and the importer never touches them), like bio_override.
alter table artists add column brand               text not null default '';  -- "Espejos de Mosaicos"
alter table artists add column category            text not null default '';  -- "Hogar"
alter table artists add column techniques          text not null default '';  -- after "Técnicas:"
alter table artists add column joined_label        text not null default '';  -- "Creadora en Landi desde Agosto 2026"
alter table artists add column brand_override      text not null default '';
alter table artists add column techniques_override text not null default '';
-- False once the artist no longer appears on the live site (no profile in /creadores and no pieces).
alter table artists add column active              boolean not null default true;

-- Reviews come only from buyers: one per paid order and artist, shown once the team approves it.
create table reviews (
  id          serial primary key,
  artist_slug text not null references artists(slug) on delete cascade,
  order_id    integer not null references orders(id) on delete cascade,
  rating      smallint not null check (rating between 1 and 5),
  body        text not null default '' check (char_length(body) <= 1000),
  author      text not null check (char_length(author) between 1 and 40),
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  integer references admin_users(id) on delete set null,
  unique (order_id, artist_slug)
);
create index reviews_artist_idx on reviews(artist_slug, status);
