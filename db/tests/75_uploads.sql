-- 0192: photos sent behind the person. The kit's own rules of a key, then this site's: another account never reaches a file, a save
-- never counts without its photos, a file no save used goes, and photos of a place keep the order they were picked in.
\ir ../../node_modules/@almash/kit/src/sql/tests/46_uploads.sql
set timezone to 'America/Toronto';
select test.suite('uploads');
create temp table keep_up as select key, value from app.setting;
update app.setting set value = 'true' where key = 'guest_id_required';
select test.mk_staff('UpAdmin', 'admin');
select test.mk_staff('UpFina', 'finance');
select test.mk_staff('UpOps', 'operations');
create function pg_temp.session(p_customer uuid) returns text language plpgsql as $$
declare v text := md5(random()::text) || md5(random()::text);
begin insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash(v), p_customer, now() + interval '1 day'); return v; end $$;
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests) values ('up-1', 'property', 'Upload Place', 'Downtown', 'toronto', 10000, 'night', 'condo', 2);
create function pg_temp.stay(p_in date, p_who text) returns uuid language plpgsql as $$
declare v uuid; o uuid; v_total integer;
begin
  v := (app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'up-1', 'check_in', p_in, 'check_out', p_in + 5, 'guests', 1, 'name', 'Upload Guest', 'email', p_who || '@example.test'), 'visitor-' || p_who || '-01', 'rk-' || p_who) ->> 'booking_id')::uuid;
  o := (app.offer_make(v, test.id('staff:UpFina')) ->> 'offer_id')::uuid;
  update app.offer set status = 'accepted', accepted_at = now() where id = o returning total_cents into v_total;
  update app.booking set status = 'accepted', signed_at = now(), total_cents = v_total where id = v;
  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, settled_at) values (v, 'stay', 'etransfer', v_total, 'succeeded', 'manual', now());
  perform app.booking_settle(v);
  return v;
end $$;
create temp table two as select id, n from (values (pg_temp.stay(current_date + 3, 'up-ann'), 'ann'), (pg_temp.stay(current_date + 20, 'up-ben'), 'ben')) x(id, n);
create temp table A as select k.id, k.number, k.customer_id::text as who, pg_temp.session(k.customer_id) as s from app.booking k join two t using (id) where t.n = 'ann';
create temp table B as select k.id, k.number, k.customer_id::text as who, pg_temp.session(k.customer_id) as s from app.booking k join two t using (id) where t.n = 'ben';
create function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000e0' || lpad(n::text, 2, '0'))::uuid $$;
create function pg_temp.held(p_who text, n int, p_key text) returns void language sql as $$
  select app.upload_claim(p_who, 'stay-file', pg_temp.u(n)); select app.upload_done(p_who, 'stay-file', pg_temp.u(n), jsonb_build_object('key', p_key, 'content_type', 'image/jpeg', 'bytes', 10)); $$;

-- 1. whose file it is
select test.lives('the guest may send their ID for their own stay', $$select app.account_file_ok(s, number, 'id') from A$$);
select test.throws('never for the stay of someone else', $$select app.account_file_ok((select s from A), (select number from B), 'id')$$, 'not in your account');
select test.throws('nor without a session', $$select app.account_file_ok('x', (select number from A), 'issue')$$, 'Sign in');
select pg_temp.held(who, 1, 'issues/' || number || '/a.jpg'), pg_temp.held(who, 2, 'guest-id/' || number || '/b.jpg') from A;
select test.eq('the account that sent a file finds it by its key', (select app.upload_taken(who, jsonb_build_array(pg_temp.u(1), pg_temp.u(2))) -> 1 ->> 'key' like 'guest-id/%' from A), true);
select test.eq('another account finds nothing under the same key', (select jsonb_array_length(app.upload_taken(who, jsonb_build_array(pg_temp.u(1)))) from B), 0);

-- 2. photos join the report they are of, once, for its own guest only
create temp table I as select (app.account_issue_add(s, number, '{"category":"wifi","body":"The wifi password does not work."}') ->> 'id')::uuid as id from A;
create function pg_temp.f(k text) returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('key', k, 'content_type', 'image/jpeg', 'bytes', 10)) $$;
select test.throws('another account cannot add a photo to the report', $$select app.account_issue_photos((select s from B), (select id from I), pg_temp.f('issues/x/a.jpg'))$$, 'was not found');
select test.throws('only a photo sent for a report', $$select app.account_issue_photos((select s from A), (select id from I), pg_temp.f('guest-id/x/a.jpg'))$$, 'did not arrive');
select app.account_issue_photos(s, (select id from I), pg_temp.f('issues/' || number || '/a.jpg')) from A;
select test.eq('the photo is on the report', (select count(*)::int from app.stay_file where issue_id = (select id from I)), 1);
select test.eq('and its key says it is used', (select app.upload_taken(who, jsonb_build_array(pg_temp.u(1))) -> 0 ->> 'used' from A), 'true');
select test.throws('six photos a report', $$select app.account_issue_photos((select s from A), (select id from I), (select jsonb_agg(jsonb_build_object('key', 'issues/x/' || n, 'content_type', 'image/jpeg', 'bytes', 1)) from generate_series(1, 6) n))$$, '6 photos');

