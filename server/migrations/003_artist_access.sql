-- Phase 2b: each artist gets her own access to the panel.

-- Accounts are either the Landi team ('admin') or one artist ('artist').
alter table admin_users add column role text not null default 'admin' check (role in ('admin', 'artist'));
alter table admin_users add column artist_slug text references artists(slug) on delete cascade;
alter table admin_users add constraint admin_users_artist_role check ((role = 'artist') = (artist_slug is not null));
create index admin_users_artist_idx on admin_users(artist_slug);

-- Bio written in the panel. Wins over the imported one, and the importer never touches it.
alter table artists add column bio_override text not null default '';

-- One-time invitation links (sent by the team over WhatsApp). Only a hash of the token is stored.
create table artist_invitations (
  token_hash  text primary key,
  artist_slug text not null references artists(slug) on delete cascade,
  created_by  integer references admin_users(id) on delete set null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  used_by     integer references admin_users(id) on delete set null
);
create index artist_invitations_artist_idx on artist_invitations(artist_slug);
