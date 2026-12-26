-- 0227: guests request a listed business's item only through BOOOK (REQ-140; owner, Dec 26: "We shouldn't be giving them the option to
-- contact the business directly ever"). No page, app screen, feed or email hands a guest a business's website, phone or address, or a
-- business a guest's name, email or phone. A business hears of requests, unsent forms and long looks, never of who.
-- Kit supplier-leads (middle part, unchanged). Test: db/tests/74_supplier_leads.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, is_public) values
  ('supply_show_names', 'true', 'Local businesses: show their name on their page and in lists. Off: the kind of place and the town', false);
update app.setting set value = value || '{"look_seconds": 90}'::jsonb where key = 'leads_unsent';

-- Kit supplier leads: a business we list hears that somebody is interested in its item, never who. Requests go through our own
-- site, so nothing here carries a name, an email address, a phone number or an account id.
-- Apply after leads.sql.tmpl. Placeholder: boook\.ca, this site's host as a regular expression (boook\.ca): links to it stay.
-- The brand writes BEFORE this file:
--   app.biz_about(p_about text) returns table (business_id uuid, item_id uuid, item text)
--       the item a page path shows: no row when the page shows none; business_id null for an item of our own.
-- and teaches app.lead_open the form 'long_look' (a person looked for a while and typed nothing).
-- The brand calls app.biz_forget when it erases a person, app.biz_lead_add when a request is sent, app.mask_contact on every text one side writes for the other, and
-- app.biz_lead_due from a job; whether and how a business is emailed is the brand's own rule.

-- ---------------------------------------------------------------- contact details never pass between the two sides
create or replace function app.mask_contact(p text) returns text language plpgsql immutable set search_path to 'app', 'pg_temp' as $$
declare t text := translate(regexp_replace(coalesce(p, ''), '[\u00AD\u200B-\u200F\u2060\uFEFF]', '', 'g'), '０１２３４５６７８９＠．٠١٢٣٤٥٦٧٨٩', '0123456789@.0123456789');
  d constant text := '(\d|zero|one|two|three|four|five|six|seven|eight|nine|oh)';
begin
  -- dates are not phone numbers: they step aside while the numbers are looked for
  t := regexp_replace(t, '\m(20\d\d)-(\d\d)-(\d\d)\M', E'\\1\x01\\2\x01\\3', 'g');
  t := regexp_replace(t, '[a-z0-9._%+-]+\s*(@|[(\[]\s*at\s*[)\]])\s*[a-z0-9-]+(\s*(\.|[(\[]\s*dot\s*[)\]]|\s+dot\s+)\s*[a-z0-9-]+)*(\s*(\.|[(\[]\s*dot\s*[)\]]|\s+dot\s+)\s*[a-z]{2,})', '[hidden]', 'gi');
  t := regexp_replace(t, '[a-z0-9._%+-]+\s+at\s+[a-z0-9-]+(\s+dot\s+[a-z0-9-]+)+', '[hidden]', 'gi');
  t := regexp_replace(t, '(https?://|\mwww\.)(?!(www\.)?boook\.ca\M)[^\s<>"]+', '[hidden]', 'gi');
  t := regexp_replace(t, '\m[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|ca|co|ly|net|org|io|me|biz|info|app|shop|store|link|xyz)\M(/[^\s<>"]*)?', '[hidden]', 'gi');
  t := regexp_replace(t, '\m[a-z0-9-]+\s+dot\s+(com|ca|net|org)\M', '[hidden]', 'gi');
  t := regexp_replace(t, '[a-z0-9._%+-]+\s*(@|[(\[]\s*at\s*[)\]])\s*(gmail|hotmail|outlook|yahoo|icloud|live)\M([.,]\s*[a-z]{2,4})?', '[hidden]', 'gi');
  t := regexp_replace(t, '(^|[\s:(])@[a-z0-9_.]{3,}', '\1[hidden]', 'gi');
  t := regexp_replace(t, '(\+?' || d || '[\s().,/_-]{0,5}){9,}' || d, '[hidden]', 'gi');
  return translate(t, E'\x01', '-');
