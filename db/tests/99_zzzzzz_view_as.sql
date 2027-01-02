-- 0290: an Admin looks at an account or at the portal as another role. Every change is refused by the database, secrets stay hidden,
-- it ends by itself, it is logged, and the Admin's own sign-ins are not touched.
set timezone to 'America/Toronto';
select test.suite('view as');
create temp table keep as select key, value from app.setting;
update app.setting set value = 'false' where key = 'guest_id_required';
select test.mk_staff('VaAdmin', 'admin'); select test.mk_staff('VaOther', 'admin'); select test.mk_staff('VaSales', 'sales');
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
create function pg_temp.session(p_customer uuid) returns text language plpgsql as $$
declare v text := md5(random()::text) || md5(random()::text);
begin insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash(v), p_customer, now() + interval '1 day'); return v; end $$;
create temp table C (who text primary key, id uuid, own text);
with n as (insert into app.customer (kind, name, email, phone, email_verified) values ('guest', 'Vera Guest', 'va-guest@example.test', '+15550102901', true), ('owner', 'Omar Owner', 'va-owner@example.test', '+15550102902', true), ('guest', 'Ada Herself', 'va-admin@example.test', null, true) returning id, email)
  insert into C select case email when 'va-guest@example.test' then 'guest' when 'va-owner@example.test' then 'owner' else 'self' end, id from n;
update C set own = pg_temp.session(id);
insert into app.owner (customer_id, company) select id, 'Va Stays' from C where who = 'owner';
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, exact_address, access_code, access_notes, owner_id)
  values ('va-1', 'property', 'View Place', 'Downtown', 'toronto', 10000, 'night', 'condo', 2, '1 Example Street', 'DOOR-7781', 'Key box NOTE-7782', (select o.id from app.owner o join C on C.id = o.customer_id));
insert into app.house_guide (listing_id, wifi_name, wifi_password) select id, 'Guest wifi', 'WIFI-7783' from app.listing where slug = 'va-1';
create temp table K as select (app.capture(jsonb_build_object('form', 'stay_request', 'how', 'request', 'listing', 'va-1', 'check_in', current_date, 'check_out', current_date + 5, 'guests', 1, 'name', 'Vera Guest', 'email', 'va-guest@example.test'), 'visitor-va-0001', 'rk-va-1') ->> 'booking_id')::uuid as id;
alter table K add number text, add offer text, add token text;
update K set number = (select x.number from app.booking x where x.id = K.id), token = (select x.token from app.booking x where x.id = K.id);
select app.offer_make(id, test.id('staff:VaAdmin')) from K;
update app.offer set status = 'accepted', accepted_at = now() where booking_id = (select id from K);
update K set offer = (select token from app.offer where booking_id = K.id);
update app.booking k set status = 'accepted', signed_at = now(), total_cents = o.total_cents from app.offer o where o.booking_id = k.id and k.id = (select id from K);
insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) select id, 'stay', 'etransfer', total_cents, 'succeeded', 'manual', now() from app.booking where id = (select id from K);
select app.booking_settle(id) from K;
select app.owner_bank_save(own, '{"account_holder":"Omar Owner","institution_no":"002","transit_no":"11111","account_no":"enc:1234567","account_last4":"7784"}') from C where who = 'owner';
select app.notice_add(id, null, 'stay_offer_sent', 'Your offer', 'Read it', '/offer/' || (select offer from K), false, '{}'::jsonb, 'va-offer') from C where who = 'guest';
create temp table PT as select (pg_temp.door('VaAdmin', 'staff_do', 'partner_add', '{"name":"Pia Partner","email":"va-partner@example.test","kind":"agent"}') ->> 'id')::uuid as id;

