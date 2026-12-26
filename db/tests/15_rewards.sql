-- BOOOK Rewards: points, tiers, codes, occasions, expiry and who pays for the discount.
set timezone to 'America/Toronto';
select test.suite('rewards');
select test.mk_staff('Rae', 'sales');
select test.mk_staff('Ari', 'admin');
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
create function pg_temp.session(p_customer uuid) returns text language plpgsql as $$
declare v text := md5(random()::text) || md5(random()::text);
begin
  insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash(v), p_customer, now() + interval '1 day');
  return v;
end $$;
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, exact_address, status)
values ('reward-loft', 'property', 'Reward Loft', 'Downtown', 'toronto', 20000, 'night', 'loft', 4, '9 Points Way', 'live');
create function pg_temp.req(p_email text, p_in integer, p_nights integer) returns uuid language sql as $$
  select (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'reward-loft', 'check_in', current_date + p_in, 'check_out', current_date + p_in + p_nights, 'guests', 1, 'name', 'Rhea Rewards', 'email', p_email)) ->> 'booking_id')::uuid $$;
-- an offer accepted, paid and completed
create function pg_temp.complete(v uuid) returns void language plpgsql as $$
begin
  perform pg_temp.door('Rae', 'staff_do', 'offer_send', jsonb_build_object('id', v));
  update app.offer set status = 'accepted', accepted_at = now() where booking_id = v and status = 'sent';
  update app.booking set status = 'completed', signed_at = now(), paid_at = now() where id = v;
end $$;
create temp table g as select pg_temp.req('rhea.rewards@example.test', 40, 3) as one;
create temp table c as select customer_id as id from app.booking where id = (select one from g);
create temp table s as select pg_temp.session((select id from c)) as t;

select pg_temp.complete((select one from g));
select test.eq('a completed stay earns a point per dollar of nights', (select points from app.reward_ledger where source_key = 'stay:' || (select one from g)), 600);
select test.eq('the first stay earns its bonus', (select points from app.reward_ledger where source_key = 'first:' || (select id from c)), 100);
select test.ok('the guest is told (email and Updates)', exists (select from app.notice where customer_id = (select id from c) and code = 'rewards_earned'));
update app.booking set status = 'checked_out' where id = (select one from g);
update app.booking set status = 'completed' where id = (select one from g);
select test.eq('points are given once whatever runs twice', (select count(*) from app.reward_ledger where source_key = 'stay:' || (select one from g)), 1::bigint);
insert into app.review (booking_id, listing_id, customer_id, rating, body, author) values ((select one from g), (select id from app.listing where slug = 'reward-loft'), (select id from c), 2, 'Noisy street at night.', 'Rhea R.');
select test.eq('a review earns points whatever the rating', (select points from app.reward_ledger where source_key = 'review:' || (select one from g)), 100);
select test.eq('the balance', app.rewards_balance((select id from c)), 800);
select test.eq('the tier is Member under 1,000 points', (app.rewards_tier_of((select id from c))).code, 'member');

-- redeem
select test.throws('under the smallest redeem is refused', $$select app.account_rewards_redeem((select t from s), 300)$$, 'at least 500');
select test.throws('more than the balance is refused', $$select app.account_rewards_redeem((select t from s), 900)$$, 'You have 800');
create temp table code as select app.account_rewards_redeem((select t from s), 500) ->> 'code' as v;
select test.eq('500 points make a $5 code', (select value_cents from app.reward_code where code = (select v from code)), 500);
select test.eq('the redeem takes the points', app.rewards_balance((select id from c)), 300);
select test.eq('redeeming never lowers the tier points', app.rewards_points_12m((select id from c)), 800);
select test.ok('the code is emailed with its value', exists (select from app.notice where code = 'rewards_code' and customer_id = (select id from c)));