end $$;

-- ---------------------------------------------------------------- what a business may hear
create table app.biz_lead (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid,                -- null: an item of our own, kept only so one person is counted once
  item_id     uuid not null,
  item        text not null,
  stage       text not null check (stage in ('request', 'unfinished', 'look')),
  -- fingerprints of the person's address and number, so one person is one lead however they are known; never handed out
  email_key   text,
  phone_key   text,
  from_date   date,
  to_date     date,
  quantity    integer,
  needs       text,
  at          timestamptz not null default now(),
  told_at     timestamptz,
  check (email_key is not null or phone_key is not null)
);
create index biz_lead_business on app.biz_lead (business_id, at desc);
create index biz_lead_item on app.biz_lead (item_id);
create index biz_lead_email on app.biz_lead (email_key);
create index biz_lead_phone on app.biz_lead (phone_key);
create index biz_lead_untold on app.biz_lead (business_id) where told_at is null;
-- when each business was last emailed: kept apart, so a row that goes away never earns a second email the same day
create table app.biz_told (business_id uuid primary key, at timestamptz not null);
alter table app.biz_lead enable row level security;
alter table app.biz_told enable row level security;
revoke all on app.biz_lead, app.biz_told from public, anon, authenticated;
grant select on app.biz_lead, app.biz_told to service_role;

create function app.biz_email_key(p text) returns text language sql immutable set search_path = app, pg_temp as $$
  select encode(sha256(convert_to(nullif(lower(btrim(p)), ''), 'UTF8')), 'hex') $$;
create function app.biz_phone_key(p text) returns text language sql immutable set search_path = app, pg_temp as $$
  select encode(sha256(convert_to(nullif(right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 10), ''), 'UTF8')), 'hex') $$;

-- p: business_id (null: our own item), item_id, item, stage, email, phone, from, to, quantity, needs. True when it is new. A request
-- ends the person's earlier interest in the item, and interest after a request is not told again.
create function app.biz_lead_add(p jsonb) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
declare v_item uuid := (p ->> 'item_id')::uuid; v_stage text := p ->> 'stage'; e text := app.biz_email_key(p ->> 'email'); f text := app.biz_phone_key(p ->> 'phone'); v_old text[];
begin
  if v_item is null or (e is null and f is null) then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('app.biz_lead:' || v_item, 0));
  select array_agg(stage) into v_old from app.biz_lead where item_id = v_item and (email_key = e or phone_key = f);
  if v_stage <> 'request' and (v_old && array['request'] or v_old && array[v_stage] or (v_stage = 'look' and v_old && array['unfinished'])) then return false; end if;
  if v_stage <> 'look' then delete from app.biz_lead where item_id = v_item and (email_key = e or phone_key = f) and stage <> 'request'; end if;
  insert into app.biz_lead (business_id, item_id, item, stage, email_key, phone_key, from_date, to_date, quantity, needs)
    values ((p ->> 'business_id')::uuid, v_item, left(app.mask_contact(p ->> 'item'), 200), v_stage, e, f,
      nullif(p ->> 'from', '')::date, nullif(p ->> 'to', '')::date, (p ->> 'quantity')::integer, nullif(left(app.mask_contact(btrim(p ->> 'needs')), 2000), ''));
  return true;
end $$;

-- the business's own list: interest that did not become a request (requests have their own list in the brand)
create function app.biz_leads(p_business uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'item', x.item, 'stage', x.stage, 'from', x.from_date, 'to', x.to_date, 'quantity', x.quantity, 'needs', x.needs, 'at', x.at) order by x.at desc), '[]'::jsonb)
    from (select * from app.biz_lead where business_id = p_business and stage <> 'request' order by at desc limit 100) x $$;