-- ---------------------------------------------------------------- who may look
create function pg_temp.look(p_who text, p jsonb, p_sid text default 'va-sid') returns jsonb language sql as $$ select pg_temp.door(p_who, 'admin_do', 'view_start', p || jsonb_build_object('sid', p_sid)) $$;
select test.throws('Sales may not look at an account', $$select pg_temp.look('VaSales', jsonb_build_object('customer_id', (select id from C where who = 'guest')))$$, 'administrators');
select test.throws('one account at a time', $$select pg_temp.look('VaAdmin', jsonb_build_object('customer_id', (select id from C where who = 'guest'), 'role', 'sales'))$$, 'one account or one role');
select test.throws('never as an Admin role', $$select pg_temp.look('VaAdmin', '{"role":"admin"}')$$, 'Pick a staff role');
select test.throws('not from a sign-in that ended', $$select pg_temp.look('VaAdmin', '{"role":"sales"}', '')$$, 'Sign in again');

create temp table V (who text primary key, t text, path text);
insert into V select 'guest', j ->> 'token', j ->> 'path' from (select pg_temp.look('VaAdmin', jsonb_build_object('customer_id', id)) j from C where who = 'guest') x;
select test.eq('it is logged with who and when', (select (actor = test.id('staff:VaAdmin')::text) || ':' || (detail ->> 'what') || ':' || ((detail ->> 'until')::timestamptz > now()) from app.audit_log where action = 'view_started' and subject = (select id::text from C where who = 'guest')), 'true:customer:true');
select test.eq('and stands in the activity, with the account', (select summary || ' ' || url from app.activity where kind = 'looked' and object_id = (select id::text from C where who = 'guest')), (select 'Looked at the account of Vera Guest, read only /staff/accounts?id=' || id from C where who = 'guest'));
select test.eq('the token is kept as a hash', (select count(*) from app.account_view av join V on av.token_hash = V.t), 0::bigint);
-- a look makes its transaction read only, so what it read is kept outside and judged after it
select (select id from C where who = 'guest') as guest, (select own from C where who = 'guest') as own, (select t from V where who = 'guest') as t, (select number from K) as n, (select offer from K) as offer, (select token from K) as token, (select id from PT) as partner \gset
select app.account_me(:'t') as me \gset
select test.eq('it reads as the guest', :'me'::jsonb ->> 'id', :'guest');
select test.eq('and says it is a look, which their own sign-in does not', (:'me'::jsonb ->> 'view') || ':' || (app.account_me(:'own') ? 'view'), 'true:false');

-- ---------------------------------------------------------------- the same pages, without the secrets
create function pg_temp.pages(p text, n text) returns text language sql as $$
  select concat_ws(' ', app.account_stay(p, n), app.account_stays(p), app.account_stay_ops(p, n), app.account_stay_more(p, n), app.account_stay_plan(p, n), app.account_owed(p, n), app.account_house_guide(p, jsonb_build_object('number', n)), app.account_notices(p), app.account_rewards(p), app.account_checkin(p, n)) $$;
select pg_temp.pages(:'own', :'n') as mine \gset
select pg_temp.pages(:'t', :'n') as seen \gset
select test.ok('the guest reads the door code, the notes, the wifi password and the offer link', (select x like '%DOOR-7781%' and x like '%NOTE-7782%' and x like '%WIFI-7783%' and position(:'offer' in x) > 0 and position(:'token' in x) > 0 from (select :'mine' x) y));
select test.ok('a look shows the stay and the address', (select x like '%View Place%' and x like '%1 Example Street%' and x like '%Guest wifi%' from (select :'seen' x) y));
select test.ok('and none of the secrets or the links that sign and pay', (select x not like '%7781%' and x not like '%7782%' and x not like '%7783%' and position(:'offer' in x) = 0 and position(:'token' in x) = 0 from (select :'seen' x) y));

