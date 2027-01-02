-- 0287 to 0289: nights kept for cleaning and the recorded Admin override, a check-in or check-out put right with nobody written to,
-- the cover picked from measured photos, owner terms by tiers or by the month, an owner's documents, and addresses from our own table.
set timezone to 'America/Toronto';
select test.suite('carry jan2 4');
create temp table keep as select key, value from app.setting;
update app.setting set value = 'false' where key = 'guest_id_required';
select test.mk_staff('CfAdmin', 'admin');
select test.mk_staff('CfOps', 'operations');
select test.mk_staff('CfSupport', 'guest_support');
select test.mk_staff('CfSales', 'sales');
select test.mk_staff('CfFina', 'finance');
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;
create function pg_temp.session(p_customer uuid) returns text language plpgsql as $$
declare v text := md5(random()::text) || md5(random()::text);
begin insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash(v), p_customer, now() + interval '1 day'); return v; end $$;
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests, cleaning_fee_cents, status)
  select 'cf-' || n, 'property', 'Carry Four ' || n, 'Downtown', 'toronto', 10000, 'night', 'condo', 2, 0, 'live' from generate_series(1, 9) n;
create function pg_temp.lid(n integer) returns uuid language sql as $$ select id from app.listing where slug = 'cf-' || n $$;
create function pg_temp.ask(n integer, p_in date, p_nights integer) returns uuid language sql as $$
  select (app.capture(jsonb_build_object('form', 'stay_request', 'how', 'request', 'listing', 'cf-' || n, 'check_in', p_in, 'check_out', p_in + p_nights, 'guests', 1, 'name', 'Carry Guest', 'email', 'cf' || n || '-' || (p_in - current_date + 1000) || '@example.test'),
    'visitor-cf-00' || n || (p_in - current_date), 'rk-cf-' || n || '-' || p_in) ->> 'booking_id')::uuid $$;
create function pg_temp.pay(v uuid) returns uuid language plpgsql as $$
declare o uuid; v_total integer;
begin
  o := (app.offer_make(v, test.id('staff:CfFina')) ->> 'offer_id')::uuid;
  update app.offer set status = 'accepted', accepted_at = now() where id = o returning total_cents into v_total;
  update app.booking set status = 'accepted', signed_at = now(), total_cents = v_total where id = v;
  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) values (v, 'stay', 'etransfer', v_total, 'succeeded', 'manual', now());
  perform app.booking_settle(v);
  return v;
end $$;
/* A paid stay that started in the past: made for the coming days, then moved back as if it had been booked before. */
create function pg_temp.past(n integer, p_in date, p_nights integer, p_status text) returns uuid language plpgsql as $$
declare v uuid := pg_temp.pay(pg_temp.ask(n, current_date + 40, p_nights));
begin
  update app.booking set check_in = p_in, check_out = p_in + p_nights where id = v;
  if p_status <> 'confirmed' then update app.booking set status = 'checked_in', checked_in_at = (p_in + time '16:00') at time zone 'America/Toronto' where id = v; end if;
  if p_status = 'checked_out' then update app.booking set status = 'checked_out', checked_out_at = (p_in + p_nights + time '11:00') at time zone 'America/Toronto' where id = v; end if;
  return v;
end $$;
create function pg_temp.dr(n integer, a integer, b integer) returns text language sql as $$
  select coalesce((select string_agg(e ->> 'kind' || ' ' || ((e ->> 'from')::date - current_date) || '-' || ((e ->> 'to')::date - current_date), ', ' order by e ->> 'from') from jsonb_array_elements(app.date_conflicts(pg_temp.lid(n), current_date + a, current_date + b)) e), 'none') $$;