-- businesses with news, each at most once a day; what is older than half a year goes. A brand whose email cannot be queued calls
-- app.biz_lead_undo, and the news comes again.
create function app.biz_lead_due(p_limit integer default 50) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb;
begin
  delete from app.biz_lead where at < now() - interval '180 days';
  with due as (
    select business_id from app.biz_lead x where x.business_id is not null and x.told_at is null and x.stage <> 'request' and x.at < now() - interval '10 minutes'
      and not exists (select 1 from app.biz_told t where t.business_id = x.business_id and t.at > now() - interval '1 day')
    group by business_id order by min(x.at) limit p_limit
  ), stamped as (
    insert into app.biz_told (business_id, at) select business_id, now() from due on conflict (business_id) do update set at = excluded.at returning business_id
  ), told as (
    update app.biz_lead l set told_at = now() from stamped s where l.business_id = s.business_id and l.told_at is null and l.stage <> 'request' returning l.business_id, l.item
  )
  select coalesce(jsonb_agg(jsonb_build_object('business_id', business_id, 'n', n, 'items', items)), '[]'::jsonb) into v
    from (select business_id, count(*) n, jsonb_agg(distinct item) items from told group by business_id) t;
  return v;
end $$;
create function app.biz_lead_undo(p_business uuid) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.biz_lead set told_at = null where business_id = p_business and told_at = (select at from app.biz_told where business_id = p_business);
  delete from app.biz_told where business_id = p_business $$;
-- a person who is erased, or takes back what they typed, is no longer anybody's news
create function app.biz_forget(p_email text, p_phone text) returns void language sql security definer set search_path = app, pg_temp as $$
  delete from app.biz_lead where email_key = app.biz_email_key(p_email) or phone_key = app.biz_phone_key(p_phone) $$;
create function app.biz_capture_gone() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin
  perform app.biz_forget(old.email, old.phone);
  return old;
end $$;
create trigger biz_capture_gone after delete on app.lead_capture for each row execute function app.biz_capture_gone();

-- ---------------------------------------------------------------- a form about an item was typed and not sent
create function app.biz_lead_unsent() returns trigger language plpgsql set search_path = app, pg_temp as $$
declare b record;
begin
  -- never in the way of the team's own lead
  begin
    select * into b from app.biz_about(new.about);
    if found then
      perform app.biz_lead_add(jsonb_build_object('business_id', b.business_id, 'item_id', b.item_id, 'item', b.item, 'stage', 'unfinished', 'email', new.email, 'phone', new.phone));
    end if;
  exception when others then raise warning 'biz_lead_unsent: not told (%)', sqlstate;
  end;
  return new;
end $$;
-- when it becomes a lead, and when the same open form moves on to another item
create trigger biz_lead_unsent after update of lead_id, about on app.lead_capture for each row
  when (new.lead_id is not null and new.sent_at is null and (old.lead_id is null or old.about is distinct from new.about)) execute function app.biz_lead_unsent();

