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
select test.throws('never in the future', $$select pg_temp.door('CfOps', 'staff_do', 'step_fix', jsonb_build_object('id', (select id from K), 'step', 'check_out', 'op', 'set', 'at', (current_date + 1) || 'T10:15', 'reason', 'A wrong day typed'))$$, 'still to come');
select test.throws('never before the check-in', $$select pg_temp.door('CfOps', 'staff_do', 'step_fix', jsonb_build_object('id', (select id from K), 'step', 'check_out', 'op', 'set', 'at', (current_date - 3) || 'T10:15', 'reason', 'A wrong day typed'))$$, 'after the check-in');
select pg_temp.door('CfOps', 'staff_do', 'step_fix', jsonb_build_object('id', (select id from K), 'step', 'check_out', 'op', 'undo', 'reason', 'The guest is still there'));
select test.eq('the check-out is taken back', (select status || ':' || (checked_out_at is null) from app.booking where id = (select id from K)), 'checked_in:true');
select test.eq('nobody was written to, and no late notice or fee can follow', pg_temp.told() || ':' || (select count(*) from app.booking_moment where booking_id = (select id from K) and moment in ('late_check_out', 'late_check_out_fee', 'check_out_due')), '0:0:0:3');
create temp table T1 as select app.tick_operations() as j;
select test.eq('the next job sends none either', (select (j::text like '%' || (select number from app.booking where id = (select id from K)) || '%') from T1) || ':' || (select count(*) from app.stay_charge where booking_id = (select id from K)) || ':' || pg_temp.told(), 'false:0:0:0:0');
select test.eq('every change is kept with its reason', (select count(*) from app.audit_log where action = 'step_fix' and subject = (select id::text from K)) || ':' || (select count(*) from app.booking_note where booking_id = (select id from K) and body like '%. Why: %'), '4:4');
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

-- NEXT
update app.setting s set value = k.value from keep k where k.key = s.key and s.value is distinct from k.value;
