do $$
begin
  if exists (
    select 1 from pg_constraint
    where conname = 'panel_users_plan_check'
      and conrelid = 'public.panel_users'::regclass
  ) then
    alter table public.panel_users drop constraint panel_users_plan_check;
  end if;

  alter table public.panel_users
    add constraint panel_users_plan_check
    check (plan in ('1', '50', '100', '200', '300', '400', '500', '1000', 'unlimited'));
end $$;