-- ---------------------------------------------------------------- nothing can be changed: every function of an account, each in its own transaction
create temp table CALLS (fn text, said text, wrote boolean);
create procedure pg_temp.try_all(p_token text, p_number text, p_partner uuid) language plpgsql as $$
declare f record; v_args text; v_said text; v_wrote boolean; r text[] := '{}'; x text;
begin
  for f in select p.oid, p.proname, p.proargnames, p.proargtypes::oid[] as ty, p.pronargs, p.proretset from pg_proc p where p.pronamespace = 'app'::regnamespace and p.prokind = 'f' and p.pronargs > 0
      and ('p_session' = any (p.proargnames[1:p.pronargs]) or p.proname in ('partner_portal', 'partner_sign')) and p.proname <> 'investor_by_session' order by 2 loop
    select string_agg(case
        when f.proargnames[i] in ('p_session', 'p_key') then quote_literal(p_token)
        when f.proargnames[i] = 'p_rate_key' then 'null'
        when f.proargnames[i] = 'p_number' then quote_literal(p_number)
        when f.proargnames[i] = 'p_id' and f.proname like 'partner%' then quote_literal(p_partner)
        when f.ty[i - 1] = 'jsonb'::regtype then format('%L::jsonb', jsonb_build_object('fix', 'name', 'value', 'Changed Name', 'number', p_number, 'listing_id', (select id from app.listing where slug = 'va-1'), 'id', (select id from app.listing where slug = 'va-1'), 'listing', 'va-1', 'on', true, 'name', 'Changed Name', 'frequency', 'daily', 'types', '{}'::jsonb,
          'account_holder', 'X', 'institution_no', '001', 'transit_no', '22222', 'account_no', 'enc:9', 'account_last4', '9999', 'body', 'Changed', 'text', 'Changed', 'category', 'other', 'phone', '+15550102999', 'email', 'va-changed@example.test', 'check_in', current_date + 60, 'check_out', current_date + 62, 'from', current_date + 40, 'to', current_date + 42, 'kind', 'extend', 'rating', 5, 'amount_cents', 500))
        when f.ty[i - 1] = 'uuid'::regtype then quote_literal(gen_random_uuid()) || '::uuid'
        when f.ty[i - 1] = 'date'::regtype then format('%L::date', current_date - 9000) when f.ty[i - 1] = 'boolean'::regtype then 'true' when f.ty[i - 1] = 'integer'::regtype then '1' when f.ty[i - 1] = 'timestamptz'::regtype then 'now()'
        else quote_literal(repeat('a', 32)) end, ', ' order by i) into v_args from generate_series(1, f.pronargs) i;
    begin execute format('select (app.%I(%s))::text', f.proname, v_args) into x; v_said := 'answered'; exception when others then v_said := sqlstate || ' ' || sqlerrm; end;
    v_wrote := pg_current_xact_id_if_assigned() is not null;
    rollback;
    r := r || array[f.proname || '|' || v_said || '|' || v_wrote];
  end loop;
  insert into CALLS select split_part(y, '|', 1), split_part(y, '|', 2), split_part(y, '|', 3)::boolean from unnest(r) y;