-- 3. a file no save used
select test.eq('nothing goes while its save may still come', app.uploads_sweep(), 0);
update app.upload_receipt set created_at = now() - interval '25 hours' where place = 'stay-file';
select test.eq('an ID nobody sent goes after a day, a used photo stays', app.uploads_sweep(), 1);
select test.ok('its file is queued to be deleted', exists (select from app.supply_file_gone where storage_key like 'guest-id/%/b.jpg'));
select pg_temp.held(who, 3, 'charges/x/c.jpg') from B;
select test.eq('an account that goes takes its files with it', (select app.uploads_sweep(who) from B), 1);

-- a picture of a bug report (0200): kept once its report names it, gone after eight days when none does
create function pg_temp.shot(n int) returns jsonb language sql as $$ select jsonb_build_object('path', format('bug-reports/%s/%s.jpg', pg_temp.u(90), pg_temp.u(90 + n)), 'mime', 'image/jpeg', 'bytes', 1, 'kind', 'upload') $$;
insert into app.upload_receipt (owner, place, key, answer) select test.id('staff:UpFina')::text, 'bug-shot', pg_temp.u(90 + n)::uuid, jsonb_build_object('shot', pg_temp.shot(n)) from generate_series(1, 2) n;
select app.door(test.id('staff:UpFina'), 'aal2', 'staff_do', 'bug_report_send', jsonb_build_object('id', pg_temp.u(90), 'severity', 'annoying', 'page_path', '/staff', 'happened', 'The page of statements stays white after the update', 'screenshots', jsonb_build_array(pg_temp.shot(1))));
select test.eq('pictures wait for their report', app.uploads_sweep(), 0);
update app.upload_receipt set created_at = now() - interval '9 days' where place = 'bug-shot';
select test.eq('one that no report names goes', app.uploads_sweep(), 1);
select test.ok('the other stays', exists (select from app.supply_file_gone where storage_key = pg_temp.shot(2) ->> 'path') and not exists (select from app.supply_file_gone where storage_key = pg_temp.shot(1) ->> 'path'));

-- 4. the order photos were picked in
create temp table L as select id from app.listing where slug = 'up-1';
create function pg_temp.add(p_staff text, n int) returns jsonb language sql as $$ select app.door(test.id('staff:' || p_staff), 'aal2', 'staff_do', 'photo_add', jsonb_build_object('listing_id', (select id from L), 'key', 'listings/up/' || p_staff || n, 'content_type', 'image/jpeg', 'bytes', 1, 'picked', n)) $$;
create function pg_temp.keys() returns text language sql as $$ select string_agg(substr(storage_key, 13) || case when is_cover then '*' else '' end, ' ' order by sort) from app.listing_photo where listing_id = (select id from L) $$;
select pg_temp.add('UpOps', 12), pg_temp.add('UpOps', 11), pg_temp.add('UpOps', 13);
select test.eq('photos that arrive in another order stand as picked, the first as cover', pg_temp.keys(), 'UpOps11* UpOps12 UpOps13');
select pg_temp.add('UpAdmin', 5);
select test.eq('someone else''s photos come after, and leave the cover', pg_temp.keys(), 'UpOps11* UpOps12 UpOps13 UpAdmin5');
select app.door(test.id('staff:UpOps'), 'aal2', 'staff_do', 'photo_change', jsonb_build_object('listing_id', (select id from L), 'photo_id', (select id from app.listing_photo where storage_key = 'listings/up/UpOps13'), 'action', 'cover'));
select pg_temp.add('UpOps', 1);
select test.eq('a cover chosen by hand stays', (select storage_key from app.listing_photo where listing_id = (select id from L) and is_cover), 'listings/up/UpOps13');
select test.eq('one cover', (select count(*)::int from app.listing_photo where listing_id = (select id from L) and is_cover), 1);

update app.setting t set value = k.value from keep_up k where k.key = t.key;
