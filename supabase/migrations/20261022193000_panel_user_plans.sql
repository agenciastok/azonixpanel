-- Plano de ativos do acesso de painel. Ilimitado nos cadastros ja existentes.
alter table public.panel_users
  add column if not exists plan varchar(16) not null default 'unlimited';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'panel_users_plan_check'
      and conrelid = 'public.panel_users'::regclass
  ) then
    alter table public.panel_users
      add constraint panel_users_plan_check
      check (plan in ('50', '100', '200', '300', '400', '500', '1000', 'unlimited'));
  end if;
end $$;

comment on column public.panel_users.plan is
  'Limite de aparelhos distintos nas DNS deste acesso. unlimited = sem teto.';

-- Conta aparelhos distintos (MAC) em qualquer DNS do dono do codigo.
create or replace function public.partner_code_active_count(p_code text)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(distinct l.mac_address)::integer
  from public.dns_servers d
  inner join public.dns_servers owned on owned.owner_id = d.owner_id
  inner join public.lists l on l.dns_id = owned.id
  where d.partner_code = btrim(p_code)
    and d.owner_id is not null;
$$;

comment on function public.partner_code_active_count(text) is
  'Quantidade de MACs distintos ja vinculados as DNS do dono deste codigo de parceria.';

-- true = plano numerico atingiu o teto (novos aparelhos nao entram).
-- false = ilimitado, DNS de admin, ou ainda ha vaga.
-- Codigo inexistente retorna true para o app recusar o login.
create or replace function public.partner_code_limit_reached(p_code text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_plan text;
  v_limit integer;
  v_count integer;
begin
  select coalesce(u.plan, 'unlimited')
    into v_plan
  from public.dns_servers d
  left join public.panel_users u on u.id = d.owner_id
  where d.partner_code = btrim(p_code)
  limit 1;

  if not found then
    return true;
  end if;

  if v_plan is null or v_plan = 'unlimited' then
    return false;
  end if;

  v_limit := v_plan::integer;
  v_count := public.partner_code_active_count(p_code);
  return v_count >= v_limit;
end;
$$;

comment on function public.partner_code_limit_reached(text) is
  'true se este codigo nao pode mais aceitar um aparelho NOVO. false se ainda cabe ou o plano e ilimitado.';

-- true se o MAC ja esta nesse codigo OU o plano ainda tem vaga.
create or replace function public.partner_code_can_accept_device(p_code text, p_mac text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_dns_id bigint;
  v_mac text;
begin
  v_mac := upper(btrim(coalesce(p_mac, '')));

  select d.id
    into v_dns_id
  from public.dns_servers d
  where d.partner_code = btrim(p_code)
  limit 1;

  if v_dns_id is null then
    return false;
  end if;

  if v_mac <> '' and exists (
    select 1
    from public.lists l
    where l.dns_id = v_dns_id
      and upper(btrim(l.mac_address)) = v_mac
  ) then
    return true;
  end if;

  return not public.partner_code_limit_reached(p_code);
end;
$$;

comment on function public.partner_code_can_accept_device(text, text) is
  'true se o aparelho ja usa este codigo ou se o plano do dono ainda tem vaga para um novo MAC.';

revoke all on function public.partner_code_active_count(text) from public, anon, authenticated;
revoke all on function public.partner_code_limit_reached(text) from public, anon, authenticated;
revoke all on function public.partner_code_can_accept_device(text, text) from public, anon, authenticated;

grant execute on function public.partner_code_active_count(text) to service_role;
grant execute on function public.partner_code_limit_reached(text) to service_role;
grant execute on function public.partner_code_can_accept_device(text, text) to service_role;