-- ---------------------------------------------------------------- nights kept for cleaning
create temp table B as select pg_temp.pay(pg_temp.ask(1, current_date + 10, 3)) as id;
select test.eq('the setting is 0 to begin with', app.turnover_nights(), 0);
select test.eq('with 0 nothing changes: back to back is open', pg_temp.dr(1, 13, 15) || '|' || pg_temp.dr(1, 8, 10), 'none|none');
select test.eq('the public calendar is as it was', (select string_agg((f - current_date) || '-' || (t - current_date), ',') from app.listing_taken(pg_temp.lid(1))), '10-13');
create temp table B2 as select pg_temp.pay(pg_temp.ask(1, current_date + 13, 2)) as id;
update app.setting set value = '1' where key = 'turnover_buffer_nights';
select test.eq('stays made before are not marked', (select jsonb_array_length(app.date_conflicts(k.listing_id, k.check_in, k.check_out, k.id)) from app.booking k where id = (select id from B2)), 0);
select test.eq('one night is kept after a stay and before one', pg_temp.dr(1, 15, 17) || '|' || pg_temp.dr(1, 8, 10), 'buffer 15-16|buffer 9-10');
select test.eq('one night further is open', pg_temp.dr(1, 16, 18) || '|' || pg_temp.dr(1, 7, 9), 'none|none');
select test.eq('the public calendar shows the kept nights as taken', (select min(f - current_date) || '-' || max(t - current_date) from app.listing_taken(pg_temp.lid(1))), '9-16');
select test.eq('staff read why a place is not open', (select x ->> 'reason' from jsonb_array_elements(pg_temp.door('CfSales', 'staff_read', 'availability', jsonb_build_object('from', current_date + 15, 'to', current_date + 17))) x where x ->> 'slug' = 'cf-1'), 'cleaning');
select test.eq('more nights of a stay look at the side that moves only', app.nights_free(pg_temp.lid(1), current_date + 15, current_date + 16, (select id from B2)), true);
insert into app.calendar_block (listing_id, start_date, end_date, reason) values (pg_temp.lid(2), current_date + 10, current_date + 12, 'Repairs');
select test.eq('a block that staff made keeps no extra night', pg_temp.dr(2, 12, 14), 'none');
create temp table O as select pg_temp.ask(1, current_date + 15, 2) as id;
select test.throws('no offer on a night kept for cleaning', $$select app.offer_make((select id from O), test.id('staff:CfFina'))$$, '');
select test.throws('only an Admin lets a stay use it', $$select pg_temp.door('CfSupport', 'staff_do', 'buffer_override', jsonb_build_object('id', (select id from O), 'reason', 'The crew can do it the same day'))$$, 'role');
select test.throws('and writes why', $$select pg_temp.door('CfAdmin', 'staff_do', 'buffer_override', jsonb_build_object('id', (select id from O), 'reason', 'ok'))$$, 'Write why');
select pg_temp.door('CfAdmin', 'staff_do', 'buffer_override', jsonb_build_object('id', (select id from O), 'reason', 'The crew can do it the same day'));
select test.eq('recorded with who and why', (select (pg_temp.door('CfAdmin', 'staff_read', 'stay', jsonb_build_object('id', O.id)) -> 'ops' -> 'buffer' ->> 'reason') || ':' || (select count(*) from app.audit_log where action = 'buffer_override' and subject = O.id::text) || ':' || (select count(*) from app.activity where object_id = O.id::text and summary like '%nights kept for cleaning%') from O), 'The crew can do it the same day:1:1');
select pg_temp.pay((select id from O));
select test.eq('then the offer goes and the stay is paid', (select status from app.booking where id = (select id from O)), 'confirmed');
create temp table O2 as select pg_temp.ask(1, current_date + 12, 2) as id;
select test.throws('a real clash is never let through', $$select pg_temp.door('CfAdmin', 'staff_do', 'buffer_override', jsonb_build_object('id', (select id from O2), 'reason', 'I want both of them'))$$, 'do not use any night');
update app.setting set value = '0' where key = 'turnover_buffer_nights';