-- the code on an offer: BOOOK pays for it, the owner's split is counted before it
create temp table g2 as select pg_temp.req('rhea.rewards@example.test', 80, 2) as two;
select test.throws('another guest''s code is refused', format($$select pg_temp.door('Rae', 'staff_do', 'offer_send', %L)$$, jsonb_build_object('id', pg_temp.req('other.guest@example.test', 120, 2), 'code', (select v from code))), 'not this guest');
select pg_temp.door('Rae', 'staff_do', 'offer_send', jsonb_build_object('id', (select two from g2), 'code', (select v from code)));
select test.eq('the code comes off the nights', (select (quote ->> 'nights_cents')::integer from app.offer where booking_id = (select two from g2) and status = 'sent'), 39500);
select test.eq('BOOOK pays for it', (select (quote ->> 'company_funded_cents')::integer from app.offer where booking_id = (select two from g2) and status = 'sent'), 500);
select test.eq('the code is used', (select status from app.reward_code where code = (select v from code)), 'used');
select test.lives('a new offer on the same stay may use it again', format($$select pg_temp.door('Rae', 'staff_do', 'offer_send', %L)$$, jsonb_build_object('id', (select two from g2), 'code', (select v from code))));
select test.throws('a code cannot be cancelled once used', $$select app.account_rewards_cancel((select t from s), (select v from code))$$, 'used, ended');

-- tiers and the occasion discount
insert into app.reward_ledger (customer_id, kind, points, label, staff_id) values ((select id from c), 'adjust', 15000, 'Test points for Platinum', test.id('staff:Ari'));
select test.eq('Platinum at 15,000 points in 12 months', (app.rewards_tier_of((select id from c))).code, 'platinum');
select test.throws('a birthday under 18 is refused', $$select app.account_birthday((select t from s), current_date - 3000)$$, '18 or older');
select app.account_birthday((select t from s), (current_date + 150 - interval '30 years')::date);
select test.throws('a birthday is set once', $$select app.account_birthday((select t from s), '1990-01-01')$$, 'on file');
create temp table g3 as select pg_temp.req('rhea.rewards@example.test', 149, 3) as three;
select test.eq('a stay over the birthday gets the tier''s occasion discount', (app.rewards_occasion((select three from g3)) ->> 'pct')::integer, 10);
select pg_temp.door('Rae', 'staff_do', 'offer_send', jsonb_build_object('id', (select three from g3)));
select test.eq('it comes off the offer by itself', (select (quote ->> 'company_funded_cents')::integer from app.offer where booking_id = (select three from g3) and status = 'sent'), 6000);
select test.ok('a Member gets no occasion discount', app.rewards_occasion(pg_temp.req('new.member@example.test', 149, 3)) is null);

-- staff and Admin
select test.ok('staff see the guest''s rewards on the stay', (app.stay_ops((select three from g3)) -> 'rewards' ->> 'tier') = 'Platinum');
select test.throws('only Admin adjusts points', $$select pg_temp.door('Rae', 'admin_do', 'rewards_adjust', '{"email": "rhea.rewards@example.test", "points": 100, "reason": "Sorry for the noise"}')$$, 'administrators');
select test.throws('an adjustment needs a reason', $$select pg_temp.door('Ari', 'admin_do', 'rewards_adjust', '{"email": "rhea.rewards@example.test", "points": 100}')$$, 'reason');
select pg_temp.door('Ari', 'admin_do', 'rewards_adjust', '{"email": "rhea.rewards@example.test", "points": 100, "reason": "Sorry for the noise on your stay"}');
select test.throws('tiers stay in order', $$select pg_temp.door('Ari', 'admin_do', 'rewards_tier', '{"code": "gold", "name": "Gold", "min_points": 20000, "perks": "x"}')$$, 'more points than the one below');