-- ---------------------------------------------------------------- somebody we know looked at one item for a while
-- p: browser, account_id, about (the page), visitor. Known: signed in, or this browser left a contact before. Nobody else is a
-- lead: there is no way to reach them. One lead per person and item.
create function app.lead_look(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b record; v jsonb := '{}'; v_account uuid := nullif(p ->> 'account_id', '')::uuid; v_name text; v_email text; v_phone text; v_lead jsonb; v_no jsonb := jsonb_build_object('ok', false);
begin
  if app.lead_opt('capture_on') is distinct from 1 then return v_no; end if;
  select * into b from app.biz_about(p ->> 'about');
  if not found then return v_no; end if;
  if v_account is not null then v := coalesce(app.lead_account(v_account), '{}'); end if;
  v_name := v ->> 'name'; v_email := lower(nullif(v ->> 'email', '')); v_phone := nullif(v ->> 'phone', '');
  if v_email is null and v_phone is null then
    select x.name, x.email, x.phone into v_name, v_email, v_phone from app.lead_capture x where x.browser = (p ->> 'browser')::uuid and x.typed_at > now() - interval '90 days' order by x.typed_at desc limit 1;
  end if;
  if v_email is null and v_phone is null then return v_no; end if;
  if app.lead_quiet(row(v_name, v_email, v_phone, v_account, 'long_look', now())::app.lead_who) or app.lead_sent_since(row(v_name, v_email, v_phone, v_account, 'long_look', now() - interval '30 days')::app.lead_who) then return v_no; end if;
  -- counted before the limits, so a repeat look spends none of them
  if exists (select 1 from app.biz_lead x where x.item_id = b.item_id and (x.email_key = app.biz_email_key(v_email) or x.phone_key = app.biz_phone_key(v_phone))) then return v_no; end if;
  -- the browser mark is the visitor's to choose: the address it comes from has its own limit
  if not (app.rate_check('lead-look:' || (p ->> 'browser'), 20, '1 day') and app.rate_check('lead-look-from:' || coalesce(p ->> 'visitor', ''), 20, '1 day') and app.rate_check('lead-look', 300, '1 day')) then return v_no; end if;
  if not app.biz_lead_add(jsonb_build_object('business_id', b.business_id, 'item_id', b.item_id, 'item', b.item, 'stage', 'look', 'email', v_email, 'phone', v_phone)) then return v_no; end if;
  v_lead := app.lead_open(jsonb_build_object('name', v_name, 'email', v_email, 'phone', v_phone, 'source', 'unfinished_form', 'form', 'long_look', 'about', p ->> 'about', 'visitor', p ->> 'visitor', 'account_id', v_account));
  if (v_lead ->> 'new')::boolean then update app.lead set follow_up_at = now() + make_interval(mins => app.lead_opt('follow_minutes')) where id = (v_lead ->> 'id')::uuid; end if;
  return jsonb_build_object('ok', true) || v_lead;
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('mask_contact', 'biz_email_key', 'biz_phone_key', 'biz_lead_add', 'biz_leads', 'biz_lead_due', 'biz_lead_undo', 'biz_forget', 'biz_capture_gone', 'biz_lead_unsent', 'lead_look', 'biz_about') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- the name guests see, and a title that repeats it
create function app.supply_name(b app.supply_business) returns text language sql stable security definer set search_path = app, pg_temp as $$
  -- a name that itself is a way to reach them (a number, an address, a web address) is not shown either
  select case when app.setting_bool('supply_show_names') and app.mask_contact(b.name) not like '%[hidden]%' then b.name else initcap(replace(b.style, '_', ' ')) || ' in ' || coalesce(b.town, b.region) end $$;
create function app.supply_title(t text, b app.supply_business) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select app.mask_contact(replace(t, b.name, app.supply_name(b))) $$;
-- the page each item shows
create function app.biz_about(p_about text) returns table (business_id uuid, item_id uuid, item text) language sql stable security definer set search_path = app, pg_temp as $$
  (select b.id, i.id, app.supply_title(i.title, b) from app.supply_business b join app.supply_item i on i.business_id = b.id
    where p_about ~ '^/find/b/' and b.slug = substr(p_about, 9) and b.status = 'listed' and i.status = 'live' and i.kind <> 'car' order by i.created_at limit 1)
  union all
  select null::uuid, l.id, l.title from app.listing l where p_about ~ '^/book/' and l.slug = substr(p_about, 7) and l.status = 'live' and not l.is_sample $$;

-- ---------------------------------------------------------------- the team's own lead of a long look
select pg_temp.patch_fn('app.lead_open(jsonb)'::regprocedure, $o$when v_box then 'Left their number again to see the photos'$o$, $n$when v_box then 'Left their number again to see the photos' when p ->> 'form' = 'long_look' then 'Looked at a page for a while'$n$);
select pg_temp.patch_fn('app.lead_open(jsonb)'::regprocedure, $o$case when v_box then 'A visitor left a phone number' else 'A form was started and not sent' end$o$, $n$case when v_box then 'A visitor left a phone number' when p ->> 'form' = 'long_look' then 'Someone you can reach is looking at a place' else 'A form was started and not sent' end$n$);
select pg_temp.patch_fn('app.lead_open(jsonb)'::regprocedure, $o$case when v_box then 'New lead from the phone box on the photos' else 'New lead from a form that was not sent' end$o$, $n$case when v_box then 'New lead from the phone box on the photos' when p ->> 'form' = 'long_look' then 'New lead from a long look at a page' else 'New lead from a form that was not sent' end$n$);

-- a person who deletes their account is nobody's news
create function app.biz_customer_gone() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin
  perform app.biz_forget(old.email, old.phone);
  return new;
end $$;
create trigger biz_customer_gone after update of deleted_at on app.customer for each row when (old.deleted_at is null and new.deleted_at is not null) execute function app.biz_customer_gone();

-- ---------------------------------------------------------------- what a guest sees of a business
select pg_temp.patch_fn('app.supply_page(text)'::regprocedure, $o$'name', b.name, 'style'$o$, $n$'name', app.supply_name(b), 'style'$n$);
select pg_temp.patch_fn('app.supply_page(text)'::regprocedure, $o$'website', app.supply_website(b)$o$, $n$'website', null$n$);
select pg_temp.patch_fn('app.supply_page(text)'::regprocedure, $o$'phone', app.supply_public_phone(b)$o$, $n$'phone', null$n$);
select pg_temp.patch_fn('app.supply_page(text)'::regprocedure, $o$'about', b.about$o$, $n$'about', nullif(app.mask_contact(b.about), '')$n$);
select pg_temp.patch_fn('app.supply_page(text)'::regprocedure, $o$'description', i.description$o$, $n$'description', nullif(app.mask_contact(i.description), '')$n$);
select pg_temp.patch_fn('app.supply_page(text)'::regprocedure, $o$'details', i.details$o$, $n$'details', case when i.details ? 'rules' then i.details || jsonb_build_object('rules', app.mask_contact(i.details ->> 'rules')) else i.details end$n$);
select pg_temp.patch_fn('app.supply_card(app.supply_item,app.supply_business)'::regprocedure, $o$'title', i.title, 'business', b.name$o$, $n$'title', app.supply_title(i.title, b), 'business', app.supply_name(b)$n$);
-- the credit stays, the link to their website goes
select pg_temp.patch_fn('app.supply_photo_from(app.supply_item)'::regprocedure, $o$jsonb_build_object('name', b.name, 'url', coalesce(b.site_photos_url, b.website))$o$, $n$jsonb_build_object('name', case when app.setting_bool('supply_show_names') then b.name else 'their own website' end, 'url', null)$n$);
-- nor the link a partner's feed sent with its photos
select pg_temp.patch_fn('app.supply_photo_from(app.supply_item)'::regprocedure, $o$then i.photo_from end$o$, $n$then i.photo_from || jsonb_build_object('url', null) end$n$);
select pg_temp.patch_fn('app.supply_feed(text)'::regprocedure, $o$i.kind, i.title, b.name business$o$, $n$i.kind, app.supply_title(i.title, b) title, app.supply_name(b) business$n$);

-- the terms a business signs say the same: no guest details, and our team arranges each booking
insert into app.biz_claim_terms (version, body) values (2, $t$These terms are between you and BOOOK, a service of Almash Corp. They apply to the business account you are about to open. The terms of use at boook.ca/terms and the privacy policy at boook.ca/privacy apply too.

1. You speak for the business. You own it or work for it, and you may take over its page on BOOOK. If that is not true, we take the page back, remove what was entered and may close the account.

2. The account is free. You pay nothing to claim the page, to add listings or to get requests, and we take no fee for these bookings today. We will ask you to agree again before any fee.

3. You decide. You set your prices, your days and your rules, and you say yes or no to each request. A booking is an agreement between your business and the visitor. Requests come through BOOOK: you see the dates and what is needed, not who is asking. After you say yes, our team arranges the booking and the payment with both sides.

4. What you publish is true and yours to use. That goes for listings, prices, photos and texts. You keep your rights. You let BOOOK show them on its website, in its apps, on ajar.rent and in links to them.

5. We read your website. Facts, prices and photos on your page may come from it. You can change them, or ask us to stop, at any time.

6. We do not give you a visitor's name, email or phone. Anything you learn about a visitor is for the booking only: you do not pass it on or use it for advertising.

7. You can leave at any time. Remove your listings, delete the account or ask us to remove the page. Please honour the bookings you said yes to.$t$);

-- ---------------------------------------------------------------- the request: what they need, never who to the business
alter table app.supply_request add column details jsonb not null default '{}' check (jsonb_typeof(details) = 'object');
create function app.supply_needs(d jsonb, p_message text) returns text language sql immutable set search_path = app, pg_temp as $$
  select nullif(concat_ws(E'\n', 'Arrival time: ' || (d ->> 'arrival'), 'Start time: ' || (d ->> 'start_time'), 'Pick-up time: ' || (d ->> 'pickup_time'), 'Hours: ' || (d ->> 'hours'),
    'Age of the driver: ' || (d ->> 'driver_age'), 'Boat operator card: ' || (d ->> 'operator_card'), 'Pick-up area: ' || (d ->> 'pickup_area'), 'Going to: ' || (d ->> 'dropoff_area'),
    'Occasion: ' || (d ->> 'occasion'), 'Pets: ' || (d ->> 'pets'), p_message), '') $$;
select pg_temp.patch_fn('app.supply_request_new(jsonb,text)'::regprocedure, $o$declare i app.supply_item;$o$, $n$declare v_d jsonb; i app.supply_item;$n$);
select pg_temp.patch_fn('app.supply_request_new(jsonb,text)'::regprocedure, $o$  insert into app.customer (kind, name, email, phone)$o$, $n$  if length(regexp_replace(coalesce(p ->> 'phone', ''), '\D', '', 'g')) < 10 then raise exception 'Type your phone number, so our team can reach you.'; end if;
  select coalesce(jsonb_object_agg(key, left(btrim(value), 200)), '{}') into v_d from jsonb_each_text(coalesce(p -> 'details', '{}'))
   where key in ('arrival', 'start_time', 'pickup_time', 'hours', 'driver_age', 'operator_card', 'pickup_area', 'dropoff_area', 'occasion', 'pets') and btrim(value) <> '';
  if i.kind in ('boat', 'jet_ski') and not (v_d ? 'start_time' and v_d ? 'driver_age') then raise exception 'Say what time you start and how old the driver is.'; end if;
  if i.kind = 'chauffeur' and not (v_d ? 'pickup_time' and v_d ? 'pickup_area') then raise exception 'Say the pick-up time and area.'; end if;
  insert into app.customer (kind, name, email, phone)$n$);
select pg_temp.patch_fn('app.supply_request_new(jsonb,text)'::regprocedure, $o$guests, message)
    values ($o$, $n$guests, message, details)
    values ($n$);
select pg_temp.patch_fn('app.supply_request_new(jsonb,text)'::regprocedure, $o$nullif(left(trim(p ->> 'message'), 2000), '')) returning * into r;$o$, $n$nullif(left(trim(p ->> 'message'), 2000), ''), v_d) returning * into r;
  perform app.biz_lead_add(jsonb_build_object('business_id', b.id, 'item_id', i.id, 'item', app.supply_title(i.title, b), 'stage', 'request', 'email', v_email, 'phone', p ->> 'phone', 'from', v_from, 'to', v_to, 'quantity', (p ->> 'guests')::integer));$n$);
