-- Apply after 20261208_billing_periods.sql.
alter table public.influencer_payment_events
  add column if not exists units_granted integer,
  add column if not exists test_mode boolean,
  add column if not exists refunded_rub numeric(14,2),
  add column if not exists last_refund_at timestamptz;

create or replace function public.credit_yookassa_pack(
  p_payment_id text, p_user_id uuid, p_amount integer, p_amount_rub numeric,
  p_kind text, p_tariff_index smallint, p_blogger_code text, p_blogger_source text,
  p_test_mode boolean, p_paid_at timestamptz
)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_payment_id is null or p_user_id is null or p_amount is null or p_amount <= 0
     or p_amount_rub is null or p_amount_rub <= 0 or p_kind is null
     or p_kind not in ('credits', 'creative', 'video_tokens') then
    raise exception 'Invalid credit payment';
  end if;
  insert into public.payment_processed (payment_id) values (p_payment_id)
    on conflict (payment_id) do nothing;
  if not found then return false; end if;

  perform public.add_bought_credits(p_user_id, p_amount);
  insert into public.influencer_payment_events (
    payment_id, user_id, amount_rub, payment_kind, tariff_index, blogger_code,
    blogger_source, units_granted, test_mode, paid_at
  ) values (
    p_payment_id, p_user_id, p_amount_rub, p_kind, p_tariff_index, p_blogger_code,
    p_blogger_source, p_amount, p_test_mode, coalesce(p_paid_at, now())
  );
  return true;
end;
$$;
revoke all on function public.credit_yookassa_pack(text, uuid, integer, numeric, text, smallint, text, text, boolean, timestamptz) from public, anon, authenticated;
grant execute on function public.credit_yookassa_pack(text, uuid, integer, numeric, text, smallint, text, text, boolean, timestamptz) to service_role;

create or replace view public.admin_payment_daily_products with (security_invoker = true) as
select
  (paid_at at time zone 'UTC')::date as day,
  payment_kind,
  tariff_index,
  test_mode,
  count(*) as payments,
  count(distinct user_id) as buyers,
  coalesce(sum(units_granted), 0) as tracked_units_granted,
  count(units_granted) as payments_with_tracked_units,
  coalesce(sum(amount_rub), 0) as gross_rub,
  coalesce(sum(refunded_rub), 0) as tracked_refunds_rub
from public.influencer_payment_events
group by 1, 2, 3, 4;
revoke all on public.admin_payment_daily_products from public, anon, authenticated;
grant select on public.admin_payment_daily_products to service_role;

create or replace function public.record_yookassa_refund(p_payment_id text, p_refunded_rub numeric)
returns void language sql security invoker set search_path = '' as $$
  update public.influencer_payment_events
    set refunded_rub = p_refunded_rub, last_refund_at = now()
    where payment_id = p_payment_id and p_refunded_rub > coalesce(refunded_rub, 0);
$$;
revoke all on function public.record_yookassa_refund(text, numeric) from public, anon, authenticated;
grant execute on function public.record_yookassa_refund(text, numeric) to service_role;
