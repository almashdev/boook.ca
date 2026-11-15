-- R3 leftovers: self check-in and check-out, problems, damage claims, maintenance, reviews and chat.
set timezone to 'America/Toronto';
select test.suite('r3 guest ops');
select test.mk_staff('Gwen', 'guest_support');
select test.mk_staff('Otto', 'operations');
select test.mk_staff('Fay', 'finance');
select test.mk_staff('Fred', 'finance');
select test.mk_staff('Al', 'admin');
select test.mk_staff('Cy', 'crew');
select test.mk_staff('Sid', 'sales');
update app.setting set value = 'false' where key = 'guest_id_required';
update app.setting set value = '2400' where key = 'address_reveal_hours';
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
create function pg_temp.session(p_customer uuid) returns text language plpgsql as $$
declare v text := md5(random()::text) || md5(random()::text);
begin
  insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash(v), p_customer, now() + interval '1 day');
  return v;
end $$;
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, exact_address, access_code, deposit_cents, check_in_time, check_out_time, status)
values ('go-flat', 'property', 'Guest Ops Flat', 'Downtown', 'toronto', 15000, 'night', 'condo', 4, '3 Ops Lane', '1111#', 40000, '16:00', '11:00', 'live');
create function pg_temp.stay(p_email text, p_in date, p_out date, p_status text) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'go-flat', 'check_in', current_date + 200 + (random() * 100)::integer, 'check_out', current_date + 400, 'guests', 1, 'name', 'Tess Tester', 'email', p_email)) ->> 'booking_id')::uuid;
  update app.booking set check_in = p_in, check_out = p_out, signed_at = now(), paid_at = now(), total_cents = 50000 where id = v;
  update app.booking set status = p_status where id = v;
  return v;
end $$;
create temp table b as select pg_temp.stay('tess.tester@example.test', current_date, current_date + 2, 'confirmed') as here, pg_temp.stay('fut.ure@example.test', current_date + 30, current_date + 32, 'confirmed') as later;
create temp table s as select pg_temp.session((select customer_id from app.booking where id = (select here from b))) as here, pg_temp.session((select customer_id from app.booking where id = (select later from b))) as later;
create function pg_temp.num(p uuid) returns text language sql as $$ select number from app.booking where id = p $$;

-- ---------------------------------------------------------------- self check-in and check-out
select test.throws('a stranger cannot check in someone else''s stay', $$select app.account_self_check((select later from s), pg_temp.num((select here from b)), 'in')$$, 'not in your account');
select test.throws('a stay that starts later cannot check in yet', $$select app.account_self_check((select later from s), pg_temp.num((select later from b)), 'in')$$, 'Press I have arrived');
select test.throws('leaving before arriving is refused', $$select app.account_self_check((select here from s), pg_temp.num((select here from b)), 'out')$$, 'once you are checked in');
select test.ok('the stay page offers I have arrived', (app.account_stay_more((select here from s), pg_temp.num((select here from b))) ->> 'can_arrive')::boolean);
select app.account_self_check((select here from s), pg_temp.num((select here from b)), 'in');
select test.eq('arrived: the stay is checked in', (select status from app.booking where id = (select here from b)), 'checked_in');
select test.eq('the guest gets a welcome notice', (select count(*) from app.notice where once_key = 'selfin:' || (select here from b)), 1::bigint);
select test.eq('pressing again changes nothing', (app.account_self_check((select here from s), pg_temp.num((select here from b)), 'in') ->> 'already')::boolean, true);
update app.setting set value = 'false' where key = 'self_check_in';
select test.throws('with self check-in off the team checks guests in', $$select app.account_self_check((select here from s), pg_temp.num((select here from b)), 'out')$$, 'Our team checks you');
update app.setting set value = 'true' where key = 'self_check_in';