-- a stay of ten nights that left after two
create temp table E1 as select pg_temp.past(9, current_date - 2, 10, 'checked_out') as id;
update app.booking set checked_out_at = now() where id = (select id from E1);
update app.setting set value = '1' where key = 'turnover_buffer_nights';
select test.eq('an early check-out gives the nights back, all but the one for cleaning', (select string_agg((t - current_date)::text, ',') from app.listing_taken(pg_temp.lid(9))) || '|' || pg_temp.dr(9, 0, 2) || '|' || pg_temp.dr(9, 1, 3) || '|' || pg_temp.dr(9, 8, 10), '1|buffer 0-1|none|none');
update app.setting set value = '0' where key = 'turnover_buffer_nights';

-- ---------------------------------------------------------------- a step put right
create temp table N0 as select (select count(*) from app.notice) n, (select count(*) from app.notification_outbox) e, (select count(*) from app.text_outbox) t;
create function pg_temp.told() returns text language sql as $$ select ((select count(*) from app.notice) - n) || ':' || ((select count(*) from app.notification_outbox) - e) || ':' || ((select count(*) from app.text_outbox) - t) from N0 $$;
create temp table K as select pg_temp.past(3, current_date - 3, 2, 'checked_in') as id;
truncate N0; insert into N0 select (select count(*) from app.notice), (select count(*) from app.notification_outbox), (select count(*) from app.text_outbox);
select test.throws('Sales do not put a step right', $$select pg_temp.door('CfSales', 'staff_do', 'step_fix', jsonb_build_object('id', (select id from K), 'step', 'check_in', 'op', 'undo', 'reason', 'Pressed on the wrong stay'))$$, 'role');
select test.throws('a reason is needed', $$select pg_temp.door('CfOps', 'staff_do', 'step_fix', jsonb_build_object('id', (select id from K), 'step', 'check_in', 'op', 'undo'))$$, 'Write why');
select pg_temp.door('CfOps', 'staff_do', 'step_fix', jsonb_build_object('id', (select id from K), 'step', 'check_in', 'op', 'undo', 'reason', 'Pressed on the wrong stay'));
select test.eq('the check-in is gone', (select status || ':' || (checked_in_at is null) from app.booking where id = (select id from K)), 'confirmed:true');
select pg_temp.door('CfOps', 'staff_do', 'step_fix', jsonb_build_object('id', (select id from K), 'step', 'check_in', 'op', 'set', 'at', (current_date - 3) || 'T17:30', 'reason', 'They came at half past five'));
select pg_temp.door('CfSupport', 'staff_do', 'step_fix', jsonb_build_object('id', (select id from K), 'step', 'check_out', 'op', 'set', 'at', (current_date - 1) || 'T10:15', 'reason', 'They left on time, nobody wrote it down'));
select test.eq('both steps are recorded at the time they happened', (select status || ':' || to_char(checked_in_at at time zone 'America/Toronto', 'HH24:MI') || ':' || to_char(checked_out_at at time zone 'America/Toronto', 'HH24:MI') from app.booking where id = (select id from K)), 'checked_out:17:30:10:15');
select pg_temp.door('CfSupport', 'staff_do', 'step_fix', jsonb_build_object('id', (select id from K), 'step', 'check_out', 'op', 'set', 'day', current_date - 1, 'time', '10:15 a.m.', 'reason', 'A day and a time, as the form sends it'));
select test.throws('a day with no time is asked for again', $$select pg_temp.door('CfOps', 'staff_do', 'step_fix', jsonb_build_object('id', (select id from K), 'step', 'check_out', 'op', 'set', 'day', current_date - 1, 'time', '', 'reason', 'No time typed'))$$, 'the day and the time');
select test.throws('never in the future', $$select pg_temp.door('CfOps', 'staff_do', 'step_fix', jsonb_build_object('id', (select id from K), 'step', 'check_out', 'op', 'set', 'at', (current_date + 1) || 'T10:15', 'reason', 'A wrong day typed'))$$, 'still to come');
select test.throws('never before the check-in', $$select pg_temp.door('CfOps', 'staff_do', 'step_fix', jsonb_build_object('id', (select id from K), 'step', 'check_out', 'op', 'set', 'at', (current_date - 3) || 'T10:15', 'reason', 'A wrong day typed'))$$, 'after the check-in');
select pg_temp.door('CfOps', 'staff_do', 'step_fix', jsonb_build_object('id', (select id from K), 'step', 'check_out', 'op', 'undo', 'reason', 'The guest is still there'));
select test.eq('the check-out is taken back', (select status || ':' || (checked_out_at is null) from app.booking where id = (select id from K)), 'checked_in:true');
select test.eq('nobody was written to, and no late notice or fee can follow', pg_temp.told() || ':' || (select count(*) from app.booking_moment where booking_id = (select id from K) and moment in ('late_check_out', 'late_check_out_fee', 'check_out_due')), '0:0:0:3');
create temp table N1 as select id from app.notice;
create temp table T1 as select app.tick_operations() as j;
select test.eq('the next job sends none either', (select (j::text like '%' || (select number from app.booking where id = (select id from K)) || '%') from T1) || ':' || (select count(*) from app.stay_charge where booking_id = (select id from K)) || ':' || (select count(*) from app.notice where customer_id = (select customer_id from app.booking where id = (select id from K)) and id not in (select id from N1)), 'false:0:0');
select test.eq('every change is kept with its reason', (select count(*) from app.audit_log where action = 'step_fix' and subject = (select id::text from K)) || ':' || (select count(*) from app.booking_note where booking_id = (select id from K) and body like '%. Why: %'), '5:5');
update app.booking set status = 'checked_out', checked_out_at = now() where id = (select id from K);
update app.turnover set status = 'done', done_at = now() where booking_id = (select id from K);
select test.throws('a stay that is cleaned keeps its check-out', $$select pg_temp.door('CfOps', 'staff_do', 'step_fix', jsonb_build_object('id', (select id from K), 'step', 'check_out', 'op', 'undo', 'reason', 'The guest is still there'))$$, 'already cleaned');

