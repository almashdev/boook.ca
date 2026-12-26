set timezone to 'America/Toronto';
select test.suite('first tick after the deploy');
create temp table M as select m from jsonb_array_elements(app.tick_stays() -> 'mails') m;
select test.eq('no reminder goes out for a balance that was open before', (select count(*) from M where m ->> 'mail' = 'balance_overdue'), 0::bigint);
select test.eq('no email to a guest who signed, never paid and whose days are gone', (select count(*) from M, public.up_owed where m ->> 'booking_id' = dead::text), 0::bigint);
select test.eq('an old open balance gives staff one To do each', (select count(*) from app.todo where kind = 'balance' and url not like '%' || (select dead from public.up_owed)), 2::bigint);
select test.eq('a reminder still to come is not lost', (select count(*) from app.booking_moment b, public.up where b.booking_id = up.fresh and b.moment like 'balance:%'), 1::bigint);
select test.ok('no hold is put on the card of a guest who is already in', not exists (select from jsonb_array_elements(app.deposits_due()) d, public.up where d ->> 'booking_id' = up.in_house::text));
select test.ok('staff get a To do about that deposit', exists (select from app.todo, public.up where ref = 'nohold:' || up.in_house and done_at is null));
select test.ok('a guest who arrives soon gets the hold the offer names', exists (select from jsonb_array_elements(app.deposits_due()) d, public.up where d ->> 'booking_id' = up.arriving::text));
select test.ok('a card refund that was marked sent and never sent reaches Finance', exists (select from app.todo t join app.payment y on t.ref = 'refundcheck:' || y.id join public.up on up.refunded = y.booking_id where t.role = 'finance' and y.kind = 'refund'));
select test.eq('and it is not sent by itself', jsonb_array_length(app.refunds_open()), 0);
select test.eq('nobody gets a daily summary on the day of the deploy', jsonb_array_length(app.staff_digest_due((current_date + time '23:00') at time zone 'America/Toronto')), 0);
select test.ok('they get it the next morning', jsonb_array_length(app.staff_digest_due((current_date + 1 + time '07:05') at time zone 'America/Toronto')) > 0);
select app.stay_sweep_run((current_date + time '03:05') at time zone 'America/Toronto');
select test.ok('the first night opens 20 To dos at most', (select count(*) between 1 and 20 from app.todo where kind = 'stay_check'));
select app.stay_sweep_run((current_date + 1 + time '03:05') at time zone 'America/Toronto');
select test.ok('the next night takes the next ones and closes none of the first', (select count(*) between 21 and 40 and bool_and(done_at is null) from app.todo where kind = 'stay_check'));
select test.eq('a business keeps the automatic claim link only when its website is known to be the one it came in with', (select string_agg(source_id || ' ' || site_first, ', ' order by source_id) from app.supply_business where source_id like 'up-%' and source_id <> 'up-old-invite'), 'up-late false, up-none false, up-same true');
select test.eq('an invitation written under the old rules never leaves, and its business is back on the list',
  (select status || ' ' || coalesce(dedupe_key, 'free') from app.notification_outbox where to_address = 'info@birch.example.test') || ' ' || (select (invited_at is null)::text from app.supply_business where source_id = 'up-old-invite'), 'suppressed free true');
-- 0203: old rows whose money or nights would be counted wrong
select test.eq('and that guest is not asked for money', (select app.owed_cents(k) from app.booking k join public.up_owed on dead = k.id), 0);
update app.booking set total_cents = total_cents + 20000 where id = (select twice from public.up_owed);
select test.eq('paid twice, one given back, then dearer: the whole difference is owed', (select app.booking_balance_cents(twice) from public.up_owed), 20000);
select test.eq('more nights added before: their own price comes off, not the average', (select round(sum(c.cents)) from app.booking k join public.up_owed on longer = k.id join app.offer o on o.booking_id = k.id and o.status = 'accepted' cross join lateral app.night_costs(k, o.quote) c where c.d >= k.check_out - 2 and c.sure), 50000::numeric);
select test.eq('paid twice, one given back, then cancelled: the rule gives back the one payment that is left, not both', (select (app.cancel_quote(closed) ->> 'credit_cents') || ':' || ((app.cancel_quote(closed) ->> 'refund_cents')::integer <= (app.cancel_quote(closed) ->> 'paid_cents')::integer) from public.up_owed), '0:true');
