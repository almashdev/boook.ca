-- 0198: the deposit and the start of a stay. A refused hold is tried again and placed by the guest, a changed deposit
-- replaces it, damage words and open money keep it, a check-in needs a stay that is ready, the watch follows up what is
-- open, and a refused photo ID asks for the exact fix.
set timezone to 'America/Toronto';
select test.suite('deposit and start');
create temp table keep76 as select key, value from app.setting;
update app.setting set value = '48' where key in ('deposit_hold_hours', 'address_reveal_hours');
update app.setting set value = 'true' where key in ('guest_id_required', 'self_check_in');
update app.booking set status = 'completed' where status in ('confirmed', 'checked_in', 'checked_out', 'accepted') ;   -- the other tests' stays, out of the way
select test.mk_staff('Dora', 'finance'); select test.mk_staff('Otis', 'operations'); select test.mk_staff('Gwen', 'guest_support'); select test.mk_staff('Abel', 'admin'); select test.mk_staff('Cleo', 'crew');
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, deposit_cents, exact_address, access_code, check_in_time)
  select 'ds-' || n, 'property', 'Start Place ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2, 50000, n || ' Example Street', '1234', '16:00' from generate_series(1, 9) n;
create function pg_temp.stay(n integer, p_in date, p_provider text) returns uuid language plpgsql as $$
declare v uuid; o uuid; v_total integer;
begin
  v := (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'ds-' || n, 'check_in', current_date + 30, 'check_out', current_date + 33, 'guests', 1, 'name', 'Start Guest', 'email', 'ds' || n || '@example.test', 'phone', '+1416555014' || n), 'visitor-ds-000' || n, 'rk-ds-' || n) ->> 'booking_id')::uuid;
  o := (app.offer_make(v, test.id('staff:Dora')) ->> 'offer_id')::uuid;
  update app.offer set status = 'accepted', accepted_at = now() where id = o returning total_cents into v_total;
  update app.booking set status = 'accepted', signed_at = now(), check_in = p_in, check_out = p_in + 3 where id = v;
  if p_provider is not null then
    insert into app.payment (booking_id, kind, method, amount_cents, status, provider, payment_intent, provider_customer, settled_at)
    values (v, 'stay', case when p_provider = 'manual' then 'etransfer' else 'card' end, v_total, 'succeeded', p_provider, case when p_provider <> 'manual' then 'int_ds_' || n end, case when p_provider <> 'manual' then 'cus_ds_' || n end, now());
    perform app.booking_settle(v);
  end if;
  return v;
