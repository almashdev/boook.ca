-- 0269: more nights approve themselves, an outside calendar that cannot be read, the late fee in true words, a new sign-in told,
-- and the offer seen before it is sent.
set timezone to 'America/Toronto';
select test.suite('gaps jan1');
create temp table keep as select key, value from app.setting;
update app.setting set value = 'false' where key = 'guest_id_required';
select test.mk_staff('GjFina', 'finance');
select test.mk_staff('GjGuest', 'guest_support');
select test.mk_staff('GjCrew', 'cleaner');
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
create function pg_temp.session(p_customer uuid) returns text language plpgsql as $$
declare v text := md5(random()::text) || md5(random()::text);
begin insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash(v), p_customer, now() + interval '1 day'); return v; end $$;
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, cleaning_fee_cents, instant_book)
  select 'gj-' || n, 'property', 'Gap Jan ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2, 8000, n = 9 from generate_series(1, 9) n;
create function pg_temp.ask_stay(n integer, p_in date, p_nights integer, p_how text default 'request') returns jsonb language sql as $$
  select app.capture(jsonb_build_object('form', 'stay_request', 'how', p_how, 'listing', 'gj-' || n, 'check_in', p_in, 'check_out', p_in + p_nights, 'guests', 1, 'name', 'Gap Guest', 'email', 'gj' || n || '-' || (p_in - current_date) || '@example.test'), 'visitor-gj-00' || n || (p_in - current_date), 'rk-gj-' || n || '-' || (p_in - current_date)) $$;
create function pg_temp.stay(n integer, p_in date, p_nights integer) returns uuid language plpgsql as $$
declare v uuid; o uuid; v_total integer;
begin
  v := (pg_temp.ask_stay(n, p_in, p_nights) ->> 'booking_id')::uuid;
  o := (app.offer_make(v, test.id('staff:GjFina')) ->> 'offer_id')::uuid;
  update app.offer set status = 'accepted', accepted_at = now() where id = o returning total_cents into v_total;
  update app.booking set status = 'accepted', signed_at = now(), total_cents = v_total where id = v;
  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) values (v, 'stay', 'etransfer', v_total, 'succeeded', 'manual', now());
  perform app.booking_settle(v);
  return v;
end $$;
create temp table S (n integer primary key, id uuid, number text, s text, check_out date, customer_id uuid);
insert into S select n, pg_temp.stay(n, current_date + 4, 3) from generate_series(1, 7) n;
update S set number = k.number, check_out = k.check_out, customer_id = k.customer_id, s = pg_temp.session(k.customer_id) from app.booking k where k.id = S.id;
create function pg_temp.more(p_n integer, p_nights integer, p_note text default null) returns jsonb language sql as $$
  select app.account_ask(s, number, jsonb_strip_nulls(jsonb_build_object('kind', 'extend', 'check_out', check_out + p_nights, 'note', p_note))) from S where n = p_n $$;
create function pg_temp.todos(p_ask text) returns bigint language sql as $$ select count(*) from app.todo where ref in ('stayask:' || p_ask, 'stayasknote:' || p_ask) $$;

-- ---------------------------------------------------------------- more nights
create temp table R1 as select pg_temp.more(1, 2) as j;
-- by hand: 2 nights x $100.00 = $200.00, 6% lodging tax $12.00 and 13% HST $26.00 on them, no second cleaning fee: $238.00
select test.eq('free nights are approved at once, at the price of the quote', (select (j ->> 'approved') || ':' || (j ->> 'amount_cents') from R1),
  'true:' || (select app.account_extend_quote(s, number, check_out + 2) ->> 'total_cents' from S where n = 1));
select test.eq('by no person', (select status || ':' || (decided_by is null) || ':' || amount_cents from app.stay_ask where id = (select (j ->> 'id')::uuid from R1)), 'approved:true:23800');
select test.eq('the guest gets one notice with the amount, on the page where it is accepted', (select count(*) || ':' || min(url) || ':' || bool_and(title like '%$238.00' and body like '%Nothing is charged until you pay.') from app.notice where once_key = 'stay_ask_answer:' || (select j ->> 'id' from R1) || ':approve'),
  (select '1:/account/stays/' || number || '#change:true' from S where n = 1));
