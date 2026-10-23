-- Partner code passa de 9 para 6 digitos.
-- Codigos existentes perdem os 3 ultimos; novos sao sorteados ate achar um livre.

alter table public.dns_servers
  drop constraint if exists dns_servers_partner_code_format;

alter table public.dns_servers
  drop constraint if exists dns_servers_partner_code_key;

update public.dns_servers
   set partner_code = left(partner_code, 6)
 where length(partner_code) > 6;

do $$
declare
  r record;
  v_code varchar(6);
  v_attempts integer;
begin
  for r in
    select id
    from (
      select id,
             row_number() over (partition by partner_code order by id) as rn
      from public.dns_servers
    ) d
    where rn > 1
  loop
    v_attempts := 0;
    loop
      v_attempts := v_attempts + 1;
      v_code := (100000 + floor(random() * 900000)::bigint)::varchar;
      exit when not exists (
        select 1 from public.dns_servers where partner_code = v_code
      );
      if v_attempts >= 100 then
        raise exception 'Nao foi possivel resolver partner_code duplicado apos truncar';
      end if;
    end loop;
    update public.dns_servers set partner_code = v_code where id = r.id;
  end loop;
end;
$$;

alter table public.dns_servers
  alter column partner_code type varchar(6);

alter table public.dns_servers
  add constraint dns_servers_partner_code_key unique (partner_code);

alter table public.dns_servers
  add constraint dns_servers_partner_code_format check (partner_code ~ '^[0-9]{6}$');

comment on column public.dns_servers.partner_code is
  'Codigo de parceria de 6 digitos, gerado automaticamente e unico.';

create or replace function slimflix_private.generate_partner_code()
returns varchar
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_code     varchar(6);
  v_attempts integer := 0;
begin
  loop
    v_attempts := v_attempts + 1;

    -- Faixa 100000..999999 garante exatamente 6 digitos (nunca inicia com 0).
    v_code := (100000 + floor(random() * 900000)::bigint)::varchar;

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
