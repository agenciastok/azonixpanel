-- Several playlists can belong to the same MAC.
-- Favorites are stored per list, not per device.

drop index if exists public.app_users_mac_address_uidx;

create unique index if not exists app_users_mac_dns_uidx
  on public.app_users (mac_address, dns_id)
  where dns_id is not null;

create unique index if not exists app_users_mac_pending_uidx
  on public.app_users (mac_address)
  where dns_id is null;

create table if not exists public.list_favorites (
  id           bigint generated always as identity primary key,
  user_id      varchar(64)  not null,
  list_id      bigint       not null references public.app_users(id) on delete cascade,
  content_id   varchar(180) not null,
  kind         varchar(24)  not null default '',
  name         varchar(240) not null default '',
  created_at   timestamptz  not null default now(),

  constraint list_favorites_user_list_content_key unique (user_id, list_id, content_id)
);

comment on table public.list_favorites is
  'Favoritos isolados por aparelho (user_id = MAC) e lista (list_id = app_users.id).';

create index if not exists list_favorites_user_list_idx
  on public.list_favorites (user_id, list_id);

alter table public.list_favorites enable row level security;
alter table public.list_favorites force row level security;

revoke all on public.list_favorites from anon, authenticated;
