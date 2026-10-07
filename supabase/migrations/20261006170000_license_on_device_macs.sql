-- Teste, vencimento e ativação passam a ser do MAC.
alter table public.device_macs
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists expires_at timestamptz,
  add column if not exists is_activated boolean not null default false,
  add column if not exists parental_pin varchar(8) not null default '0000';

alter table public.device_macs
  drop constraint if exists device_macs_parental_pin_format;

alter table public.device_macs
  add constraint device_macs_parental_pin_format
  check (parental_pin ~ '^[0-9]{4,8}$');

update public.device_macs as device
set created_at = account.created_at,
    expires_at = account.expires_at,
    is_activated = account.is_activated,
    parental_pin = account.parental_pin
from public.app_users as account
where account.mac_address = device.mac_address;

alter table public.lists
  drop constraint if exists lists_mac_address_fkey;

alter table public.lists
  add constraint lists_mac_address_fkey
  foreign key (mac_address) references public.device_macs (mac_address)
  on update cascade on delete cascade;

drop table public.app_users;
