alter table public.influencer_payment_events add column if not exists is_renewal boolean;

create or replace function public.admin_payment_report(p_days integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with payments as (
    select * from public.influencer_payment_events
      where paid_at >= (date_trunc('day', now() at time zone 'UTC') at time zone 'UTC')
        - make_interval(days => greatest(1, least(90, coalesce(p_days, 30))) - 1)
  ), products as (
    select payment_kind as kind, tariff_index, test_mode,
      count(*) as payments, count(distinct user_id) as buyers,
      coalesce(sum(amount_rub), 0) as gross_rub, coalesce(sum(refunded_rub), 0) as refunds_rub,
      coalesce(sum(units_granted), 0) as tracked_units
      , count(*) filter (where is_renewal is true) as renewals
    from payments group by payment_kind, tariff_index, test_mode
  ), live_buyers as (
    select user_id, count(*) as purchases from payments
    where test_mode is false and amount_rub > coalesce(refunded_rub, 0)
    group by user_id
  )
  select jsonb_build_object(
    'products', coalesce((select jsonb_agg(to_jsonb(products) order by test_mode nulls last, payments desc, kind, tariff_index) from products), '[]'::jsonb),
    'repeatBuyers', (select count(*) from live_buyers where purchases > 1)
  );
$$;
revoke all on function public.admin_payment_report(integer) from public, anon, authenticated;
grant execute on function public.admin_payment_report(integer) to service_role;