end $$;
call pg_temp.try_all(:'t', :'n', :'partner');
delete from CALLS where fn = 'date_watch_add' and said like '%dates are open now%';   -- its limit counts a try of anybody, before it asks who it is
select test.eq('a look at a guest writes nothing, whichever function is called', (select coalesce(string_agg(fn || ' (' || said || ')', '; '), 'none') from CALLS where wrote), 'none');
select test.ok('and there were many', (select count(*) > 90 from CALLS));
truncate CALLS;
create function pg_temp.says(p_sql text) returns text language plpgsql as $$ begin execute p_sql; return 'done'; exception when others then return sqlstate; end $$;
select pg_temp.says(format('select app.account_fix(%L, %L)', :'t', '{"fix":"name","value":"Mallory Changed"}')) as r1 \gset
select pg_temp.says(format('select app.account_chat_send(%L, %L, %L)', :'t', :'n', 'Hello')) as r2 \gset
select pg_temp.says(format('select app.account_cancel_ask(%L, %L, %L)', :'t', :'n', 'No')) as r3 \gset
call pg_temp.try_all(:'own', :'n', :'partner');
select test.ok('the same calls of the guest do change things, so the test can see it', (select count(*) >= 5 from CALLS where wrote));
truncate CALLS;
insert into V select 'owner', j ->> 'token', j ->> 'path' from (select pg_temp.look('VaAdmin', jsonb_build_object('customer_id', id)) j from C where who = 'owner') x;
insert into V select 'partner', j ->> 'token', j ->> 'path' from (select pg_temp.look('VaOther', jsonb_build_object('partner_id', id)) j from PT) x;
select (select t from V where who = 'owner') as t2, (select own from C where who = 'owner') as own2, (select t from V where who = 'partner') as t3 \gset
select test.eq('an owner is shown their owner pages, a partner their own page', (select string_agg(path, ' ' order by who) from V where who <> 'guest'), '/owner /partners/portal/' || :'partner' || '/' || :'t3');
call pg_temp.try_all(:'t2', :'n', :'partner');
select test.eq('a look at an owner writes nothing', (select coalesce(string_agg(fn || ' (' || said || ')', '; '), 'none') from CALLS where wrote and not (fn = 'date_watch_add' and said like '%dates are open now%')), 'none');
truncate CALLS;
call pg_temp.try_all(:'t3', :'n', :'partner');
select test.eq('a look at a partner writes nothing', (select coalesce(string_agg(fn || ' (' || said || ')', '; '), 'none') from CALLS where wrote and not (fn = 'date_watch_add' and said like '%dates are open now%')), 'none');
-- Postgres checks a change when it begins: a function that asks who it is inside the change would let it through
select test.eq('no function asks who the account is inside a change', (select coalesce(string_agg(distinct p.proname, ', '), 'none') from pg_proc p where p.pronamespace = 'app'::regnamespace
  and p.prosrc ~* '\m(update app\.|insert into app\.|delete from app\.)[^;]*app\.(account_who|partner_by_key|account_booking|owner_of|owner_need|owner_listing|supply_need|supply_mine_item)\(' and p.prosrc !~ '(select|perform) app\.account_who\(p_session\);'), 'none');

-- with the words a person would really send
select pg_temp.says(format('select app.owner_bank_save(%L, %L)', :'t2', '{"account_holder":"Mallory","institution_no":"002","transit_no":"11111","account_no":"enc:666","account_last4":"6666"}')) as r4 \gset
select pg_temp.says(format('select app.owner_profile_save(%L, %L)', :'t2', '{"name":"Mallory Changed","company":"X"}')) as r5 \gset
select pg_temp.says(format('select app.partner_sign(%L, %L, %L, true, %L, null)', :'partner', :'t3', 'Mallory', (select document_sha256 from app.party_agreement where partner_id = :'partner' and status = 'sent'))) as r6 \gset
select pg_temp.says(format('select app.payout_who(%L)', :'t2')) as r7 \gset
select pg_temp.says(format('select app.payout_who(null, %L, %L)', :'partner', :'t3')) as r8 \gset
select test.eq('a name, a message, a cancel, an account for payouts, a profile, a signature: each refused, and no payout form opens', concat_ws(' ', :'r1', :'r2', :'r3', :'r4', :'r5', :'r6', :'r7', :'r8'), '25006 25006 25006 25006 25006 25006 P0001 P0001');
select test.eq('and nothing of them is anywhere', (select count(*) from app.customer where name like 'Mallory%') + (select count(*) from app.payout_bank where account_last4 = '6666') + (select count(*) from app.party_agreement where signer_name = 'Mallory'), 0::bigint);
select concat_ws(' ', app.owner_bank(:'t2'), app.owner_notices(:'t2'), app.owner_home(:'t2'), app.owner_payouts(:'t2'), app.owner_house_guide(:'t2', jsonb_build_object('listing_id', (select id from app.listing where slug = 'va-1')))) as seen2 \gset
select test.ok('payout numbers and the wifi password stay hidden, the rest shows', (select x like '%Omar Owner%' and x like '%View Place%' and x not like '%7784%' and x not like '%7783%' and x not like '%enc:%' and x not like '%11111%' from (select :'seen2' x) y));
select app.partner_portal(:'partner', :'t3') as seen3 \gset
select test.eq('the partner page opens', :'seen3'::jsonb ->> 'name', 'Pia Partner');
select app.partner_portal(gen_random_uuid(), :'t3') is null and app.account_me(:'t3') is null as other \gset
select test.ok('a look opens that one account only', :'other');

