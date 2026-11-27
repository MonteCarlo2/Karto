-- Сколько списано за каждую видео-задачу: если видео не получилось, кредиты возвращаются ровно один раз.
create table if not exists public.video_task_charges (
  task_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('balance','flow')),
  amount integer not null check (amount > 0),
  session_id uuid,
  refunded_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.video_task_charges enable row level security;
revoke all on public.video_task_charges from anon, authenticated;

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
  else
    update user_subscriptions
      set plan_volume = plan_volume + c.amount,
          video_tokens_spent = greatest(0, video_tokens_spent - c.amount),
          updated_at = now()
      where user_id = c.user_id and plan_type = 'credits';
  end if;
  return c.amount;
end $$;
revoke all on function public.refund_video_task(text, uuid) from public, anon, authenticated;
grant execute on function public.refund_video_task(text, uuid) to service_role;
