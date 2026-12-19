-- 0060: the sitemap reads stored rows, refreshed by the tick; live while they are missing or stale (REQ-148, REQ-167).
select test.suite('req148 sitemap rows');
select test.eq('before the first refresh the sitemap reads live', app.sitemap_list_stored(), app.sitemap_list());
select test.eq('the job stores the live rows', app.sitemap_rows_refresh(), jsonb_array_length(app.sitemap_list()));
select test.eq('the stored rows are the live rows', app.sitemap_list_stored(), app.sitemap_list());
select test.ok('they are fresh', app.sitemap_rows_fresh());
insert into app.sitemap_row (path, lastmod) values ('/book/not-live-any-more', now());
select test.ok('the stored list is what the sitemap reads', app.sitemap_list_stored() @> '[{"path": "/book/not-live-any-more"}]');
select app.sitemap_rows_refresh();
select test.ok('a page no longer live leaves at the next refresh', not app.sitemap_list_stored() @> '[{"path": "/book/not-live-any-more"}]');
update app.sitemap_row_state set refreshed_at = now() - interval '2 hours';
select test.ok('over an hour old is stale', not app.sitemap_rows_fresh());
select test.eq('stale rows are read live', app.sitemap_list_stored(), app.sitemap_list());
select test.ok('no sample listing is listed', not exists (select 1 from jsonb_array_elements(app.sitemap_list_stored()) x join app.listing l on '/book/' || l.slug = x ->> 'path' where l.is_sample or l.status <> 'live'));
select test.eq('the browser roles cannot refresh', has_function_privilege('anon', 'app.sitemap_rows_refresh()', 'execute') or has_function_privilege('authenticated', 'app.sitemap_rows_refresh()', 'execute'), false);
select app.sitemap_rows_refresh();
update app.city set active = active where id = (select id from app.city limit 1);
select test.ok('a city switched on or off makes the stored rows stale, so the sitemap reads live at once', not app.sitemap_rows_fresh());
