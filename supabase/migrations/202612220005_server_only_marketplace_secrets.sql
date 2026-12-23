-- Server-only vault. RLS is retained as an independent boundary.
alter table public.auto_reply_marketplace_secrets enable row level security;
revoke all privileges on table public.auto_reply_marketplace_secrets from public, anon, authenticated;
grant select, insert, update, delete on table public.auto_reply_marketplace_secrets to service_role;
