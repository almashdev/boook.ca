-- 0096: photo edits. Who may edit, the uploaded file is kept, the edit is shown, Undo and Remove leave no broken link.
select test.suite('photo edit');
select test.mk_staff('Edna', 'operations');
select test.mk_staff('Sal', 'sales');
create function pg_temp.session(p_email text) returns text language plpgsql as $$
declare v text := md5(random()::text) || md5(random()::text); c uuid;
begin
  insert into app.customer (kind, name, email) values ('owner', 'Test Owner', p_email) returning id into c;
  insert into app.owner (customer_id) values (c);
  insert into app.customer_session (token_hash, customer_id, expires_at) values (app.token_hash(v), c, now() + interval '1 day');
  return v;
end $$;
create temp table s as select pg_temp.session('edit.one@example.test') as mine, pg_temp.session('edit.two@example.test') as other;
create temp table l as select (app.owner_property_add((select mine from s), '{"address":"5 Edit Street","city_id":"toronto","property_type":"condo"}') ->> 'id')::uuid as id;
select app.owner_photo_add((select mine from s), jsonb_build_object('listing_id', (select id from l), 'key', 'listings/edit-test/a.jpg', 'content_type', 'image/png', 'bytes', 1000));
create function pg_temp.ph() returns uuid language sql as $$ select id from app.listing_photo where listing_id = (select id from l) $$;
create function pg_temp.arg(p_from text, p_name text) returns jsonb language sql as $$
  select jsonb_build_object('listing_id', (select id from l), 'photo_id', pg_temp.ph(), 'from', p_from, 'key', 'listings/' || (select id from l) || '/edit-' || p_name || '.jpg') $$;
create function pg_temp.shown() returns text language sql as $$ select app.photo_get(pg_temp.ph(), (select mine from s)) ->> 'key' $$;
select test.throws('another owner cannot edit', format($$select app.owner_photo_edit(%L, pg_temp.arg('listings/edit-test/a.jpg', 'x'))$$, (select other from s)), 'not');
select test.throws('Sales cannot edit', format($$select app.door(%L, 'aal2', 'staff_do', 'photo_edit', pg_temp.arg('listings/edit-test/a.jpg', 'x'))$$, test.id('staff:Sal')), 'role does not allow');
select app.owner_photo_edit((select mine from s), pg_temp.arg('listings/edit-test/a.jpg', 'one'));
select test.eq('the edit is shown', pg_temp.shown(), 'listings/' || (select id from l) || '/edit-one.jpg');
select test.eq('the uploaded file is kept', (select storage_key from app.listing_photo where id = pg_temp.ph()), 'listings/edit-test/a.jpg');
select test.ok('the public image list shows it under a new address', (select images ->> 0 from app.listing where id = (select id from l)) like '/api/photos/' || pg_temp.ph() || '?v=%');
select test.throws('an edit of a picture no longer shown is refused', $$select app.owner_photo_edit((select mine from s), pg_temp.arg('listings/edit-test/a.jpg', 'late'))$$, 'changed');
select test.eq('staff edit again and the earlier edit is handed back to delete',
  app.door(test.id('staff:Edna'), 'aal2', 'staff_do', 'photo_edit', pg_temp.arg(pg_temp.shown(), 'two')) ->> 'removed_key', 'listings/' || (select id from l) || '/edit-one.jpg');
select test.eq('undo hands back the edit', app.owner_photo_change((select mine from s), jsonb_build_object('listing_id', (select id from l), 'photo_id', pg_temp.ph(), 'action', 'undo')) ->> 'removed_key', 'listings/' || (select id from l) || '/edit-two.jpg');
select test.eq('undo shows the original again', pg_temp.shown(), 'listings/edit-test/a.jpg');
select app.owner_photo_edit((select mine from s), pg_temp.arg(pg_temp.shown(), 'three'));
update app.listing_photo set std_key = 'listings/edit-test/std.jpg' where id = pg_temp.ph();
select test.eq('removing an edited photo hands back every file it had',
  (select (j ->> 'removed_key') || ' ' || (j ->> 'removed_edit') || ' ' || (j ->> 'removed_std') from (select app.owner_photo_change((select mine from s), jsonb_build_object('listing_id', (select id from l), 'photo_id', pg_temp.ph(), 'action', 'remove')) as j) x),
  'listings/edit-test/a.jpg listings/' || (select id from l) || '/edit-three.jpg listings/edit-test/std.jpg');
select test.eq('and no image link is left', (select images from app.listing where id = (select id from l)), '[]'::jsonb);
