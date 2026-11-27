-- История Мастерской (SEO-описания и подобранные названия бренда), чтобы она была видна на любом устройстве.
-- Каждый видит и меняет только свои строки.
create table if not exists public.workshop_history (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('seo', 'brand_name')),
  item_id text not null check (char_length(item_id) <= 200),
  payload jsonb not null check (pg_column_size(payload) <= 100000),
  created_at timestamptz not null default now(),
  primary key (user_id, kind, item_id)
);

create index if not exists workshop_history_recent_idx on public.workshop_history (user_id, kind, created_at desc);

alter table public.workshop_history enable row level security;

drop policy if exists workshop_history_own on public.workshop_history;
create policy workshop_history_own on public.workshop_history
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
