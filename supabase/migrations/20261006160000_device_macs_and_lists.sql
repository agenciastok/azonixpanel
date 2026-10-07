-- MAC visto na primeira abertura do aplicativo. Só o endereço.
create table if not exists public.device_macs (
  mac_address varchar(64) primary key
);

comment on table public.device_macs is
  'Registro do endereço MAC na primeira abertura do aplicativo.';

-- Credenciais de lista. Um MAC pode ter várias.
create table if not exists public.lists (
  id           bigint generated always as identity primary key,
  mac_address  varchar(64)  not null references public.device_macs (mac_address) on update cascade on delete cascade,
  dns_id       bigint       references public.dns_servers (id) on delete restrict,
  username     varchar(120) not null default '',
  password     varchar(120) not null default '',
  created_at   timestamptz  not null default now()
);

comment on table public.lists is
  'Listas do aparelho. mac_address referencia device_macs.';

create index if not exists lists_mac_address_idx
  on public.lists (mac_address);

create unique index if not exists lists_mac_dns_user_uidx
  on public.lists (mac_address, dns_id, username)
  where dns_id is not null;

insert into public.device_macs (mac_address)
select distinct mac_address
from public.app_users
where mac_address is not null
  and btrim(mac_address) <> ''
on conflict (mac_address) do nothing;

insert into public.lists (mac_address, dns_id, username, password, created_at)
select mac_address,
       dns_id,
       coalesce(username, ''),
       coalesce(password, ''),
       created_at
from public.app_users
where dns_id is not null
   or btrim(coalesce(username, '')) <> ''
   or btrim(coalesce(password, '')) <> '';

alter table public.app_users drop constraint if exists app_users_dns_id_mac_address_key;
alter table public.app_users drop constraint if exists app_users_dns_id_fkey;
drop index if exists public.app_users_dns_id_idx;

alter table public.app_users drop column if exists dns_id;
alter table public.app_users drop column if exists username;
alter table public.app_users drop column if exists password;

alter table public.app_users
  drop constraint if exists app_users_mac_address_fkey;

alter table public.app_users
  add constraint app_users_mac_address_fkey
  foreign key (mac_address) references public.device_macs (mac_address)
  on update cascade on delete cascade;

alter table public.device_macs enable row level security;
alter table public.device_macs force row level security;
alter table public.lists enable row level security;
alter table public.lists force row level security;

revoke all on public.device_macs from anon, authenticated;
revoke all on public.lists from anon, authenticated;
