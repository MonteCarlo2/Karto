-- Оплата тарифа и проба «Плюса». Только новые столбцы и новая таблица, существующие строки не меняются.
-- Пустой period_end: тариф выдан вручную и сам не кончается.

alter table public.seller_hub_tariffs
  add column if not exists billing_interval text check (billing_interval in ('month', 'year')),
  add column if not exists period_end timestamptz,
  add column if not exists trial_started_at timestamptz,
  add column if not exists trial_ends_at timestamptz,
  add column if not exists trial_bonus jsonb not null default '{}'::jsonb,
  add column if not exists auto_renew boolean not null default false,
  add column if not exists payment_method_id text,
  add column if not exists payment_method jsonb,
  add column if not exists next_charge_at timestamptz,
  add column if not exists charge_attempts integer not null default 0,
  add column if not exists reminded text,
  -- Списание ушло, а ответа «прошло» ещё нет: прежде чем списывать снова, спрашиваем про него.
  add column if not exists pending_charge_id text;

create index if not exists seller_hub_tariffs_due on public.seller_hub_tariffs (next_charge_at) where auto_renew;

-- Одна проба на человека, кабинет WB, устройство и карту. Ключ: 'user:…', 'cabinet:…', 'device:…', 'card:…'.
-- Без ссылки на пользователя: после удаления аккаунта проба остаётся использованной.
create table if not exists public.seller_hub_trial_claims (
  key text primary key,
  user_id uuid not null,
  created_at timestamptz not null default now()
);
alter table public.seller_hub_trial_claims enable row level security;
revoke all on public.seller_hub_trial_claims from anon, authenticated;
