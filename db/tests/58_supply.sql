select test.suite('supply');
select test.mk_staff('Sela', 'sales');
select test.mk_staff('Finn', 'finance');
-- the import
create function pg_temp.biz(p_id text, p_name text, p_kinds text[], p_town text default 'Huntsville', p_listed boolean default true, p_lat numeric default 45.33, p_region text default 'ON') returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'name', p_name, 'kinds', p_kinds, 'style', 'motel', 'listed', p_listed, 'town', p_town, 'region', p_region, 'lat', p_lat, 'lng', -79.22, 'website', 'https://' || p_id || '.example.test/', 'phone', '+15555550101', 'email', null) $$;
select test.eq('new businesses come in', app.supply_import(jsonb_build_object('release', 'r1', 'rows', jsonb_build_array(pg_temp.biz('pine', 'Pine Lake Motel', '{stay}'), pg_temp.biz('oak', 'Oak Inn', '{stay}', p_lat => 45.35), pg_temp.biz('elm', 'Elm Cabins', '{stay}', p_lat => 45.40),
  pg_temp.biz('wave', 'Wave Boats', '{boat}'), pg_temp.biz('doubt', 'Doubt Place', '{stay}', p_listed => false), pg_temp.biz('west', 'West Lodge', '{stay}', 'Tofino', true, 49.1, 'BC')))) ->> 'new', '6');
select test.eq('another company''s cars never come in', app.supply_import(jsonb_build_object('release', 'r1', 'rows', jsonb_build_array(pg_temp.biz('car', 'City Cars', '{car}')))) ->> 'skipped', '1');
select test.eq('the second import changes, never doubles', app.supply_import(jsonb_build_object('release', 'r1', 'rows', jsonb_build_array(pg_temp.biz('pine', 'Pine Lake Motel', '{stay}')))) ->> 'same', '1');
select test.eq('a doubtful place is not public', app.supply_page('doubt-place-huntsville'), null::jsonb);
select test.eq('the list counts the province', (app.supply_list('{"kind":"stay","region":"ON"}') ->> 'total')::integer, 3);
select test.eq('and the town', (app.supply_list('{"kind":"stay","region":"BC","town":"tofino"}') ->> 'total')::integer, 1);
select test.eq('near a point', (app.supply_list('{"kind":"stay","lat":60,"lng":-79.2}') ->> 'total')::integer, 0);
select test.ok('the ones that say the same are nearest first', (select bool_and(d >= prev) from (select d, lag(d, 1, 0) over (order by n) prev from (select n, app.km_between(45.3, -79.2, b.lat::double precision, b.lng::double precision) d
  from jsonb_array_elements(app.supply_list('{"kind":"stay","lat":45.3,"lng":-79.2}') -> 'items') with ordinality x (c, n) join app.supply_business b on b.slug = c ->> 'slug' where b.website is not null and b.offers = '{}') y) z));
-- what its own site says
select app.supply_site_result((select jsonb_agg(jsonb_build_object('id', id, 'state', 'ok', 'email', 'info@' || source_id || '.example.test', 'email_sure', true, 'emailUrl', 'https://' || source_id || '.example.test/contact', 'noSolicit', source_id = 'elm', 'offers', '["wifi","pool","pets"]'::jsonb,
  'price', '{"cents":9900,"unit":"night","url":"https://x.example.test/rates"}'::jsonb)) from app.supply_business where source_id in ('pine', 'oak', 'elm', 'west')));
select app.supply_site_result((select jsonb_agg(jsonb_build_object('id', id, 'state', 'ok', 'email', null, 'emailUrl', null, 'noSolicit', false, 'offers', '["pontoon","jet_ski"]'::jsonb, 'price', null)) from app.supply_business where source_id = 'wave'));
select test.eq('a boat company that rents jet skis is under both', (app.supply_list('{"kind":"jet_ski","region":"ON"}') ->> 'total')::integer, 1);
select test.ok('the page shows price and facts', app.supply_page('pine-lake-motel-huntsville') @> '{"rich":true,"claimed":false,"offers":["wifi","pool","pets"],"items":[{"price_cents":9900,"price_unit":"night"}]}'::jsonb);
select test.eq('with no account and no emails a request does not reach it by itself; its website is the way', app.supply_page('pine-lake-motel-huntsville') ->> 'direct', 'false');
select test.ok('a business with a website never shows its phone; one without shows the public one, until it has an account', (select app.supply_public_phone(b) is null and app.supply_public_phone(jsonb_populate_record(b, '{"website":null}')) = b.contact_phone
  and app.supply_public_phone(jsonb_populate_record(b, jsonb_build_object('website', null, 'customer_id', gen_random_uuid()))) is null and app.supply_direct(jsonb_populate_record(b, jsonb_build_object('customer_id', gen_random_uuid()))) from app.supply_business b where b.slug = 'pine-lake-motel-huntsville'));
