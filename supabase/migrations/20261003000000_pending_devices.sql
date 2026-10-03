-- A device can exist before a partner code is applied.
-- dns_id stays null while the MAC is pending; activation fills it in.
alter table public.app_users
  alter column dns_id drop not null;

-- One row per device. The previous unique key is (dns_id, mac), which
-- treats two pending rows (null dns_id) as distinct.
create unique index if not exists app_users_mac_address_uidx
  on public.app_users (mac_address);
