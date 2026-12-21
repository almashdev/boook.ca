select test.suite('leftovers');
-- prize games: any game kind that is on can be played; the draw gives the game its words; an unknown kind is ignored
create temp table g2 as select app.game_draw('visitor-kind-0001', 'plinko') as j;
select test.eq('the draw names the game played', (select j ->> 'game' from g2), 'plinko');
select test.eq('the play row keeps the game', (select game from app.game_play where id = (select (j ->> 'play_id')::uuid from g2)), 'plinko');
select test.ok('the draw lists every prize with short words', (select jsonb_array_length(j -> 'prizes') = 3 and (j -> 'prize' ->> 'short') ~ '^[0-9]+%$' from g2));
select test.eq('twelve games are on by default', (select jsonb_array_length(j -> 'games') from g2), 12);
select test.eq('an unknown game kind falls back', (select app.game_draw('visitor-kind-0002', 'roulette') ->> 'game'), 'wheel');
update app.setting set value = '["coin"]' where key = 'game_kinds';
select test.eq('a game that is switched off is not played', (select app.game_draw('visitor-kind-0003', 'plinko') ->> 'game'), 'coin');
update app.setting set value = '[]' where key = 'game_kinds';
select test.eq('with no game on there is no play', app.game_draw('visitor-kind-0004'), null::jsonb);
update app.setting set value = '["wheel","scratch","blackjack","cups","plinko","pack","coin","dice","slots","drop","mystery","jar"]' where key = 'game_kinds';
select test.eq('the cookie jar can be played', (select app.game_draw('visitor-kind-0005', 'jar') ->> 'game'), 'jar');

-- the shared phone line: only the hub sets it
select test.mk_staff('Hana', 'admin');
select test.throws('an Admin cannot type the phone line', format($$select app.door(%L, 'aal2', 'admin_do', 'setting_set', '{"key":"phone_e164","value":"+14165550123"}')$$, test.id('staff:Hana')), 'set at the hub');
select test.eq('the line starts empty: buttons hidden', app.public_settings() -> 'phone_e164', 'null'::jsonb);
select test.eq('the hub sets the line', app.hub_line_set('+14165550123') ->> 'changed', 'true');
select test.eq('the public settings carry the line', app.public_settings() ->> 'phone_e164', '+14165550123');
select test.eq('the same value changes nothing', app.hub_line_set('+14165550123') ->> 'changed', 'false');
select test.throws('a number that is not E.164 is refused', $$select app.hub_line_set('416-555-0123')$$, 'E.164');
select test.eq('the change is audited', (select count(*) from app.audit_log where action = 'hub_line_set'), 1::bigint);
select app.hub_line_set(null);

-- break-glass: off until set up, counts tries, locks, one use per code, audited, alerts Admins
select test.eq('break-glass starts off', (app.local_admin_read() ->> 'enabled')::boolean, false);
select test.throws('no sign-in while it is off', $$select app.local_admin_result(true, 'bg-test-1', 100)$$, 'not available');
select app.local_admin_set('scrypt$32768$c2FsdA$aGFzaA', 'JBSWY3DPEHPK3PXP', true);
select test.eq('set up: on', (app.local_admin_read() ->> 'enabled')::boolean, true);
select test.eq('a good sign-in gives the local admin row', (app.local_admin_result(true, 'bg-test-2', 100) ->> 'ok')::boolean, true);
select test.throws('the same code step cannot be used twice', $$select app.local_admin_result(true, 'bg-test-3', 100)$$, 'already used');
select test.eq('the use is audited', (select count(*) from app.audit_log where action = 'break_glass_sign_in'), 1::bigint);
select test.ok('Admins are alerted', (select count(*) from app.alert where ref = 'breakglass:bg-test-2') >= 1);
select app.local_admin_result(false, 'x', null) from generate_series(1, 5);
select test.eq('five wrong tries lock it', (app.local_admin_read() ->> 'locked')::boolean, true);
select test.throws('locked: no sign-in', $$select app.local_admin_result(true, 'bg-test-4', 200)$$, 'not available');
select app.local_admin_set(null, null, false);

-- public read cache: a hit only while the signature holds
select app.public_cache_put('seo:test', '{"v":{"a":1}}');
select test.eq('a cached page is read back', app.public_cache_get('seo:test') -> 'v' ->> 'a', '1');
update app.listing set title = title || ' ' where slug = (select slug from app.listing order by slug limit 1);
select test.eq('a listing change drops the cached page', app.public_cache_get('seo:test'), null::jsonb);
select test.ok('the sweep removes stale rows', app.public_cache_sweep() >= 1);

-- neighbourhoods and points of interest: names load, distances only for verified rows, never a page by themselves
create temp table gz as select app.gazetteer_load('[{"id":"test-hood","kind":"area","name":"Test Hood","city_id":"toronto","region":"Ontario","lat":43.66,"lng":-79.39},
  {"id":"test-tower","kind":"poi","name":"Test Tower","city_id":"toronto","region":"Ontario","lat":43.6426,"lng":-79.3871,"poi_kind":"landmark","verified":true},
  {"id":"test-park","kind":"poi","name":"Test Park","city_id":"toronto","region":"Ontario","lat":43.6465,"lng":-79.4637,"poi_kind":"park","verified":true},
  {"id":"lost-hood","kind":"area","name":"Lost Hood","city_id":"atlantis","region":"Ontario","lat":1,"lng":1}]') as j;
