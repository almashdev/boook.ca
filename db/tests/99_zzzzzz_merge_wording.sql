-- 0291: an Admin joins two records of one guest and everything moves; a guest changes the sign-in email with proof from both addresses;
-- a new wording of the guest agreement is a new version, and nothing that was signed or sent changes.
set timezone to 'America/Toronto';
select test.suite('merge and wording');
create temp table keep as select key, value from app.setting;
select test.mk_staff('MwAdmin', 'admin'); select test.mk_staff('MwSales', 'sales');
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
create function pg_temp.session(p_customer uuid) returns text language plpgsql as $$
declare v text := md5(random()::text) || md5(random()::text);
begin insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash(v), p_customer, now() + interval '1 day'); return v; end $$;
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests) values ('mw-1', 'property', 'Merge Place', 'Downtown', 'toronto', 10000, 'night', 'condo', 2);
create temp table C (who text primary key, id uuid, s text);
insert into C select 'keep', (app.capture(jsonb_build_object('form', 'stay_request', 'how', 'request', 'listing', 'mw-1', 'check_in', current_date + 20, 'check_out', current_date + 25, 'guests', 1, 'name', 'Mia Twice', 'email', 'mw-one@example.test', 'phone', '+15550103901'), 'visitor-mw-0001', 'rk-mw-1') ->> 'customer_id')::uuid;
insert into C select 'drop', (app.capture(jsonb_build_object('form', 'stay_request', 'how', 'request', 'listing', 'mw-1', 'check_in', current_date + 40, 'check_out', current_date + 45, 'guests', 1, 'name', 'Mia Twice', 'email', 'mw-two@example.test'), 'visitor-mw-0002', 'rk-mw-2') ->> 'customer_id')::uuid;
update app.customer set email_verified = true where id in (select id from C);
update app.customer set birthday = '1990-05-05' where id = (select id from C where who = 'drop');
update C set s = pg_temp.session(id);
insert into app.saved_place (customer_id, listing_id) select id, (select id from app.listing where slug = 'mw-1') from C;
insert into app.reward_ledger (customer_id, kind, points, label) select id, 'gift', case who when 'keep' then 100 else 40 end, 'Gift' from C;
insert into app.chat_thread (customer_id, visitor_key) select id, md5('mw') || md5('mw') from C where who = 'drop';
insert into app.notify_setting (who, frequency) select 'c:' || id, 'daily' from C where who = 'drop';
select (select id from C where who = 'keep') as k, (select id from C where who = 'drop') as d, (select s from C where who = 'keep') as ks, (select s from C where who = 'drop') as ds \gset
create function pg_temp.both(p_keep uuid, p_drop uuid) returns jsonb language sql as $$ select jsonb_build_object('keep', p_keep, 'drop', p_drop) $$;