-- codes that end, expiry and the Black credit
create temp table code2 as select app.account_rewards_redeem((select t from s), 500) ->> 'code' as v;
update app.reward_code set expires_at = now() - interval '1 minute' where code = (select v from code2);
select app.tick_rewards();
select test.eq('an unused code that ended gives the points back', (select status from app.reward_code where code = (select v from code2)), 'ended');
select test.ok('the points are back', exists (select from app.reward_ledger where source_key = 'ended:' || (select v from code2)));
update app.reward_ledger set created_at = now() - interval '11 months 20 days' where customer_id = (select id from c);
select app.tick_rewards();
select test.ok('a reminder goes before the points end', exists (select from app.notice where code = 'rewards_expiring' and customer_id = (select id from c)));
update app.reward_ledger set created_at = now() - interval '13 months' where customer_id = (select id from c);
select app.tick_rewards();
select test.eq('points end 12 months after the last earn or redeem', app.rewards_balance((select id from c)), 0);
insert into app.reward_ledger (customer_id, kind, points, label) values ((select id from c), 'adjust', 60000, 'Test points for Black');
select app.tick_rewards();
select test.eq('Black gets one yearly credit', (select count(*) from app.reward_code where customer_id = (select id from c) and kind = 'credit'), 1::bigint);
select app.tick_rewards();
select test.eq('never two in a year', (select count(*) from app.reward_code where customer_id = (select id from c) and kind = 'credit'), 1::bigint);
update app.setting set value = jsonb_set(value, '{on}', 'false') where key = 'rewards';
select test.throws('a paused programme keeps points but makes no code', $$select app.account_rewards_redeem((select t from s), 500)$$, 'paused');
update app.setting set value = jsonb_set(value, '{on}', 'true') where key = 'rewards';

-- holiday greetings (0207, REQ-132): the code is capped, once a person and never added; the points move no tier and keep nothing alive
create temp table h as select pg_temp.req('holly.guest@example.test', 60, 2) as one, pg_temp.req('holly.guest@example.test', 90, 2) as two, pg_temp.req('noel.guest@example.test', 100, 20) as long;
create temp table hc as select customer_id as id from app.booking where id = (select one from h);
create function pg_temp.offer(v uuid, p jsonb) returns integer language plpgsql as $$
declare r jsonb := pg_temp.door('Rae', 'staff_do', 'offer_send', p || jsonb_build_object('id', v));
begin return (select (quote ->> 'company_funded_cents')::integer from app.offer where id = (r ->> 'offer_id')::uuid); end $$;
select test.ok('a holiday code is made once', app.greeting_code('CANADADAYGIFT99', 'Canada Day greeting', 500, 5000, now() - interval '1 hour', now() + interval '14 days') and not app.greeting_code('CANADADAYGIFT99', 'Again', 2000, 50000, now(), now() + interval '1 day'));
select test.throws('a holiday code is never added to a discount', format($$select pg_temp.offer(%L, '{"code": "CANADADAYGIFT99", "discount": "10"}')$$, (select one from h)), 'never added');
select test.eq('it takes its percent of the nights, and we pay for it', pg_temp.offer((select one from h), '{"code": "canadadaygift99"}'), 2000);
select test.eq('a new offer on the same stay keeps it', pg_temp.offer((select one from h), '{"code": "CANADADAYGIFT99"}'), 2000);
select test.throws('once a person: not on another stay', format($$select pg_temp.offer(%L, '{"code": "CANADADAYGIFT99"}')$$, (select two from h)), 'already used');
update app.offer set status = 'expired' where booking_id = (select one from h) and status = 'sent';
select test.eq('an offer that ended gives the code back', pg_temp.offer((select two from h), '{"code": "CANADADAYGIFT99"}'), 2000);
select test.throws('and then it is held there', format($$select pg_temp.offer(%L, '{"code": "CANADADAYGIFT99"}')$$, (select one from h)), 'already used');
select pg_temp.offer((select two from h), '{}');
select test.eq('an offer replaced without it gives it back', pg_temp.offer((select one from h), '{"code": "CANADADAYGIFT99"}'), 2000);
select pg_temp.door('Rae', 'staff_do', 'booking_status', jsonb_build_object('id', (select one from h), 'status', 'declined'));
select test.eq('a declined request gives it back', pg_temp.offer((select two from h), '{"code": "CANADADAYGIFT99"}'), 2000);
select test.eq('and its old offer can not be signed any more', (select count(*) from app.offer where booking_id = (select one from h) and status = 'sent'), 0::bigint);
update app.offer set status = 'accepted', accepted_at = now() where booking_id = (select two from h) and status = 'sent';
update app.booking set status = 'accepted', signed_at = now() where id = (select two from h);
create temp table h3 as select pg_temp.req('holly.guest@example.test', 110, 2) as id;
select test.throws('a signed stay holds it', format($$select pg_temp.offer(%L, '{"code": "CANADADAYGIFT99"}')$$, (select id from h3)), 'already used');
insert into app.payment (booking_id, kind, method, amount_cents, status, provider) values ((select two from h), 'stay', 'cash', 1000, 'succeeded', 'manual');
update app.booking set status = 'cancelled', cancelled_at = now() where id = (select two from h);
select test.throws('so does a stay cancelled after a payment', format($$select pg_temp.offer(%L, '{"code": "CANADADAYGIFT99"}')$$, (select id from h3)), 'already used');
delete from app.payment where booking_id = (select two from h);
select test.eq('cancelled with nothing paid gives it back', pg_temp.offer((select id from h3), '{"code": "CANADADAYGIFT99"}'), 2000);
-- instant booking: a code in the message goes to staff, any other message gets its offer at once
update app.listing set instant_book = true where slug = 'reward-loft';
create function pg_temp.instant(p_in integer, p_msg text) returns jsonb language sql as $$
  select app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'reward-loft', 'how', 'instant', 'check_in', current_date + p_in, 'check_out', current_date + p_in + 2, 'guests', 1, 'name', 'Ira Instant', 'email', 'ira.instant@example.test', 'message', p_msg)) $$;
