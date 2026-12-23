-- Тарифы «Агента»: кто на каком тарифе и сколько из норм уже израсходовано.
-- Только новые таблицы и функции. Нет строки в seller_hub_tariffs: действуют прежние правила (старый сайт не меняется).
-- Сами нормы записаны в коде (src/lib/seller-hub/tariffs/plans.ts), база лишь следит, чтобы их нельзя было превысить параллельными запросами.

create table if not exists public.seller_hub_tariffs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'start' check (plan in ('start', 'plus', 'pro')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- period: '2026-12' (месяц), '2026-12-04' (день), '2026-12-04T10' (час), 'once' (один раз), 'lock' (занято до времени used).
create table if not exists public.seller_hub_tariff_counters (
  user_id uuid not null references auth.users (id) on delete cascade,
  metric text not null,
  period text not null,
  used bigint not null default 0 check (used >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, metric, period)
);

alter table public.seller_hub_tariffs enable row level security;
alter table public.seller_hub_tariff_counters enable row level security;
revoke all on public.seller_hub_tariffs from anon, authenticated;
revoke all on public.seller_hub_tariff_counters from anon, authenticated;

-- Занять p_amount сразу в нескольких нормах (например, в день и в месяц). Либо во всех, либо ни в одной.
-- p_items: [{"metric":"seo","period":"2026-12","limit":50}, ...]. Возвращает null или метрику с периодом, где не хватило.
create or replace function public.tariff_take(p_user uuid, p_amount integer, p_items jsonb)
returns text language plpgsql security invoker set search_path = public as $$
declare item jsonb; failed text;
begin
  if p_amount is null or p_amount <= 0 then return null; end if;
  begin
    for item in select * from jsonb_array_elements(p_items) loop
      insert into seller_hub_tariff_counters (user_id, metric, period) values (p_user, item->>'metric', item->>'period')
        on conflict do nothing;
      update seller_hub_tariff_counters set used = used + p_amount, updated_at = now()
        where user_id = p_user and metric = item->>'metric' and period = item->>'period' and used + p_amount <= (item->>'limit')::bigint;
      if not found then
        failed := (item->>'metric') || ':' || (item->>'period');
        raise exception 'tariff_limit';
      end if;
    end loop;
  exception when raise_exception then
    return failed;
  end;
  return null;
end $$;

-- Вернуть занятое, если услуга не получилась.
create or replace function public.tariff_give(p_user uuid, p_amount integer, p_items jsonb)
returns void language sql security invoker set search_path = public as $$
  update seller_hub_tariff_counters c set used = greatest(0, c.used - p_amount), updated_at = now()
  from jsonb_array_elements(p_items) item
  where c.user_id = p_user and c.metric = item->>'metric' and c.period = item->>'period' and p_amount > 0;
$$;

-- Замок «пока идёт генерация, вторую не запустить». Снимается сам через p_seconds, если сервер не успел снять.
create or replace function public.tariff_lock(p_user uuid, p_key text, p_seconds integer)
returns boolean language plpgsql security invoker set search_path = public as $$
declare now_s bigint := extract(epoch from clock_timestamp())::bigint;
begin
  insert into seller_hub_tariff_counters (user_id, metric, period, used) values (p_user, p_key, 'lock', 0) on conflict do nothing;
  update seller_hub_tariff_counters set used = now_s + p_seconds, updated_at = now()
    where user_id = p_user and metric = p_key and period = 'lock' and used <= now_s;
  return found;
end $$;

create or replace function public.tariff_unlock(p_user uuid, p_key text)
returns boolean language plpgsql security invoker set search_path = public as $$
begin
  update seller_hub_tariff_counters set used = 0, updated_at = now()
    where user_id = p_user and metric = p_key and period = 'lock' and used > extract(epoch from clock_timestamp())::bigint;
  return found;
end $$;

-- Списать кредиты: сначала из запаса тарифа за период, остальное из купленных. Одной командой.
create or replace function public.consume_tariff_credits(p_user uuid, p_period text, p_grant integer, p_amount integer)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare used_now bigint; from_tariff integer; from_wallet integer; month_key text := to_char(now() at time zone 'Europe/Moscow', 'YYYY-MM');
begin
  if p_amount is null or p_amount <= 0 then return jsonb_build_object('ok', true, 'from_tariff', 0, 'from_wallet', 0); end if;
  insert into seller_hub_tariff_counters (user_id, metric, period) values (p_user, 'credits', p_period) on conflict do nothing;
  select used into used_now from seller_hub_tariff_counters where user_id = p_user and metric = 'credits' and period = p_period for update;
  from_tariff := least(greatest(p_grant - used_now, 0), p_amount);
  from_wallet := p_amount - from_tariff;
  if from_wallet > 0 then
    update user_subscriptions set plan_volume = plan_volume - from_wallet, video_tokens_spent = coalesce(video_tokens_spent, 0) + from_wallet, updated_at = now()
      where user_id = p_user and plan_type = 'credits' and plan_volume >= from_wallet;
    if not found then return jsonb_build_object('ok', false, 'from_tariff', 0, 'from_wallet', 0); end if;
    insert into seller_hub_tariff_counters (user_id, metric, period, used) values (p_user, 'credits-bought', month_key, from_wallet)
      on conflict (user_id, metric, period) do update set used = seller_hub_tariff_counters.used + excluded.used, updated_at = now();
  end if;
  update seller_hub_tariff_counters set used = used + from_tariff, updated_at = now() where user_id = p_user and metric = 'credits' and period = p_period;
  return jsonb_build_object('ok', true, 'from_tariff', from_tariff, 'from_wallet', from_wallet);
end $$;

create or replace function public.refund_tariff_credits(p_user uuid, p_period text, p_from_tariff integer, p_from_wallet integer)
returns void language plpgsql security invoker set search_path = public as $$
declare month_key text := to_char(now() at time zone 'Europe/Moscow', 'YYYY-MM');
begin
  if coalesce(p_from_tariff, 0) > 0 then
    update seller_hub_tariff_counters set used = greatest(0, used - p_from_tariff), updated_at = now() where user_id = p_user and metric = 'credits' and period = p_period;
  end if;
  if coalesce(p_from_wallet, 0) > 0 then
    update user_subscriptions set plan_volume = plan_volume + p_from_wallet, video_tokens_spent = greatest(0, coalesce(video_tokens_spent, 0) - p_from_wallet), updated_at = now()
      where user_id = p_user and plan_type = 'credits';
    update seller_hub_tariff_counters set used = greatest(0, used - p_from_wallet), updated_at = now() where user_id = p_user and metric = 'credits-bought' and period = month_key;
  end if;
end $$;

-- Возврат за несделанное видео помнит, какая часть пришла из запаса тарифа. Старые записи возвращаются как раньше.
alter table public.video_task_charges add column if not exists from_tariff integer not null default 0;
alter table public.video_task_charges add column if not exists tariff_period text;

create or replace function public.refund_video_task(p_task text, p_user uuid)
returns integer language plpgsql security invoker set search_path = public as $$
declare c public.video_task_charges%rowtype;
begin
  update video_task_charges set refunded_at = now()
    where task_id = p_task and user_id = p_user and refunded_at is null
    returning * into c;
  if not found then return 0; end if;
  if c.kind = 'flow' then
    perform refund_flow_credits(c.session_id, c.amount, 1);
  elsif c.from_tariff > 0 then
    perform refund_tariff_credits(c.user_id, c.tariff_period, c.from_tariff, c.amount - c.from_tariff);
  else
    update user_subscriptions
      set plan_volume = plan_volume + c.amount,
          video_tokens_spent = greatest(0, video_tokens_spent - c.amount),
          updated_at = now()
      where user_id = c.user_id and plan_type = 'credits';
  end if;
  return c.amount;
end $$;

revoke all on function public.tariff_take(uuid, integer, jsonb) from public, anon, authenticated;
revoke all on function public.tariff_give(uuid, integer, jsonb) from public, anon, authenticated;
revoke all on function public.tariff_lock(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.tariff_unlock(uuid, text) from public, anon, authenticated;
revoke all on function public.consume_tariff_credits(uuid, text, integer, integer) from public, anon, authenticated;
revoke all on function public.refund_tariff_credits(uuid, text, integer, integer) from public, anon, authenticated;
revoke all on function public.refund_video_task(text, uuid) from public, anon, authenticated;
grant execute on function public.tariff_take(uuid, integer, jsonb) to service_role;
grant execute on function public.tariff_give(uuid, integer, jsonb) to service_role;
grant execute on function public.tariff_lock(uuid, text, integer) to service_role;
grant execute on function public.tariff_unlock(uuid, text) to service_role;
grant execute on function public.consume_tariff_credits(uuid, text, integer, integer) to service_role;
grant execute on function public.refund_tariff_credits(uuid, text, integer, integer) to service_role;
grant execute on function public.refund_video_task(text, uuid) to service_role;
