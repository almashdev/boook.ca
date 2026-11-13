select test.suite('capture');
insert into app.area (id, city_id, name) values ('king-west', 'toronto', 'King West');
insert into app.listing (slug, category, title, location_label, city_id, area_id, price_cents, monthly_price_cents, price_unit, property_type, max_guests, bedrooms, amenities)
values ('t-loft-1', 'property', 'Test Loft One', 'King West', 'toronto', 'king-west', 20000, 420000, 'night', 'loft', 4, 2, '{wifi,parking}');
-- estimate maths: per night, per person, per unit
select test.eq('3 nights at 200 for 2 guests', app.estimate_cents(20000, 'night', 3, 2), 60000);
select test.eq('per person is price times guests', app.estimate_cents(5000, 'person', 3, 4), 20000);
select test.eq('per evening is one unit', app.estimate_cents(90000, 'evening', 1, 6), 90000);
-- acceptance 1: one stay request makes one lead, one booking, a to-do, an alert and an activity line
create temp table r as select app.capture(jsonb_build_object('form', 'stay_request', 'name', 'Gina Guest', 'email', 'Gina@Example.test', 'phone', '+15550100',
  'listing', 't-loft-1', 'check_in', current_date + 10, 'check_out', current_date + 13, 'guests', 2, 'consent_marketing', true, 'path', '/book/t-loft-1'), 'visitor-aaaa1111', 'k1') as j;
select test.eq('one lead', (select count(*) from app.lead where source = 'stay_request'), 1::bigint);
select test.eq('one booking', (select count(*) from app.booking), 1::bigint);
select test.eq('booking is requested, group new', (select app.booking_status_group(status) from app.booking), 'new');
select test.eq('estimate stored per night', (select estimate_cents from app.booking), 60000);
select test.eq('email stored lower case', (select email from app.customer), 'gina@example.test');
select test.eq('lead points at the booking', (select booking_id from app.lead), (select id from app.booking));
select test.eq('a to-do for the request', (select count(*) from app.todo where kind = 'stay_request' and done_at is null), 1::bigint);
select test.ok('alert for admin and sales staff', (select count(*) from app.alert where code = 'stay_request_new') >= 2);
select test.ok('activity has no email address', (select bool_and(summary !~ '@') from app.activity));
select test.eq('marketing consent recorded for Boook only', (select count(*) from app.contact_consent where brand_id = 'boook' and status = 'granted'), 2::bigint);
select test.eq('may_market after consent', app.may_market('gina@example.test'), true);
select app.unsubscribe('gina@example.test');
select test.eq('one-click unsubscribe withdraws consent', app.may_market('gina@example.test'), false);
select test.ok('capture returns a token and staff to notify', (select length(j ->> 'token') >= 32 and jsonb_array_length(j -> 'notify') >= 1 from r));
select test.ok('my request by token', (select app.my_request(j ->> 'token') ->> 'number' = j ->> 'number' from r));
select test.ok('my request has no exact address', (select app.my_request(j ->> 'token')::text not like '%exact_address%' from r));
select test.eq('a wrong token finds nothing', app.my_request('nope'), null::jsonb);
-- the same guest again: same customer
select app.capture(jsonb_build_object('form', 'contact', 'name', 'Gina Guest', 'email', 'gina@example.test', 'message', 'A question', 'role', 'guest'), 'visitor-aaaa1111', 'k1');
select test.eq('same email is one customer', (select count(*) from app.customer where email = 'gina@example.test'), 1::bigint);
select test.eq('contact form makes a lead to-do', (select count(*) from app.todo where kind = 'lead' and done_at is null), 1::bigint);
-- refusals in plain words
select test.throws('no name', $$select app.capture('{"form":"contact","email":"a@example.test"}')$$, 'add your name');
select test.throws('bad email', $$select app.capture('{"form":"contact","name":"A","email":"nope"}')$$, 'does not look right');
select test.throws('dates in the past', format($$select app.capture('{"form":"stay_request","name":"A","email":"a@example.test","listing":"t-loft-1","check_in":"%s","check_out":"%s"}')$$, current_date - 2, current_date + 1), 'has passed');
select test.throws('check-out before check-in', format($$select app.capture('{"form":"stay_request","name":"A","email":"a@example.test","listing":"t-loft-1","check_in":"%s","check_out":"%s"}')$$, current_date + 5, current_date + 5), 'after the check-in');
select test.throws('too many guests', format($$select app.capture('{"form":"stay_request","name":"A","email":"a@example.test","listing":"t-loft-1","check_in":"%s","check_out":"%s","guests":9}')$$, current_date + 5, current_date + 6), 'sleeps up to 4');
select test.throws('unknown form', $$select app.capture('{"form":"admin","name":"A","email":"a@example.test"}')$$, 'not known');
-- a request on a sample listing makes a lead and no stay
select app.capture(jsonb_build_object('form', 'stay_request', 'name', 'Sam Sample', 'email', 'sam@example.test', 'listing', (select slug from app.listing where is_sample limit 1), 'check_in', current_date + 3, 'check_out', current_date + 4));
select test.eq('sample request makes no booking', (select count(*) from app.booking), 1::bigint);
select test.ok('sample request is marked on the lead', (select (detail ->> 'sample')::boolean from app.lead where email = 'sam@example.test'));
-- rate limit: 10 an hour per address per form
select app.capture(jsonb_build_object('form', 'contact', 'name', 'R', 'email', 'r' || g || '@example.test'), null, 'flood') from generate_series(1, 10) g;
select test.throws('the eleventh in an hour is refused', $$select app.capture('{"form":"contact","name":"R","email":"r11@example.test"}', null, 'flood')$$, 'lot of messages');
-- prize game: the prize is drawn first, the claim makes a lead with the code
create temp table g as select app.game_draw('visitor-game-0001') as j;
select test.ok('a draw returns a prize', (select j -> 'prize' ->> 'label' like '%off%' from g));
select test.eq('the same visitor keeps the same unclaimed prize', (select app.game_draw('visitor-game-0001') ->> 'play_id'), (select j ->> 'play_id' from g));
create temp table c as select app.capture(jsonb_build_object('form', 'game_claim', 'name', 'Pat', 'email', 'pat@example.test', 'detail', jsonb_build_object('play_id', (select j ->> 'play_id' from g))), 'visitor-game-0001') as j;
select test.ok('the claim returns a code', (select j ->> 'code' like 'BOOOK-%' from c));
select test.throws('a prize is claimed once', format($$select app.capture('{"form":"game_claim","name":"Pat","email":"pat@example.test","detail":{"play_id":"%s"}}', 'visitor-game-0001')$$, (select j ->> 'play_id' from g)), 'already been claimed');
update app.setting set value = 'false' where key = 'game_enabled';
select test.eq('the game can be switched off', app.game_draw('visitor-game-0002'), null::jsonb);
update app.setting set value = 'true' where key = 'game_enabled';
-- missed call: a lead by phone alone
select app.capture('{"form":"missed_call","phone":"+15550123"}');
select test.eq('missed call makes a lead', (select count(*) from app.lead where source = 'missed_call'), 1::bigint);
select test.ok('lookup by phone finds the customer with open items', (select jsonb_array_length(app.api_customer_lookup('{"phone":"+15550123"}') -> 'open_items') = 1));
select test.eq('lookup of an unknown number finds nothing', app.api_customer_lookup('{"phone":"+15559999"}'), null::jsonb);