-- ---------------------------------------------------------------- the Admin's own sign-ins
select test.eq('looking at a next one ended the one before', app.account_me(:'t') is null, true);
select test.eq('the Admin is still signed in, and so is the guest account they have themselves', app.session_ok('va-sid', test.id('staff:VaAdmin')) || ':' || (select app.account_me(own) ->> 'name' from C where who = 'self'), 'true:Ada Herself');
select test.eq('the person looked at is signed in as before, has no notice and no new device', (app.account_me(:'own') ->> 'name') || ':' || (select count(*) from app.notice where customer_id = :'guest' and code like 'security%') || ':' || (select count(*) from app.customer_device where customer_id = :'guest'), 'Vera Guest:0:0');
select test.lives('their own door works while a look is open', $$select pg_temp.door('VaAdmin', 'admin_do', 'setting_set', '{"key":"view_as_minutes","value":5}')$$);

-- ---------------------------------------------------------------- it ends
insert into V select 'short', j ->> 'token', j ->> 'path' from (select pg_temp.look('VaAdmin', jsonb_build_object('customer_id', :'guest')) j) x;
select t as t4 from V where who = 'short' \gset
select test.eq('the setting says how long', (select round(extract(epoch from expires_at - started_at) / 60) from app.account_view where token_hash = app.token_hash(:'t4')), 5::numeric);
select pg_temp.door('VaAdmin', 'admin_do', 'view_end', '{}');
select test.ok('closed: it opens nothing', app.account_me(:'t4') is null and app.view_state(:'t4') is null);
update app.account_view set ended_at = null where token_hash = app.token_hash(:'t4');
select (app.view_state(:'t4') ->> 'what') as what \gset
select test.eq('(open again for the next lines)', :'what', 'the account of Vera Guest');
update app.account_view set expires_at = now() - interval '1 second' where token_hash = app.token_hash(:'t4');
select test.ok('its time is over: it ended by itself', app.account_me(:'t4') is null);
update app.account_view set expires_at = now() + interval '5 minutes' where token_hash = app.token_hash(:'t4');
update app.staff set role = 'sales' where id = test.id('staff:VaAdmin');
select test.ok('no longer an Admin: it ended', app.account_me(:'t4') is null);
update app.staff set role = 'admin' where id = test.id('staff:VaAdmin');
select app.api_staff_revoke('{"sid":"va-sid"}');
select test.ok('the Admin signed out: it ended', app.account_me(:'t4') is null);

-- ---------------------------------------------------------------- the staff portal as another role
insert into V select r, j ->> 'token', j ->> 'path' from unnest(array['sales']) r, lateral (select pg_temp.look('VaOther', jsonb_build_object('role', r), 'va-sid-2') j) x;
select t as s from V where who = 'sales' \gset
select test.id('staff:VaOther') as o \gset
select app.door_view(:'s', :'o', 'aal2', 'staff_read', 'whoami', '{}') as wr \gset
select test.eq('the portal answers as Sales', (:'wr'::jsonb ->> 'role') || ':' || (:'wr'::jsonb ->> 'owner'), 'sales:false');
select pg_temp.says(format('select app.door_view(%L, %L, %L, %L, %L)', :'s', :'o', 'aal2', 'staff_read', 'money')) || ' ' || pg_temp.says(format('select app.door_view(%L, %L, %L, %L, %L)', :'s', :'o', 'aal2', 'admin_read', 'settings')) || ' ' || pg_temp.says(format('select app.door_view(%L, %L, %L, %L, %L)', :'s', :'o', 'aal2', 'staff_read', 'bank_receipts')) as no \gset
select test.eq('what Sales may not read is refused', :'no', '42501 42501 42501');
select pg_temp.says(format('select app.door_view(%L, %L, %L, %L, %L, %L)', :'s', :'o', 'aal2', 'staff_do', 'lead_note', '{"text":"x"}')) || ' ' || pg_temp.says(format('select app.door_view(%L, %L, %L, %L, %L, %L)', :'s', :'o', 'aal2', 'admin_do', 'setting_set', '{"key":"view_as_minutes","value":60}')) || ' ' || pg_temp.says(format('select app.door_view(%L, %L, %L, %L, %L)', :'s', :'o', 'aal2', 'ops_do', 'todo.close')) as no2 \gset
select test.eq('and every change is refused', :'no2', 'P0001 P0001 P0001');
select pg_temp.says(format('select app.door_view(%L, %L, %L, %L, %L)', :'s', :'o', 'aal1', 'staff_read', 'today')) || ' ' || pg_temp.says(format('select app.door_view(%L, %L, %L, %L, %L)', :'s', test.id('staff:VaAdmin'), 'aal2', 'staff_read', 'today')) || ' ' || pg_temp.says(format('select app.door_view(%L, %L, %L, %L, %L)', :'t3', :'o', 'aal2', 'staff_read', 'today')) as no3 \gset
select test.eq('not without the second step, by somebody else, or with the look at an account', :'no3', '42501 42501 42501');
select test.eq('through their own door the Admin is an Admin as before', pg_temp.door('VaOther', 'staff_read', 'whoami', '{}') ->> 'role', 'admin');

