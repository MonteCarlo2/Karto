-- Сроки оплаты (08.12.2026). Только добавления: прежние строки не меняются, старый сайт работает как работал.
-- 1) Нормы тарифа обновляются в то число, когда оплачено, а не первого.
-- 2) Отдельно купленные пакеты живут 12 месяцев.
-- 3) Схема admin: смотреть и править всё это из SQL Editor. Наружу (в API) она не открыта.

alter table public.user_subscriptions add column if not exists expires_at timestamptz;
comment on column public.user_subscriptions.expires_at is
  'До какого времени действует купленный пакет. Пусто: кредиты без срока, а пакеты, купленные до 08.12.2026, по прежнему правилу (30 дней с period_start).';

alter table public.seller_hub_tariffs add column if not exists cycle_anchor timestamptz;
comment on column public.seller_hub_tariffs.cycle_anchor is
  'От этой даты считаются месяцы норм: в то же число каждый месяц запас обновляется. Пусто: от created_at.';
comment on column public.seller_hub_tariffs.period_end is 'Оплачено до. Пусто: тариф выдан вручную и сам не кончается.';
comment on column public.seller_hub_tariffs.next_charge_at is 'Когда списывать за следующий срок. Пусто: списаний не будет.';

-- Купленные кредиты: сгоревший остаток не оживает, новый пакет продлевает весь остаток на 12 месяцев.
create or replace function public.add_bought_credits(p_user_id uuid, p_amount integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_amount is null or p_amount <= 0 then return; end if;
  insert into user_subscriptions as s (user_id, plan_type, plan_volume, period_start, flows_used, creative_used, video_tokens_spent, video_tokens_lifetime_purchased, expires_at)
  values (p_user_id, 'credits', p_amount, now(), 0, 0, 0, p_amount, now() + interval '12 months')
  on conflict (user_id, plan_type) do update set
    plan_volume = case when s.expires_at <= now() then 0 else s.plan_volume end + p_amount,
    video_tokens_lifetime_purchased = coalesce(s.video_tokens_lifetime_purchased, 0) + p_amount,
    period_start = now(),
    expires_at = greatest(s.expires_at, now() + interval '12 months'),
    updated_at = now();
end $$;

create or replace function public.consume_user_video_tokens(p_user_id uuid, p_amount integer)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_amount is null or p_amount <= 0 then return true; end if;
  insert into user_subscriptions (user_id, plan_type, plan_volume, period_start, flows_used, creative_used, video_tokens_spent)
  values (p_user_id, 'credits', 0, now(), 0, 0, 0)
  on conflict (user_id, plan_type) do nothing;
  update user_subscriptions
    set plan_volume = plan_volume - p_amount, video_tokens_spent = video_tokens_spent + p_amount, updated_at = now()
    where user_id = p_user_id and plan_type = 'credits' and plan_volume >= p_amount
      and (expires_at is null or expires_at > now());
  return found;
end $$;

-- Пакет ответов действует до expires_at; у купленных раньше остаётся 30 дней.
create or replace function public.consume_auto_reply_credits(p_user_id uuid, p_amount integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare w int; p int; ps timestamptz; ex timestamptz; comp timestamptz; paid_available int; deduct_welcome int;
begin
  if p_amount is null or p_amount <= 0 then return true; end if;
  select coalesce(auto_reply_welcome_remaining, 0), coalesce(plan_volume, 0), period_start, expires_at, auto_reply_comp_until
    into w, p, ps, ex, comp
    from user_subscriptions where user_id = p_user_id and plan_type = 'auto_replies' for update;
  if not found then return false; end if;
  if comp is not null and comp > now() and p > 0 then return true; end if;
  -- greatest пропускает пустые значения: берётся более поздний из двух сроков.
  paid_available := case when greatest(ex, ps + interval '30 days') > now() then p else 0 end;
  if w + paid_available < p_amount then return false; end if;
  deduct_welcome := least(w, p_amount);
  update user_subscriptions
    set auto_reply_welcome_remaining = auto_reply_welcome_remaining - deduct_welcome,
        plan_volume = plan_volume - (p_amount - deduct_welcome),
        updated_at = now()
    where user_id = p_user_id and plan_type = 'auto_replies';
  return found;
end $$;

-- Кредиты тарифа: сначала запас текущего месяца, потом купленные (не сгоревшие).
create or replace function public.consume_tariff_credits(p_user uuid, p_period text, p_grant integer, p_amount integer)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare used_now bigint; from_tariff integer; from_wallet integer;
  bought_key text := case when p_period like 'c:%' then p_period else to_char(now() at time zone 'Europe/Moscow', 'YYYY-MM') end;
begin
  if p_amount is null or p_amount <= 0 then return jsonb_build_object('ok', true, 'from_tariff', 0, 'from_wallet', 0); end if;
  insert into seller_hub_tariff_counters (user_id, metric, period) values (p_user, 'credits', p_period) on conflict do nothing;
  select used into used_now from seller_hub_tariff_counters where user_id = p_user and metric = 'credits' and period = p_period for update;
  from_tariff := least(greatest(p_grant - used_now, 0), p_amount);
  from_wallet := p_amount - from_tariff;
  if from_wallet > 0 then
    update user_subscriptions set plan_volume = plan_volume - from_wallet, video_tokens_spent = coalesce(video_tokens_spent, 0) + from_wallet, updated_at = now()
      where user_id = p_user and plan_type = 'credits' and plan_volume >= from_wallet and (expires_at is null or expires_at > now());
    if not found then return jsonb_build_object('ok', false, 'from_tariff', 0, 'from_wallet', 0); end if;
    insert into seller_hub_tariff_counters (user_id, metric, period, used) values (p_user, 'credits-bought', bought_key, from_wallet)
      on conflict (user_id, metric, period) do update set used = seller_hub_tariff_counters.used + excluded.used, updated_at = now();
  end if;
  update seller_hub_tariff_counters set used = used + from_tariff, updated_at = now() where user_id = p_user and metric = 'credits' and period = p_period;
  return jsonb_build_object('ok', true, 'from_tariff', from_tariff, 'from_wallet', from_wallet);
end $$;

create or replace function public.refund_tariff_credits(p_user uuid, p_period text, p_from_tariff integer, p_from_wallet integer)
returns void language plpgsql security invoker set search_path = public as $$
declare bought_key text := case when p_period like 'c:%' then p_period else to_char(now() at time zone 'Europe/Moscow', 'YYYY-MM') end;
begin
  if coalesce(p_from_tariff, 0) > 0 then
    update seller_hub_tariff_counters set used = greatest(0, used - p_from_tariff), updated_at = now() where user_id = p_user and metric = 'credits' and period = p_period;
  end if;
  if coalesce(p_from_wallet, 0) > 0 then
    update user_subscriptions set plan_volume = plan_volume + p_from_wallet, video_tokens_spent = greatest(0, coalesce(video_tokens_spent, 0) - p_from_wallet), updated_at = now()
      where user_id = p_user and plan_type = 'credits';
    update seller_hub_tariff_counters set used = greatest(0, used - p_from_wallet), updated_at = now() where user_id = p_user and metric = 'credits-bought' and period = bought_key;
  end if;
end $$;

revoke all on function public.add_bought_credits(uuid, integer) from public, anon, authenticated;
grant execute on function public.add_bought_credits(uuid, integer) to service_role;
revoke all on function public.consume_user_video_tokens(uuid, integer) from public, anon, authenticated;
revoke all on function public.consume_auto_reply_credits(uuid, integer) from public, anon, authenticated;
grant execute on function public.consume_user_video_tokens(uuid, integer) to service_role;
grant execute on function public.consume_auto_reply_credits(uuid, integer) to service_role;

------------------------------------------------------------------------------------------------
-- Для владельца: SQL Editor в Supabase. Подсказки: docs/seller-hub/billing-admin.md
------------------------------------------------------------------------------------------------
create schema if not exists admin;
revoke all on schema admin from public, anon, authenticated;

-- Начало текущего «месяца» тарифа. То же правило, что cycleAt в коде (checkout.ts).
create or replace function admin.cycle_start(p_anchor timestamptz, p_at timestamptz default now())
returns timestamptz language plpgsql immutable set search_path = public as $$
declare a timestamp := p_anchor at time zone 'UTC'; t timestamp := p_at at time zone 'UTC'; k integer;
begin
  k := (extract(year from t)::int - extract(year from a)::int) * 12 + extract(month from t)::int - extract(month from a)::int;
  if a + make_interval(months => k) > t then k := k - 1; end if;
  return (a + make_interval(months => k)) at time zone 'UTC';
end $$;

-- Всё по каждому человеку одной строкой. Даты по Москве.
create or replace view admin.balances as
select
  u.email,
  t.plan as "тариф",
  t.billing_interval as "период",
  (t.period_end at time zone 'Europe/Moscow')::timestamp(0) as "оплачен_до",
  t.auto_renew as "автопродление",
  (c.start_at at time zone 'Europe/Moscow')::date as "нормы_с",
  (admin.cycle_start(coalesce(t.cycle_anchor, t.created_at), c.start_at + interval '32 days') at time zone 'Europe/Moscow')::date as "нормы_обновятся",
  coalesce(n.replies, 0) as "ответов_потрачено",
  coalesce(n.credits, 0) as "кредитов_тарифа_потрачено",
  coalesce(n.seo, 0) as "seo_потрачено",
  coalesce(n.brand, 0) as "брендов_потрачено",
  w.plan_volume as "купленные_кредиты",
  (w.expires_at at time zone 'Europe/Moscow')::date as "кредиты_до",
  r.plan_volume as "пакет_ответов",
  (coalesce(r.expires_at, r.period_start + interval '30 days') at time zone 'Europe/Moscow')::date as "пакет_ответов_до",
  r.auto_reply_welcome_remaining as "приветственных_ответов",
  greatest(0, f.plan_volume - f.flows_used) as "потоков",
  (coalesce(f.expires_at, f.period_start + interval '30 days') at time zone 'Europe/Moscow')::date as "потоки_до",
  u.id as user_id
from auth.users u
left join public.seller_hub_tariffs t on t.user_id = u.id
left join lateral (select admin.cycle_start(coalesce(t.cycle_anchor, t.created_at)) as start_at where t.user_id is not null) c on true
left join lateral (
  select
    max(used) filter (where metric = 'reply') as replies,
    max(used) filter (where metric = 'credits') as credits,
    max(used) filter (where metric = 'seo') as seo,
    max(used) filter (where metric = 'brand') as brand
  from public.seller_hub_tariff_counters k
  where k.user_id = u.id and k.period = 'c:' || to_char(c.start_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI')
) n on true
left join public.user_subscriptions w on w.user_id = u.id and w.plan_type = 'credits'
left join public.user_subscriptions r on r.user_id = u.id and r.plan_type = 'auto_replies'
left join public.user_subscriptions f on f.user_id = u.id and f.plan_type = 'flow';

create or replace function admin.user_id(p_email text)
returns uuid language plpgsql stable set search_path = public as $$
declare found_id uuid;
begin
  select id into found_id from auth.users where lower(email) = lower(trim(p_email));
  if found_id is null then raise exception 'Нет пользователя с почтой %', p_email; end if;
  return found_id;
end $$;

-- Выдать тариф вручную. p_until пустой: без срока. Нормы начинаются с этой минуты, списаний не будет.
create or replace function admin.set_plan(p_email text, p_plan text, p_until date default null)
returns text language plpgsql set search_path = public as $$
declare who uuid := admin.user_id(p_email);
begin
  if p_plan not in ('start', 'plus', 'pro') then raise exception 'Тариф: start, plus или pro'; end if;
  insert into public.seller_hub_tariffs as t (user_id, plan, period_end, cycle_anchor)
  values (who, p_plan, (p_until + time '23:59') at time zone 'Europe/Moscow', now())
  on conflict (user_id) do update set
    plan = excluded.plan, period_end = excluded.period_end, cycle_anchor = excluded.cycle_anchor,
    billing_interval = null, trial_ends_at = null, auto_renew = false, next_charge_at = null,
    charge_attempts = 0, pending_charge_id = null, reminded = null, updated_at = now();
  return 'Готово: ' || p_email || ', тариф ' || p_plan || coalesce(' до ' || p_until, ' без срока');
end $$;

create or replace function admin.add_credits(p_email text, p_amount integer)
returns text language plpgsql set search_path = public as $$
begin
  perform public.add_bought_credits(admin.user_id(p_email), p_amount);
  return 'Готово: ' || p_email || ' +' || p_amount || ' кредитов на 12 месяцев';
end $$;

create or replace function admin.add_replies(p_email text, p_amount integer)
returns text language plpgsql set search_path = public as $$
declare who uuid := admin.user_id(p_email);
begin
  if p_amount <= 0 then raise exception 'Количество должно быть больше нуля'; end if;
  insert into public.user_subscriptions as s (user_id, plan_type, plan_volume, period_start, flows_used, creative_used, expires_at)
  values (who, 'auto_replies', p_amount, now(), 0, 0, now() + interval '12 months')
  on conflict (user_id, plan_type) do update set
    plan_volume = case when greatest(s.expires_at, s.period_start + interval '30 days') <= now() then 0 else s.plan_volume end + p_amount,
    period_start = now(), expires_at = greatest(s.expires_at, now() + interval '12 months'), updated_at = now();
  return 'Готово: ' || p_email || ' +' || p_amount || ' ответов на 12 месяцев';
end $$;

-- Поменять срок купленного. p_what: credits, replies или flows. Без срока (null) бывают только кредиты.
create or replace function admin.set_expiry(p_email text, p_what text, p_until date)
returns text language plpgsql set search_path = public as $$
declare
  kind text := case p_what when 'credits' then 'credits' when 'replies' then 'auto_replies' when 'flows' then 'flow' end;
  until_at timestamptz := (p_until + time '23:59') at time zone 'Europe/Moscow';
begin
  if kind is null then raise exception 'Что менять: credits, replies или flows'; end if;
  if p_until is null and kind <> 'credits' then raise exception 'Без срока бывают только кредиты, для остального нужна дата'; end if;
  -- У пакетов действует более поздний из двух сроков (expires_at и 30 дней с period_start), поэтому при сокращении двигаем и начало.
  update public.user_subscriptions set expires_at = until_at,
      period_start = case when kind = 'credits' then period_start else least(period_start, until_at - interval '30 days') end,
      updated_at = now()
    where user_id = admin.user_id(p_email) and plan_type = kind;
  if not found then raise exception 'У % нет такого пакета', p_email; end if;
  return 'Готово: ' || p_email || ', ' || p_what || coalesce(' до ' || p_until, ' без срока');
end $$;

-- Перенести число, в которое обновляются нормы. Расход начинает считаться заново.
create or replace function admin.set_reset_date(p_email text, p_date date)
returns text language plpgsql set search_path = public as $$
begin
  update public.seller_hub_tariffs set cycle_anchor = (p_date + time '00:00') at time zone 'Europe/Moscow', updated_at = now()
    where user_id = admin.user_id(p_email);
  if not found then raise exception 'У % ещё нет тарифа', p_email; end if;
  return 'Готово: нормы ' || p_email || ' обновляются ' || extract(day from p_date) || '-го числа';
end $$;

revoke all on all functions in schema admin from public, anon, authenticated;
revoke all on admin.balances from public, anon, authenticated;
