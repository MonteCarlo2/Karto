create table if not exists public.seller_hub_demo_guest_usage (
  scope text primary key,
  attempts timestamptz[] not null default '{}',
  last_used_at timestamptz not null default now()
);

alter table public.seller_hub_demo_guest_usage enable row level security;
revoke all on public.seller_hub_demo_guest_usage from public, anon, authenticated;
grant select, insert, update, delete on public.seller_hub_demo_guest_usage to service_role;

create or replace function public.reserve_seller_hub_demo_guest(p_browser uuid, p_network text)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  requested_at timestamptz := now();
  cutoff timestamptz := requested_at - interval '24 hours';
  scope_key text;
  allowance integer;
  active_attempts timestamptz[];
  remaining integer := 0;
begin
  if p_browser is null or p_network is null or p_network !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid demo scope';
  end if;

  begin
    insert into public.seller_hub_demo_daily_usage (usage_date, used)
    values ((requested_at at time zone 'UTC')::date, 1)
    on conflict (usage_date) do update
      set used = public.seller_hub_demo_daily_usage.used + 1
      where public.seller_hub_demo_daily_usage.used < 50;
    if not found then return -1; end if;

    delete from public.seller_hub_demo_guest_usage where last_used_at <= cutoff;

    foreach scope_key in array array['network:' || p_network, 'browser:' || p_browser::text] loop
      allowance := case when scope_key like 'network:%' then 9 else 3 end;
      insert into public.seller_hub_demo_guest_usage (scope) values (scope_key)
        on conflict (scope) do nothing;

      select array(select stamp from unnest(usage.attempts) as times(stamp) where stamp > cutoff)
        into active_attempts
        from public.seller_hub_demo_guest_usage as usage
        where usage.scope = scope_key for update;

      if cardinality(active_attempts) >= allowance then
        if allowance = 9 then raise sqlstate 'P5002'; end if;
        raise sqlstate 'P5001';
      end if;

      update public.seller_hub_demo_guest_usage
        set attempts = array_append(active_attempts, requested_at), last_used_at = requested_at
        where scope = scope_key;
      remaining := allowance - cardinality(active_attempts) - 1;
    end loop;
    return remaining;
  exception
    when sqlstate 'P5001' then return -2;
    when sqlstate 'P5002' then return -3;
  end;
end;
$$;

revoke all on function public.reserve_seller_hub_demo_guest(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_seller_hub_demo_guest(uuid, text) to service_role;
