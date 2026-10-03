-- ============================================================================
-- SlimPlay - esquema inicial
--   dns_servers : servidores parceiros, cada um com um codigo de parceria
--   app_users   : dispositivos (MAC) vinculados a uma DNS, com credenciais
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. dns_servers
-- ----------------------------------------------------------------------------
create table if not exists public.dns_servers (
  id           bigint generated always as identity primary key,
  title        varchar(120) not null,
  dns_url      varchar(255) not null,
  partner_code varchar(9)   not null,
  status       boolean      not null default true,
  created_at   timestamptz  not null default now(),

  constraint dns_servers_partner_code_key    unique (partner_code),
  constraint dns_servers_partner_code_format check (partner_code ~ '^[0-9]{9}$'),
  constraint dns_servers_title_not_blank     check (length(btrim(title)) > 0),
  constraint dns_servers_dns_url_format      check (dns_url ~* '^https?://.+')
);

comment on table  public.dns_servers is 'Servidores DNS parceiros consumidos pelo app OTT/IPTV.';
comment on column public.dns_servers.partner_code is 'Codigo de parceria de 9 digitos, gerado automaticamente e unico.';

-- ----------------------------------------------------------------------------
-- 2. Gerador do codigo de parceria (schema privado, fora da Data API)
-- ----------------------------------------------------------------------------
create schema if not exists slimflix_private;

create or replace function slimflix_private.generate_partner_code()
returns varchar
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_code     varchar(9);
  v_attempts integer := 0;
begin
  loop
    v_attempts := v_attempts + 1;

    -- Faixa 100000000..999999999 garante exatamente 9 digitos (nunca inicia com 0).
    v_code := (100000000 + floor(random() * 900000000)::bigint)::varchar;

    exit when not exists (
      select 1 from public.dns_servers where partner_code = v_code
    );

    if v_attempts >= 100 then
      raise exception 'Nao foi possivel gerar um partner_code unico apos % tentativas', v_attempts
        using errcode = 'unique_violation';
    end if;
  end loop;

  return v_code;
end;
$$;

-- Preenche o codigo quando o INSERT nao informa um. O trigger roda antes da
-- checagem de NOT NULL, entao a coluna pode continuar obrigatoria.
create or replace function slimflix_private.set_partner_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.partner_code is null or btrim(new.partner_code) = '' then
    new.partner_code := slimflix_private.generate_partner_code();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_dns_servers_partner_code on public.dns_servers;
create trigger trg_dns_servers_partner_code
  before insert on public.dns_servers
  for each row execute function slimflix_private.set_partner_code();

-- ----------------------------------------------------------------------------
-- 3. app_users
-- ----------------------------------------------------------------------------
create table if not exists public.app_users (
  id          bigint generated always as identity primary key,
  dns_id      bigint      not null references public.dns_servers(id) on delete cascade,
  mac_address varchar(64) not null,
  username    varchar(120) not null,
  password    varchar(120) not null,
  parental_pin varchar(8)  not null default '0000',
  created_at  timestamptz not null default now(),

  constraint app_users_parental_pin_format check (parental_pin ~ '^[0-9]{4,8}$')
);

comment on table public.app_users is 'Dispositivos (MAC) vinculados a uma DNS parceira.';

-- O handshake busca por (dns_id, mac_address); o MAC e normalizado em maiusculas
-- pelo trigger abaixo para que a unicidade nao dependa do formato enviado.
create or replace function slimflix_private.normalize_mac()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.mac_address := upper(btrim(new.mac_address));
  return new;
end;
$$;

drop trigger if exists trg_app_users_normalize_mac on public.app_users;
create trigger trg_app_users_normalize_mac
  before insert or update of mac_address on public.app_users
  for each row execute function slimflix_private.normalize_mac();

create unique index if not exists app_users_dns_id_mac_address_key
  on public.app_users (dns_id, mac_address);

create index if not exists app_users_dns_id_idx on public.app_users (dns_id);

-- Acelera o lookup do handshake por codigo de parceria ativo.
create index if not exists dns_servers_partner_code_active_idx
  on public.dns_servers (partner_code) where status;

-- ----------------------------------------------------------------------------
-- 4. RLS: nenhum acesso via Data API
--    Todo acesso acontece pelo backend Next.js usando a service_role key,
--    que ignora RLS. Sem policies, anon/authenticated nao leem nada.
-- ----------------------------------------------------------------------------
alter table public.dns_servers enable row level security;
alter table public.app_users   enable row level security;

alter table public.dns_servers force row level security;
alter table public.app_users   force row level security;

revoke all on public.dns_servers from anon, authenticated;
revoke all on public.app_users   from anon, authenticated;

revoke all on schema slimflix_private from anon, authenticated;
revoke all on all functions in schema slimflix_private from anon, authenticated;

-- Os triggers rodam com os privilegios de quem faz o INSERT, nao do dono do schema.
-- Sem estes grants, o backend (service_role) recebe "permission denied for schema
-- slimflix_private" ao cadastrar uma DNS ou um dispositivo.
grant usage on schema slimflix_private to service_role;
grant execute on all functions in schema slimflix_private to service_role;

alter default privileges in schema slimflix_private
  grant execute on functions to service_role;