create procedure pg_temp.try_reads(p_view text, p_staff uuid) language plpgsql as $$
declare n text; v_call text; v_said text; v_wrote boolean; r text[] := '{}'; x text; v_src text := (select prosrc from pg_proc where oid = 'app.door(uuid, text, text, text, jsonb)'::regprocedure);
begin
  for v_call, n in select distinct m[1], m[2] from regexp_matches(v_src, '''(staff_read|admin_read):([a-z_]+)''', 'g') m order by 2 loop
    begin execute format('select app.door_view(%L, %L, ''aal2'', %L, %L, %L)::text', p_view, p_staff, v_call, n, '{}') into x; v_said := 'answered'; exception when others then v_said := sqlstate || ' ' || sqlerrm; end;
    v_wrote := pg_current_xact_id_if_assigned() is not null;
    rollback;
    r := r || array[n || '|' || v_said || '|' || v_wrote];
  end loop;
  insert into CALLS select split_part(y, '|', 1), split_part(y, '|', 2), split_part(y, '|', 3)::boolean from unnest(r) y;
end $$;
truncate CALLS;
call pg_temp.try_reads(:'s', :'o');
select test.eq('no page of the portal writes in a look', (select coalesce(string_agg(fn, ', '), 'none') from CALLS where wrote), 'none');
select test.eq('and none breaks because of it', (select coalesce(string_agg(fn || ' ' || said, ', '), 'none') from CALLS where said like '25006%'), 'none');
select test.ok('the pages of Sales open', (select count(*) filter (where said = 'answered') > 30 and count(*) filter (where said like '42501%') > 15 from CALLS));
-- the pages that need an id
select app.door_view(:'s', :'o', 'aal2', 'staff_read', 'request', jsonb_build_object('id', (select id from K))) ->> 'number' as rq \gset
select test.eq('a stay opens', :'rq', :'n');
select test.eq('no browser role may call these', (select count(*) from pg_proc p where p.proname in ('view_open', 'view_only', 'viewing', 'door_view', 'd_view_start', 'd_view_end', 'view_state', 's_accounts', 'account_row', 'account_who', 'partner_by_key', 'payout_who') and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 0::bigint);
select test.ok('the looks stand on the Accounts page', (select j #>> '{looks,0,what}' = 'the staff portal as sales' and jsonb_array_length(j -> 'people') = 1 and j #>> '{people,0,kind}' = 'owner' from (select pg_temp.door('VaOther', 'admin_read', 'accounts', '{"q":"va-owner@"}') j) x));
select test.eq('found by stay number', pg_temp.door('VaOther', 'admin_read', 'accounts', jsonb_build_object('q', :'n')) #>> '{people,0,name}', 'Vera Guest');

update app.setting s set value = keep.value from keep where keep.key = s.key and s.value is distinct from keep.value;
update app.listing set status = 'hidden' where slug = 'va-1';
