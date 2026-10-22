-- Vencimento no passado desliga dns_servers.status.
-- Assim o app e o Table Editor veem a DNS inativa, nao so a regra em memoria.

create or replace function slimflix_private.apply_dns_expiry_status()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.expires_at is not null and new.expires_at < now() then
    new.status := false;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_dns_servers_expiry_status on public.dns_servers;
create trigger trg_dns_servers_expiry_status
  before insert or update on public.dns_servers
  for each row execute function slimflix_private.apply_dns_expiry_status();

update public.dns_servers
   set status = false
 where expires_at is not null
   and expires_at < now()
   and status;

grant execute on function slimflix_private.apply_dns_expiry_status() to service_role;