select test.eq('staff get one alert and nothing to do', (select (count(*) > 0 and count(*) = count(distinct staff_id)) || ':' || min(url) || ':' || pg_temp.todos((select j ->> 'id' from R1)) from app.alert where ref = 'stayask:' || (select j ->> 'id' from R1)), (select 'true:/staff/requests/' || id || '#asks:0' from S where n = 1));
select test.eq('nothing is owed and the stay is as it was until the guest accepts', (select app.booking_balance_cents(k.id) || ':' || (k.check_out = S.check_out) from app.booking k join S on S.id = k.id where n = 1), '0:true');
select test.throws('a second press is told it was asked', $$select pg_temp.more(1, 2)$$, 'already');
create temp table Y1 as select app.account_ask_accept(s, number, (select (j ->> 'id')::uuid from R1)) as j from S where n = 1;
select test.eq('accepted: two nights longer, with that amount to pay and no payment made', (select (k.check_out - S.check_out) || ':' || app.booking_balance_cents(k.id) || ':' || (select count(*) from app.payment y where y.booking_id = k.id) from app.booking k join S on S.id = k.id where n = 1), '2:23800:1');
select test.eq('with a balance open the next ask waits for a person', (select (j ->> 'approved') || ':' || pg_temp.todos(j ->> 'id') from (select app.account_ask(s, number, jsonb_build_object('kind', 'extend', 'check_out', check_out + 3)) j from S where n = 1) x), 'false:1');
create temp table R2 as select pg_temp.more(2, 1, 'We need a cot too') as j;
select test.eq('a note is not lost: approved, with one To do', (select (j ->> 'approved') || ':' || (select count(*) from app.todo where ref = 'stayasknote:' || (j ->> 'id') and detail = 'We need a cot too') from R2), 'true:1');

-- each thing that keeps it with a person
select pg_temp.ask_stay(3, (select check_out from S where n = 3), 2);
create temp table R3 as select pg_temp.more(3, 1) as j;
select test.eq('another guest asked for one of the nights: a person decides', (select (j ->> 'approved') || ':' || pg_temp.todos(j ->> 'id') || ':' || (select status from app.stay_ask where id = (j ->> 'id')::uuid) from R3), 'false:1:asked');
insert into app.calendar_block (listing_id, start_date, end_date, reason) select k.listing_id, S.check_out + 1, S.check_out + 3, 'Repairs' from app.booking k join S on S.id = k.id where n = 4;
select test.throws('blocked nights are refused', $$select pg_temp.more(4, 2)$$, 'taken');
create temp table R4 as select pg_temp.more(4, 1) as j;
select test.eq('the free night before the block is approved', (select j ->> 'approved' from R4), 'true');
update app.setting set value = value || '{"auto": false}' where key = 'stay_asks';
create temp table R5 as select pg_temp.more(5, 2) as j;
update app.setting set value = value || '{"auto": true}' where key = 'stay_asks';
select test.eq('switched off: a person decides', (select j ->> 'approved' from R5), 'false');
select pg_temp.door('GjGuest', 'staff_do', 'stay_ask', jsonb_build_object('ask_id', (select j ->> 'id' from R5), 'action', 'decline', 'note', 'The owner comes in'));
select test.eq('a no of ours stays a no: the next ask waits for a person', (select j ->> 'approved' from (select pg_temp.more(5, 1) j) x), 'false');

-- two accept the same night: one wins, the other reads why
create temp table R6 as select pg_temp.more(6, 2) as j;
select pg_temp.stay(6, (select check_out + 1 from S where n = 6), 2);
select test.throws('taken between the yes and the accept', $$select app.account_ask_accept(s, number, (select (j ->> 'id')::uuid from R6)) from S where n = 6$$, 'taken');
select test.eq('and the stay is as it was', (select (k.check_out = S.check_out) || ':' || app.booking_balance_cents(k.id) from app.booking k join S on S.id = k.id where n = 6), 'true:0');

-- ---------------------------------------------------------------- an outside calendar that cannot be read
insert into app.calendar_feed (listing_id, name, url) select id, 'Other site', 'https://calendar.example.test/' || slug || '.ics' from app.listing where slug in ('gj-7', 'gj-9');
create function pg_temp.feed(n integer, p_ok boolean) returns jsonb language sql as $$
  select app.feed_result(jsonb_build_object('id', f.id, 'ok', p_ok, 'error', 'HTTP 500', 'events', '[]'::jsonb)) from app.calendar_feed f join app.listing l on l.id = f.listing_id where l.slug = 'gj-' || n $$;