-- ---------------------------------------------------------------- the cover
create function pg_temp.photo(n integer, k text) returns uuid language sql as $$ select (app.listing_photo_put(pg_temp.lid(n), jsonb_build_object('key', 'listings/cf/' || k || '.jpg', 'content_type', 'image/jpeg', 'bytes', 1000), test.id('staff:CfOps'), null) ->> 'id')::uuid $$;
create temp table P as select k, pg_temp.photo(4, 'photo-' || k) as id from unnest(array['a', 'b', 'c']) k;
update app.listing_photo set std_status = 'working' where id in (select id from P);
create function pg_temp.done(p_k text, p_score numeric) returns void language sql as $$ select app.photo_std_done(jsonb_build_object('id', (select id from P where k = p_k), 'std_key', 'listings/cf/std-' || p_k || '.jpg', 'score', p_score)) $$;
create function pg_temp.cover() returns text language sql as $$ select k from P join app.listing_photo f on f.id = P.id where f.is_cover $$;
select pg_temp.done('a', 40); select pg_temp.done('b', 90);
select test.eq('the cover waits until every photo is ready', pg_temp.cover(), 'a');
select pg_temp.done('c', 70);
select test.eq('then the best measured photo is the cover', pg_temp.cover() || ':' || (select images ->> 0 = '/api/photos/' || (select id from P where k = 'b') from app.listing where id = pg_temp.lid(4)), 'b:true');
select pg_temp.door('CfOps', 'staff_do', 'photo_change', jsonb_build_object('listing_id', pg_temp.lid(4), 'photo_id', (select id from P where k = 'a'), 'action', 'cover'));
select app.cover_pick(pg_temp.lid(4));
select test.eq('a cover that a person chose stays', pg_temp.cover() || ':' || (pg_temp.door('CfOps', 'staff_read', 'listing_review', jsonb_build_object('id', pg_temp.lid(4))) ->> 'cover_auto'), 'a:false');
select pg_temp.door('CfOps', 'staff_do', 'photo_change', jsonb_build_object('listing_id', pg_temp.lid(4), 'photo_id', (select id from P where k = 'a'), 'action', 'best'));
select test.eq('and the pick can be asked for again', pg_temp.cover(), 'b');