select test.ok('no address, phone or email in any public read', (app.supply_page('pine-lake-motel-huntsville')::text || app.supply_list('{"kind":"stay"}')::text || app.supply_feed()::text) !~ '5550101|info@|contact_');
select test.ok('a business page and its town are in the sitemap, one business is enough', app.supply_sitemap()::text like '%/find/b/pine-lake-motel-huntsville%' and app.supply_sitemap()::text like '%"/find/stays/on/huntsville"%');
select test.ok('the page of a kind is in the sitemap from its first business', app.supply_sitemap()::text like '%"/find/stays"%');
-- the feed
select test.ok('the feed sends only our own, never a car', (select bool_and(x ->> 'home' = 'boook' and x ->> 'kind' <> 'car') from jsonb_array_elements(app.supply_feed() -> 'items') x) and jsonb_array_length(app.supply_feed() -> 'items') >= 6);
select test.eq('the last page says so', app.supply_feed() -> 'next', 'null'::jsonb);
select test.eq('an item from Ajar is shown', app.supply_ajar_sync('[{"id":"a9","home":"ajar","url":"https://ajar.rent/i/9","kind":"boat","title":"Ski boat","business":"Kim","region":"ON","town":"Huntsville","lat":45.3,"lng":-79.2,"price_cents":30000,"price_unit":"day","photos":[]},{"id":"bad","home":"ajar","url":"https://evil.example.test/","kind":"boat","title":"x","business":"x","region":"ON"},{"id":"odd","home":"ajar","url":"https://ajar.rent/i/10","kind":"boat","title":"Yacht","business":"Kim","region":"ON","price_cents":90000000,"price_unit":"day","photos":[]}]') - 'hidden', '{"shown": 1, "odd": 1}'::jsonb);
select test.ok('and never sent back', app.supply_feed()::text not like '%Ski boat%');
select test.throws('a request for it is made on Ajar, not here', $$select app.supply_request_new(jsonb_build_object('item_id', (select id from app.supply_item where source_id = 'a9'), 'from', current_date + 3, 'name', 'Vera', 'email', 'vera@example.test'), 'k')$$, 'not available');
update app.supply_business set status = 'blocked' where source_id = 'a9';
select app.supply_ajar_sync('[{"id":"a9","home":"ajar","url":"https://ajar.rent/i/9","kind":"boat","title":"Ski boat","business":"Kim","region":"ON","photos":[]}]');
select test.eq('what staff hid stays hidden', (select status from app.supply_business where source_id = 'a9'), 'blocked');
update app.supply_business set status = 'listed' where source_id = 'a9';
select test.eq('gone from the feed: hidden', app.supply_ajar_sync('[]') ->> 'hidden', '1');
-- invitations
select test.ok('on, from their own address, at most 200 a day, with room for other email', app.setting_bool('supply_invites_on') and app.setting_text('supply_mail_from') like '%@listings.boook.ca>' and app.setting_int('supply_invite_daily') = 200 and app.setting_int('ses_daily_cap') >= 500);
select test.eq('they leave between 9 and 5', app.supply_invite_hours(), extract(hour from now() at time zone 'America/Toronto') between 9 and 16);
create or replace function app.supply_invite_hours() returns boolean language sql stable as $$ select false $$;
select test.eq('none without our mailing address', jsonb_array_length(app.supply_invites_take(10)), 0);
update app.setting set value = '"100 Example Street, Toronto ON"' where key = 'supply_mail_address'; update app.setting set value = '1' where key = 'supply_invite_daily';
select test.eq('none before Amazon''s reports reach us', jsonb_array_length(app.supply_invites_take(10)), 0);
select app.mail_events_seen();
select test.eq('none at night', jsonb_array_length(app.supply_invites_take(10)), 0);
create or replace function app.supply_invite_hours() returns boolean language sql stable as $$ select true $$;
-- every day of 120 for each brand: 30 days each, never closer than 30 days to the other's
create temp table turn as select e, d, app.invite_turn(e, false, date '2026-12-26' + d) as ajar, app.invite_turn(e, true, date '2026-12-26' + d) as boook from unnest(array['info@pine.example.test', 'stay@oak.example.test', 'hello@lake.example.test']) e, generate_series(0, 359) d;
select test.eq('each brand has 90 days of 360 for an address', (select array_agg(distinct array[a, b]) from (select count(*) filter (where ajar) a, count(*) filter (where boook) b from turn group by e) x), array[array[90, 90]]::bigint[]);
select test.ok('and the two never write within 30 days', not exists (select 1 from turn x join turn y on y.e = x.e and x.ajar and y.boook and abs(x.d - y.d) <= 30));
select test.eq('two addresses of one business have the same turn, no address has none', array[app.invite_turn('Info@pine.example.test', true, date '2026-12-26') = app.invite_turn('stay@pine.example.test', true, date '2026-12-26'), app.invite_turn(null, true, date '2026-12-26')], array[true, false]);
-- from here every address has its turn, so the tests below do not depend on today's date
create or replace function app.invite_turn(p_email text, p_second boolean, p_day date) returns boolean language sql immutable as $$ select false $$;
select test.eq('not their turn: none', jsonb_array_length(app.supply_invites_take(10)), 0);
create or replace function app.invite_turn(p_email text, p_second boolean, p_day date) returns boolean language sql immutable as $$ select true $$;
-- a business that texted STOP on the shared line is not invited (0218, REQ-132); START ends it
create temp table stopped as select id, contact_email, contact_phone from app.supply_business b where app.supply_mailable(b);
update app.supply_business b set contact_phone = '+1 416 555 0153' from stopped s where b.id = s.id;
select app.text_stops_set('["+14165550153"]');
select test.ok('the number of an invited business counts for its address', (select bool_and(not app.email_may_send(contact_email, 'marketing')) and count(*) > 0 from stopped));
select test.eq('a business on STOP is not invited', jsonb_array_length(app.supply_invites_take(10)), 0);
select app.text_stops_set('[]');
update app.supply_business b set contact_phone = s.contact_phone from stopped s where b.id = s.id;
-- the comparison with Ajar's list: a business only we list needs no turn, one that Ajar wrote to waits
select test.ok('the list for the comparison holds hashes only', (select bool_and(k ~ '^[0-9a-f]{64}$') and count(*) > 2 from jsonb_object_keys(app.invite_domains()) k) and app.invite_domains() ? app.invite_domain_key('info@pine.example.test'));
create or replace function app.invite_turn(p_email text, p_second boolean, p_day date) returns boolean language sql immutable as $$ select false $$;
select app.invite_compare('replace', app.invite_domains(), jsonb_build_object(app.invite_domain_key('pine.example.test'), current_date));
select test.eq('Ajar wrote to it today: it waits, the others need no turn', array[app.invite_may_write('info@pine.example.test', true, current_date), (app.supply_invite_counts() ->> 'turn_today')::integer > 0], array[false, true]);
delete from app.invite_compared where true;
create or replace function app.invite_turn(p_email text, p_second boolean, p_day date) returns boolean language sql immutable as $$ select true $$;
create temp table inv as select x from jsonb_array_elements(app.supply_invites_take(10)) x;
select test.eq('the first day is 1 when the setting says 1', app.supply_invite_cap(), 1);
select test.eq('the daily cap holds', (select count(*) from inv), 1::bigint);
select test.eq('no more today', jsonb_array_length(app.supply_invites_take(10)), 0);
select test.ok('the comparison learns that we wrote today', exists (select 1 from jsonb_each_text(app.invite_domains()) where value = (now() at time zone 'America/Toronto')::date::text));
update app.setting set value = '200' where key = 'supply_invite_daily';
select test.eq('it starts at 25 a day', app.supply_invite_cap(), 25);
create function pg_temp.cap_after(p integer) returns integer language plpgsql as $$ declare v integer; begin update app.supply_business set invited_at = invited_at - make_interval(days => p) where invited_at is not null; v := app.supply_invite_cap(); update app.supply_business set invited_at = invited_at + make_interval(days => p) where invited_at is not null; return v; end $$;
select test.eq('a day off does not count: only days on which they went out', array[pg_temp.cap_after(1), pg_temp.cap_after(30)], array[50, 50]);
create temp table was as select id, invited_at from app.supply_business;
create function pg_temp.cap_days(p integer) returns integer language plpgsql as $$ declare v integer; begin update app.supply_business b set invited_at = now() - make_interval(days => x.n::integer) from (select id, row_number() over (order by id) n from app.supply_business) x where x.id = b.id and x.n <= p; v := app.supply_invite_cap(); update app.supply_business b set invited_at = w.invited_at from was w where w.id = b.id; return v; end $$;
select test.eq('then 100 and 200, and never above the setting', array[pg_temp.cap_days(2), pg_temp.cap_days(3), pg_temp.cap_days(4)], array[100, 200, 200]);
create temp table ic as select app.supply_invite_counts() x;
insert into inv select x from jsonb_array_elements(app.supply_invites_take(10)) x;
select test.ok('the counts say how many are ready, and why each other one is held', (select (x ->> 'ready')::integer = 1 and (x ->> 'allowed')::integer + (select sum(v::integer) from jsonb_each_text(x -> 'held') h(k, v)) = (x ->> 'listed')::integer and (x ->> 'address_set')::boolean and (x ->> 'reports_connected')::boolean and (x ->> 'turn_today')::integer = 1 from ic));
select test.eq('only published addresses in the chosen provinces, never one that said no', (select string_agg(x ->> 'name', ',' order by x ->> 'name') from inv), 'Oak Inn,Pine Lake Motel');
-- claim
create function pg_temp.tok(p text) returns text language sql as $$ select x ->> 'token' from inv where x ->> 'name' = p $$;
select test.eq('the link opens its page', app.supply_claim_view(pg_temp.tok('Pine Lake Motel')) ->> 'name', 'Pine Lake Motel');
create temp table s as select app.supply_claim_use(pg_temp.tok('Pine Lake Motel')) ->> 'session' as pine;
select test.throws('the link works once', format($$select app.supply_claim_use(%L)$$, pg_temp.tok('Pine Lake Motel')), 'has ended');
select test.eq('it is theirs', app.supply_mine((select pine from s)) #>> '{businesses,0,name}', 'Pine Lake Motel');
select app.supply_import(jsonb_build_object('release', 'r2', 'rows', jsonb_build_array(pg_temp.biz('pine', 'Renamed By Map', '{stay}'))));
select test.eq('an import never changes a claimed page', (select name from app.supply_business where source_id = 'pine'), 'Pine Lake Motel');
select test.eq('a stranger''s claim goes to staff', app.supply_claim_ask('elm-cabins-huntsville', 'someone@other.example.test', 'claim', 'k1'), null::jsonb);
select test.eq('with a To do', (select count(*) from app.todo where ref like 'supply-claim:%'), 1::bigint);
select test.eq('an address on its own domain gets the link', app.supply_claim_ask('elm-cabins-huntsville', 'boss@elm.example.test', 'claim', 'k1') ->> 'email', 'boss@elm.example.test');
select test.eq('a claim request never changes the address we may write to', (select contact_email from app.supply_business where source_id = 'elm'), 'info@elm.example.test');
create temp table links as select app.supply_claim_ask('oak-inn-huntsville', 'boss@oak.example.test', 'claim', 'k2') ->> 'token' as boss;
select test.eq('a new link does not end the one before it', app.supply_claim_view(pg_temp.tok('Oak Inn')) ->> 'name', 'Oak Inn');
select test.throws('Sales hides a page and its link waits too', format($$select app.door(%L, 'aal2', 'staff_do', 'supply_business', jsonb_build_object('id', (select id from app.supply_business where source_id = 'oak'), 'do', 'hide')), app.supply_claim_use(%L)$$, test.id('staff:Sela'), (select boss from links)), 'is checking');
select app.door(test.id('staff:Sela'), 'aal2', 'staff_do', 'supply_business', jsonb_build_object('id', (select id from app.supply_business where source_id = 'oak'), 'do', 'hide'));
select app.supply_import(jsonb_build_object('release', 'r2', 'rows', jsonb_build_array(pg_temp.biz('oak', 'Oak Inn', '{stay}'))));
select test.eq('an import does not bring it back', app.supply_page('oak-inn-huntsville'), null::jsonb);
select app.door(test.id('staff:Sela'), 'aal2', 'staff_do', 'supply_business', jsonb_build_object('id', (select id from app.supply_business where source_id = 'oak'), 'do', 'show'));
select test.eq('remove takes it off at once', app.supply_remove_use(pg_temp.tok('Oak Inn')) ->> 'name', 'Oak Inn');
select test.eq('and it stays off', (app.supply_import(jsonb_build_object('release', 'r3', 'rows', jsonb_build_array(pg_temp.biz('oak', 'Oak Inn', '{stay}')))) ->> 'skipped') || coalesce(app.supply_page('oak-inn-huntsville')::text, ''), '1');
select test.throws('nor can staff bring back what its business took off', format($$select app.door(%L, 'aal2', 'staff_do', 'supply_business', jsonb_build_object('id', (select id from app.supply_business where source_id = 'oak'), 'do', 'show'))$$, test.id('staff:Sela')), 'stays off');
-- the account is for the address the link went to; one no is the whole business's no
select app.supply_import(jsonb_build_object('release', 'r1', 'rows', jsonb_build_array(pg_temp.biz('ash', 'Ash Lodge', '{stay}', 'Barrie'), pg_temp.biz('fir', 'Fir Lodge', '{stay}', 'Barrie'))));
select app.supply_site_result((select jsonb_agg(jsonb_build_object('id', id, 'state', 'ok', 'email', 'info@' || source_id || '.example.test', 'email_sure', true, 'emailUrl', 'https://' || source_id || '.example.test/', 'noSolicit', false, 'offers', '[]'::jsonb, 'price', null)) from app.supply_business where source_id in ('ash', 'fir')));
update app.supply_business set lat = 60 where source_id in ('ash', 'fir');   -- far from the businesses of the requests below
create temp table ash as select app.supply_claim_ask('ash-lodge-barrie', 'boss@ash.example.test', 'claim', 'k3') ->> 'token' t;
update app.supply_business set contact_email = 'desk@elsewhere.example.test' where source_id = 'ash';
select app.supply_claim_use((select t from ash));
select test.eq('the account is for the address the link went to', (select c.email from app.supply_business b join app.customer c on c.id = b.customer_id where b.source_id = 'ash'), 'boss@ash.example.test');
select test.ok('it may be written to', (select app.supply_mailable(b) from app.supply_business b where source_id = 'fir'));
-- who may be written to (0202)
create function pg_temp.block(p jsonb) returns text language sql as $$ select app.supply_mail_block(jsonb_populate_record(b, p)) from app.supply_business b where b.source_id = 'fir' $$;
select test.eq('an address a visitor may have written is held', pg_temp.block('{"email_sure":null}'), 'the page may show the address of somebody else');
select test.eq('an address somewhere else is held', pg_temp.block('{"contact_email":"info@other.example.test","email_sure":"info@other.example.test"}'), 'not an address at its own website');
select test.eq('so is one at a mail provider', pg_temp.block('{"contact_email":"info@gmail.com","email_sure":"info@gmail.com","website":"https://fir.gmail.com/"}'), 'not an address at its own website');
select test.eq('an address that may be one person''s is held', pg_temp.block('{"contact_email":"jane.doe@fir.example.test","email_sure":"jane.doe@fir.example.test"}'), 'the address may be one person''s');
select test.eq('a page read long ago proves nothing', pg_temp.block(jsonb_build_object('email_seen_at', now() - interval '61 days')), 'read more than 60 days ago');
select test.eq('Quebec waits for an email in French', pg_temp.block('{"region":"QC"}'), 'Quebec: the emails are not in French yet');
select test.eq('a note against commercial email holds it', pg_temp.block('{"no_solicit":true}'), 'it asks for no commercial email');
select test.eq('no page with the address, no email', pg_temp.block('{"email_url":null}'), 'its website shows no address');
select test.eq('mailboxes of a business and of a person', (select string_agg(app.is_shared_mailbox(x)::text, ',' order by o) from unnest(array['info@example.test', 'stay.north@example.test', 'pinelake@pinelake.example.test', 'infosam@example.test', 'sam@example.test', null]) with ordinality u(x, o)), 'true,true,true,false,false,false');
select test.eq('each invitation keeps its proof, also after the claim: the address, the page and the day', (select string_agg(p.address || ' ' || p.page || ' ' || (p.read_at <= p.written_at), ', ' order by p.address) from app.supply_mail_proof p), 'info@oak.example.test https://oak.example.test/contact true, info@pine.example.test https://pine.example.test/contact true');
select app.supply_claim_ask('fir-lodge-barrie', 'boss@fir.example.test', 'claim', 'k4'); select app.unsubscribe('boss@fir.example.test');
select test.ok('until any of its people says no', (select not app.supply_mailable(b) from app.supply_business b where source_id = 'fir'));
update app.supply_business set website = 'https://fir.example.test/two' where source_id = 'elm';
select test.eq('a web address that two businesses share proves nothing', app.supply_claim_ask('fir-lodge-barrie', 'other@fir.example.test', 'claim', 'k4'), null::jsonb);
-- posting
select test.throws('no account, no listing', $$select app.supply_item_save('nope', '{"title":"My boat","kind":"boat"}')$$, 'Sign in');
select test.throws('a car needs the owner''s yes to share', format($$select app.supply_item_save(%L, '{"title":"2020 Sample Sedan","kind":"car","business":"Pat","town":"Huntsville","region":"ON"}')$$, (select pine from s)), 'CarmaCars');
create temp table it as select (app.supply_item_save((select pine from s), '{"title":"Lake pontoon","kind":"boat","business":"Pine Boats","town":"Huntsville","region":"ON","price_cents":25000,"price_unit":"hour","single":true,"capacity":8}') ->> 'id')::uuid id;
select test.eq('a new listing waits for staff', (select status from app.supply_item where id = (select id from it)), 'review');
select test.throws('its owner cannot publish it', format($$select app.supply_item_state(%L, %L, 'show')$$, (select pine from s), (select id from it)), 'still checking');
select test.throws('Finance cannot either', format($$select app.door(%L, 'aal2', 'staff_do', 'supply_item', jsonb_build_object('id', %L, 'do', 'publish'))$$, test.id('staff:Finn'), (select id from it)));
select app.door(test.id('staff:Sela'), 'aal2', 'staff_do', 'supply_item', jsonb_build_object('id', (select id from it), 'do', 'decline', 'note', 'Add the length.'));
select test.throws('its owner cannot publish what staff sent back', format($$select app.supply_item_state(%L, %L, 'show')$$, (select pine from s), (select id from it)), 'Make the change');
select app.supply_item_save((select pine from s), jsonb_build_object('id', (select id from it), 'title', 'Lake pontoon, 22 feet', 'price_cents', 25000, 'price_unit', 'hour', 'single', true, 'capacity', 8));
select test.ok('the change comes back to staff', (select status = 'review' from app.supply_item where id = (select id from it)) and exists (select 1 from app.todo where ref = 'supply-item:' || (select id from it) and done_at is null));
select test.eq('Sales publishes it', app.door(test.id('staff:Sela'), 'aal2', 'staff_do', 'supply_item', jsonb_build_object('id', (select id from it), 'do', 'publish')) ->> 'published', 'true');
select app.supply_item_save((select pine from s), '{"title":"2020 Sample Sedan","kind":"car","business":"Pat","town":"Huntsville","region":"ON","share_ok":true}');
select test.ok('a posted car is on no public page, even published', (select app.door(test.id('staff:Sela'), 'aal2', 'staff_do', 'supply_item', jsonb_build_object('id', id, 'do', 'publish')) is not null from app.supply_item where kind = 'car')
  and app.supply_page('pat-huntsville') -> 'items' = '[]'::jsonb and app.supply_feed()::text not like '%Sample Sedan%' and app.supply_sitemap()::text not like '%/pat-%');
-- a posted car goes to the partner once, and its owner reads how far it is
select test.eq('a car Sales sent by hand is not sent again', app.supply_cars_due(), '[]'::jsonb);
create temp table car as select (app.supply_item_save((select pine from s), '{"title":"2021 Sample Wagon","kind":"car","business":"Pat Two","town":"Huntsville","region":"ON","share_ok":true}') ->> 'id')::uuid id;
select test.ok('it goes with its owner''s details and the time of the yes', (select jsonb_array_length(d) = 1 and d #>> '{0,id}' = (select id::text from car) and d #>> '{0,email}' = 'info@pine.example.test' and d #>> '{0,agreed_at}' is not null and d #>> '{0,state}' is null from app.supply_cars_due() d));
select app.supply_car_answer((select id from car), null, 'title is needed');
select test.ok('a refusal waits and stays with Sales', app.supply_cars_due() = '[]'::jsonb and exists (select 1 from app.todo where ref = 'supply-item:' || (select id from car) and done_at is null and detail like '%title is needed%'));
select app.supply_item_save((select pine from s), jsonb_build_object('id', (select id from car), 'title', '2021 Sample Wagon, blue'));
select test.eq('a change goes out at once', app.supply_cars_due() #>> '{0,title}', '2021 Sample Wagon, blue');
select test.eq('taken: its owner is told once', app.supply_car_answer((select id from car), 'received') ->> 'published', 'true');
select test.ok('and not sent twice, its To do is done', app.supply_cars_due() = '[]'::jsonb and app.supply_car_answer((select id from car), 'in_review') is null and not exists (select 1 from app.todo where ref = 'supply-item:' || (select id from car) and done_at is null));
select test.ok('the owner reads the partner''s state', app.supply_mine((select pine from s))::text like '%"partner": "in_review"%');
update app.supply_item set partner_next = now() where id = (select id from car);
select test.eq('it is asked about later', app.supply_cars_due() #>> '{0,state}', 'in_review');
-- requests: one calendar, no double booking
create function pg_temp.ask(p_item uuid, p_from integer, p_to integer, p_mail text) returns uuid language sql as $$ select (app.supply_request_new(jsonb_build_object('item_id', p_item, 'from', current_date + p_from, 'to', current_date + p_to, 'name', 'Vera Visitor', 'email', p_mail, 'phone', '+15555550177', 'guests', 4, 'details', jsonb_build_object('start_time', '3 pm', 'driver_age', '30', 'pickup_time', '3 pm', 'pickup_area', 'Downtown')), p_mail) ->> 'ask_id')::uuid $$;
create temp table q as select pg_temp.ask((select id from it), 10, 11, 'vera@example.test') a, pg_temp.ask((select id from it), 11, 12, 'walt@example.test') b;
select test.ok('the owner sees the dates, not who asks', app.supply_mine((select pine from s))::text !~ 'vera@|5550177' and jsonb_array_length(app.supply_mine((select pine from s)) -> 'requests') = 2);
select test.eq('yes books it', app.supply_answer((select pine from s), (select a from q), true, 'See you there') ->> 'to', 'vera@example.test');
select test.throws('the same day cannot be booked twice', format($$select app.supply_answer(%L, %L, true, null)$$, (select pine from s), (select b from q)), 'taken');
select test.throws('nor asked for', format($$select pg_temp.ask(%L, 10, 10, 'zed@example.test')$$, (select id from it)), 'taken');
select test.throws('nor blocked again', format($$select app.supply_hold_add(%L, %L, current_date + 11, current_date + 11)$$, (select pine from s), (select id from it)), 'already taken');
select test.ok('after yes the owner still never sees who asked', app.supply_mine((select pine from s))::text !~ 'vera@|5550177|Vera Visitor');
select test.throws('someone else cannot answer', format($$select app.supply_answer('nope', %L, true, null)$$, (select b from q)), 'Sign in');
-- the chase: Pine is silent, Elm (asked not to be written to) is passed over, the next one that may be asked is Birch
select app.supply_import(jsonb_build_object('release', 'r2', 'rows', jsonb_build_array(pg_temp.biz('birch', 'Birch Lodge', '{stay}', p_lat => 45.6))));
select app.supply_site_result((select jsonb_agg(jsonb_build_object('id', id, 'state', 'ok', 'email', 'info@birch.example.test', 'email_sure', true, 'emailUrl', 'https://birch.example.test/', 'noSolicit', false, 'offers', '[]'::jsonb, 'price', null)) from app.supply_business where source_id = 'birch'));
create temp table c as select pg_temp.ask((select i.id from app.supply_item i join app.supply_business b on b.id = i.business_id where b.source_id = 'pine'), 20, 22, 'cleo@example.test') a;
select test.eq('nobody else is asked at once', jsonb_array_length(app.supply_chase() -> 'asks'), 0);
update app.supply_ask set asked_at = now() - interval '5 minutes' where id = (select a from c);
select test.ok('an email that could not be queued is given again', app.supply_chase() -> 'asks' ? (select a::text from c));
select app.supply_mailed((select a from c));
select test.ok('until it is', not app.supply_chase() -> 'asks' ? (select a::text from c));
update app.supply_ask set asked_at = now() - interval '25 hours' where id = (select a from c);
create temp table c2 as select (app.supply_chase() -> 'asks' ->> 0)::uuid a;
select test.eq('after a day the next nearest is asked', (select b.name from app.supply_ask a join app.supply_item i on i.id = a.item_id join app.supply_business b on b.id = i.business_id where a.id = (select a from c2)), 'Birch Lodge');
select test.eq('without our sending address staff call instead', app.supply_ask_mail((select a from c2), false), null::jsonb);
select test.ok('its email carries a claim link and not the visitor', (app.supply_ask_mail((select a from c2)) ->> 'token') is not null and app.supply_ask_mail((select a from c2))::text !~ 'cleo@|Cleo');
-- request emails have their own switch and their own limit for the whole site (0273)
create temp table keep273 as select key, value from app.setting where key in ('supply_invites_on', 'supply_request_mail_on', 'supply_request_mail_daily');
update app.setting set value = 'false' where key = 'supply_invites_on';
select test.ok('with the invitations off a real request still reaches the business', (app.supply_ask_mail((select a from c2)) ->> 'token') is not null);
update app.setting set value = '1' where key = 'supply_request_mail_daily';
select test.eq('over the day''s limit for the whole site, staff call instead', app.supply_ask_mail((select a from c2)), null::jsonb);
update app.setting set value = '50' where key = 'supply_request_mail_daily'; update app.setting set value = 'false' where key = 'supply_request_mail_on';
select test.eq('and its own switch stops it', app.supply_ask_mail((select a from c2)), null::jsonb);
update app.setting s set value = k.value from keep273 k where k.key = s.key;
select test.eq('a late yes still wins', app.supply_answer((select pine from s), (select a from c), true, null) ->> 'yes', 'true');
select test.eq('and the other one is told it is taken', (select answer from app.supply_ask where id = (select a from c2)), 'taken');
update app.supply_ask set answer = 'no' where id = (select b from q);
create temp table n1 as select app.supply_chase() -> 'none' x;
select test.eq('nobody left: the visitor is told', jsonb_array_length((select x from n1)), 1);
select app.supply_mailed(((select x from n1) #>> '{0,id}')::uuid);
select test.eq('once', jsonb_array_length(app.supply_chase() -> 'none'), 0);
-- one that did not leave on its day is taken back
create temp table late as select id, 'late@oak.example.test' as mail from app.supply_business where source_id = 'oak';
update app.supply_business set invited_at = now() - interval '2 days', customer_id = null where id = (select id from late);
insert into app.notification_outbox (to_address, subject, html, body_text, category, unsubscribe_url, template, dedupe_key, created_at) select mail, 'Late', 'x', 'x', 'marketing', 'https://boook.example.test/u', 'supply_invite', 'supply_invite:' || id || ':' || mail, now() - interval '2 days' from late;
select test.ok('the sender passes it over', not exists (select 1 from jsonb_array_elements(app.outbox_due() -> 'rows') r where r ->> 'subject' = 'Late'));
select test.eq('and it is taken back', app.supply_invites_back(), 1);
select test.ok('its business may be invited again', (select invited_at is null from app.supply_business where id = (select id from late)) and (select status = 'suppressed' and dedupe_key is null from app.notification_outbox where subject = 'Late'));
insert into app.notification_outbox (to_address, subject, html, body_text, category, unsubscribe_url, template) values ('now@oak.example.test', 'Now', 'x', 'x', 'marketing', 'https://boook.example.test/u', 'supply_invite');
update app.notification_outbox set claimed_until = null where claimed_until is not null;
create temp table due_on as select jsonb_array_length(app.outbox_due(500) -> 'rows') n;
update app.notification_outbox set claimed_until = null where claimed_until is not null;
update app.setting set value = 'false' where key = 'supply_invites_on';
select test.eq('after a stop the ones still waiting do not leave', jsonb_array_length(app.outbox_due(500) -> 'rows'), (select n - 1 from due_on));
update app.setting set value = 'true' where key = 'supply_invites_on'; delete from app.notification_outbox where subject in ('Now', 'Late');
-- invitations stop themselves
insert into app.email_suppression (address, reason) values ('info@pine.example.test', 'complaint') on conflict (address) do update set reason = 'complaint';
select app.supply_invites_take(1);
select test.eq('one spam complaint stops the invitations while fewer than 1,000 went out', app.setting_bool('supply_invites_on'), false);
update app.setting set value = 'true' where key = 'supply_invites_on';
update app.email_suppression set created_at = now() - interval '1 minute' where address = 'info@pine.example.test'; update app.setting set value = to_jsonb(now()) where key = 'supply_invites_stopped_at';
select app.supply_invites_take(1);
select test.eq('switched on again: the old complaint does not stop them twice', app.setting_bool('supply_invites_on'), true);
update app.setting set value = to_jsonb(now() - interval '1 hour') where key = 'supply_invites_stopped_at';
insert into app.supply_mail_proof (business_id, address, page, read_at) select gen_random_uuid(), 'w' || n || '@many.example.test', 'https://many.example.test', now() from generate_series(1, 1000) n;
select app.supply_invites_take(1);
select test.eq('1 complaint of more than 1,000 is under the line', app.setting_bool('supply_invites_on'), true);
insert into app.email_suppression (address, reason) values ('w1@many.example.test', 'unsubscribe'); update app.email_suppression set created_at = now() - interval '2 hours' where address = 'w1@many.example.test';
select app.email_suppress('w1@many.example.test', 'complaint');
select app.supply_invites_take(1);
select test.eq('2 are over it, also from one who unsubscribed first', app.setting_bool('supply_invites_on'), false);
select test.ok('the site keeps when it stopped', app.setting_text('supply_invites_stopped_at')::timestamptz > now() - interval '1 minute');
select test.eq('the desk opens for Sales', (app.door(test.id('staff:Sela'), 'aal2', 'staff_read', 'supply') #>> '{counts,claimed}')::integer >= 1, true);
select test.throws('not for Finance', format($$select app.door(%L, 'aal2', 'staff_read', 'supply')$$, test.id('staff:Finn')));
select test.eq('not in the newest map: hidden', app.supply_import_done('r2', array['BC']) ->> 'hidden_now', '1');
-- a deleted account
create temp table ph as select app.supply_photo_add((select pine from s), jsonb_build_object('item_id', (select id from it), 'key', 'supply/x/1.jpg', 'content_type', 'image/jpeg', 'bytes', 10));
update app.customer set deleted_at = now(), email = null, phone = '+15555550199' where email = 'info@pine.example.test';
select test.eq('takes its pages off', (select count(*) from app.supply_business where status <> 'removed' and customer_id is not null and source_id is distinct from 'ash'), 0::bigint);
select test.ok('its words and photos go too', not exists (select 1 from app.supply_item i join app.supply_business b on b.id = i.business_id where b.customer_id is not null and b.name like 'Pine%' and (i.title <> 'Deleted' or i.description is not null)) and app.supply_files_gone() ? 'supply/x/1.jpg');
select test.eq('and the file is deleted once', app.supply_files_gone('["supply/x/1.jpg"]'), '[]'::jsonb);
-- facts, and businesses that only their own website can prove
select app.supply_import(jsonb_build_object('release', 'f1', 'rows', jsonb_build_array(pg_temp.biz('dock', 'Dock Marina', '{boat}', 'Kenora', false) || '{"ask":true}', pg_temp.biz('quay', 'Quay Marina', '{boat}', 'Kenora', false) || '{"ask":true}', pg_temp.biz('tower', 'Big Tower', '{stay}', 'Kenora', false), pg_temp.biz('bay', 'Bay Boats', '{boat}', 'Kenora') || '{"phone":""}', pg_temp.biz('cove', 'Cove Boats', '{boat}', 'Kenora'))));
select test.eq('its website is read when it can prove it; one that is out for good is not', (select string_agg(x ->> 'website', ' ' order by x ->> 'website') from jsonb_array_elements(app.supply_sites_due('{ON}', 500)) x where x ->> 'website' ~ '//(dock|quay|tower)'), 'https://dock.example.test/ https://quay.example.test/');
create function pg_temp.site(p_id text, p jsonb) returns integer language sql as $$ select app.supply_site_result(jsonb_build_array('{"state":"ok","email":null,"emailUrl":null,"noSolicit":false,"offers":[],"price":null,"confirms":false,"facts":{},"reader":4}'::jsonb || p || jsonb_build_object('id', (select id from app.supply_business where source_id = p_id)))) $$;
select pg_temp.site('dock', '{"confirms":true,"facts":{"season":{"from":5,"to":10},"since":1987,"max_people":10}}'), pg_temp.site('quay', '{}'), pg_temp.site('tower', '{"confirms":true}');
select test.eq('only a proven one that may be asked is listed', (select string_agg(source_id, ',') from app.supply_business where source_id in ('dock', 'quay', 'tower') and status = 'listed'), 'dock');
select test.ok('its page, card and feed show the facts, and three make it worth finding', app.supply_page('dock-marina-kenora') @> '{"rich":true,"facts":{"since":1987}}' and app.supply_list('{"kind":"boat","town":"kenora"}') #>> '{items,0,facts,max_people}' = '10' and app.supply_feed()::text like '%"since": 1987%');
select app.supply_import(jsonb_build_object('release', 'f2', 'rows', jsonb_build_array(pg_temp.biz('dock', 'Dock Marina', '{boat}', 'Kenora', false) || '{"ask":true}')));
select test.ok('the next import keeps it', app.supply_page('dock-marina-kenora') is not null);
select test.ok('a site just read is not due; a newer reader reads it again', app.supply_sites_due('{ON}', 500)::text not like '%//dock.%');
update app.setting set value = '5' where key = 'supply_reader';
select test.ok('once', app.supply_sites_due('{ON}', 500)::text like '%//dock.%'); update app.setting set value = '4' where key = 'supply_reader';
select pg_temp.site('bay', '{"state":"down"}'), pg_temp.site('cove', '{"state":"down"}');
select test.eq('one bad day changes nothing', app.supply_page('cove-boats-kenora') ->> 'website', null::text);
select pg_temp.site('bay', '{"state":"down"}'), pg_temp.site('cove', '{"state":"down"}');
select test.ok('after the second its dead link goes and its phone shows; with no phone it is hidden', app.supply_page('cove-boats-kenora') @> '{"website":null,"phone":null}' and app.supply_page('bay-boats-kenora') is null);
select pg_temp.site('dock', '{"state":"closed"}');
select app.supply_import(jsonb_build_object('release', 'f3', 'rows', jsonb_build_array(pg_temp.biz('dock', 'Dock Marina', '{boat}', 'Kenora', true))));
select test.eq('one that closed is hidden, and an import does not bring it back', app.supply_page('dock-marina-kenora'), null::jsonb);

-- the photos of a business's own website (REQ-129): addresses only, its own upload first, and a no that lasts
select app.supply_import(jsonb_build_object('release', 'p1', 'rows', jsonb_build_array(pg_temp.biz('rock', 'Rock Boats', '{boat}', 'Dryden'), pg_temp.biz('sand', 'Sand Boats', '{boat}', 'Dryden'), pg_temp.biz('reef', 'Reef Boats', '{boat}', 'Dryden'))));
select test.eq('photos of a business''s own website show from the start', (select value from app.setting where key = 'supply_site_photos'), 'true');
create function pg_temp.shots(p_id text, p_n integer default 5) returns jsonb language sql as $$ select jsonb_build_object('photos', (select jsonb_agg('https://' || p_id || '.example.test/' || n || '.jpg' order by n) from generate_series(1, p_n) n), 'photos_url', 'https://' || p_id || '.example.test/fleet', 'offers', '["pontoon","jet_ski"]'::jsonb) $$;
create function pg_temp.card(p_slug text, p_kind text default 'boat') returns jsonb language sql as $$ select x from jsonb_array_elements(app.supply_page(p_slug) -> 'items') x where x ->> 'kind' = p_kind $$;
create function pg_temp.fed(p_name text) returns jsonb language sql as $$ select x from jsonb_array_elements(app.supply_feed() -> 'items') x where x ->> 'business' = p_name and x ->> 'kind' = 'boat' $$;
select pg_temp.site('rock', pg_temp.shots('rock')), pg_temp.site('sand', pg_temp.shots('sand')), pg_temp.site('reef', pg_temp.shots('reef', 40));
select test.ok('all of them are on its page, with whose they are and where they stand', pg_temp.card('rock-boats-dryden') @> '{"photo_from":{"name":"Rock Boats","url":null}}' and jsonb_array_length(pg_temp.card('rock-boats-dryden') -> 'photos') = 5);
select test.ok('a listing of another kind shows none of them', pg_temp.card('rock-boats-dryden', 'jet_ski') @> '{"photo":null,"photo_from":null,"photos":[]}');
select test.eq('30 at most', jsonb_array_length(pg_temp.card('reef-boats-dryden') -> 'photos'), 30);
select test.ok('the feed carries 3 of them with their credit, and says none for its own', jsonb_array_length(pg_temp.fed('Rock Boats') -> 'photos') = 3 and pg_temp.fed('Rock Boats') #>> '{photo_from,name}' = 'Rock Boats' and pg_temp.fed('Rock Boats') ->> 'home' = 'boook' and (select bool_and(x ? 'photo_from') from jsonb_array_elements(app.supply_feed() -> 'items') x));
select test.ok('a list counts them as photos', (select (x ->> 'photo') is not null from jsonb_array_elements(app.supply_list('{"kind":"boat","region":"ON"}') -> 'items') with ordinality t (x, n) order by n limit 1));
select pg_temp.site('sand', '{"photos":["http://sand.example.test/1.jpg","https://sand.example.test/a b.jpg","https://sand.example.test/\"onerror=x","javascript:alert(1)","https://sand.example.test/ok.jpg",null,7],"photos_url":"javascript:alert(1)"}');
select test.ok('an address that is not a plain https one is left out, and never the whole read', pg_temp.card('sand-boats-dryden') -> 'photos' = jsonb_build_array(app.own_photo((pg_temp.card('sand-boats-dryden') ->> 'id')::uuid, 0, 'https://sand.example.test/ok.jpg')) and jsonb_array_length(pg_temp.card('sand-boats-dryden') -> 'photos') = 1);
select test.throws('the table refuses one too', $$update app.supply_business set site_photos = '{javascript:alert(1)}' where source_id = 'sand'$$);
select test.ok('the counts say how many', (app.supply_counts() ->> 'photos')::integer = 3 and (app.supply_counts() ->> 'photos_n')::integer = 36);
update app.setting set value = 'false' where key = 'supply_site_photos';
select test.ok('the off switch hides them all', pg_temp.card('rock-boats-dryden') @> '{"photo":null,"photo_from":null,"photos":[]}' and pg_temp.fed('Rock Boats') @> '{"photos":[],"photo_from":null}');
update app.setting set value = 'true' where key = 'supply_site_photos';
select pg_temp.site('sand', '{"state":"down"}');
select test.eq('one bad day keeps them', jsonb_array_length(pg_temp.card('sand-boats-dryden') -> 'photos'), 1);
select pg_temp.site('sand', '{"state":"down"}');
select test.eq('the second in a row does not', (select site_photos::text || coalesce(site_photos_url, '') from app.supply_business where source_id = 'sand'), '{}');
select pg_temp.site('sand', pg_temp.shots('sand')), pg_temp.site('sand', '{"state":"robots"}');
select test.eq('a website that says no loses them at once', (select site_photos::text from app.supply_business where source_id = 'sand'), '{}');
select pg_temp.site('sand', pg_temp.shots('sand'));
-- its own upload comes first; its account can end them too
create temp table sandy as select app.supply_claim_use(app.supply_claim_ask('sand-boats-dryden', 'boss@sand.example.test', 'claim', 'p1') ->> 'token') ->> 'session' s, (select i.id from app.supply_item i join app.supply_business b on b.id = i.business_id where b.source_id = 'sand' and i.kind = 'boat') id;
select test.eq('a claimed page keeps them until it adds its own', jsonb_array_length(pg_temp.card('sand-boats-dryden') -> 'photos'), 5);
update app.supply_business set site_checked_at = null where source_id = 'sand';
select test.ok('its website is still read, for the photos', app.supply_sites_due('{ON}', 500) @> '[{"website":"https://sand.example.test/","photos":true}]');
select pg_temp.site('sand', '{"photos":["https://sand.example.test/new.jpg"],"email":"other@sand.example.test","offers":["wifi"]}');
select test.ok('and nothing else of a claimed page changes', pg_temp.card('sand-boats-dryden') -> 'photos' = jsonb_build_array(app.own_photo((pg_temp.card('sand-boats-dryden') ->> 'id')::uuid, 0, 'https://sand.example.test/new.jpg')) and (select contact_email is distinct from 'other@sand.example.test' and not 'wifi' = any (offers) from app.supply_business where source_id = 'sand'));
select pg_temp.site('sand', pg_temp.shots('sand'));
select app.supply_item_save((select s from sandy), jsonb_build_object('business_id', (select id from app.supply_business where source_id = 'sand'), 'kind', 'stay', 'title', 'Cabin on the bay'));
select test.eq('a new listing of another kind does not take them', app.supply_mine((select s from sandy)) #> '{businesses,0,items}' @? '$[*] ? (@.kind == "stay" && @.site_photos.size() == 0)' and jsonb_array_length(pg_temp.card('sand-boats-dryden') -> 'photos') = 5, true);
create temp table own as select app.supply_photo_add((select s from sandy), jsonb_build_object('item_id', (select id from sandy), 'key', 'supply/s/1.jpg', 'content_type', 'image/jpeg', 'bytes', 10)) ->> 'id' id;
select test.ok('its own upload replaces them, with no credit', pg_temp.card('sand-boats-dryden') @> jsonb_build_object('photos', jsonb_build_array('/api/supply-photo/' || (select id from own)), 'photo_from', null) and jsonb_array_length(pg_temp.card('sand-boats-dryden') -> 'photos') = 1);
select test.eq('the one list knows the same items with a photo as their pages', (select array_agg(id order by id) from app.supply_with_photo() id), (select array_agg(i.id order by i.id) from app.supply_item i where app.supply_photo_urls(i) <> '{}'));
select app.supply_photo_drop((select s from sandy), (select id::uuid from own));
select test.eq('and they do not come back when it takes its own off', pg_temp.card('sand-boats-dryden') -> 'photos', '[]'::jsonb);
update app.supply_business set photos_off = false, site_photos = '{https://sand.example.test/1.jpg}' where source_id = 'sand'; select app.supply_my_photos_off((select s from sandy), (select id from sandy));
select test.eq('its account turns them off', pg_temp.card('sand-boats-dryden') -> 'photos', '[]'::jsonb);
select test.throws('nobody else''s account does', format($$select app.supply_my_photos_off('nope', %L)$$, (select id from sandy)), 'Sign in');
-- the link
create temp table rocky as select app.supply_claim_ask('rock-boats-dryden', 'boss@rock.example.test', 'photos', 'p2') l;
select test.eq('the link says that there are photos', (select l ->> 'photos' from rocky), 'true');
select app.supply_claim_ask('rock-boats-dryden', 'someone@other.example.test', 'photos', 'p2');
select test.ok('a stranger''s wish goes to staff', exists (select 1 from app.todo where title = 'Check a request to remove photos: Rock Boats'));
select test.throws('a made-up link removes nothing', $$select app.supply_site_photos_off('nope')$$, 'has ended');
select test.eq('Remove my photos answers with the name', app.supply_site_photos_off((select l ->> 'token' from rocky)), '{"name": "Rock Boats"}'::jsonb);
select test.ok('they are gone at once from page, list and feed, and the page stays', pg_temp.card('rock-boats-dryden') @> '{"photo":null,"photo_from":null,"photos":[]}' and pg_temp.fed('Rock Boats') @> '{"photos":[]}' and app.supply_list('{"kind":"boat","town":"dryden"}')::text not like '%rock.example.test%');
select test.ok('its link still opens the page and says so', app.supply_claim_view((select l ->> 'token' from rocky)) @> '{"photos":false,"photos_off":true,"removed":false}');
update app.supply_business set site_checked_at = null where source_id = 'rock';
select app.supply_import(jsonb_build_object('release', 'p3', 'rows', jsonb_build_array(pg_temp.biz('port1', 'Port One', '{stay}', 'Dryden') || '{"website":"https://portal.example.test/one"}', pg_temp.biz('port2', 'Port Two', '{stay}', 'Dryden') || '{"website":"https://www.portal.example.test/two"}')));
select test.eq('a website of several businesses is read one page each', (select string_agg(x ->> 'shared', ' ') from jsonb_array_elements(app.supply_sites_due('{ON}', 500)) x where x ->> 'website' ~ 'portal'), 'true true');
-- the second business of a website comes in after the first was read
select app.supply_import(jsonb_build_object('release', 'p3', 'rows', jsonb_build_array(pg_temp.biz('inn1', 'Inn One', '{stay}', 'Dryden') || '{"website":"https://inns.example.test/one"}')));
select pg_temp.site('inn1', pg_temp.shots('inns') || '{"email":"desk@inns.example.test","emailUrl":"https://inns.example.test/","price":{"cents":9900,"unit":"night","url":"https://inns.example.test/"}}');
select app.supply_import(jsonb_build_object('release', 'p3', 'rows', jsonb_build_array(pg_temp.biz('inn2', 'Inn Two', '{stay}', 'Dryden') || '{"website":"https://inns.example.test/two"}')));
select test.ok('what was read from the shared website goes, and it is read again', (select b.site_photos = '{}' and b.email_url is null and b.contact_email is null and b.site_reader = 0 and i.price_cents is null from app.supply_business b join app.supply_item i on i.business_id = b.id where b.source_id = 'inn1'));
select test.ok('the reader is told not to look at its photos', app.supply_sites_due('{ON}', 500) @> '[{"website":"https://rock.example.test/","photos":false,"shared":false}]');
select pg_temp.site('rock', pg_temp.shots('rock')); select app.supply_import(jsonb_build_object('release', 'p2', 'rows', jsonb_build_array(pg_temp.biz('rock', 'Rock Boats', '{boat}', 'Dryden'))));
select test.ok('a later read and import do not bring them back', (select photos_off and site_photos = '{}' and site_photos_url is null from app.supply_business where source_id = 'rock'));
select app.door(test.id('staff:Sela'), 'aal2', 'staff_do', 'supply_business', jsonb_build_object('id', (select id from app.supply_business where source_id = 'reef'), 'do', 'photos_off'));
select test.ok('Sales turns them off for a business that calls, and it is on record', pg_temp.card('reef-boats-dryden') -> 'photos' = '[]'::jsonb and exists (select 1 from app.audit_log where action = 'staff_do' and subject = 'supply_business' and detail ->> 'id' = (select id::text from app.supply_business where source_id = 'reef')) and (app.supply_counts() ->> 'photos_off')::integer >= 3);
select test.throws('Finance does not', format($$select app.door(%L, 'aal2', 'staff_do', 'supply_business', jsonb_build_object('id', (select id from app.supply_business where source_id = 'reef'), 'do', 'photos_off'))$$, test.id('staff:Finn')));
-- another website: the photos of the old one go
select app.supply_import(jsonb_build_object('release', 'p3', 'rows', jsonb_build_array(pg_temp.biz('kelp', 'Kelp Boats', '{boat}', 'Dryden')))); select pg_temp.site('kelp', pg_temp.shots('kelp'));
select app.supply_import(jsonb_build_object('release', 'p4', 'rows', jsonb_build_array(pg_temp.biz('kelp', 'Kelp Boats', '{boat}', 'Dryden') || '{"website":"https://kelp-new.example.test/"}')));
select test.eq('the photos of an old website go with it', (select site_photos::text from app.supply_business where source_id = 'kelp'), '{}');
-- an item from Ajar says whose photos it shows, or nothing; an odd one is left out
select app.supply_ajar_sync('[{"id":"b1","home":"ajar","url":"https://ajar.rent/i/21","kind":"boat","title":"Bow rider","business":"Bay Rent","region":"ON","photos":["https://bayrent.example.test/1.jpg"],"photo_from":{"name":"Bay Rent","url":"https://bayrent.example.test/"}},{"id":"b2","home":"ajar","url":"https://ajar.rent/i/22","kind":"boat","title":"Row boat","business":"Kim","region":"ON","photos":["https://ajar.rent/2.jpg"],"photo_from":{"name":"Kim","url":"javascript:alert(1)"}},{"id":"b3","home":"ajar","url":"https://ajar.rent/i/23","kind":"boat","title":"Sail boat","business":"Kim","region":"ON","photos":[]}]');
select test.eq('a photo from Ajar never carries a link out', (select jsonb_object_agg(i.source_id, coalesce(app.supply_photo_from(i) ->> 'url', '-')) from app.supply_item i where i.source_id in ('b1', 'b2', 'b3')), '{"b1": "-", "b2": "-", "b3": "-"}'::jsonb);
