alter table public.lists add column if not exists playlist_name varchar;
alter table public.lists add column if not exists playlist_type varchar;
alter table public.lists add column if not exists m3u_url text;
alter table public.lists add column if not exists epg_url text;
alter table public.lists add column if not exists protect_pin varchar;

insert into public.lists (
  mac_address, playlist_name, playlist_type, m3u_url, epg_url, protect_pin, created_at
)
select mac_address, playlist_name, playlist_type, m3u_url, epg_url, protect_pin, created_at
from public.app_users
where playlist_name is not null
   or playlist_type is not null
   or m3u_url is not null
   or epg_url is not null
   or protect_pin is not null;

alter table public.app_users drop column if exists playlist_name;
alter table public.app_users drop column if exists playlist_type;
alter table public.app_users drop column if exists m3u_url;
alter table public.app_users drop column if exists epg_url;
alter table public.app_users drop column if exists protect_pin;