-- ---------------------------------------------------------------- owner terms
create temp table W (n text primary key, id uuid, s text, customer uuid);
create function pg_temp.owner(p_n text) returns uuid language plpgsql as $$
declare c uuid; o uuid;
begin
  insert into app.customer (email, name) values ('cf-owner-' || p_n || '@example.test', 'Owner ' || p_n) returning id into c;
  insert into app.owner (customer_id, status) values (c, 'active') returning id into o;
  insert into W values (p_n, o, pg_temp.session(c), c);
  return o;
end $$;
select pg_temp.owner('flat'), pg_temp.owner('tier'), pg_temp.owner('other');
create function pg_temp.own(p_n text) returns uuid language sql as $$ select id from W where n = p_n $$;
update app.listing set owner_id = pg_temp.own('flat') where slug in ('cf-5', 'cf-6');
update app.listing set owner_id = pg_temp.own('tier') where slug in ('cf-7', 'cf-8');
create function pg_temp.m(k integer) returns date language sql as $$ select (date_trunc('month', current_date) + make_interval(months => k))::date $$;
update app.listing_live set from_day = pg_temp.m(-3) where listing_id in (select id from app.listing where slug in ('cf-5', 'cf-7', 'cf-8'));
create function pg_temp.send(p_n text, p jsonb) returns uuid language sql as $$ select (pg_temp.door('CfSales', 'staff_do', 'agreement_send', jsonb_build_object('owner_id', pg_temp.own(p_n)) || p) ->> 'id')::uuid $$;
create function pg_temp.sign(p_n text, p_id uuid) returns void language sql as $$
  select app.owner_agreement_sign((select s from W where n = p_n), a.token, 'Owner ' || p_n, true, a.document_sha256, 'ip', 'data:image/png;base64,' || rpad('iVBORw0KGgo', 400, 'A')) from app.party_agreement a where a.id = p_id $$;