-- ---------------------------------------------------------------- joining
select test.throws('Sales may not join records', format('select pg_temp.door(''MwSales'', ''admin_do'', ''customer_merge'', pg_temp.both(%L, %L))', :'k', :'d'), 'administrators');
select test.eq('no function a guest can call joins records', (select coalesce(string_agg(proname, ', '), 'none') from pg_proc where pronamespace = 'app'::regnamespace and prosrc ~ 'd_customer_merge' and proname <> 'door'), 'none');
select test.throws('not with itself', format('select pg_temp.door(''MwAdmin'', ''admin_do'', ''customer_merge'', pg_temp.both(%L, %L))', :'k', :'k'), 'two different records');
create temp table P as select pg_temp.door('MwAdmin', 'admin_read', 'customer_merge', pg_temp.both(:'k', :'d')) as j;
select test.eq('the Admin sees what moves before they press', (select (j ->> 'stop') is null and j #>> '{drop,moves,0}' = '["Stays", 1]' and j #>> '{drop,email}' = 'mw-two@example.test' from P), true);
select test.eq('looking at it changes nothing', (select count(*) from app.customer where id in (:'k', :'d') and deleted_at is null), 2::bigint);
select pg_temp.door('MwAdmin', 'admin_do', 'customer_merge', pg_temp.both(:'k', :'d')) ->> 'id' = :'k' as did \gset
select test.ok('it is done', :'did');
create procedure pg_temp.left_over(p_drop uuid) language plpgsql as $$
declare r record; n bigint; v text[] := '{}';
begin
  for r in select c.conrelid::regclass as t, a.attname as col from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1] where c.confrelid = 'app.customer'::regclass and c.contype = 'f' loop
    execute format('select count(*) from %s where %I = $1', r.t, r.col) into n using p_drop;
    if n > 0 and r.t <> 'app.customer_session'::regclass then v := v || (r.t || '.' || r.col); end if;
  end loop;
  perform test.eq('no row of any table still points at the joined record', array_to_string(v, ', '), '');
end $$;
call pg_temp.left_over(:'d');
select test.eq('both stays, the points and one saved place are on the kept record', (select (select count(*) from app.booking where customer_id = :'k') || ':' || (select sum(points) from app.reward_ledger where customer_id = :'k') || ':' || (select count(*) from app.saved_place where customer_id = :'k')), '2:140:1');
select test.eq('what only one had is kept: birthday and how they are told', (select birthday || ' ' || (select frequency from app.notify_setting where who = 'c:' || c.id) from app.customer c where id = :'k'), '1990-05-05 daily');
select test.eq('the joined record holds nothing of the person', (select concat_ws('|', name, email = 'merged+' || id || '@deleted.invalid', phone, merged_into = :'k', deleted_at is not null) from app.customer where id = :'d'), 'Joined record|t|t|t');
select test.eq('one audit line', (select count(*) || ':' || min(detail ->> 'joined') || ':' || bool_and(actor = test.id('staff:MwAdmin')::text) from app.audit_log where action = 'customer_merged' and subject = :'k'), '1:' || :'d' || ':true');
select test.eq('both addresses are told, once', (select count(*) || ':' || min(m ->> 'to') || ':' || min(m ->> 'also') from jsonb_array_elements(app.notices_to_email(500)) m where m ->> 'code' = 'account_merged'), '1:mw-one@example.test:mw-two@example.test');
select test.eq('the sign-in of the kept record stays, the other one ended', (app.account_me(:'ks') ->> 'id' = :'k') || ':' || (app.account_me(:'ds') is null), 'true:true');
create temp table L as select app.account_link_start('mw-two@example.test') as j;
select test.eq('the other address gets its own link and opens the kept record', (select (j ->> 'email') || ':' || (app.account_link_use(j ->> 'token') ->> 'customer_id' = :'k') from L), 'mw-two@example.test:true');
select test.eq('a new request from it is theirs', (app.capture('{"form":"contact","name":"Mia Twice","email":"mw-two@example.test","message":"Hello"}', 'visitor-mw-0003', 'rk-mw-3') ->> 'customer_id'), :'k');
select test.eq('an old link to the joined record opens the kept one', (pg_temp.door('MwAdmin', 'admin_read', 'accounts', jsonb_build_object('id', :'d')) #>> '{people,0,id}'), :'k');
select test.throws('it cannot be done twice', format('select pg_temp.door(''MwAdmin'', ''admin_do'', ''customer_merge'', pg_temp.both(%L, %L))', :'k', :'d'), 'not found');
-- two owners stay apart; an owner keeps the account when the other record is a guest
with n as (insert into app.customer (kind, name, email) values ('property_owner', 'Olga One', 'mw-o1@example.test'), ('property_owner', 'Olga Two', 'mw-o2@example.test'), ('guest', 'Olga Guest', 'mw-o3@example.test') returning id, email) insert into C select split_part(split_part(email, '@', 1), '-', 2), id from n;
insert into app.owner (customer_id, company) select id, who from C where who in ('o1', 'o2');
select test.throws('two owner accounts are never joined', $$select pg_temp.door('MwAdmin', 'admin_do', 'customer_merge', pg_temp.both((select id from C where who = 'o1'), (select id from C where who = 'o2')))$$, 'Owner accounts stay apart');
select pg_temp.door('MwAdmin', 'admin_do', 'customer_merge', pg_temp.both((select id from C where who = 'o3'), (select id from C where who = 'o1')));
select test.eq('an owner account moves to the kept record', (select o.company || ':' || c.kind || ':' || c.name from app.owner o join app.customer c on c.id = o.customer_id where c.id = (select id from C where who = 'o3')), 'o1:property_owner:Olga Guest');
select test.ok('an address that was never proven does not sign in to the kept record', app.account_link_start('mw-o1@example.test') is null);

-- ---------------------------------------------------------------- the guest changes the sign-in email
select test.throws('not to the same address', format('select app.account_email_ask(%L, ''MW-one@example.test'')', :'ks'), 'sign in with now');
select test.throws('not to a wrong one', format('select app.account_email_ask(%L, ''mw new'')', :'ks'), 'does not look right');
select test.throws('not without a sign-in', $$select app.account_email_ask('nobody', 'mw-new@example.test')$$, 'Sign in again');
create temp table E1 as select app.account_email_ask(:'ks', 'mw-first@example.test') as j;
create temp table E2 as select app.account_email_ask(:'ks', 'mw-new@example.test') as j;
select test.throws('a new ask ends the links of the one before', $$select app.email_change_confirm(j ->> 'new_token') from E1$$, 'ended');
select test.eq('the page of a link says which address it is, and changes nothing', (select (app.email_change_look(j ->> 'old_token')) || (select jsonb_build_object('now', email) from app.customer where id = :'k') from E2), '{"side": "old", "email": "m***@example.test", "done": false, "now": "mw-one@example.test"}'::jsonb);
select test.eq('the new address alone is not enough', (select app.email_change_confirm(j ->> 'new_token') from E2), '{"state": "wait", "left": "old"}'::jsonb);
select test.eq('pressed twice, still not', (select app.email_change_confirm(j ->> 'new_token') from E2), '{"state": "wait", "left": "old"}'::jsonb);
select test.eq('the profile says what is left', (select (j ->> 'old_done') || ':' || (j ->> 'new_done') || ':' || (j ->> 'email') from (select app.account_email_state(:'ks') j) x), 'false:true:mw-new@example.test');
select test.eq('the sign-in email is as before', (select email from app.customer where id = :'k'), 'mw-one@example.test');
select test.eq('with both it changes', (select app.email_change_confirm(j ->> 'old_token') from E2), '{"state": "done"}'::jsonb);
select test.eq('to the proven address, every device signed out', (select email || ':' || email_verified || ':' || (app.account_me(:'ks') is null) from app.customer where id = :'k'), 'mw-new@example.test:true:true');
select test.eq('both are told', (select count(*) || ':' || min(m ->> 'to') || ':' || min(m ->> 'also') from jsonb_array_elements(app.notices_to_email(500)) m where m ->> 'code' = 'security_email_changed' and m ->> 'customer_id' = :'k'), '1:mw-new@example.test:mw-one@example.test');
select test.throws('a used link is over', $$select app.email_change_confirm(j ->> 'old_token') from E2$$, 'ended');
select test.ok('the address before no longer signs in', app.account_link_start('mw-one@example.test') is null);
-- the new address has a record of its own: nobody is told before both are proven, and then an Admin decides
insert into app.customer (kind, name, email) values ('guest', 'Mia Third', 'mw-third@example.test');
select pg_temp.session(:'k') as ks \gset
create temp table E3 as select app.account_email_ask(:'ks', 'mw-third@example.test') as j;
select test.eq('asking for a known address looks like any other', (select j ? 'new_token' and not j ? 'merge' and j = jsonb_strip_nulls(j) from E3), true);
select app.email_change_confirm(j ->> 'old_token') from E3;
select test.eq('proven twice it waits for an Admin', (select app.email_change_confirm(j ->> 'new_token') from E3), '{"state": "merge"}'::jsonb);
select test.eq('nothing was joined or changed', (select count(*) from app.customer where email in ('mw-new@example.test', 'mw-third@example.test') and deleted_at is null), 2::bigint);
select test.eq('the To do opens the two side by side', (select role || ' ' || url from app.todo where kind = 'account_merge' and done_at is null), (select 'admin /staff/accounts?id=' || :'k' || '&with=' || id from app.customer where email = 'mw-third@example.test'));
select pg_temp.door('MwAdmin', 'admin_do', 'customer_merge', pg_temp.both(:'k', (select id from app.customer where email = 'mw-third@example.test')));
select test.eq('joining closes the To do', (select count(*) from app.todo where kind = 'account_merge' and done_at is null), 0::bigint);
select pg_temp.session(:'k') as ks \gset
create temp table E4 as select app.account_email_ask(:'ks', 'mw-late@example.test') as j;
update app.email_change set expires_at = now() - interval '1 minute' where customer_id = :'k';
select test.throws('a link works for a day', $$select app.email_change_confirm(j ->> 'new_token') from E4$$, 'ended');
select test.ok('a deleted account takes its other addresses with it', (select (app.account_delete(pg_temp.session(c.id)) ->> 'deleted')::boolean from app.customer c where c.id = (select id from C where who = 'o3')) and not exists (select from app.customer_alias where customer_id = (select id from C where who = 'o3')));

-- ---------------------------------------------------------------- what a join keeps of the contact details, and what it must never do
create function pg_temp.person(p_email text, p_phone text, p_proven boolean) returns uuid language sql as $$ insert into app.customer (kind, name, email, phone, email_verified) values ('guest', 'Pat Pair', p_email, p_phone, p_proven) returning id $$;
create function pg_temp.opens(p_email text) returns uuid language plpgsql as $$ declare j jsonb := app.account_link_start(p_email); begin return (app.account_link_use(j ->> 'token') ->> 'customer_id')::uuid; end $$;
select pg_temp.person('mw-typo@example.test', '+15550103911', false) as u, pg_temp.person('mw-real@example.test', '+15550103912', true) as p \gset
insert into app.data_check_reminder (subject, subject_id) values ('mw', :'p');
select pg_temp.session(:'u') as us \gset
-- a charge of theirs with evidence they sent
insert into app.stay_charge (booking_id, number, kind, amount_cents, reason, status) select (select id from app.booking where customer_id = :'k' limit 1), 'BKC-980291', code, 5000, 'A broken lamp in the hall', 'proposed' from app.charge_type where active limit 1;
insert into app.charge_evidence (charge_id, kind, source, label, by_customer) select id, 'note', 'guest', 'It was broken before', :'p' from app.stay_charge where number = 'BKC-980291';
select pg_temp.door('MwAdmin', 'admin_read', 'customer_merge', pg_temp.both(:'u', :'p')) -> 'contact' as ct \gset
select test.eq('the page says which address signs in, which one stops, and the numbers', :'ct'::jsonb, '{"signin": "mw-real@example.test", "proven": true, "also": [], "lost": "mw-typo@example.test", "phone": "+15550103911", "also_phones": ["+15550103912"]}'::jsonb);
select pg_temp.door('MwAdmin', 'admin_do', 'customer_merge', pg_temp.both(:'u', :'p'));
select test.eq('the proven address takes the place of one nobody proved', (select email || ':' || email_verified from app.customer where id = :'u'), 'mw-real@example.test:true');
select test.ok('the address nobody proved opens nothing, and its sign-in ended', app.account_link_start('mw-typo@example.test') is null and app.account_me(:'us') is null);
select test.eq('and nothing is sent to it', (select count(*) || ':' || count(*) filter (where data ->> 'also' is not null) from app.notice where customer_id = :'u'), '1:0');
select test.eq('evidence moves with its words as they were', (select by_customer || ':' || label from app.charge_evidence e join app.stay_charge c on c.id = e.charge_id where c.number = 'BKC-980291'), :'u' || ':It was broken before');
select test.throws('and still nobody changes it', $$update app.charge_evidence set label = 'x', by_customer = by_customer where charge_id = (select id from app.stay_charge where number = 'BKC-980291')$$, 'cannot be changed');
select test.eq('a call from either number finds the person', (select string_agg((app.api_customer_lookup(jsonb_build_object('phone', f)) ->> 'id' = :'u')::text, ',') from unnest(array['+15550103911', '+15550103912']) f), 'true,true');
select test.eq('so does the search of the Admin, which shows it', (pg_temp.door('MwAdmin', 'admin_read', 'accounts', '{"q":"555 010 3912"}') #> '{people,0,also}'), '["+15550103912"]'::jsonb);
select test.eq('no reminder is left on the joined record', (select count(*) || ':' || min(subject_id::text) from app.data_check_reminder where subject = 'mw'), '1:' || :'u');
insert into app.contact_consent (phone, brand_id, channel, status, basis) values ('+15550103912', 'boook', 'text', 'withdrawn', 'transactional');
select test.eq('a STOP is answered for the number that was asked', (select string_agg(app.api_customer_lookup(jsonb_build_object('phone', f)) #>> '{consent,text}', ',') from unnest(array['+15550103911', '+15550103912']) f), 'none,withdrawn');
select test.eq('a STOP by email reaches both numbers', (select string_agg(x, ',' order by x) from app.text_stop_phones('mw-real@example.test') x), '+15550103911,+15550103912');
-- a link proves the address it was sent to
select pg_temp.person('mw-main@example.test', null, false) as m \gset
insert into app.customer_alias (email, customer_id) values ('mw-second@example.test', :'m');
select pg_temp.opens('mw-second@example.test') = :'m' as won \gset
select test.eq('a second address signs in and does not prove the first', :'won' || ':' || (select email_verified from app.customer where id = :'m'), 't:false');
select pg_temp.opens('mw-main@example.test') = :'m' as won \gset
select test.eq('the first one proves itself', :'won' || ':' || (select email_verified from app.customer where id = :'m'), 't:true');
-- a new sign-in email is the only one
create temp table E5 as select app.account_email_ask(pg_temp.session(:'m'), 'mw-only@example.test') as j;
select app.email_change_confirm(j ->> 'old_token') from E5; select app.email_change_confirm(j ->> 'new_token') from E5;
select test.eq('after the change no other address signs in', (app.account_link_start('mw-second@example.test') is null) || ':' || (app.account_link_start('mw-main@example.test') is null) || ':' || (pg_temp.opens('mw-only@example.test') = :'m'), 'true:true:true');
select app.account_delete(pg_temp.session(:'u'));
select test.eq('a deleted account leaves no number', (select count(*) from app.customer_number where customer_id = :'u'), 0::bigint);

-- ---------------------------------------------------------------- the wording of the guest agreement
create temp table B as select b.id, b.number, (app.offer_make(b.id, test.id('staff:MwAdmin')) ->> 'offer_token') as t, row_number() over (order by b.check_in) as n from app.booking b where b.customer_id = :'k';
create temp table A0 as select n, app.offer_view(t) ->> 'agreement' as doc from B;
create temp table W as select pg_temp.door('MwAdmin', 'admin_read', 'agreements', '{}') as j;
create temp table NOWV as select j ->> 'now' as v, (select x ->> 'body' from jsonb_array_elements(j -> 'versions') x where x ->> 'version' = j ->> 'now') as body from W;
select app.offer_sign(t, 'Mia Twice', true, null, (select drawn from (select 'data:image/png;base64,' || rpad('iVBORw0KGgo', 400, 'A') as drawn) x)) from B where n = 1;
select test.eq('one is signed', (select count(*) from app.signature g join B on B.id = g.booking_id), 1::bigint);
create function pg_temp.publish(who text, p_body text, p_from text default null) returns jsonb language sql as $$ select pg_temp.door(who, 'admin_do', 'agreement_publish', jsonb_build_object('body', p_body, 'from', coalesce(p_from, app.setting_text('agreement_version')), 'note', 'Pets')) $$;
select test.throws('Sales may not publish', $$select pg_temp.publish('MwSales', (select body from NOWV) || ' Pets stay home.')$$, 'administrators');
select test.throws('a fact that is filled in cannot be left out', $$select pg_temp.publish('MwAdmin', replace((select body from NOWV), '{{total}}', 'the price'))$$, 'missing: {{total}}');
select test.throws('and an unknown one is refused', $$select pg_temp.publish('MwAdmin', (select body from NOWV) || ' {{pets}}')$$, 'not known: {{pets}}');
select test.throws('the same words are not a new version', $$select pg_temp.publish('MwAdmin', (select body from NOWV))$$, 'same as now');
select test.throws('not over the work of another Admin', $$select pg_temp.publish('MwAdmin', (select body from NOWV) || ' Pets stay home.', '1999-01')$$, 'newer version');
create temp table N1 as select pg_temp.publish('MwAdmin', (select body from NOWV) || E'\n\nPets stay home.') ->> 'version' as v;
create temp table N2 as select pg_temp.publish('MwAdmin', (select body from NOWV) || E'\n\nPets are welcome.') ->> 'version' as v;
select test.ok('each publish is a version of its own, and the newest is used', (select n1.v <> n2.v and app.setting_text('agreement_version') = n2.v from N1, N2));
select test.eq('the signed one reads as it was signed', (select app.offer_view(t) ->> 'agreement' from B where n = 1), (select doc from A0 where n = 1));
select test.eq('the open offer keeps the words it was sent with', (select app.offer_view(t) ->> 'agreement' from B where n = 2), (select doc from A0 where n = 2));
select app.offer_sign(t, 'Mia Twice', true, null, 'data:image/png;base64,' || rpad('iVBORw0KGgo', 400, 'A')) from B where n = 2;
select test.eq('and is signed with them', (select g.document = a.doc and g.template_version = (select v from NOWV) from app.signature g join B on B.id = g.booking_id join A0 a on a.n = B.n where B.n = 2), true);
select test.throws('a published wording cannot be changed', $$update app.agreement_template set body = body || ' x' where version = (select v from N1)$$, 'never changes');
select test.throws('or removed', $$delete from app.agreement_template where version = (select v from N1)$$, 'never changes');
select test.throws('the version is not typed by hand', $$select pg_temp.door('MwAdmin', 'admin_do', 'setting_set', '{"key":"agreement_version","value":"2026-11"}')$$, 'Agreement wording');
create temp table B3 as select (app.capture(jsonb_build_object('form', 'stay_request', 'how', 'request', 'listing', 'mw-1', 'check_in', current_date + 60, 'check_out', current_date + 65, 'guests', 1, 'name', 'Nia New', 'email', 'mw-nia@example.test'), 'visitor-mw-0004', 'rk-mw-4') ->> 'booking_id')::uuid as id;
create temp table O3 as select app.offer_make(id, test.id('staff:MwAdmin')) ->> 'offer_token' as t from B3;
select test.ok('the next offer has the new words', (select app.offer_view(t) ->> 'agreement' like '%Pets are welcome.%' from O3));
select test.eq('the page lists who signed what', (select count(*) || ':' || max((x ->> 'signed')::integer) from jsonb_array_elements(pg_temp.door('MwAdmin', 'admin_read', 'agreements', '{}') -> 'versions') x), (select count(*) || ':' || (select count(*) from app.signature where template_version = (select v from NOWV)) from app.agreement_template where kind = 'stay'));
update app.setting s set value = k.value from keep k where k.key = s.key and s.value is distinct from k.value;