select pg_temp.patch_fn('app.supply_request_new(jsonb,text)'::regprocedure, $o$'business', b.name, 'claimed'$o$, $n$'business', app.supply_name(b), 'claimed'$n$);
select pg_temp.patch_fn('app.supply_request_new(jsonb,text)'::regprocedure, $o$'website', app.supply_website(b), 'phone', app.supply_public_phone(b)$o$, $n$'website', null, 'phone', null$n$);
select pg_temp.patch_fn('app.supply_ask_mail(uuid,boolean)'::regprocedure, $o$'message', case when b.customer_id is not null then r.message end$o$, $n$'message', nullif(app.mask_contact(app.supply_needs(r.details, case when b.customer_id is not null then r.message end)), '')$n$);

-- ---------------------------------------------------------------- the business's side
select pg_temp.patch_fn('app.supply_mine(text)'::regprocedure, $o$'message', r.message,$o$, $n$'message', nullif(app.mask_contact(app.supply_needs(r.details, r.message)), ''),$n$);
select pg_temp.patch_fn('app.supply_mine(text)'::regprocedure, $o$'contact', case when a.answer = 'yes' then jsonb_build_object('name', r.name, 'email', r.email, 'phone', r.phone) end$o$, $n$'contact', null$n$);
select pg_temp.patch_fn('app.supply_mine(text)'::regprocedure, $o$'about', b.about, 'status', b.status,$o$, $n$'about', b.about, 'status', b.status, 'interest', app.biz_leads(b.id),$n$);
select pg_temp.patch_fn('app.supply_answer(text,uuid,boolean,text)'::regprocedure, $o$    update app.supply_request set status = 'accepted' where id = r.id;$o$, $n$    update app.supply_request set status = 'accepted' where id = r.id;
    perform app.todo_open('supply', 'Finish request ' || r.number || ': send the guest the price and how to pay', b.name || ' can do ' || r.from_date || ' to ' || r.to_date || '. Neither side has the other''s details: our team arranges it.', 'sales', '/staff/supply', 'supply-finish:' || r.id, 1, current_date);$n$);