-- the terms before: 20%
select pg_temp.sign('flat', pg_temp.send('flat', '{"fee_pct": "20"}'));
select test.eq('an agreement with no plan is the percent, as before', app.owner_fee_at(pg_temp.own('flat'), pg_temp.lid(5), current_date), 20::numeric);
select test.throws('terms of their own need a reason', $$select pg_temp.send('flat', '{"plan": "flat", "monthly": "300"}')$$, 'Write why');
select test.throws('a month that has passed cannot get new terms', format($$select pg_temp.send('flat', '{"plan": "flat", "monthly": "300", "reason": "A long lease", "starts": "%s"}')$$, pg_temp.m(-1)), 'this month or later');
select test.throws('steps start at one place', $$select pg_temp.send('tier', '{"plan": "tiers", "tiers": "2: 30, 3: 20", "reason": "Many places"}')$$, 'starts at 1');
create temp table F as select pg_temp.send('flat', jsonb_build_object('plan', 'flat', 'monthly', '300', 'fee_pct', '5', 'reason', 'A long lease', 'starts', pg_temp.m(0))) as id;
select test.ok('the owner reads the amount and the first day in the text they sign', (select document like '%The owner pays BOOOK $300.00 each month for each place that is live with BOOOK in that month%BOOOK also keeps 5\% of the nightly revenue%This starts on%' and document not like '%keeps 20\%%' from app.party_agreement where id = (select id from F)));
select pg_temp.sign('flat', (select id from F));
select test.eq('months before keep 20%, this month has 5%', app.owner_fee_at(pg_temp.own('flat'), pg_temp.lid(5), pg_temp.m(0) - 1) || ':' || app.owner_fee_at(pg_temp.own('flat'), pg_temp.lid(5), pg_temp.m(0)), '20.00:5.00');
select test.eq('and no flat amount for a month before', app.owner_monthly(pg_temp.own('flat'), pg_temp.m(-1)), '[]'::jsonb);
-- by hand for this month: a 2 night stay of $200.00 at 5% is $10.00, two live places at $300.00 is $600.00. 200 - 10 - 600 = -$410.00
create temp table FS as select pg_temp.past(5, greatest(pg_temp.m(0) - 1, current_date - 2), 2, 'checked_out') as id;
update app.booking set check_out = pg_temp.m(0), check_in = pg_temp.m(0) - 2 where id = (select id from FS);
create temp table ST as select app.statement_build(pg_temp.own('flat'), pg_temp.m(0)) as id;
select test.eq('the statement counts both', (select stays_cents || ':' || fee_cents || ':' || net_cents || ':' || jsonb_array_length(monthly) from app.owner_statement where id = (select id from ST)), '20000:61000:-41000:2');
select pg_temp.door('CfFina', 'staff_do', 'statement_send', jsonb_build_object('id', (select id from ST)));
select test.eq('the owner sees each flat amount', (select jsonb_array_length(app.owner_statement((select s from W where n = 'flat'), (select id from ST)) -> 'monthly')), 2);
select test.eq('the year counts it under its place', (select sum((x ->> 'fee_cents')::integer) from jsonb_array_elements(app.owner_year((select s from W where n = 'flat'), extract(year from current_date)::integer) -> 'properties') x), 61000::bigint);
select test.throws('a sent statement never changes', $$update app.owner_statement set monthly = '[]' where id = (select id from ST)$$, 'cannot be changed');
select app.ledger_extra_post('monthly:' || id, 52, id::text) from ST;
select test.eq('the books take it from what the owner is owed', (select string_agg(account_code || ' ' || debit_cents || '/' || credit_cents, ', ' order by account_code) from app.journal_line l join app.journal j on j.id = l.journal_id where j.source_key = 'monthly:' || (select id from ST)), '2000 60000/0, 4200 0/60000');
select pg_temp.door('CfFina', 'staff_do', 'statement_void', jsonb_build_object('id', (select id from ST), 'reason', 'A test of a void'));
select test.eq('a void puts it back', (select string_agg(k, ',') from app.ledger_extra_due(1000) where i = (select id::text from ST)), 'monthly_void:' || (select id from ST));
create temp table ST2 as select app.statement_build(pg_temp.own('flat'), pg_temp.m(0)) as id;
select test.eq('made again, it counts the same', (select net_cents from app.owner_statement where id = (select id from ST2)), -41000);
-- back to a percent next month: this month stays flat
select pg_temp.sign('flat', pg_temp.send('flat', jsonb_build_object('fee_pct', '20', 'starts', pg_temp.m(1))));
select test.eq('ending the terms leaves this month as it was', app.owner_fee_at(pg_temp.own('flat'), pg_temp.lid(5), pg_temp.m(0)) || ':' || jsonb_array_length(app.owner_monthly(pg_temp.own('flat'), pg_temp.m(0))) || ':' || app.owner_fee_at(pg_temp.own('flat'), pg_temp.lid(5), pg_temp.m(1)) || ':' || jsonb_array_length(app.owner_monthly(pg_temp.own('flat'), pg_temp.m(1))), '5.00:2:20.00:0');
-- a newer percent with no month typed: months before it keep their terms
select pg_temp.sign('flat', pg_temp.send('flat', '{"fee_pct": "18"}'));
select test.eq('it starts this month and leaves last month alone', app.owner_fee_at(pg_temp.own('flat'), pg_temp.lid(5), pg_temp.m(-1)) || ':' || app.owner_fee_at(pg_temp.own('flat'), pg_temp.lid(5), pg_temp.m(0)), '20.00:18.00');
-- by how many places were live in the month
select pg_temp.sign('tier', pg_temp.send('tier', '{"plan": "tiers", "tiers": "1: 30, 2: 25, 5: 20", "reason": "Many places"}'));
select test.eq('two live places: the second step', app.owner_fee_at(pg_temp.own('tier'), pg_temp.lid(7), pg_temp.m(0)), 25::numeric);
select test.ok('the steps are in the words they sign', (select document like '%30\% with 1 place, 25\% with 2 to 4 places, 20\% with 5 or more places.%' from app.party_agreement where owner_id = pg_temp.own('tier')));
update app.listing set status = 'hidden' where slug = 'cf-8';
select test.eq('a place taken off this month still counts for it, and not for the next', app.owner_fee_at(pg_temp.own('tier'), pg_temp.lid(7), pg_temp.m(0)) || ':' || app.owner_fee_at(pg_temp.own('tier'), pg_temp.lid(7), pg_temp.m(1)), '25:30');
select test.eq('staff and the owner read the terms in words', (pg_temp.door('CfSales', 'staff_read', 'owner', jsonb_build_object('id', pg_temp.own('tier'))) #>> '{agreements,0,fee_words}') like '30% from 1 place, 25% from 2 places, 20% from 5 places, from %', true);

-- ---------------------------------------------------------------- an owner's files
update app.customer set phone = null where id = (select customer from W where n = 'other');
update app.listing set owner_id = pg_temp.own('other') where slug = 'cf-9';
create function pg_temp.file(p_n text, k text, p jsonb) returns uuid language sql as $$
  select (app.owner_file_add((select s from W where n = p_n), jsonb_build_object('key', 'owner-files/cf/' || k || '.pdf', 'content_type', 'application/pdf', 'bytes', 1000) || p) ->> 'id')::uuid $$;
select test.throws('insurance needs its last day', $$select pg_temp.file('other', 'ins-0', '{"kind": "insurance"}')$$, 'the day the insurance ends');
select test.throws('a file that has ended is not taken', $$select pg_temp.file('other', 'ins-0', jsonb_build_object('kind', 'insurance', 'expires_on', current_date - 1))$$, 'has passed');
select test.throws('never for a place of another owner', $$select pg_temp.file('other', 'ins-0', jsonb_build_object('kind', 'ownership', 'listing_id', pg_temp.lid(5)))$$, '');
create temp table D as select pg_temp.file('other', 'ins-1', jsonb_build_object('kind', 'insurance', 'expires_on', current_date + 20, 'listing_id', pg_temp.lid(9))) as id;
select test.eq('staff get one To do that opens that file', (select count(*) || ':' || min(url) || ':' || min(role) from app.todo where ref = 'ownerdoc:' || (select id from D) and done_at is null), (select '1:/staff/owners/' || pg_temp.own('other') || '?on=' || id || '#files:operations' from D));
select test.throws('Sales do not open the file', $$select pg_temp.door('CfSales', 'staff_read', 'file', jsonb_build_object('id', (select id from D)))$$, 'role');
create temp table DF as select pg_temp.door('CfOps', 'staff_read', 'file', jsonb_build_object('id', (select id from D))) ->> 'key' as k;
select test.eq('Operations do, and it is logged', (select k from DF) || ':' || (select count(*) from app.audit_log where action = 'owner_document.view' and subject = (select id::text from D)), 'owner-files/cf/ins-1.pdf:1');
select test.eq('another owner does not', app.owner_file((select s from W where n = 'flat'), (select id from D)), null);
select test.throws('sent back only with what is missing', $$select pg_temp.door('CfOps', 'staff_do', 'owner_document_review', jsonb_build_object('id', (select id from D), 'decision', 'return'))$$, 'what is missing');
select pg_temp.door('CfOps', 'staff_do', 'owner_document_review', jsonb_build_object('id', (select id from D), 'decision', 'return', 'reason', 'The second page is missing'));
select test.eq('the owner reads the reason, once, on the file', (select count(*) || ':' || min(url) || ':' || min(body) from app.notice where code = 'owner_document_returned' and customer_id = (select customer from W where n = 'other')), (select '1:/owner/documents?on=' || id || '#files:The second page is missing' from D));
select app.owner_file_remove((select s from W where n = 'other'), jsonb_build_object('id', (select id from D)));
select test.eq('and it is in the audit log', (select count(*) || ':' || min(detail ->> 'kind') from app.audit_log where action = 'owner_document.removed' and subject = (select id::text from D)), '1:insurance');
select test.eq('a file taken back leaves the store too', (select count(*) from app.supply_file_gone where storage_key = 'owner-files/cf/ins-1.pdf'), 1::bigint);
create temp table D2 as select pg_temp.file('other', 'ins-2', jsonb_build_object('kind', 'insurance', 'expires_on', current_date + 20, 'listing_id', pg_temp.lid(9))) as id;
select pg_temp.door('CfOps', 'staff_do', 'owner_document_review', jsonb_build_object('id', (select id from D2), 'decision', 'approve'));
select test.throws('an approved file stays on record', $$select app.owner_file_remove((select s from W where n = 'other'), jsonb_build_object('id', (select id from D2)))$$, 'stays on record');
select app.carry_rounds(now(), false); select app.carry_rounds(now(), false);
select test.eq('one To do before it ends, and nobody else is written to', (select count(*) || ':' || min(due - current_date) from app.todo where ref like 'ownerdocend:' || (select id from D2) || ':%' and done_at is null) || ':' || ((select count(*) from app.notice where code like 'owner_document%') ), '1:20:1');
create temp table D3 as select pg_temp.file('other', 'ins-3', jsonb_build_object('kind', 'insurance', 'expires_on', current_date + 385, 'listing_id', pg_temp.lid(9))) as id;
select pg_temp.door('CfOps', 'staff_do', 'owner_document_review', jsonb_build_object('id', (select id from D3), 'decision', 'approve'));
select app.owner_docs_ending();
select test.eq('the new one closes it', (select count(*) from app.todo where ref like 'ownerdocend:%' and done_at is null and url like '%' || pg_temp.own('other') || '%'), 0::bigint);
select app.account_delete((select s from W where n = 'other'));
select test.eq('a deleted account leaves no file', (select count(*) from app.owner_document where owner_id = pg_temp.own('other')) || ':' || (select count(*) from app.supply_file_gone where storage_key like 'owner-files/cf/%'), '0:3');

-- ---------------------------------------------------------------- addresses
select test.eq('with nothing loaded there is nothing to suggest', app.address_search('65 front'), '[]'::jsonb);
insert into app.ca_address (province, num, street, unit, city, postal) values ('ON', '65', 'Sample St W', null, 'Toronto', 'M5J 1E6'), ('ON', '65', 'Sample St W', '4', 'Toronto', 'M5J 1E6'), ('ON', '65', 'Sampler Rd', null, 'Elsewhere', null), ('ON', '650', 'Other Ave', null, 'Toronto', null);
select test.eq('one line for a building, however the street is typed', (select jsonb_agg(x ->> 'label') from jsonb_array_elements(app.address_search('65 SAMPLE Street West')) x), '["65 Sample St W, Toronto, ON M5J 1E6"]'::jsonb);
select test.eq('the city comes with it when we serve it', (select string_agg(coalesce(x ->> 'city_id', 'none'), ',') from jsonb_array_elements(app.address_search('65 sampl')) x), 'toronto,none');
select test.eq('a word alone suggests nothing', app.address_search('sample'), '[]'::jsonb);
delete from app.ca_address;

update app.setting s set value = k.value from keep k where k.key = s.key and s.value is distinct from k.value;