-- ---------------------------------------------------------------- problems during the stay
select test.throws('a report needs words', $$select app.account_issue_add((select here from s), pg_temp.num((select here from b)), '{"category":"wifi","body":""}')$$, 'what is wrong');
select test.throws('a report needs a kind', $$select app.account_issue_add((select here from s), pg_temp.num((select here from b)), '{"category":"ghosts","body":"Something odd"}')$$, 'Pick what');
create temp table iss as select app.account_issue_add((select here from s), pg_temp.num((select here from b)), '{"category":"access","body":"The door code does not open the lock."}') as j;
select test.eq('cannot get in is urgent by nature', (select (j ->> 'urgent')::boolean from iss), true);
select test.eq('Guest support get a To do', (select priority from app.todo where ref = 'issue:' || (select j ->> 'id' from iss)), 1);
select test.eq('the guest is told we have it', (select count(*) from app.notice where once_key = 'issue:' || (select j ->> 'id' from iss)), 1::bigint);
select test.throws('Sales cannot answer a report', format($$select pg_temp.door('Sid', 'staff_do', 'issue_update', '{"id":"%s","reply":"On our way now.","status":"working"}')$$, (select j ->> 'id' from iss)), 'role does not allow');
select test.throws('an answer needs words', format($$select pg_temp.door('Gwen', 'staff_do', 'issue_update', '{"id":"%s","reply":"","status":"working"}')$$, (select j ->> 'id' from iss)), 'Write the answer');
select pg_temp.door('Gwen', 'staff_do', 'issue_update', jsonb_build_object('id', (select j ->> 'id' from iss), 'reply', 'The code is 2222#. We changed it this morning.', 'status', 'working'));
select test.eq('the first answer to an urgent report is urgent (texted when the guest has a phone)', (select bool_or(urgent) from app.notice where code = 'stay_issue_update' and customer_id = (select customer_id from app.booking where id = (select here from b))), true);
select pg_temp.door('Gwen', 'staff_do', 'issue_update', jsonb_build_object('id', (select j ->> 'id' from iss), 'reply', 'All good now, thanks for telling us.', 'status', 'resolved'));
select test.eq('resolved closes the To do', (select done_at is not null from app.todo where ref = 'issue:' || (select j ->> 'id' from iss)), true);
select test.eq('the guest sees the report and the answer', (app.account_stay_more((select here from s), pg_temp.num((select here from b))) -> 'issues' -> 0 ->> 'status'), 'resolved');

-- ---------------------------------------------------------------- reviews (after check-out)
select test.throws('no review before check-out', $$select app.account_review_submit((select here from s), pg_temp.num((select here from b)), '{"rating":"5"}')$$, 'once you have checked out');
select app.account_self_check((select here from s), pg_temp.num((select here from b)), 'out', 'Keys on the table');
select test.eq('left: the stay is checked out', (select status from app.booking where id = (select here from b)), 'checked_out');
select test.eq('Operations are alerted that the guest left', (select count(*) > 0 from app.alert where code = 'guest_left'), true);
select test.lives('the crew can start the turnover the same day', format($$select pg_temp.door('Cy', 'staff_do', 'turnover_start', '{"id":"%s"}')$$, (select id from app.turnover where booking_id = (select here from b))));
select test.eq('the guest gets the thank-you once', (select count(*) from app.notice where once_key = 'selfout:' || (select here from b)), 1::bigint);
update app.booking set check_in = current_date - 3, check_out = current_date - 1 where id = (select here from b);
select app.tick_guest_ops();
select test.eq('the tick asks for a review the day after check-out', (select count(*) from app.notice where once_key = 'reviewask:' || (select here from b)), 1::bigint);
select app.tick_guest_ops();
select test.eq('and asks only once', (select count(*) from app.notice where code = 'review_request' and customer_id = (select customer_id from app.booking where id = (select here from b))), 1::bigint);
select test.throws('stars from 1 to 5', $$select app.account_review_submit((select here from s), pg_temp.num((select here from b)), '{"rating":"7"}')$$, '1 to 5');
select test.throws('scores from 1 to 5', $$select app.account_review_submit((select here from s), pg_temp.num((select here from b)), '{"rating":"4","cleanliness":"9"}')$$, 'from 1 to 5');
select app.account_review_submit((select here from s), pg_temp.num((select here from b)), '{"rating":"2","cleanliness":"2","body":"The place was not clean on arrival."}');
select test.eq('the review is signed with first name and last initial', (select author from app.review where booking_id = (select here from b)), 'Tess T.');
select test.eq('a low review alerts Guest support', (select count(*) > 0 from app.alert where code = 'review_low'), true);
select test.throws('one review per stay', $$select app.account_review_submit((select here from s), pg_temp.num((select here from b)), '{"rating":"5"}')$$, 'already');
select test.eq('the listing page shows the real average and count', (select (app.listing_reviews('go-flat') ->> 'count')::integer), 1);
select test.ok('the listing page shows no guest contact', app.listing_reviews('go-flat')::text not like '%example.test%');
select pg_temp.door('Gwen', 'staff_do', 'review_reply', jsonb_build_object('id', (select id from app.review where booking_id = (select here from b)), 'reply', 'Sorry about this. We spoke to the crew and checked the place.'));
select test.eq('the guest is told about the reply', (select count(*) from app.notice where code = 'review_replied'), 1::bigint);
select test.throws('Guest support cannot hide a review', format($$select pg_temp.door('Gwen', 'admin_do', 'review_hide', '{"id":"%s","reason":"Not liked"}')$$, (select id from app.review where booking_id = (select here from b))), 'administrators');
select test.throws('hiding needs the rule it breaks', format($$select pg_temp.door('Al', 'admin_do', 'review_hide', '{"id":"%s","reason":""}')$$, (select id from app.review where booking_id = (select here from b))), 'reason');
select pg_temp.door('Al', 'admin_do', 'review_hide', jsonb_build_object('id', (select id from app.review where booking_id = (select here from b)), 'reason', 'It names a neighbour'));
select test.eq('a hidden review leaves the listing page', (select (app.listing_reviews('go-flat') ->> 'count')::integer), 0);
select test.throws('an outside review needs its link', format($$select pg_temp.door('Gwen', 'staff_do', 'review_add', '{"listing_id":"%s","source":"google","rating":"5","author":"Pat Doe","url":"nope"}')$$, (select id from app.listing where slug = 'go-flat')), 'link');
select pg_temp.door('Gwen', 'staff_do', 'review_add', jsonb_build_object('listing_id', (select id from app.listing where slug = 'go-flat'), 'source', 'google', 'rating', '5', 'author', 'Pat Doe', 'url', 'https://example.test/review/1', 'body', 'Spotless and quiet.'));
select test.eq('an outside review shows with its source', (select app.listing_reviews('go-flat') -> 'items' -> 0 ->> 'source'), 'google');

