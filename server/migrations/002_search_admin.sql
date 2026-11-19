-- Phase 2: server-side search, admin accounts, sessions and change history.

create extension if not exists pg_trgm;
create extension if not exists fuzzystrmatch;

-- Lowercase and strip Spanish/Latin accents (works without the unaccent extension).
create or replace function landi_fold(t text) returns text
language sql immutable parallel safe as $$
  select translate(lower(coalesce(t, '')), 'áàâäãéèêëíìîïóòôöõúùûüñç', 'aaaaaeeeeiiiiooooouuuunc')
$$;

create index products_name_trgm_idx on products using gin (landi_fold(name) gin_trgm_ops);

create table admin_users (
  id             serial primary key,
  email          text not null unique,
  name           text not null,
  password_hash  text not null,                -- scrypt$N$r$p$salt$hash
  created_at     timestamptz not null default now(),
  last_login_at  timestamptz
);

-- Only a SHA-256 of the session token is stored; the token itself lives in an httpOnly cookie.
create table admin_sessions (
  token_hash  text primary key,
  user_id     integer not null references admin_users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);
create index admin_sessions_user_idx on admin_sessions(user_id);

-- Every edit made in the admin panel.
create table content_changes (
  id          serial primary key,
  entity      text not null check (entity in ('product', 'artist')),
  entity_id   text not null,
  field       text not null,
  old_value   text,
  new_value   text,
  user_id     integer references admin_users(id) on delete set null,
  changed_at  timestamptz not null default now()
);
create index content_changes_entity_idx on content_changes(entity, entity_id);
