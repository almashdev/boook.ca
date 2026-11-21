-- R4 close: the staff assistant (cap, log, guide sources) and the Drive photo import (folder link, one at a time, photos in order).
select test.suite('r4 close');
select test.mk_staff('Asta', 'guest_support');
select test.mk_staff('Opal', 'operations');
select test.mk_staff('Adah', 'admin');
create function pg_temp.door(who text, call text, name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || who), 'aal2', call, name, p) $$;

-- the assistant
insert into app.guide_section (portal, sort, slug, kind, title, blurb, body_md, html) values ('staff', 990, 'deposit-test', 'reference', 'Deposit holds test', 'Release the deposit hold after the turnover photos are in.', 'Finance releases the hold.', '<p>x</p>')
  on conflict do nothing;
create temp table a1 as select app.assistant_ask(jsonb_build_object('staff_id', test.id('staff:Asta'), 'question', 'how do I release a deposit hold', 'route', '/staff/requests/[id]')) as j;
select test.ok('the question finds the guide section', (select j -> 'sources' from a1) @> '[{"slug": "deposit-test"}]');
select test.eq('the question is logged', (select count(*) from app.assistant_ask where staff_id = test.id('staff:Asta')), 1::bigint);
select app.assistant_helpful(jsonb_build_object('staff_id', test.id('staff:Opal'), 'id', (select j ->> 'id' from a1), 'helpful', true));
select test.ok('only the asker rates the answer', (select helpful is null from app.assistant_ask where id = (select (j ->> 'id')::bigint from a1)));
select app.assistant_helpful(jsonb_build_object('staff_id', test.id('staff:Asta'), 'id', (select j ->> 'id' from a1), 'helpful', true));
select test.ok('the asker rated it', (select helpful from app.assistant_ask where id = (select (j ->> 'id')::bigint from a1)));
select test.throws('an empty question is refused', format($$select app.assistant_ask('{"staff_id":"%s","question":" "}')$$, test.id('staff:Asta')), 'few words');
select test.throws('a stranger cannot ask', $$select app.assistant_ask(jsonb_build_object('staff_id', gen_random_uuid(), 'question', 'hello there'))$$, 'do not have access');
update app.setting set value = '{"on": true, "per_day": 2}' where key = 'assistant';
select app.assistant_ask(jsonb_build_object('staff_id', test.id('staff:Asta'), 'question', 'second one'));
select test.throws('the daily cap holds', format($$select app.assistant_ask('{"staff_id":"%s","question":"third one"}')$$, test.id('staff:Asta')), 'limit');
update app.setting set value = '{"on": false, "per_day": 60}' where key = 'assistant';
select test.throws('switched off, it says so', format($$select app.assistant_ask('{"staff_id":"%s","question":"anything"}')$$, test.id('staff:Opal')), 'switched off');
update app.setting set value = '{"on": true, "per_day": 60}' where key = 'assistant';
select test.ok('the Admin reads what was asked', jsonb_array_length(pg_temp.door('Adah', 'admin_read', 'assistant', '{}') -> 'asks') >= 2);
select test.throws('staff cannot read the log', $$select pg_temp.door('Asta', 'admin_read', 'assistant', '{}')$$, 'administrators');

-- the Drive import
insert into app.listing (slug, category, title, location_label, city_id, price_cents, price_unit, property_type, max_guests) values ('drive-test-loft', 'property', 'Drive Test Loft', 'Downtown', 'toronto', 15000, 'night', 'loft', 2);
select test.eq('a folder link gives the folder id', app.drive_folder_id('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp?usp=sharing'), '1AbCdEfGhIjKlMnOp');
select test.eq('an open link gives the id', app.drive_folder_id('https://drive.google.com/open?id=1AbCdEfGhIjKlMnOp'), '1AbCdEfGhIjKlMnOp');
select test.ok('anything else gives nothing', app.drive_folder_id('https://example.test/x y') is null);
select test.throws('guest support cannot import', format($$select pg_temp.door('Asta', 'staff_do', 'drive_import', '{"listing_id":"%s","link":"1AbCdEfGhIjKlMnOp"}')$$, (select id from app.listing where slug = 'drive-test-loft')), 'role');
select test.throws('a bad link is refused in plain words', format($$select pg_temp.door('Opal', 'staff_do', 'drive_import', '{"listing_id":"%s","link":"hello"}')$$, (select id from app.listing where slug = 'drive-test-loft')), 'shared Google Drive folder');
select pg_temp.door('Opal', 'staff_do', 'drive_import', jsonb_build_object('listing_id', (select id from app.listing where slug = 'drive-test-loft'), 'link', 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp'));
select test.throws('one import at a time a property', format($$select pg_temp.door('Opal', 'staff_do', 'drive_import', '{"listing_id":"%s","link":"1AbCdEfGhIjKlMnOp"}')$$, (select id from app.listing where slug = 'drive-test-loft')), 'already running');
create temp table dj as select app.drive_import_take() as j;
select test.eq('the tick takes it', (select j ->> 'folder_id' from dj), '1AbCdEfGhIjKlMnOp');
select app.drive_import_photo(jsonb_build_object('id', (select j ->> 'id' from dj), 'key', 'listings/drive-test/a.jpg', 'content_type', 'image/jpeg', 'bytes', 100));
select app.drive_import_photo(jsonb_build_object('id', (select j ->> 'id' from dj), 'key', 'listings/drive-test/b.jpg', 'content_type', 'image/jpeg', 'bytes', 100));
select test.eq('the first photo becomes the cover', (select storage_key from app.listing_photo where listing_id = (select id from app.listing where slug = 'drive-test-loft') and is_cover), 'listings/drive-test/a.jpg');
select test.eq('they keep the folder order', (select string_agg(storage_key, ',' order by sort) from app.listing_photo where listing_id = (select id from app.listing where slug = 'drive-test-loft')), 'listings/drive-test/a.jpg,listings/drive-test/b.jpg');
select test.eq('the end tells who started it', (select app.drive_import_end(jsonb_build_object('id', j ->> 'id', 'found', 2)) ->> 'imported' from dj), '2');
select test.eq('it is done', (select status from app.drive_import where id = (select (j ->> 'id')::uuid from dj)), 'done');
select test.throws('a finished import takes no more photos', format($$select app.drive_import_photo('{"id":"%s","key":"listings/drive-test/c.jpg","content_type":"image/jpeg","bytes":1}')$$, (select j ->> 'id' from dj)), 'not running');
select test.eq('staff read the imports of a property', jsonb_array_length(pg_temp.door('Opal', 'staff_read', 'drive_imports', jsonb_build_object('listing_id', (select id from app.listing where slug = 'drive-test-loft')))), 1);