select test.eq('a row whose city is not on the official list is skipped', (select (j ->> 'skipped')::integer from gz), 1);
select test.eq('an area becomes a place a listing can use', (select count(*) from app.area where id = 'test-hood'), 1::bigint);
select test.eq('an unverified row shows no distance', jsonb_array_length(app.place_nearby('test-hood')), 0);
select test.eq('verified rows show distances from a verified place', jsonb_array_length(app.place_nearby('test-tower')), 1);
select test.ok('distances are in kilometres', (app.place_nearby('test-tower') -> 0 ->> 'km')::numeric between 3 and 10);
select test.eq('a gazetteer row alone makes no place page', app.seo_page('loft', null, 'test-hood'), null::jsonb);

-- bug reports, owner steps, client errors, job results, housekeeping
select test.mk_staff('Sol', 'sales');
create temp table b as select app.door(test.id('staff:Sol'), 'aal2', 'staff_do', 'bug_report', '{"page":"/staff/leads","body":"The list did not load"}') as j;
select test.eq('a bug report opens a to-do for Admins', (select count(*) from app.todo where ref = 'bug:' || (select j ->> 'id' from b) and role = 'admin'), 1::bigint);
select test.throws('only an Admin closes a report', format($$select app.door(%L, 'aal2', 'admin_do', 'bug_close', '{"id":"%s"}')$$, test.id('staff:Sol'), (select j ->> 'id' from b)), 'administrators');
select app.door(test.id('staff:Hana'), 'aal2', 'admin_do', 'bug_close', jsonb_build_object('id', (select j ->> 'id' from b), 'status', 'fixed'));
select test.eq('closing the report closes its to-do', (select count(*) from app.todo where ref = 'bug:' || (select j ->> 'id' from b) and done_at is not null), 1::bigint);
select app.client_error_add('{"visitor":"visitor-err-0001","path":"/book","message":"x is not a function"}') from generate_series(1, 5);
select test.eq('the same browser error is one row with a count', (select count from app.client_error where path = '/book'), 5);
select test.ok('the fifth raises a site health alert', (select count(*) from app.alert where ref like 'cerr:%') >= 1);
select app.job_results('[{"name":"outbox","ok":false,"error":"boom"}]') from generate_series(1, 3);
select test.ok('a job failing three times in a row alerts', (select count(*) from app.alert where ref like 'job:outbox:%') >= 1);
select app.job_results('[{"name":"outbox","ok":true}]');
select test.eq('a good run resets the count', (select fails_in_row from app.job_run where name = 'outbox'), 0);
insert into app.notification_outbox (to_address, subject, html, body_text, category, send_after) values ('stale@example.test', 's', 'h', 't', 'transactional', now() - interval '2 hours');
select test.eq('housekeeping sees stale mail', (app.tick_housekeeping() ->> 'stale')::integer, 1);
select test.ok('site health reads in one call', app.door(test.id('staff:Hana'), 'aal2', 'admin_read', 'health') ? 'owner_steps');
select app.door(test.id('staff:Hana'), 'aal2', 'admin_do', 'owner_step', '{"code":"dns","done":true}');
select test.ok('an owner step can be marked done', (select done_at is not null from app.owner_step where code = 'dns'));

-- the hub call pop-up: scripts with tokens filled, greetings never name the business
update app.setting set value = '"A hold of $500 is placed on your card"' where key = 'deposit_rule';
select test.ok('script tokens are filled from settings', app.api_call_scripts()::text like '%A hold of $500%' and app.api_call_scripts()::text not like '%{{%');
select test.eq('six situations for the Boook tab', jsonb_array_length(app.api_call_scripts() -> 'situations'), 6);
select test.ok('no greeting names the business', not exists (select from jsonb_array_elements(app.api_call_scripts() -> 'situations') s, jsonb_array_elements_text(s -> 'steps') t where t ~* 'greet' and t ~* 'boook'));
create temp table ls as select app.live_state() as before;
select app.live_bump(array['requests']);
select test.ok('the live stamp changes on a write', app.live_state() <> (select before from ls));
-- one message per moment, the unanswered queue, the audit page
select test.ok('the first queue of a moment is stored', app.outbox_queue_once('k1', 'once@example.test', 's', 'h', 't', 'transactional') is not null);
select test.eq('the same moment is not mailed twice', app.outbox_queue_once('k1', 'once@example.test', 's', 'h', 't', 'transactional'), null::uuid);
select app.capture('{"form":"contact","name":"Una","email":"una@example.test","message":"Hello there"}'::jsonb, 'visitor-una-0001', 'rk-una');
select test.ok('a new lead nobody contacted is in the unanswered queue', app.door(test.id('staff:Sol'), 'aal2', 'staff_read', 'unanswered')::text like '%contact form%');
select test.ok('an Admin reads the audit log with names', app.door(test.id('staff:Hana'), 'aal2', 'admin_read', 'audit')::text like '%Hana%');
select test.throws('the audit log page is for Admins', format($$select app.door(%L, 'aal2', 'admin_read', 'audit')$$, test.id('staff:Sol')), 'administrators');
select app.track('{"visitor":"visitor-place-01","kind":"page_view","path":"/book","detail":{"country":"CA","city":"Toronto"}}');
select test.ok('the visitors list shows the place', app.s_visitors('{}')::text like '%Toronto, CA%');
