-- Mapeamento público Roku: chave interna roku:<id> permanece PK em device_macs.
-- display_mac é código visual (MAC localmente administrado), não autenticação.

create table if not exists public.roku_devices (
  storage_key  varchar(64) primary key
    references public.device_macs (mac_address) on update cascade on delete cascade,
  display_mac  varchar(17) not null,
  created_at   timestamptz not null default now(),
  device_model varchar(80),
  app_version  varchar(40),
  constraint roku_devices_storage_key_format
    check (storage_key ~ '^roku:[0-9a-z]{32}$'),
  constraint roku_devices_display_mac_format
    check (display_mac ~ '^[0-9A-F]{2}(:[0-9A-F]{2}){5}$'),
  constraint roku_devices_display_mac_local
    check ((get_byte(decode(replace(display_mac, ':', ''), 'hex'), 0) & 3) = 2)
);

create unique index if not exists roku_devices_display_mac_key on public.roku_devices (display_mac);

comment on table public.roku_devices is
  'MAC virtual e metadados da Roku. Identidade interna continua em device_macs.mac_address = roku:<id>.';

create or replace function slimflix_private.roku_display_mac_not_android()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (
    select 1 from public.device_macs d
     where d.mac_address = new.display_mac
  ) then
    raise exception 'display_mac colide com um MAC Android'
      using errcode = 'unique_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_roku_display_mac_not_android on public.roku_devices;
create trigger trg_roku_display_mac_not_android
  before insert or update of display_mac on public.roku_devices
  for each row execute function slimflix_private.roku_display_mac_not_android();

alter table public.roku_devices enable row level security;
alter table public.roku_devices force row level security;
revoke all on public.roku_devices from anon, authenticated;
grant all on public.roku_devices to service_role;