create temp table hi as select pg_temp.instant(200, 'My code is canadadaygift99, thank you') as code, pg_temp.instant(210, 'We arrive late') as plain;
select test.ok('an instant booking with a holiday code waits for staff, who see why', (select b.status = 'requested' and b.book_choice_note like '%holiday code%' and hi.code ->> 'offer_token' is null from hi join app.booking b on b.id = (hi.code ->> 'booking_id')::uuid));
select test.ok('without one its offer is there at once', (select plain ->> 'offer_token' from hi) is not null);
update app.listing set instant_book = false where slug = 'reward-loft';
select test.eq('never more than its cap', pg_temp.offer((select long from h), '{"code": "CANADADAYGIFT99"}'), 5000);
select test.throws('never added to a birthday or holiday saving of a tier', format($$select pg_temp.offer(%L, '{"code": "CANADADAYGIFT99"}')$$, (select pg_temp.req('rhea.rewards@example.test', 149, 3))), 'never added');
update app.holiday_code set starts_at = now() - interval '30 days', ends_at = now() - interval '1 day';
select test.throws('a request after its last day gets nothing', format($$select pg_temp.offer(%L, '{"code": "CANADADAYGIFT99"}')$$, pg_temp.req('late.guest@example.test', 130, 2)), 'has ended');

select test.eq('a greeting adds its points once', app.greeting_points('holly.guest@example.test', 1000, 'greeting:test:1', 'Canada Day: a gift') + app.greeting_points('holly.guest@example.test', 1000, 'greeting:test:1', 'Canada Day: a gift'), 1000);
select test.eq('they are there to use', app.rewards_balance((select id from hc)), 1000);
select test.eq('they move no tier', (app.rewards_tier_of((select id from hc))).code, 'member');
insert into app.reward_ledger (customer_id, kind, points, label, created_at) values ((select id from hc), 'earn', 300, 'An old stay', now() - interval '13 months');
select app.tick_rewards(); select app.tick_rewards();
select test.eq('a gift keeps no old points alive, and stays itself', app.rewards_balance((select id from hc)), 1000);
update app.reward_ledger set created_at = now() - interval '12 months 10 days' where customer_id = (select id from hc) and kind = 'gift';
select app.tick_rewards(); select app.tick_rewards();
select test.eq('a gift ends by itself after the same months', app.rewards_balance((select id from hc)), 0);

