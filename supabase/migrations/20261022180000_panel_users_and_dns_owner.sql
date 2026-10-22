create table if not exists public.panel_users (
  id             bigint generated always as identity primary key,
  name           varchar(120) not null,
  email          varchar(180) not null,
  password_hash  text         not null,
  phone          varchar(32),
  telegram       varchar(64),
  role           varchar(16)  not null default 'reseller',
  status         boolean      not null default true,
  expires_at     timestamptz,
  created_at     timestamptz  not null default now(),
  constraint panel_users_email_key unique (email),
  constraint panel_users_role_check check (role in ('admin', 'reseller')),
  constraint panel_users_name_not_blank check (length(btrim(name)) > 0),
  constraint panel_users_email_format check (email ~* '^[^@]+@[^@]+\.[^@]+$')
);

comment on table public.panel_users is
  'Acessos do painel. Somente o admin cria contas. password_hash nunca sai pela Data API publica.';

create index if not exists panel_users_role_idx on public.panel_users (role);

alter table public.dns_servers
  add column if not exists owner_id bigint references public.panel_users (id) on delete restrict;

create index if not exists dns_servers_owner_id_idx on public.dns_servers (owner_id);

alter table public.panel_users enable row level security;
alter table public.panel_users force row level security;

revoke all on public.panel_users from anon, authenticated;
revoke all on public.panel_users from public;
