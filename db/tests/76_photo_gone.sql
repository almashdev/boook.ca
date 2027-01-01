-- 0258 REQ-129: a business photo that never comes is forgotten, one that works is not, and a bad minute costs nothing
select test.suite('photos that are gone');
insert into app.supply_business (source, source_id, slug, name, kinds, region, town, town_slug, website, site_state, site_photos, site_photos_url)
  select 'overture', 'photo-' || s, 'photo-' || s, 'Loon Boats ' || s, '{boat}', 'NU', 'Photoville', 'photoville', 'https://' || s || '-photo.example.test/', 'ok',
    array['https://' || s || '-photo.example.test/1.jpg', 'https://' || s || '-photo.example.test/2.jpg'], 'https://' || s || '-photo.example.test/' from unnest(array['a', 'b']) s;
create function pg_temp.said(p_url text, p_answer text, p_days integer) returns void language plpgsql as $$
begin for i in 1..p_days loop perform app.supply_photo_said(p_url, p_answer); update app.supply_photo_bad set last_at = last_at - interval '1 day', first_at = first_at - interval '1 day' where url = p_url; end loop; end $$;
create function pg_temp.photos(p text) returns integer language sql as $$ select cardinality(site_photos) from app.supply_business where source_id = 'photo-' || p $$;

select app.supply_photo_said('https://a-photo.example.test/1.jpg', 'gone') from generate_series(1, 20);
select test.eq('twenty looks in one day count once', pg_temp.photos('a'), 2);
update app.supply_photo_bad set last_at = now() - interval '1 day';
select pg_temp.said('https://a-photo.example.test/1.jpg', 'gone', 1);
select test.eq('gone twice is not enough', pg_temp.photos('a'), 2);
select app.supply_photo_said('https://a-photo.example.test/1.jpg', 'ok');
select pg_temp.said('https://a-photo.example.test/1.jpg', 'gone', 2);
select test.eq('one good answer starts the count again', pg_temp.photos('a'), 2);
select pg_temp.said('https://a-photo.example.test/1.jpg', 'gone', 1);
select test.eq('gone three times: the address is left out, the other photo stays', (select site_photos from app.supply_business where source_id = 'photo-a'), array['https://a-photo.example.test/2.jpg']);
select test.eq('another business keeps its photos', pg_temp.photos('b'), 2);
update app.supply_business set site_photos = array['https://a-photo.example.test/1.jpg', 'https://a-photo.example.test/2.jpg'] where source_id = 'photo-a';
select test.eq('read again, it does not come back', pg_temp.photos('a'), 1);
select pg_temp.said('https://b-photo.example.test/1.jpg', 'refused', 4);
select test.eq('turned away four times is not enough', pg_temp.photos('b'), 2);
select pg_temp.said('https://b-photo.example.test/1.jpg', 'refused', 1), pg_temp.said('https://b-photo.example.test/2.jpg', 'gone', 3);
select test.eq('with the last photo gone, the business counts as one without photos', (select site_photos::text || coalesce(site_photos_url, '') from app.supply_business where source_id = 'photo-b'), '{}');
update app.supply_photo_bad set gone_at = now() - interval '91 days' where url = 'https://a-photo.example.test/1.jpg';
update app.supply_business set site_photos = array['https://a-photo.example.test/1.jpg', 'https://a-photo.example.test/2.jpg'] where source_id = 'photo-a';
select test.eq('after 90 days it gets a new chance', pg_temp.photos('a'), 2);
-- three answers over more than two weeks are three separate bad days, not a photo that is gone
select pg_temp.said('https://a-photo.example.test/2.jpg', 'gone', 2); update app.supply_photo_bad set first_at = now() - interval '15 days' where url = 'https://a-photo.example.test/2.jpg';
select pg_temp.said('https://a-photo.example.test/2.jpg', 'gone', 1);
select test.eq('bad days far apart do not add up', pg_temp.photos('a'), 2);
select app.supply_photo_said('https://nobody.example.test/1.jpg', 'gone');
select test.eq('an address no business has is not kept', (select count(*) from app.supply_photo_bad where url like '%nobody%'), 0::bigint);
delete from app.supply_photo_bad where url like '%-photo.example.test/%'; delete from app.supply_business where source_id in ('photo-a', 'photo-b');
