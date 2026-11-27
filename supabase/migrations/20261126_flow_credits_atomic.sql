-- Кредиты Потока меняются только одной командой в базе: параллельные запросы не могут потратить больше остатка,
-- а сохранение состояния из интерфейса не может вернуть или дописать кредиты. Вызывать может только сервер.

create or replace function public.consume_flow_credits(p_session uuid, p_amount integer, p_units integer default 1)
returns jsonb language sql security invoker set search_path = public as $$
  update visual_data v set visual_state = v.visual_state || jsonb_build_object(
    'credits_remaining', coalesce((v.visual_state->>'credits_remaining')::numeric, (v.visual_state->>'credits_total')::numeric) - p_amount,
    'credits_spent', coalesce((v.visual_state->>'credits_spent')::numeric, 0) + p_amount,
    'generation_used', coalesce((v.visual_state->>'generation_used')::numeric, 0) + greatest(p_units, 1))
  where v.session_id = p_session
    and p_amount > 0
    and coalesce((v.visual_state->>'credits_total')::numeric, 0) > 0
    and coalesce((v.visual_state->>'credits_remaining')::numeric, (v.visual_state->>'credits_total')::numeric) >= p_amount
  returning v.visual_state;
$$;

create or replace function public.refund_flow_credits(p_session uuid, p_amount integer, p_units integer default 1)
returns jsonb language sql security invoker set search_path = public as $$
  update visual_data v set visual_state = v.visual_state || jsonb_build_object(
    'credits_remaining', least((v.visual_state->>'credits_total')::numeric, coalesce((v.visual_state->>'credits_remaining')::numeric, 0) + p_amount),
    'credits_spent', greatest(0, coalesce((v.visual_state->>'credits_spent')::numeric, 0) - p_amount),
    'generation_used', greatest(0, coalesce((v.visual_state->>'generation_used')::numeric, 0) - greatest(p_units, 0)))
  where v.session_id = p_session
    and p_amount > 0
    and coalesce((v.visual_state->>'credits_total')::numeric, 0) > 0
  returning v.visual_state;
$$;

create or replace function public.merge_flow_visual_state(p_session uuid, p_patch jsonb, p_remove text[] default '{}')
returns void language sql security invoker set search_path = public as $$
  insert into visual_data (session_id, visual_state)
  values (p_session, coalesce(p_patch, '{}'::jsonb) - array['credits_remaining','credits_total','credits_spent','generation_used','generation_limit'])
  on conflict (session_id) do update
    set visual_state = (coalesce(visual_data.visual_state, '{}'::jsonb) || excluded.visual_state) - coalesce(p_remove, '{}'::text[]);
$$;

revoke all on function public.consume_flow_credits(uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.refund_flow_credits(uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.merge_flow_visual_state(uuid, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.consume_flow_credits(uuid, integer, integer) to service_role;
grant execute on function public.refund_flow_credits(uuid, integer, integer) to service_role;
grant execute on function public.merge_flow_visual_state(uuid, jsonb, text[]) to service_role;
