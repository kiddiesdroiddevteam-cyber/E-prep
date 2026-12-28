-- Allow the JAMB + WAEC bundle prices used by the checkout Edge Function.
-- Keep older bundle prices valid for pending orders created before the bundle
-- price changed. Also preserve completed legacy Student Pro payment records at
-- their former price, while preventing new pending orders at that price.
alter table public.payments
  drop constraint if exists payments_amount_kobo_check;

alter table public.payments
  add constraint payments_amount_kobo_check
    check (
      (billing_period = 'monthly' and (
        amount_kobo = 50000
        or (exam_type = 'jamb_waec' and amount_kobo = 70000)
        or (
          status in ('paid', 'failed')
          and exam_type in ('jamb', 'waec', 'neco', 'post_utme')
          and amount_kobo = 60000
        )
      ))
      or (billing_period = 'yearly' and (
        amount_kobo = 500000
        or (exam_type = 'jamb_waec' and amount_kobo = 700000)
        or (
          status in ('paid', 'failed')
          and exam_type in ('jamb', 'waec', 'neco', 'post_utme')
          and amount_kobo = 620000
        )
      ))
    );