create function pg_temp.instant() returns text language sql as $$ select (app.listing_public(l) ->> 'instant_book') || ':' || (app.quote_public('gj-9', current_date + 30, current_date + 32, 1) ->> 'instant_book') from app.listing l where slug = 'gj-9' $$;
create temp table I1 as select pg_temp.ask_stay(9, current_date + 20, 2, 'instant') as j;
select test.ok('while it reads, a booking is instant', (select j ->> 'offer_token' is not null from I1));
select pg_temp.feed(9, false), pg_temp.feed(9, false);
select test.eq('two failed tries change nothing', pg_temp.instant(), 'true:true');
select pg_temp.feed(9, false), pg_temp.feed(9, false);
select test.eq('from the third, the place is by request', pg_temp.instant(), 'false:false');
select test.ok('told once', (select count(*) > 0 and count(*) = count(distinct staff_id) from app.alert a join app.calendar_feed f on a.ref like 'feed:' || f.id || ':%' join app.listing l on l.id = f.listing_id where l.slug = 'gj-9'));
create temp table I2 as select pg_temp.ask_stay(9, current_date + 30, 2, 'instant') as j;
select test.eq('an instant booking becomes a request with the reason for staff', (select (j ->> 'offer_token' is null) || ':' || k.status || ':' || (k.book_choice_note like '%outside calendar of this place cannot be read%') from I2 join app.booking k on k.id = (j ->> 'booking_id')::uuid), 'true:requested:true');
select test.eq('the booking made before keeps its offer', (select status from app.offer where booking_id = (select (j ->> 'booking_id')::uuid from I1)), 'sent');
select pg_temp.feed(7, false), pg_temp.feed(7, false), pg_temp.feed(7, false);
select test.eq('more nights wait for a person too', (select j ->> 'approved' from (select pg_temp.more(7, 1) j) x), 'false');
select pg_temp.feed(9, true);
select test.eq('it reads again: instant again', pg_temp.instant(), 'true:true');
select test.eq('the quote names the times', (select (j ->> 'check_in_time') || (j ->> 'check_out_time') ~ '^\d\d:\d\d\d\d:\d\d$' from (select app.quote_public('gj-9', current_date + 40, current_date + 42, 1) j) x), true);

-- ---------------------------------------------------------------- the late check-out fee
create temp table LT as select n, pg_temp.ask_stay(8, current_date + 60 + n * 10, 1) ->> 'booking_id' as id from generate_series(1, 2) n;
update app.booking k set check_in = current_date - 3 - n * 3, check_out = current_date - 1 - n * 3, signed_at = now(), paid_at = now(), total_cents = 50000 from LT where k.id = LT.id::uuid;
update app.booking k set status = 'checked_in' from LT where k.id = LT.id::uuid and n = 1;
insert into app.payment (booking_id, kind, amount_cents, status, provider, payment_intent, settled_at) select id::uuid, 'deposit_hold', 40000, 'held', 'fake', 'pi_gj_hold', now() from LT where n = 1;
create temp table T1 as select app.tick_operations() -> 'mails' as j;
update app.booking k set status = 'checked_out' from LT where k.id = LT.id::uuid and n = 1;
update app.booking k set status = 'checked_in' from LT where k.id = LT.id::uuid and n = 2;
create temp table T2 as select app.tick_operations() -> 'mails' as j;
create function pg_temp.fee(p jsonb, p_id text) returns text language sql as $$ select count(*) || ':' || min(m ->> 'held') || ':' || min(m ->> 'amount') || ':' || bool_and(m ->> 'answer_by' is not null) from jsonb_array_elements(p) m where m ->> 'mail' = 'late_check_out_fee' and m ->> 'booking_id' = p_id $$;
select test.eq('a held deposit: the email may name it', (select pg_temp.fee(j, (select id from LT where n = 1)) from T1), '1:true:$50.00:true');
select test.eq('no hold: it may not', (select pg_temp.fee(j, (select id from LT where n = 2)) from T2), '1:false:$50.00:true');
select test.eq('one To do for the fee', (select count(*) from app.todo t join app.stay_charge c on t.ref in ('charge:' || c.id, 'late_fee:' || c.booking_id, 'damage:' || c.booking_id) where c.booking_id = (select id::uuid from LT where n = 1)), 1::bigint);
select test.eq('the notice in the account sends no second email', (select bool_and(emailed) from app.notice x join app.stay_charge c on x.once_key = 'charge-proposed:' || c.id where c.booking_id in (select id::uuid from LT)), true);

