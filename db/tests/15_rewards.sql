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