end $$;
create function pg_temp.num(b uuid) returns text language sql as $$ select number from app.booking where id = b $$;
create function pg_temp.sess(b uuid) returns text language plpgsql as $$
declare t text := md5(random()::text) || md5(random()::text);
begin insert into app.customer_session (customer_id, token_hash, expires_at) select customer_id, app.token_hash(t), now() + interval '1 day' from app.booking where id = b; return t; end $$;
create function pg_temp.due(b uuid) returns jsonb language sql as $$ select e from jsonb_array_elements(app.deposits_due()) e where e ->> 'booking_id' = b::text $$;
create function pg_temp.fail(b uuid) returns jsonb language sql as $$ select app.deposit_result(jsonb_build_object('booking_id', b, 'ok', false, 'amount_cents', 50000, 'provider', 'airwallex', 'error', 'declined', 'why', 'declined')) $$;
create function pg_temp.age(b uuid, i interval) returns void language sql as $$ update app.payment set created_at = now() - i where booking_id = b and kind = 'deposit_hold' and status = 'failed' $$;
create function pg_temp.kinds(b uuid) returns text language sql as $$ select coalesce(string_agg(e ->> 'kind', ',' order by n), '') from jsonb_array_elements(app.deposit_blockers(b)) with ordinality x(e, n) $$;
create function pg_temp.act(who text, what text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', 'staff_do', what, p) $$;

-- ---------------------------------------------------------------- 45: tries
create temp table S as select pg_temp.stay(1, current_date + 1, 'airwallex') as a, pg_temp.stay(2, current_date + 1, 'manual') as cash, pg_temp.stay(3, current_date + 1, 'airwallex') as c;
create temp table T as select pg_temp.sess(a) as a, pg_temp.sess(cash) as cash, pg_temp.sess(c) as c from S;
select pg_temp.fail(a) from S;
select test.ok('a refused hold waits', (select pg_temp.due(a) is null from S));
select pg_temp.age(a, '3 hours 1 minute') from S;
select test.ok('three hours later it is tried again', (select pg_temp.due(a) is not null from S));
select pg_temp.fail(a) from S; select pg_temp.fail(a) from S; select pg_temp.age(a, '4 hours') from S;
select test.ok('two tries are kept for the day of arrival', (select pg_temp.due(a) is null from S));
update app.booking set check_in = current_date, in_time_agreed = to_char(least((now() at time zone 'America/Toronto')::time, '23:58'::time), 'HH24:MI') where id = (select a from S);
select pg_temp.age(a, '20 minutes') from S;
select test.ok('near check-in it waits 30 minutes', (select pg_temp.due(a) is null from S));
select pg_temp.age(a, '31 minutes') from S;
select test.ok('then it is tried again', (select pg_temp.due(a) is not null from S));

-- ---------------------------------------------------------------- 45: the guest
select test.eq('the stay page says the deposit is needed and may use the same card', (select app.account_stay_ops(T.a, pg_temp.num(S.a)) -> 'hold' from S, T), '{"state": "needed", "refused": true, "same_card": true, "amount_cents": 50000}'::jsonb);
select test.eq('a stay paid by e-Transfer needs a card', (select app.hold_state(cash) from S), '{"state": "needed", "refused": false, "same_card": false, "amount_cents": 50000}'::jsonb);
select test.throws('no kept card: only another card', format($$select app.account_hold(%L, %L, 'same')$$, (select cash from T), (select pg_temp.num(cash) from S)), 'Use another card');
select test.throws('a stranger cannot place it', format($$select app.account_hold(%L, %L, 'same')$$, (select cash from T), (select pg_temp.num(a) from S)), 'not in your account');
select test.eq('a stay whose job runs in minutes has nothing to do', (select app.account_hold(T.c, pg_temp.num(S.c), 'other') from S, T), '{"nothing": true}'::jsonb);
select pg_temp.age(a, '1 minute') from S;
select test.eq('the guest does not wait for the next try: the same card, under the job''s own number', (select app.account_hold(T.a, pg_temp.num(S.a), 'same') ->> 'try' from S, T), '3');
create temp table P as select app.account_hold(T.a, pg_temp.num(S.a), 'other') as j from S, T;
select test.eq('another card opens one payment for the deposit', (select (j ->> 'amount_cents')::integer from P), 50000);
select app.payment_ref_set((select (j ->> 'payment_id')::uuid from P), 'int_other_1', 'airwallex');
select test.eq('pressing again keeps the same one', (select app.account_hold(T.a, pg_temp.num(S.a), 'other') ->> 'payment_id' from S, T), (select j ->> 'payment_id' from P));
select pg_temp.age(a, '1 hour') from S;
select test.ok('the job waits while the card page is open', (select pg_temp.due(a) is null from S));
select test.eq('a waiting card page is not a payment the guest sees', (select count(*) from S, T, jsonb_array_elements(app.account_stay(T.a, pg_temp.num(S.a)) -> 'payments') e where e ->> 'status' = 'pending'), 0::bigint);
create temp table H as select app.hold_settle(jsonb_build_object('payment_id', (select j ->> 'payment_id' from P), 'ok', true, 'ref', 'int_other_1', 'provider', 'airwallex', 'customer', 'cus_other')) as j;
select test.eq('the bank said yes: held', (select j from H), '{"ok": true, "extra": false}'::jsonb);
select test.eq('the stay''s deposit is done', (select app.hold_state(a) ->> 'state' from S), 'done');
select test.ok('the To do closes', (select done_at is not null from app.todo, S where ref = 'holdfail:' || S.a));
select test.eq('told twice, counted once', app.hold_settle(jsonb_build_object('payment_id', (select j ->> 'payment_id' from P), 'ok', true, 'ref', 'int_other_1')), '{"ok": true, "extra": false}'::jsonb);
select test.eq('a hold the job placed at the same moment goes back', (select app.deposit_result(jsonb_build_object('booking_id', a, 'ok', true, 'ref', 'int_job_1', 'amount_cents', 50000, 'provider', 'airwallex')) ->> 'extra' from S), 'true');
select test.eq('one hold on the stay', (select count(*) from app.payment, S where booking_id = S.a and kind = 'deposit_hold' and status = 'held'), 1::bigint);
select test.eq('the same answer twice is one hold and no email', (select app.deposit_result(jsonb_build_object('booking_id', a, 'ok', true, 'ref', 'int_other_1', 'amount_cents', 50000, 'provider', 'airwallex')) -> 'extra' from S), null::jsonb);
-- a lapsed hold is placed again on the card that worked, not on the one that was refused
update app.payment set status = 'expired' where provider_ref = 'int_other_1';
select test.eq('a lapsed hold uses the card that worked', (select pg_temp.due(a) ->> 'payment_intent' || ':' || (pg_temp.due(a) ->> 'customer') from S), 'int_other_1:cus_other');
update app.payment set status = 'held' where provider_ref = 'int_other_1';
-- a card page that was closed
create temp table P2 as select app.account_hold(T.cash, pg_temp.num(S.cash), 'other') as j from S, T;
select app.payment_ref_set((select (j ->> 'payment_id')::uuid from P2), 'int_cash_1', 'airwallex');
update app.payment set created_at = now() - interval '2 hours' where provider_ref = 'int_cash_1';
select test.eq('a card page nobody came back from is read by the job', (select e ->> 'ref' || ':' || (e ->> 'old') from jsonb_array_elements(app.holds_open()) e where e ->> 'ref' = 'int_cash_1'), 'int_cash_1:true');
select app.hold_settle(jsonb_build_object('payment_id', (select j ->> 'payment_id' from P2), 'ok', false));
select test.eq('and cleared away', (select count(*) from app.payment where provider_ref = 'int_cash_1'), 0::bigint);
select test.eq('a hold for a page that is gone goes back', app.hold_settle(jsonb_build_object('payment_id', (select j ->> 'payment_id' from P2), 'ok', true, 'ref', 'int_cash_1')) ->> 'extra', 'true');
-- a changed deposit
select test.ok('the same deposit is not replaced', not (app.deposits_reauth_due() @> (select jsonb_build_array(jsonb_build_object('booking_id', a)) from S)));
update app.offer set deposit_cents = 80000 where booking_id = (select a from S) and status = 'accepted';
select test.eq('a changed deposit asks for a new hold', (select (e ->> 'amount_cents')::integer from S, jsonb_array_elements(app.deposits_reauth_due()) e where e ->> 'booking_id' = S.a::text), 80000);
select app.deposit_renewed(jsonb_build_object('payment_id', (select id from app.payment where provider_ref = 'int_other_1'), 'ok', false, 'amount_cents', 80000));
select test.ok('refused: a To do says the old hold is still there, and it is not asked every minute', exists (select from app.todo where ref like 'rehold:%:80000' and detail like '%$500.00 is still there%') and not (app.deposits_reauth_due() @> (select jsonb_build_array(jsonb_build_object('booking_id', a)) from S)));
update app.payment set settled_at = now() - interval '7 days' where provider_ref = 'int_other_1';
select test.eq('the old hold is still renewed, as it is', (select (e ->> 'amount_cents') || ' ' || (e ->> 'changed') from S, jsonb_array_elements(app.deposits_reauth_due()) e where e ->> 'booking_id' = S.a::text), '50000 false');
select test.eq('a refusal that comes after a hold is there says nothing', (select coalesce(pg_temp.fail(a) ->> 'mail', 'null') || ' ' || (select count(*) from app.payment x where x.booking_id = a and x.kind = 'deposit_hold' and x.status = 'failed' and x.settled_at = now()) from S), 'null 0');
select test.eq('a hold the processor did not let go is asked again until it is', (app.hold_drops('{"ref": "int_drop_1", "provider": "airwallex"}') -> 0 ->> 'ref') || ' ' || jsonb_array_length(app.hold_drops('{"ref": "int_drop_1", "done": true}')), 'int_drop_1 0');
select test.throws('damage words with an empty end are refused', $$update app.setting set value = '"stain|"' where key = 'deposit_words'$$, 'cannot be read');
select test.throws('and with an open bracket', $$update app.setting set value = '"stain("' where key = 'deposit_words'$$, 'cannot be read');
select app.deposit_renewed(jsonb_build_object('payment_id', (select id from app.payment where provider_ref = 'int_other_1'), 'ok', true, 'ref', 'int_new_1', 'amount_cents', 80000));
select test.eq('accepted: the new amount is held and the old hold goes back', (select string_agg(amount_cents || ':' || status, ' ' order by amount_cents) from app.payment where provider_ref in ('int_other_1', 'int_new_1')), '50000:released 80000:held');

-- ---------------------------------------------------------------- 109: good to go
create function pg_temp.left_(b uuid) returns text language sql as $$ select app.stay_missing(b) $$;
select test.eq('what is left before check-in', (select pg_temp.left_(a) from S), 'the photo ID is not sent');
select test.throws('no check-in while something is open', format($$select pg_temp.act('Otis', 'check_in', '{"id":"%s"}')$$, (select a from S)), 'Not yet: the photo ID is not sent');
insert into app.guest_id (booking_id, customer_id, status) select a, customer_id, 'approved' from S join app.booking b on b.id = a;
select test.eq('all done: good to go', (select pg_temp.left_(a) from S), '');
select test.eq('the page gets the lines', (select string_agg(e ->> 'key', ',') from S, jsonb_array_elements(app.stay_ops(a) -> 'ready') e), 'sign,pay,id,deposit,place,way,phone');
select test.eq('Now says what is missing for each arrival', (select e ->> 'missing' from S, jsonb_array_elements(app.door(test.id('staff:Otis'), 'aal2', 'staff_read', 'now') -> 'arrivals') e where e ->> 'id' = S.cash::text), 'the photo ID is not sent, the deposit is not held');
update app.listing set access_code = null where slug = 'ds-1';
select test.eq('a place with no way in is not ready', (select pg_temp.left_(a) from S), 'the address or the way in is missing');
update app.listing set access_code = '1234' where slug = 'ds-1';
select test.lives('ready: checked in', format($$select pg_temp.act('Otis', 'check_in', '{"id":"%s"}')$$, (select a from S)));
select test.lives('not ready, with a reason', format($$select pg_temp.act('Gwen', 'check_in', '{"id":"%s","reason":"Paid the deposit in cash at the door"}')$$, (select cash from S)));
select test.ok('the reason is in the activity', exists (select from app.activity where summary like 'Guest checked in: % although the photo ID is not sent, the deposit is not held. Why: Paid the deposit in cash%'));

-- ---------------------------------------------------------------- 46: what a deposit waits for
update app.booking set checked_in_at = now() - interval '3 days', check_in = current_date - 3, check_out = current_date where id = (select a from S);
insert into app.chat_thread (booking_id, customer_id, page, status) select a, customer_id, '/account', 'open' from S join app.booking b on b.id = a;
insert into app.chat_message (thread_id, author, body, created_at) select h.id, x.w, x.b, now() - x.i from S join app.chat_thread h on h.booking_id = a, (values
  ('guest', 'Is there any damage policy? My last place had a broken door', interval '5 days'),
  ('system', 'Report damage from your stay page', interval '1 day'), ('guest', 'Everything is great, no damage at all. Thank you', interval '20 hours'),
  ('guest', 'Sorry, there is a wine stain on the sofa', interval '10 hours')) x(w, b, i);
select test.eq('words from before the stay, automatic words and "no damage" do not count', (select pg_temp.kinds(a) from S), 'message');
select app.door(test.id('staff:Otis'), 'aal2', 'staff_do', 'check_out', jsonb_build_object('id', (select a from S)));
select test.throws('the turnover first', format($$select pg_temp.act('Dora', 'deposit_release', '{"payment_id":"%s"}')$$, (select id from app.payment where provider_ref = 'int_new_1')), 'turnover is not done');
update app.turnover set status = 'done', done_at = now() - interval '25 hours' where booking_id = (select a from S);
create function pg_temp.auto(b uuid) returns boolean language sql as $$ select app.deposits_to_release() @> jsonb_build_array(jsonb_build_object('booking_id', b)) $$;
select test.ok('it does not go back by itself while somebody wrote about damage', (select not pg_temp.auto(a) from S));
select test.eq('nor when the job already has it in its list', app.deposit_auto_release((select id from app.payment where provider_ref = 'int_new_1')), null::jsonb);
select test.throws('and not by hand', format($$select pg_temp.act('Dora', 'deposit_release', '{"payment_id":"%s","reason":"I looked and it is all fine"}')$$, (select id from app.payment where provider_ref = 'int_new_1')), 'the guest wrote about damage');
select test.eq('Deposits shows why', (select e -> 'blockers' -> 0 ->> 'text' from jsonb_array_elements(app.door(test.id('staff:Dora'), 'aal2', 'staff_read', 'deposits')) e, S where e ->> 'booking_id' = S.a::text), 'Sorry, there is a wine stain on the sofa');
select test.throws('Guest support cannot clear it', format($$select pg_temp.act('Gwen', 'deposit_clear', '{"id":"%s","source":"x","reason":"nothing"}')$$, (select a from S)), 'role does not allow');
create temp table B as select e ->> 'source' as src from S, jsonb_array_elements(app.deposit_blockers(a)) e;
select test.throws('clearing needs a reason', format($$select pg_temp.act('Dora', 'deposit_clear', '{"id":"%s","source":"%s","reason":"ok"}')$$, (select a from S), (select src from B)), 'Write why');
select pg_temp.act('Dora', 'deposit_clear', jsonb_build_object('id', (select a from S), 'source', (select src from B), 'reason', 'The stain came out in the wash'));
select test.eq('read and cleared: nothing waits', (select pg_temp.kinds(a) from S), '');
select test.ok('and it may go back by itself', (select pg_temp.auto(a) from S));
insert into app.booking_note (booking_id, body, author) select a, 'Key fob is missing after check-out', test.id('staff:Otis') from S;
insert into app.phone_message (id, thread_id, direction, at, body, kind) select 'ds-t1', app.phone_thread_for(c.phone), 'in', now(), 'I broke a glass', 'reply' from S join app.booking b on b.id = a join app.customer c on c.id = b.customer_id;
insert into app.stay_claim (booking_id, amount_cents, reason, status) select a, 20000, 'A broken lamp in the hall', 'sent' from S;
update app.payment set amount_cents = amount_cents - 1000 where provider_ref is null and kind = 'stay' and booking_id = (select a from S);
update app.turnover set damage_found = true, notes = 'Lamp broken' where booking_id = (select a from S);
select test.eq('a claim, damage the crew found, money owed, a note and a text all keep it', (select pg_temp.kinds(a) from S), 'claim,damage,owed,message,message');
select test.throws('an Admin needs a written reason', format($$select pg_temp.act('Abel', 'deposit_release', '{"payment_id":"%s","reason":"fine"}')$$, (select id from app.payment where provider_ref = 'int_new_1')), 'Or write why');
select test.lives('and may then release it', format($$select pg_temp.act('Abel', 'deposit_release', '{"payment_id":"%s","reason":"Agreed with the guest by phone"}')$$, (select id from app.payment where provider_ref = 'int_new_1')));
select test.ok('with the reason in the activity', exists (select from app.activity where summary like 'Deposit hold released on % by an Admin although %claim of $200.00%: Agreed with the guest by phone'));

-- ---------------------------------------------------------------- 110: not ready, or waiting
create function pg_temp.at(p_day integer, p_time text) returns timestamptz language sql as $$ select (current_date + p_day + p_time::time) at time zone 'America/Toronto' $$;
create function pg_temp.alerts(k text, b text) returns integer language sql as $$ select coalesce((select alerts from app.watch_open where kind = k and key = b), -1) $$;
update app.booking set check_in = current_date + 5, check_out = current_date + 8 where id = (select c from S);
create temp table U as select pg_temp.stay(4, current_date + 5, null) as un;
select app.tick_watch(pg_temp.at(4, '15:00'));
select test.eq('more than a day before: nothing', (select pg_temp.alerts('start', un::text) from U), -1);
select app.tick_watch(pg_temp.at(4, '16:05'));
select test.eq('a day before, unsigned or unpaid: a To do and one alert', (select pg_temp.alerts('start', un::text) from U), 1);
select test.ok('it says what is open', exists (select from app.todo t, U where t.source = 'watch:start:' || U.un and t.detail like 'Still open: the stay is not paid%' or t.detail like 'Still open: $%' and t.role = 'guest_support' and t.done_at is null));
select app.tick_watch(pg_temp.at(5, '10:00'));
select test.eq('not again the same day', (select pg_temp.alerts('start', un::text) from U), 1);
select app.tick_watch(pg_temp.at(5, '13:05')); select app.tick_watch(pg_temp.at(5, '13:20')); select app.tick_watch(pg_temp.at(5, '13:36'));
select test.eq('from three hours before, every 30 minutes', (select pg_temp.alerts('start', un::text) from U), 3);
update app.booking set status = 'cancelled' where id = (select un from U);
select app.tick_watch(pg_temp.at(5, '13:40'));
select test.ok('it closes by itself', (select pg_temp.alerts('start', un::text) = -1 and not exists (select from app.todo where source = 'watch:start:' || un and done_at is null) from U));
-- at the door
insert into app.chat_thread (booking_id, customer_id, page, status) select c, customer_id, '/account', 'open' from S join app.booking b on b.id = c;
insert into app.chat_message (thread_id, author, body, created_at) select h.id, 'guest', 'Hi, we are outside, nobody is here', pg_temp.at(5, '15:50') from S join app.chat_thread h on h.booking_id = c;
select app.tick_watch(pg_temp.at(5, '15:51')); select app.tick_watch(pg_temp.at(5, '15:56')); select app.tick_watch(pg_temp.at(5, '16:02'));
select test.eq('a guest at the door: at once, then every 10 minutes', (select pg_temp.alerts('here', c::text) from S), 2);
insert into app.chat_message (thread_id, author, staff_id, body, created_at) select h.id, 'staff', test.id('staff:Gwen'), 'On our way', pg_temp.at(5, '16:03') from S join app.chat_thread h on h.booking_id = c;
select app.tick_watch(pg_temp.at(5, '16:04'));
select test.eq('an answer stops it', (select pg_temp.alerts('here', c::text) from S), -1);
insert into app.phone_call (id, thread_id, direction, started_at, missed) select 'ds-c' || n, app.phone_thread_for(cu.phone), 'in', pg_temp.at(5, '16:20') + n * interval '4 minutes', true from S join app.booking b on b.id = c join app.customer cu on cu.id = b.customer_id, generate_series(1, 2) n;
select app.tick_watch(pg_temp.at(5, '16:30'));
select test.eq('two missed calls count too', (select pg_temp.alerts('here', c::text) from S), 1);

-- ---------------------------------------------------------------- 112: what nobody recorded
select app.tick_watch(pg_temp.at(6, '02:00'));
select test.eq('nothing at night', (select pg_temp.alerts('records', 'in:' || c) from S), -1);
select app.tick_watch(pg_temp.at(6, '09:05')); select app.tick_watch(pg_temp.at(6, '12:00'));
select test.eq('a check-in nobody recorded: asked the next morning, once', (select pg_temp.alerts('records', 'in:' || c) from S), 1);
select app.tick_watch(pg_temp.at(7, '09:10'));
select test.eq('and again a day later', (select pg_temp.alerts('records', 'in:' || c) from S), 2);
select app.tick_watch(pg_temp.at(25, '09:10'));
select test.ok('it stays open until somebody records it', (select pg_temp.alerts('records', 'in:' || c) > 0 from S));
update app.booking set status = 'checked_out', checked_in_at = pg_temp.at(5, '17:00'), checked_out_at = pg_temp.at(8, '11:00') where id = (select c from S);
insert into app.turnover (booking_id, listing_id, due_at, assignee_staff_id) select c, listing_id, pg_temp.at(9, '16:00'), test.id('staff:Cleo') from S join app.booking b on b.id = c on conflict (booking_id) do update set status = 'open', due_at = excluded.due_at, assignee_staff_id = excluded.assignee_staff_id;
create function pg_temp.turn() returns text language sql as $$ select 'turn:' || t.id from app.turnover t, S where t.booking_id = S.c $$;
select app.tick_watch(pg_temp.at(10, '17:00')); select app.tick_watch(pg_temp.at(10, '18:00')); select app.tick_watch(pg_temp.at(11, '10:00'));
select test.eq('a turnover a day late: its crew member first, once a day', (select count(*) from app.alert where staff_id = test.id('staff:Cleo') and code = 'records_missing'), 2::bigint);
select test.ok('Operations not yet', not exists (select from app.watch_open where kind = 'records' and key = pg_temp.turn()));
select app.tick_watch(pg_temp.at(12, '17:00'));
select test.ok('after three days Operations', exists (select from app.watch_open where kind = 'records' and key = pg_temp.turn() and alerts = 1));
update app.turnover set status = 'done', done_at = now() where booking_id = (select c from S);
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, provider_ref, payment_intent) select c, 'deposit_hold', 'card', 50000, 'held', 'airwallex', 'int_c_1', 'int_c_1' from S;
insert into app.chat_message (thread_id, author, body, created_at) select h.id, 'guest', 'One chair is scratched, sorry', pg_temp.at(8, '10:00') from S join app.chat_thread h on h.booking_id = c;
select app.tick_watch(pg_temp.at(12, '18:00'));
select test.ok('the recorded turnover closes its To do; the words wait for Finance', not exists (select from app.watch_open where kind = 'records' and key = pg_temp.turn()) and exists (select from app.watch_open o join app.todo t on t.id = o.todo_id where o.kind = 'deposit' and t.role = 'finance'));
update app.booking set checked_in_at = pg_temp.at(9, '11:00') where id = (select c from S);
select test.ok('a check-in recorded late still counts what was said before it', (select pg_temp.kinds(c) like '%message%' from S));