select pg_temp.patch_fn('app.supply_answer(text,uuid,boolean,text)'::regprocedure, $o$'business', b.name, 'website', b.website,$o$, $n$'business', app.supply_name(b), 'website', null,$n$);
select pg_temp.patch_fn('app.supply_answer(text,uuid,boolean,text)'::regprocedure, $o$'note', nullif(left(trim(p_note), 1000), ''),$o$, $n$'note', nullif(app.mask_contact(left(trim(p_note), 1000)), ''),$n$);

-- news of interest for businesses with an account; the others are only stamped (nothing goes to a business that has not joined)
create function app.supply_interest_due() returns jsonb language sql security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(x || jsonb_build_object('to', c.email, 'name', b.name)), '[]'::jsonb) from jsonb_array_elements(app.biz_lead_due()) x
    join app.supply_business b on b.id = (x ->> 'business_id')::uuid join app.customer c on c.id = b.customer_id and c.deleted_at is null and c.email is not null where b.status = 'listed' $$;

-- the guest's answers and emails carry the title as the page shows it
select pg_temp.patch_fn('app.supply_request_new(jsonb,text)'::regprocedure, $o$'number', r.number, 'item', i.title$o$, $n$'number', r.number, 'item', app.supply_title(i.title, b)$n$);
select pg_temp.patch_fn('app.supply_answer(text,uuid,boolean,text)'::regprocedure, $o$'item', i.title, 'business'$o$, $n$'item', app.supply_title(i.title, b), 'business'$n$);

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('supply_name', 'supply_title', 'supply_needs', 'supply_interest_due', 'biz_customer_gone') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
update app.schema_marker set version = 227, applied_at = now();