-- who is greeted, and nothing without our mailing address
insert into app.contact_consent (email, brand_id, channel, status, basis) select e || '@example.test', 'boook', 'email', 'granted', 'express' from unnest(array['holly.guest', 'noel.guest', 'late.guest', 'other.guest']) e;
insert into app.contact_consent (email, brand_id, channel, status, basis) values ('noel.guest@example.test', 'boook', 'email', 'withdrawn', 'express');
insert into app.stay_issue (booking_id, category, body) select id, 'other', 'The heating is off.' from app.booking where customer_id = (select id from app.customer where email = 'late.guest@example.test');
update app.booking set status = 'accepted', signed_at = now(), total_cents = 40000 where customer_id = (select id from app.customer where email = 'other.guest@example.test');
select test.ok('without our mailing address the job gets no go', app.greeting_ready() ->> 'address' is null);
select test.ok('greetings are on (0251)', (select enabled from app.greeting_settings));
-- a text STOP also stops marketing email (0218, REQ-132): until the hub sent the list, no greeting
select test.eq('greetings wait for the STOP list', app.greeting_open('2030-07-01 15:00-04'), 'waiting for the STOP list');
insert into app.customer (kind, name, email, phone) values ('guest', 'Stella Guest', 'stella.guest@example.test', '+14165550151');
insert into app.lead (name, email, phone, source, form) values ('Lee Lead', 'lee.guest@example.test', '+1 416 555 0152 ext 4', 'test', 'contact');
insert into app.contact_consent (email, brand_id, channel, status, basis) select e || '@example.test', 'boook', 'email', 'granted', 'express' from unnest(array['stella.guest', 'lee.guest']) e;
select app.text_stops_set('["+14165550151", "+14165550152"]');
select test.ok('a customer and a lead who texted STOP get no marketing email', not app.email_may_send('Stella.Guest@example.test ', 'marketing') and not app.email_may_send('lee.guest@example.test', 'marketing'));
select test.ok('email about a booking still goes', app.email_may_send('stella.guest@example.test', 'transactional'));
select app.greeting_open('2030-07-01 15:00-04');
select test.eq('greeted: who agreed, and not who left, owes money or has an open problem', (select string_agg(email, ',') from app.greeting_send where email like '%.guest@example.test'), 'holly.guest@example.test');
select test.ok('the greeting carries its code and points', (select r -> 'offer' ->> 'code' = 'CANADADAYGIFT30' and (r ->> 'points')::integer = 100 from jsonb_array_elements(app.greeting_next(200, '2030-07-01 15:01-04')) r where r ->> 'email' = 'holly.guest@example.test'));
insert into app.notification_outbox (to_address, subject, html, body_text, category, template, unsubscribe_url, created_at) select 'late.mail@example.test', x, 'x', 'x', 'marketing', x, 'https://boook.ca/u', now() - interval '1 day' from unnest(array['holiday_greeting', 'finish_request']) x;
insert into app.notification_outbox (to_address, subject, html, body_text, category, template, unsubscribe_url) values ('late.mail@example.test', 'today', 'x', 'x', 'marketing', 'holiday_greeting', 'https://boook.ca/u');
select app.greeting_late();
insert into app.notification_outbox (template, to_address, category, subject, html, body_text) values ('birthday_credit', 'stella.guest@example.test', 'transactional', 'STOP birthday', 'x', 'x');
select test.eq('the birthday credit email is held too', (select status from app.notification_outbox where subject = 'STOP birthday'), 'suppressed');
select app.text_stops_set('[]');
select test.ok('START ends it', app.email_may_send('stella.guest@example.test', 'marketing'));
select test.eq('a greeting never leaves after its day, and no other email is touched', (select string_agg(subject || ' ' || status, ', ' order by subject) from app.notification_outbox where to_address = 'late.mail@example.test'), 'finish_request queued, holiday_greeting suppressed, today queued');
select test.throws('only an Admin changes the greetings', $$select pg_temp.door('Rae', 'admin_do', 'greeting_save', '{"points": 1000}')$$, 'administrators');
select test.throws('a limit is said in plain words', $$select pg_temp.door('Ari', 'admin_do', 'greeting_save', '{"discount_bps": 9000}')$$, 'outside its limits');
-- a deleted account leaves the list of who was greeted (0251)
insert into app.customer (kind, name, email) values ('guest', 'Gone Guest', 'gone.greeted@example.test');
insert into app.customer_session (token_hash, customer_id, expires_at, via) select app.token_hash(repeat('gone-greet-', 4)), id, now() + interval '1 day', 'app' from app.customer where email = 'gone.greeted@example.test';
insert into app.greeting_send (run_id, email, name) select id, 'gone.greeted@example.test', 'Gone' from app.greeting_run limit 1;
select app.account_delete(repeat('gone-greet-', 4));
select test.ok('deleted: gone from the greetings, and only that person', not exists (select 1 from app.greeting_send where email = 'gone.greeted@example.test') and exists (select 1 from app.greeting_send where email = 'holly.guest@example.test'));
