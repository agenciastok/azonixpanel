alter table public.dns_servers drop constraint if exists dns_servers_owner_id_fkey;

alter table public.dns_servers
  add constraint dns_servers_owner_id_fkey
  foreign key (owner_id) references public.panel_users (id) on delete set null;
