-- Постоянный лимит демо отдельно от лимитов платного кабинета.
create table if not exists public.seller_hub_demo_usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  used integer not null default 0 check (used between 0 and 5),
  updated_at timestamptz not null default now()
);
alter table public.seller_hub_demo_usage enable row level security;
revoke all on public.seller_hub_demo_usage from public, anon, authenticated;
grant select, insert, update on public.seller_hub_demo_usage to service_role;

create or replace function public.reserve_seller_hub_demo_message(p_user_id uuid)
returns integer language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
  insert into public.seller_hub_demo_usage (user_id, used)
  values (p_user_id, 1)
  on conflict (user_id) do update set used = public.seller_hub_demo_usage.used + 1, updated_at = now()
    where public.seller_hub_demo_usage.used < 5
  returning used into n;
  return n;
end;
$$;
revoke all on function public.reserve_seller_hub_demo_message(uuid) from public, anon, authenticated;
grant execute on function public.reserve_seller_hub_demo_message(uuid) to service_role;