-- ---------------------------------------------------------------- damage claims
create temp table cl as select pg_temp.door('Fay', 'staff_do', 'claim_add', jsonb_build_object('booking_id', (select here from b), 'amount', '650', 'reason', 'A burn on the kitchen counter; the repair quote is attached.')) as j;
select test.eq('a claim starts as a draft the guest does not see', jsonb_array_length(app.account_stay_more((select here from s), pg_temp.num((select here from b))) -> 'claims'), 0);
select test.throws('the person who drafted it does not send it', format($$select pg_temp.door('Fay', 'staff_do', 'claim_send', '{"id":"%s"}')$$, (select j ->> 'id' from cl)), 'Someone else');
select pg_temp.door('Fred', 'staff_do', 'claim_send', jsonb_build_object('id', (select j ->> 'id' from cl)));
select test.eq('sent: the guest gets a notice with the amount', (select data -> 'facts' -> 2 ->> 1 from app.notice where once_key = 'claim:' || (select j ->> 'id' from cl)), '$650.00');
select test.throws('disagreeing needs a reason', format($$select app.account_claim_answer((select here from s), '%s', false, 'no')$$, (select j ->> 'id' from cl)), 'why you disagree');
select test.throws('another guest cannot answer it', format($$select app.account_claim_answer((select later from s), '%s', true, null)$$, (select j ->> 'id' from cl)), 'not in your account');
select app.account_claim_answer((select here from s), (select (j ->> 'id')::uuid from cl), false, 'The burn was there when we arrived, see my photos.');
select test.eq('the guest''s answer marks it disputed', (select status from app.stay_claim where id = (select (j ->> 'id')::uuid from cl)), 'disputed');
select test.throws('only an Admin writes off', format($$select pg_temp.door('Fred', 'staff_do', 'claim_settle', '{"id":"%s","outcome":"written_off"}')$$, (select j ->> 'id' from cl)), 'Only an Admin');
select test.throws('paid needs the reference', format($$select pg_temp.door('Fred', 'staff_do', 'claim_settle', '{"id":"%s","outcome":"paid"}')$$, (select j ->> 'id' from cl)), 'reference');
select test.throws('paid cannot be more than the claim', format($$select pg_temp.door('Fred', 'staff_do', 'claim_settle', '{"id":"%s","outcome":"paid","amount":"700","reference":"ET-1"}')$$, (select j ->> 'id' from cl)), 'between');
select pg_temp.door('Fred', 'staff_do', 'claim_settle', jsonb_build_object('id', (select j ->> 'id' from cl), 'outcome', 'paid', 'amount', '650', 'reference', 'ET-123'));
select test.eq('a paid claim counts as damage paid on the stay', (select sum(amount_cents) from app.stay_charge where booking_id = (select here from b) and kind = 'damage' and status = 'captured'), 65000::bigint);
select test.eq('the guest is told it is settled', (select count(*) from app.notice where once_key = 'claimdone:' || (select j ->> 'id' from cl)), 1::bigint);

