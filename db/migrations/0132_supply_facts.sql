-- Fuller pages and more businesses (almash REQ-119, owner Dec 25). Each page shows the facts that the business's own website
-- states: check-in, shortest stay, season, size, since when. A business that the map alone cannot prove is listed when its own
-- website proves that it rents; one whose web address is gone, or that closed, is hidden. Nothing here is a person's name.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

alter table app.supply_business
  add column facts       jsonb not null default '{}'::jsonb check (jsonb_typeof(facts) = 'object'),
  add column ask         boolean not null default false,          -- held, but its own website may prove it
  add column site_proof  boolean not null default false,          -- its own website proves that it rents this
  add column site_reader smallint not null default 0,             -- the reader that read the site last (supply_reader)
  add column site_fails  smallint not null default 0;             -- times in a row that the site gave no answer
insert into app.setting (key, value, label, is_public) values ('supply_reader', '2', 'Local businesses: number of the website reader; one higher reads every website again once', false);

-- the website, unless it gave no answer twice in a row
create function app.supply_website(b app.supply_business) returns text language sql immutable set search_path = app, pg_temp as $$ select case when b.site_fails < 2 then b.website end $$;
revoke all on function app.supply_website(app.supply_business) from public, anon, authenticated;
grant execute on function app.supply_website(app.supply_business) to service_role;
select pg_temp.patch_fn('app.supply_public_phone(app.supply_business)'::regprocedure, 'b.website is null', 'app.supply_website(b) is null');
select pg_temp.patch_fn('app.supply_request_new(jsonb,text)'::regprocedure, '''website'', b.website', '''website'', app.supply_website(b)');
select pg_temp.patch_fn('app.supply_page(text)'::regprocedure, '''website'', b.website,', '''website'', app.supply_website(b), ''facts'', b.facts,');
select pg_temp.patch_fn('app.supply_card(app.supply_item,app.supply_business)'::regprocedure, '''offers'', to_jsonb(b.offers[1:6]),', '''offers'', to_jsonb(b.offers[1:6]), ''facts'', b.facts,');
select pg_temp.patch_fn('app.supply_rich(app.supply_business)'::regprocedure, 'cardinality(b.offers) >= 3', 'cardinality(b.offers) + (select count(*) from jsonb_object_keys(b.facts)) >= 3');
-- the ones that say the most come first in a list, and Ajar gets the same facts
select pg_temp.patch_fn('app.supply_list(jsonb)'::regprocedure, '(b.website is not null)::integer + cardinality(b.offers) desc', '(app.supply_website(b) is not null)::integer + cardinality(b.offers) + (select count(*) from jsonb_object_keys(b.facts)) desc');
set local check_function_bodies = off;   -- the two halves of the feed match again after the second change
select pg_temp.patch_fn('app.supply_feed(text)'::regprocedure, 'greatest(i.updated_at, b.updated_at) updated_at', 'greatest(i.updated_at, b.updated_at) updated_at, to_jsonb(b.offers) offers, b.facts');
select pg_temp.patch_fn('app.supply_feed(text)'::regprocedure, 'true, l.updated_at', 'true, l.updated_at, ''[]''::jsonb, ''{}''::jsonb');
set local check_function_bodies = on;

-- the import: what a site proved stays proved while the address is the same
select pg_temp.patch_fn('app.supply_import(jsonb)'::regprocedure, 'status = case when b.site_state in (''parked'', ''moved'') and b.website is not distinct from nullif(r ->> ''website'', '''') then ''held'' else v_status end,',
  'status = case when b.website is distinct from nullif(r ->> ''website'', '''') then v_status when b.site_state in (''parked'', ''moved'', ''gone'', ''closed'') or (b.site_fails >= 2 and nullif(r ->> ''phone'', '''') is null) then ''held''
          when coalesce((r ->> ''ask'')::boolean, false) and b.site_proof then ''listed'' else v_status end,
        ask = coalesce((r ->> ''ask'')::boolean, false), removed_reason = null,
        site_proof = b.site_proof and b.website is not distinct from nullif(r ->> ''website'', ''''), site_fails = case when b.website is distinct from nullif(r ->> ''website'', '''') then 0 else b.site_fails end,
        facts = case when b.website is distinct from nullif(r ->> ''website'', '''') then ''{}''::jsonb else b.facts end,');
select pg_temp.patch_fn('app.supply_import(jsonb)'::regprocedure, 'website, status, contact_email, contact_phone, release)', 'website, status, ask, contact_email, contact_phone, release)');
select pg_temp.patch_fn('app.supply_import(jsonb)'::regprocedure, 'nullif(r ->> ''website'', ''''), v_status, v_email,', 'nullif(r ->> ''website'', ''''), v_status, coalesce((r ->> ''ask'')::boolean, false), v_email,');
-- one that the newest map no longer has is not asked either
select pg_temp.patch_fn('app.supply_import_done(text,text[])'::regprocedure, 'get diagnostics n = row_count;', 'get diagnostics n = row_count;
  update app.supply_business set ask = false where source = ''overture'' and customer_id is null and status = ''held'' and ask and region = any (p_regions) and release is distinct from p_release;');

-- due: never read, read by an older reader, 60 days old, or a second try two days after no answer. The rarer kinds go first.
create or replace function app.supply_sites_due(p_regions text[], p_limit integer) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'website', website, 'kind', kinds[1])), '[]'::jsonb) from (
    select id, website, kinds from app.supply_business where website is not null and customer_id is null and (status = 'listed' or (status = 'held' and (ask or site_state in ('parked', 'moved', 'gone', 'closed', 'down')))) and region = any (p_regions) and source = 'overture'
      and (site_checked_at is null or site_reader < app.setting_int('supply_reader') or site_checked_at < now() - interval '60 days' or (site_fails = 1 and site_checked_at < now() - interval '2 days'))
    order by kinds[1] = 'stay', site_checked_at is not null, status = 'listed' desc, site_checked_at, id limit least(p_limit, 500)) x $$;
select pg_temp.patch_fn('app.supply_site_result(jsonb)'::regprocedure, 'set site_state = r ->> ''state'', site_checked_at = now(),', 'set site_state = r ->> ''state'', site_checked_at = now(), site_reader = coalesce((r ->> ''reader'')::smallint, 1),
      site_fails = case when r ->> ''state'' = ''down'' then least(site_fails + 1, 100) else 0 end, site_proof = case when v_ok then coalesce((r ->> ''confirms'')::boolean, false) when r ->> ''state'' = ''down'' then site_proof else false end,
      facts = case when v_ok and jsonb_typeof(r -> ''facts'') = ''object'' then r -> ''facts'' else facts end,');
select pg_temp.patch_fn('app.supply_site_result(jsonb)'::regprocedure, 'status = case when r ->> ''state'' in (''parked'', ''moved'') and status = ''listed'' then ''held'' else status end',
  'status = case when status = ''listed'' and (r ->> ''state'' in (''parked'', ''moved'', ''gone'', ''closed'') or (r ->> ''state'' = ''down'' and site_fails >= 1 and contact_phone is null)) then ''held''
        when status = ''held'' and ask and v_ok and coalesce((r ->> ''confirms'')::boolean, false) then ''listed'' else status end');
-- counts only: a job prints this in a public log
select pg_temp.patch_fn('app.supply_counts()'::regprocedure, 'count(*) filter (where site_checked_at is null and website is not null and status = ''listed'')', 'count(*) filter (where customer_id is null and website is not null and (status = ''listed'' or (status = ''held'' and ask)) and site_reader < app.setting_int(''supply_reader'')),
    ''asked'', count(*) filter (where status = ''held'' and ask), ''proved'', count(*) filter (where status = ''listed'' and ask), ''with_facts'', count(*) filter (where status = ''listed'' and facts <> ''{}''), ''rich'', count(*) filter (where status = ''listed'' and app.supply_rich(b)),
    ''priced'', (select count(distinct i.business_id) from app.supply_item i join app.supply_business y on y.id = i.business_id where y.status = ''listed'' and i.status = ''live'' and i.price_cents is not null)');
update app.schema_marker set version = 132, applied_at = now();
