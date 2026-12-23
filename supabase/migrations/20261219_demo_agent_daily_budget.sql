create table if not exists public.seller_hub_demo_daily_usage (
  usage_date date primary key,
  used integer not null check (used between 1 and 50)
);
alter table public.seller_hub_demo_daily_usage enable row level security;
revoke all on public.seller_hub_demo_daily_usage from public, anon, authenticated;
grant select, insert, update on public.seller_hub_demo_daily_usage to service_role;

create or replace function public.reserve_seller_hub_demo_message(p_user_id uuid)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  account_used integer;
  budget_used integer;
begin
  begin
    insert into public.seller_hub_demo_usage (user_id, used)
    values (p_user_id, 1)
    on conflict (user_id) do update
      set used = public.seller_hub_demo_usage.used + 1, updated_at = now()
      where public.seller_hub_demo_usage.used < 5
    returning used into account_used;
    if account_used is null then return null; end if;

    insert into public.seller_hub_demo_daily_usage (usage_date, used)
    values ((now() at time zone 'UTC')::date, 1)
    on conflict (usage_date) do update
      set used = public.seller_hub_demo_daily_usage.used + 1
      where public.seller_hub_demo_daily_usage.used < 50
    returning used into budget_used;
    if budget_used is null then raise sqlstate 'P5001'; end if;
    return account_used;
  exception when sqlstate 'P5001' then
    -- Откат внутренней транзакции сохраняет попытку аккаунта.
    return -1;
  end;
end;
$$;
revoke all on function public.reserve_seller_hub_demo_message(uuid) from public, anon, authenticated;
grant execute on function public.reserve_seller_hub_demo_message(uuid) to service_role;
