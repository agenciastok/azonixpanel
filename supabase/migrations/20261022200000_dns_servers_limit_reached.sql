alter table public.dns_servers
  add column if not exists limit_reached boolean not null default false;

comment on column public.dns_servers.limit_reached is
  'true quando o plano do dono atingiu o teto de aparelhos. O app le este campo via handshake.';

create or replace function public.refresh_dns_limit_reached(p_owner_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan text;
  v_count integer := 0;
  v_reached boolean := false;
begin
  if p_owner_id is null then
    return;
  end if;

  select u.plan into v_plan from public.panel_users u where u.id = p_owner_id;
  if v_plan is not null and v_plan <> 'unlimited' then
    select count(distinct l.mac_address)::integer
      into v_count
    from public.lists l
    inner join public.dns_servers d on d.id = l.dns_id
    where d.owner_id = p_owner_id;
    v_reached := coalesce(v_count, 0) >= v_plan::integer;
  end if;

  update public.dns_servers
     set limit_reached = v_reached
   where owner_id = p_owner_id
     and limit_reached is distinct from v_reached;
end;
$$;

comment on function public.refresh_dns_limit_reached(bigint) is
  'Recalcula dns_servers.limit_reached para todas as DNS do acesso informado.';

create or replace function slimflix_private.sync_dns_limit_from_list()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner bigint;
begin
  if tg_op = 'DELETE' then
    select owner_id into v_owner from public.dns_servers where id = old.dns_id;
    perform public.refresh_dns_limit_reached(v_owner);
    return old;
  end if;

  if tg_op = 'UPDATE' and old.dns_id is distinct from new.dns_id then
    select owner_id into v_owner from public.dns_servers where id = old.dns_id;
    perform public.refresh_dns_limit_reached(v_owner);
  end if;

  select owner_id into v_owner from public.dns_servers where id = new.dns_id;
  perform public.refresh_dns_limit_reached(v_owner);
  return new;
end;
$$;

drop trigger if exists trg_lists_sync_dns_limit on public.lists;
create trigger trg_lists_sync_dns_limit
  after insert or delete or update of dns_id on public.lists
  for each row execute function slimflix_private.sync_dns_limit_from_list();

create or replace function slimflix_private.sync_dns_limit_from_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.refresh_dns_limit_reached(new.id);
  return new;
end;
$$;

drop trigger if exists trg_panel_users_sync_dns_limit on public.panel_users;
create trigger trg_panel_users_sync_dns_limit
  after insert or update of plan on public.panel_users
  for each row execute function slimflix_private.sync_dns_limit_from_plan();

create or replace function slimflix_private.sync_dns_limit_from_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_dns_limit_reached(old.owner_id);
    return old;
  end if;

  if tg_op = 'UPDATE' and old.owner_id is distinct from new.owner_id then
    perform public.refresh_dns_limit_reached(old.owner_id);
  end if;

  perform public.refresh_dns_limit_reached(new.owner_id);
  if new.owner_id is null and new.limit_reached then
    update public.dns_servers set limit_reached = false where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_dns_servers_sync_limit on public.dns_servers;
create trigger trg_dns_servers_sync_limit
  after insert or update of owner_id on public.dns_servers
  for each row execute function slimflix_private.sync_dns_limit_from_owner();

do $$
declare
  r record;
begin
  for r in select distinct owner_id from public.dns_servers where owner_id is not null loop
    perform public.refresh_dns_limit_reached(r.owner_id);
  end loop;
end $$;

update public.dns_servers
   set limit_reached = false
 where owner_id is null
   and limit_reached;

revoke all on function public.refresh_dns_limit_reached(bigint) from public, anon, authenticated;
grant execute on function public.refresh_dns_limit_reached(bigint) to service_role;
grant execute on function slimflix_private.sync_dns_limit_from_list() to service_role;
grant execute on function slimflix_private.sync_dns_limit_from_plan() to service_role;
grant execute on function slimflix_private.sync_dns_limit_from_owner() to service_role;
