-- Cole este script no SQL Editor do Supabase e execute.
-- Validade da mensalidade do parceiro e ativação anual do MAC.

alter table public.dns_servers
  add column if not exists expires_at timestamptz;

comment on column public.dns_servers.expires_at is
  'Vencimento da mensalidade do DNS/parceiro. NULL = sem data definida.';

alter table public.app_users
  add column if not exists expires_at timestamptz,
  add column if not exists is_activated boolean not null default false;

comment on column public.app_users.expires_at is
  'Vencimento do MAC (ativação anual). NULL = sem data definida.';
comment on column public.app_users.is_activated is
  'TRUE = MAC ativado definitivo/anual. FALSE = sujeito à regra de 7 dias no acesso direto.';

create index if not exists dns_servers_expires_at_idx
  on public.dns_servers (expires_at)
  where expires_at is not null;

create index if not exists app_users_expires_at_idx
  on public.app_users (expires_at)
  where expires_at is not null;

-- Cliente de parceiro: dns_id vinculado, partner_code preenchido e DNS ativa.
-- Nesse caso NÃO aplica o bloqueio de 7 dias.
-- Acesso direto (sem partner_code): expira se is_activated = FALSE e
-- (expires_at < now() OU, se expires_at for NULL, created_at + 7 dias < now()).
create or replace function slimflix_private.app_access_valid(
  p_created_at   timestamptz,
  p_user_expires timestamptz,
  p_is_activated boolean,
  p_partner_code varchar,
  p_dns_status   boolean
) returns boolean
language sql
immutable
set search_path = ''
as $$
  select
    case
      when p_partner_code is not null and coalesce(p_dns_status, false)
        then true
      when coalesce(p_is_activated, false)
        then p_user_expires is null or p_user_expires >= now()
      when p_user_expires is not null
        then p_user_expires >= now()
      else p_created_at + interval '7 days' >= now()
    end;
$$;

grant execute on function slimflix_private.app_access_valid(timestamptz, timestamptz, boolean, varchar, boolean)
  to service_role;