-- ---------------------------------------------------------------- maintenance
select test.throws('the crew report repairs from a turnover only', format($$select pg_temp.door('Cy', 'staff_do', 'maint_add', '{"listing_id":"%s","title":"Loose tap"}')$$, (select id from app.listing where slug = 'go-flat')), 'from your turnover');
create temp table mt as select pg_temp.door('Cy', 'staff_do', 'maint_add', jsonb_build_object('turnover_id', (select id from app.turnover where booking_id = (select here from b)), 'title', 'Bathroom tap drips', 'priority', 'urgent')) as j;
select test.eq('an urgent repair gives Operations a To do today', (select due from app.todo where ref = 'maint:' || (select j ->> 'id' from mt)), current_date);
select test.throws('the crew cannot mark it done', format($$select pg_temp.door('Cy', 'staff_do', 'maint_done', '{"id":"%s","note":"Fixed"}')$$, (select j ->> 'id' from mt)), 'role does not allow');
create temp table chk as select pg_temp.door('Otto', 'staff_do', 'maint_add', jsonb_build_object('listing_id', (select id from app.listing where slug = 'go-flat'), 'title', 'Test the smoke alarms', 'kind', 'check', 'every_days', '90', 'due_on', (current_date - 1)::text)) as j;
select app.tick_guest_ops();
select test.eq('an overdue check raises an alert', (select count(*) > 0 from app.alert where code = 'maintenance_due'), true);
create temp table done as select pg_temp.door('Otto', 'staff_do', 'maint_done', jsonb_build_object('id', (select j ->> 'id' from chk), 'note', 'All four alarms tested', 'cost', '40')) as j;
select test.eq('a regular check comes back after its interval', (select due_on from app.maintenance_item where id = (select (j ->> 'next')::uuid from done)), current_date + 90);
select test.eq('its cost becomes an expense (BOOOK''s own place: not charged to an owner)', (select charge_owner from app.owner_expense where id = (select (j ->> 'expense_id')::uuid from done)), false);

-- ---------------------------------------------------------------- chat
select app.account_chat_send((select later from s), pg_temp.num((select later from b)), 'Is there parking for two cars?');
select test.eq('the guest''s message waits for staff', (select status from app.chat_thread where booking_id = (select later from b)), 'waiting');
select test.eq('staff are alerted', (select count(*) > 0 from app.alert where code = 'chat_waiting'), true);
select pg_temp.door('Gwen', 'staff_do', 'chat_reply', jsonb_build_object('id', (select id from app.chat_thread where booking_id = (select later from b)), 'body', 'Yes, two spots behind the building.'));
select pg_temp.door('Gwen', 'staff_do', 'chat_reply', jsonb_build_object('id', (select id from app.chat_thread where booking_id = (select later from b)), 'body', 'Spot numbers are 4 and 5.'));
select test.eq('two quick replies make one email (one notice per gap)', (select count(*) from app.notice where code = 'chat_reply'), 1::bigint);
select test.eq('the guest reads both replies on the stay', jsonb_array_length(app.account_stay_more((select later from s), pg_temp.num((select later from b))) -> 'chat' -> 'messages'), 3);
select test.throws('a visitor needs a device key', $$select app.visitor_chat_send('bad', 'k', '{"body":"hi"}')$$, 'Reload');
create temp table vk as select repeat('ab', 32) as k;
select app.visitor_chat_send((select k from vk), 'rate1', '{"body":"Do you allow dogs?","name":"Pat","email":"pat.visitor@example.test","page":"/book"}');
select test.eq('a visitor''s chat is one thread', (select count(*) from app.chat_thread where visitor_key = (select k from vk)), 1::bigint);
create temp table vr as select pg_temp.door('Sid', 'staff_do', 'chat_reply', jsonb_build_object('id', (select id from app.chat_thread where visitor_key = (select k from vk)), 'body', 'Small dogs are welcome at most places.')) as j;
select test.eq('a visitor still on the page is not emailed the reply', (select j ->> 'email' from vr), null::text);
select test.eq('the visitor reads the reply', jsonb_array_length(app.visitor_chat_read((select k from vk)) -> 'messages'), 2);
update app.chat_thread set last_at = now() - interval '2 days' where visitor_key = (select k from vk);
select test.eq('an idle chat closes and the visitor gets the transcript', jsonb_array_length(app.tick_guest_ops() -> 'transcripts'), 1);
select test.ok('rate limit: 20 visitor messages an hour', (select count(*) from generate_series(1, 25) g where app.rate_check('vchat:rate-flood', 20, '1 hour')) = 20);