-- ---------------------------------------------------------------- a sign-in on a new device
create temp table W as select customer_id as id, (select email from app.customer c where c.id = customer_id) as email from S where n = 2;
create function pg_temp.sign_in(p_dev text) returns text language sql as $$ select app.account_link_use(app.account_link_start((select email from W)) ->> 'token', 'web', p_dev, 'Chrome on Windows') ->> 'session' $$;
create function pg_temp.told(p_code text) returns bigint language sql as $$ select count(*) from app.notice where code = p_code and customer_id = (select id from W) $$;
select pg_temp.sign_in(null);
select pg_temp.sign_in(repeat('a', 32));
select test.eq('no notice for the first device we know, or for sign-ins from before', pg_temp.told('security_new_sign_in'), 0::bigint);
select pg_temp.sign_in(repeat('a', 32));
select test.eq('none for the same device again', pg_temp.told('security_new_sign_in'), 0::bigint);
create temp table D2 as select pg_temp.sign_in(repeat('b', 32)) as s;
select test.eq('one for a second device, with its name and the way out', (select count(*) || ':' || bool_and(body like 'Chrome on Windows signed in on %' and url = '/account/profile#devices') from app.notice where code = 'security_new_sign_in' and customer_id = (select id from W)), '1:true');
select pg_temp.sign_in(repeat('b', 32));
select test.eq('and none when it comes back', pg_temp.told('security_new_sign_in'), 1::bigint);
select app.account_end_others(s) from D2;
select test.eq('the others are signed out, this one stays', (select count(*) || ':' || (app.account_who((select s from D2)) is not null) from app.customer_session where customer_id = (select id from W) and ended_at is null and expires_at > now()), '1:true');
select test.throws('not without a session', $$select app.account_end_others('nope')$$, 'Sign in again');
update app.customer set email = 'gj-new@example.test' where id = (select id from W);
update app.notice set emailed = true where customer_id is distinct from (select id from W);
select test.eq('a changed sign-in email is told once, to both addresses', (select count(*) || ':' || min(m ->> 'also') from jsonb_array_elements(app.notices_to_email(500)) m where m ->> 'code' = 'security_email_changed' and (m ->> 'customer_id')::uuid = (select id from W)), (select '1:' || email from W));
update app.customer set email = 'GJ-new@example.test' where id = (select id from W);
select test.eq('not for the same address in other letters', pg_temp.told('security_email_changed'), 1::bigint);

insert into app.owner (customer_id, company) select id, 'Gap Stays' from W;
select app.owner_bank_save(s, '{"account_holder":"Gap Guest","institution_no":"002","transit_no":"11111","account_no":"enc:1234567","account_last4":"4567"}') from D2;
select test.eq('a saved payout account is told with its last four digits only', (select count(*) || ':' || bool_and(body like '%ending in 4567.%' and body not like '%enc:%' and url = '/owner/payouts') from app.notice where code = 'security_payout_changed' and customer_id = (select id from W)), '1:true');

-- ---------------------------------------------------------------- the offer, seen before it is sent
create temp table P as select (pg_temp.ask_stay(5, current_date + 120, 3) ->> 'booking_id')::uuid as id;
create function pg_temp.trace() returns text language sql as $$ select k.status || ':' || (select count(*) from app.offer where booking_id = k.id) || ':' || (select count(*) from app.activity where object_id = k.id::text) || ':' || (select count(*) from app.todo where done_at is null) from app.booking k where id = (select id from P) $$;
create temp table before as select pg_temp.trace() as t;
create temp table PV as select pg_temp.door('GjGuest', 'staff_do', 'offer_preview', jsonb_build_object('id', id, 'discount', '20', 'discount_label', 'Welcome', 'message', 'Hello')) as j from P;
select test.eq('a preview changes nothing', pg_temp.trace(), (select t from before));
create temp table SD as select pg_temp.door('GjGuest', 'staff_do', 'offer_send', jsonb_build_object('id', id, 'discount', '20', 'discount_label', 'Welcome', 'message', 'Hello')) as j from P;
select test.eq('and its numbers are those of the send', (select j - 'preview' - 'expires_at' from PV), (select j - 'offer_id' - 'offer_token' - 'expires_at' from SD));
select test.ok('the total is there, and no link', (select j ->> 'total' ~ '^\$\d+\.\d\d$' and j -> 'lines' @> '[{"amount_cents": -2000}]' and not j ? 'offer_token' from PV));
select test.throws('a cleaner sees no offer', $$select pg_temp.door('GjCrew', 'staff_do', 'offer_preview', jsonb_build_object('id', (select id from P)))$$, 'role does not allow');
select test.eq('no browser role may call these', (select count(*) from pg_proc p where p.proname in ('account_end_others', 'account_link_use', 'd_offer_preview', 'stay_ask_auto', 'calendar_unread', 'feed_tries', 'customer_email_told') and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 0::bigint);

delete from app.calendar_feed where url like 'https://calendar.example.test/gj-%';
update app.setting s set value = keep.value from keep where keep.key = s.key and s.value is distinct from keep.value;
