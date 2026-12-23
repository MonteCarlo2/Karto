-- Отдельное хранилище песочницы; действующие подключения продавцов не затрагиваются.
create table if not exists public.seller_hub_demo_secrets (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  token_ciphertext text not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table public.seller_hub_demo_secrets enable row level security;
revoke all on table public.seller_hub_demo_secrets from public, anon, authenticated;
grant select, insert, update, delete on table public.seller_hub_demo_secrets to service_role;