-- ---------------------------------------------------------------- 108: the exact fix
create temp table I as select pg_temp.stay(5, current_date + 4, 'airwallex') as id;
create temp table IT as select pg_temp.sess(id) as s from I;
create function pg_temp.send(p_keys text[]) returns jsonb language sql as $$ select app.account_id_submit((select s from IT), (select pg_temp.num(id) from I), (select jsonb_agg(jsonb_build_object('key', k, 'content_type', 'image/jpeg', 'bytes', 1000)) from unnest(p_keys) k)) $$;
create function pg_temp.files() returns text language sql as $$ select string_agg(storage_key, ',' order by created_at, storage_key) from app.stay_file, I where booking_id = I.id and kind = 'guest_id' and purged_at is null $$;
select pg_temp.send(array['ids/front-one']);
update app.stay_file set created_at = now() - interval '1 hour' where storage_key = 'ids/front-one';
select test.throws('an unknown reason is refused', format($$select pg_temp.act('Gwen', 'id_review', '{"id":"%s","approve":false,"code":"nope"}')$$, (select id from I)), 'Pick what is wrong');
select test.throws('other needs words', format($$select pg_temp.act('Gwen', 'id_review', '{"id":"%s","approve":false,"code":"other"}')$$, (select id from I)), 'Tell the guest why');
select test.eq('the guest reads the exact fix', (select pg_temp.act('Gwen', 'id_review', jsonb_build_object('id', id, 'approve', false, 'code', 'back_missing')) ->> 'reason' from I), 'We have the front of your ID. Send only a photo of the back.');
select test.eq('the page asks only for the back', (select app.account_stay_ops(s, pg_temp.num(id)) ->> 'id_back_only' from I, IT), 'true');
select test.eq('the To do is closed', (select count(*) from app.todo, I where ref = 'id:' || I.id and done_at is null), 0::bigint);
select pg_temp.send(array['ids/back-one-1']);
select test.eq('the front is kept', pg_temp.files(), 'ids/front-one,ids/back-one-1');
select test.eq('and the same To do opens again', (select count(*) from app.todo, I where ref = 'id:' || I.id and done_at is null), 1::bigint);
select pg_temp.act('Gwen', 'id_review', jsonb_build_object('id', id, 'approve', false, 'code', 'blurry')) from I;
select test.ok('not reminded at once', not (app.tick_operations() -> 'mails' @> '[{"mail": "guest_id_refused"}]'));
update app.guest_id set reviewed_at = now() - interval '25 hours' where booking_id = (select id from I);
select test.ok('a day later once, with the same fix', (select exists (select from jsonb_array_elements(app.tick_operations() -> 'mails') e, I where e ->> 'mail' = 'guest_id_refused' and e ->> 'booking_id' = I.id::text and e ->> 'reason' like 'The photo is blurry%')));
select test.ok('and not twice', not (app.tick_operations() -> 'mails' @> '[{"mail": "guest_id_refused"}]'));
select pg_temp.send(array['ids/front-two', 'ids/back-two-2']);
select test.eq('any other reason: both sides are new', pg_temp.files(), 'ids/front-two,ids/back-two-2');
select test.eq('no browser role reads the reasons', has_table_privilege('authenticated', 'app.deposit_word_check', 'select') or has_table_privilege('anon', 'app.watch_open', 'select'), false);
select pg_temp.act('Gwen', 'id_review', jsonb_build_object('id', id, 'approve', false, 'code', 'back_missing')) from I;
select pg_temp.send(array['ids/back-three']);
select test.eq('of two photos sent together the first is the front', pg_temp.files(), 'ids/front-two,ids/back-three');
update app.setting s set value = k.value from keep76 k where k.key = s.key and k.value is distinct from s.value;
