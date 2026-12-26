-- 0221 Suppliers and crews (REQ-112; reference platform REQ-1340, REQ-1360, REQ-1374, REQ-1301). Four parts:
-- locks-ok: the step tables hold a few rows for each property that is being added, read by the owner board only; the update takes milliseconds.
--   1. an owner who is asked to do a step is reminded after 2, 5 and 10 days, with the reason; then Sales get a To do to call
--   2. prices of suppliers side by side, for a repair or for supplies (kit supplier-quotes)
--   3. the person who gets the turnovers nobody was chosen for
--   4. the money first on the owner's home page
-- Test: db/tests/99_suppliers.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ================================================================ 1. the owner's steps
-- from the kit: step-reminders.sql.tmpl
-- Guided steps without a phone call (kit steps; reference platform REQ-1374): on top of steps.sql.tmpl, also in a database that
-- has had it for a while. A stage says why it matters, and a stage that waits on the owner or supplier is reminded after a few
-- days. A person gets a To do only when the last reminder did not help.
--   app.step_def.why                   why this stage matters, in the owner's words; step_track gives it with the stage
--   app.step_reminders(flow, days)     the reminders to send now, each once: {"flow","subject","owner_id","name","stage","action","why","n","last"}
--                                      last: this was the last one, so the business opens its To do with it
-- Between 9 am and 6 pm, one reminder a day per owner (a nudge by staff counts, and a nudge waits a day after a reminder), never for a subject that left the pipeline. After
-- a pause of the site one reminder goes out, not all it missed. Placeholder: America/Toronto. Needs pg_temp.patch_fn (patch-fn.sql.tmpl).
alter table app.step_def add column why text check (char_length(why) <= 300);
alter table app.step_pipeline add column reminders int not null default 0, add column reminded_since timestamptz, add column last_reminder_at timestamptz;   -- the count holds for the wait that began at reminded_since
-- who waits already: only the days still to come count, so nobody gets an old reminder on the first day
update app.step_pipeline p set reminded_since = p.since, reminders = (select count(*) from unnest('{2,5,10}'::int[]) d where p.since <= now() - make_interval(days => d)) where p.stage is not null;
select pg_temp.patch_fn('app.step_nudge(text, uuid, uuid)'::regprocedure, 'p.last_nudge_at > now()', 'greatest(p.last_nudge_at, p.last_reminder_at) > now()');
select pg_temp.patch_fn('app.step_track(text, uuid)'::regprocedure, $o$'bring', d.bring,$o$, $n$'why', d.why, 'bring', d.bring,$n$);

create function app.step_reminders(p_flow text, p_days int[] default '{2,5,10}', p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare p app.step_pipeline; d app.step_def; n int; v_out jsonb := '[]'; v_seen uuid[] := '{}';
begin
  if extract(hour from p_now at time zone 'America/Toronto') not between 9 and 17 then return v_out; end if;
  for p in select x.* from app.step_pipeline x join app.step_flow f on f.flow = x.flow and f.enabled
            where x.flow = p_flow and x.actor = 'owner' and x.stage is not null and x.owner_id is not null and x.subject_id in (select s from app.step_subjects(p_flow) s) order by x.since for update of x loop
    n := (select count(*) from unnest(p_days) u where p.since <= p_now - make_interval(days => u));
    continue when n <= case when p.reminded_since = p.since then p.reminders else 0 end or p.owner_id = any (v_seen)
      or exists (select 1 from app.step_pipeline o where o.owner_id = p.owner_id and greatest(o.last_nudge_at, o.last_reminder_at) > p_now - interval '20 hours')
      or app.step_track(p_flow, p.subject_id) ->> 'stage' is distinct from p.stage;   -- done since the last sweep
    select * into d from app.step_def where flow = p_flow and code = p.stage;
    update app.step_pipeline set reminders = n, reminded_since = since, last_reminder_at = p_now, updated_at = now() where flow = p_flow and subject_id = p.subject_id;
    v_seen := v_seen || p.owner_id;
    v_out := v_out || jsonb_build_object('flow', p_flow, 'subject', p.subject_id, 'owner_id', p.owner_id, 'name', app.step_facts(p_flow, p.subject_id) ->> 'name', 'stage', p.stage,
      'action', d.owner_action, 'why', d.why, 'n', n, 'last', n >= cardinality(p_days));
  end loop;
  return v_out;
end $$;
revoke all on function app.step_reminders(text, int[], timestamptz) from public, anon, authenticated;
grant execute on function app.step_reminders(text, int[], timestamptz) to service_role;

update app.step_def set why = case code
  when 'details' then 'Guests search by place, size and price, so your property cannot be found without them.'
  when 'photos' then 'Guests look at the photos first. A place without them gets no requests.'
  when 'agreement_signed' then 'It says what we do for you, our fee and when you are paid. Your signed copy stays in your account.'
  when 'submitted' then 'It tells our team that you are finished, so we check the property and publish it.' end
  where flow = 'owner' and code in ('details', 'photos', 'agreement_signed', 'submitted');
-- a paused owner and a property somebody took off the site are left alone
select pg_temp.patch_fn('app.step_subjects(text)'::regprocedure, $o$o.status <> 'ended'$o$, $n$o.status = 'active' and l.status <> 'hidden'$n$);
select pg_temp.patch_fn('app.step_nudge(text, uuid, uuid)'::regprocedure, 'It is the team''''s turn, not the owner''''s.', 'This step waits for us, not for the owner.');
select pg_temp.patch_fn('app.step_nudge(text, uuid, uuid)'::regprocedure, 'A nudge went out in the last day.', 'A reminder went out in the last day.');
-- while the reminders go out nobody has to call: the To do opens with the last one. A step on our side keeps its To do as before.
select pg_temp.patch_fn('app.owner_stages_tick()'::regprocedure, $o$|| (n ->> 'stage'), 1, current_date);$o$, $n$|| (n ->> 'stage'), 1, current_date) where n ->> 'actor' <> 'owner';$n$);
select pg_temp.patch_fn('app.owner_stages_tick()'::regprocedure, $o$  return jsonb_build_object('notices', v_out);$o$, $n$  for n in select x from jsonb_array_elements(app.step_reminders('owner')) x loop
    select * into o from app.owner where id = (n ->> 'owner_id')::uuid;
    perform app.notice_add(o.customer_id, null, 'owner_property_nudge', 'A reminder for ' || (n ->> 'name'), (n ->> 'action') || '.' || coalesce(' ' || (n ->> 'why'), '') || ' Reply to this email if anything is in the way.',
      '/owner/properties/' || (n ->> 'subject'), false, jsonb_build_object('place', n ->> 'name'), 'owner_reminder:' || (n ->> 'subject') || ':' || (n ->> 'stage') || ':' || current_date);
    if (n ->> 'last')::boolean then
      -- a call that was made and closed before does not stand in the way of this one
      update app.todo t set ref = t.ref || ':' || t.id where t.ref = 'owner_stalled:' || (n ->> 'subject') || ':' || (n ->> 'stage') and t.done_at is not null;
      perform app.todo_open('owner_stage_stalled', 'Call the owner of ' || (n ->> 'name'), 'The reminders did not help. The step that waits: ' || (select d.label from app.step_def d where d.flow = 'owner' and d.code = n ->> 'stage') || '. Use the call script on the owner board.', 'sales', '/staff/owners/' || o.id, 'owner_stalled:' || (n ->> 'subject') || ':' || (n ->> 'stage'), 1, current_date);
    end if;
    v_out := v_out + 1;
  end loop;
  -- the step is done: its To do closes by itself, and gives its ref free for a step that comes back
  update app.todo t set done_at = coalesce(t.done_at, now()), closed_note = case when t.done_at is null then 'The step is done' else t.closed_note end, ref = t.ref || ':' || t.id from app.step_pipeline s
   where t.kind in ('owner_stage', 'owner_stage_stalled') and split_part(t.ref, ':', 4) = '' and s.flow = 'owner' and split_part(t.ref, ':', 2) = s.subject_id::text and split_part(t.ref, ':', 3) is distinct from s.stage;
  return jsonb_build_object('notices', v_out);$n$);

-- ================================================================ 2. supplier prices
create function app.sourcing_may(p_role text) returns boolean language sql immutable set search_path = pg_catalog, pg_temp as $$ select p_role in ('admin', 'operations') $$;
-- this business keeps no list of suppliers yet: they are added with their first price
create function app.sourcing_known() returns table (kind text, ref uuid, name text, contact_name text, contact_email text, contact_phone text) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select null::text, null::uuid, null::text, null::text, null::text, null::text where false $$;
create function app.sourcing_about(p_kind text, p_ref uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('label', m.title || ', ' || l.title, 'href', '/staff/maintenance?id=' || m.id) from app.maintenance_item m join app.listing l on l.id = m.listing_id where p_kind = 'repair' and m.id = p_ref
  union all select jsonb_build_object('label', i.name || ', ' || app.stock_place(i), 'href', '/staff/supplies?item=' || i.id) from app.stock_item i where p_kind = 'stock' and i.id = p_ref $$;
create function app.sourcing_said(p_what text, p_id uuid, p_staff uuid) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  perform app.activity_add('sourcing', 'sourcing', p_id::text, 'Supplier prices: ' || p_what, '/staff/supplier-prices', p_staff);
  perform app.live_bump(array['supplier_prices']);
end $$;
-- from the kit: supplier-quotes.sql.tmpl
-- Supplier quotes side by side (kit supplier-quotes; reference platform REQ-1340): every price a supplier gave us, compared by
-- what we want to buy. After platform.sql.tmpl.
--   app.sourcing_item      what we want: a product, or a piece of work (work); requested false: a supplier offered it unasked
--   app.sourcing_supplier  who sells it and how they can be paid; kind and ref point at the business's own supplier row
--   app.sourcing_quote     one price of one supplier for one item, in the currency it was quoted in (never converted)
-- A quote is unverified until a person confirms the price on the page. What is missing is "not asked" or "no answer" (asked),
-- never a guess. The best price of an item is its lowest confirmed price among quotes of the same currency and the same terms
-- whose smallest order is not above what we want: a price at the door is never set against one with delivery.
-- Nothing here orders or pays anything.
--
-- The business writes BEFORE this file, over its own tables:
--   app.sourcing_may(p_role text) returns boolean                 may this role see and change supplier quotes? The only gate.
--   app.sourcing_known() returns table (kind text, ref uuid, name text, contact_name text, contact_email text, contact_phone text)
--       the suppliers it has already: they are in the list to choose from, and get a row here with their first quote
--   app.sourcing_about(p_kind text, p_ref uuid) returns jsonb     what an item is for (an order, a job): {"label", "href"}; null: no such thing
--   app.sourcing_said(p_what text, p_id uuid, p_staff uuid) returns void     its activity list and its live pages
-- and calls app.sourcing_door(name, p, staff, role) from its own door.

create table app.sourcing_supplier (
  id             uuid primary key default gen_random_uuid(),
  kind           text not null default 'other' check (kind ~ '^[a-z][a-z_]{1,30}$'),
  ref            uuid,
  name           text not null check (length(btrim(name)) between 2 and 160),
  url            text check (length(url) <= 1000 and url ~* '^https?://'),
  contact_name   text check (length(contact_name) <= 160),
  contact_email  text check (length(contact_email) <= 320),
  contact_phone  text check (length(contact_phone) <= 60),
  card           text not null default 'not_asked' check (card in ('yes', 'no', 'no_answer', 'not_asked')),
  other_payment  text check (length(other_payment) <= 300),
  next_action    text check (length(next_action) <= 300),
  next_action_on date,
  notes          text check (length(notes) <= 2000),
  created_by     uuid references app.staff (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index sourcing_supplier_name on app.sourcing_supplier (lower(btrim(name)), kind);
create unique index sourcing_supplier_ref on app.sourcing_supplier (kind, ref) where ref is not null;
create index sourcing_supplier_by on app.sourcing_supplier (created_by);

create table app.sourcing_item (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (length(btrim(title)) between 2 and 200),
  work        boolean not null default false,
  requested   boolean not null default true,
  spec        text check (length(spec) <= 2000),
  quantity    integer check (quantity > 0),
  about_kind  text check (about_kind ~ '^[a-z][a-z_]{1,30}$'),
  about_ref   uuid,
  closed_at   timestamptz,
  created_by  uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check ((about_kind is null) = (about_ref is null))
);
create unique index sourcing_item_title on app.sourcing_item (lower(btrim(title))) where closed_at is null;
create index sourcing_item_about on app.sourcing_item (about_kind, about_ref) where about_ref is not null;
create index sourcing_item_by on app.sourcing_item (created_by);

create table app.sourcing_quote (
  id             uuid primary key default gen_random_uuid(),
  item_id        uuid not null references app.sourcing_item (id),
  supplier_id    uuid not null references app.sourcing_supplier (id),
  quoted_on      date,
  valid_until    date,
  currency       text check (currency ~ '^[A-Z]{3}$'),
  unit_price     numeric(14, 4) check (unit_price > 0),
  price_terms    text check (price_terms in ('all_in', 'exw', 'fob', 'cif', 'ddp', 'other')),
  moq            integer check (moq > 0),
  shipping       text check (length(shipping) <= 500),
  lead_time      text check (length(lead_time) <= 200),
  samples        text check (length(samples) <= 500),
  link           text check (length(link) <= 1000 and link ~* '^https?://'),
  notes          text check (length(notes) <= 2000),
  asked          text[] not null default '{}' check (asked <@ array['unit_price', 'price_terms', 'moq', 'shipping', 'lead_time', 'samples']),
  source_text    text check (length(source_text) <= 20000),
  file_key       text check (file_key ~ '^quotes/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(jpg|png|pdf)$'),
  earlier        jsonb not null default '[]',   -- the files and messages this quote was read from before: nothing is lost
  verified_at    timestamptz,
  verified_by    uuid references app.staff (id) on delete set null,
  set_aside_at   timestamptz,
  set_aside_by   uuid references app.staff (id) on delete set null,
  set_aside_why  text check (length(set_aside_why) <= 300),
  created_by     uuid references app.staff (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check ((unit_price is null) = (currency is null)),
  check (verified_at is null or unit_price is not null)
);
create index sourcing_quote_item on app.sourcing_quote (item_id);
create index sourcing_quote_supplier on app.sourcing_quote (supplier_id);
create index sourcing_quote_by on app.sourcing_quote (created_by);
create index sourcing_quote_verified_by on app.sourcing_quote (verified_by);
create index sourcing_quote_aside_by on app.sourcing_quote (set_aside_by);
create unique index sourcing_quote_same on app.sourcing_quote (item_id, supplier_id, currency, unit_price, coalesce(moq, 0), coalesce(price_terms, '')) where set_aside_at is null and unit_price is not null;
create unique index sourcing_quote_waiting on app.sourcing_quote (item_id, supplier_id) where set_aside_at is null and unit_price is null;

alter table app.sourcing_supplier enable row level security;
alter table app.sourcing_item enable row level security;
alter table app.sourcing_quote enable row level security;
revoke all on app.sourcing_supplier, app.sourcing_item, app.sourcing_quote from public, anon, authenticated;

-- a field of a save: the value given (empty clears it), or the one on file when the key is left out
create function app.sourcing_txt(p jsonb, p_key text, p_now text, p_max integer) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when p ? p_key then nullif(left(btrim(coalesce(p ->> p_key, '')), p_max), '') else p_now end $$;
create function app.sourcing_id(p jsonb, p_key text) returns uuid language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare v text := nullif(btrim(coalesce(p ->> p_key, '')), '');
begin
  if v is null then return null; end if;
  if v !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then raise exception 'That link is not right. Open the page again.' using errcode = 'P0001'; end if;
  return v::uuid;
end $$;
create function app.sourcing_num(p jsonb, p_key text, p_what text) returns numeric language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
begin
  return nullif(btrim(coalesce(p ->> p_key, '')), '')::numeric;
exception when others then raise exception '% is a number.', p_what using errcode = 'P0001';
end $$;
create function app.sourcing_day(p jsonb, p_key text, p_what text) returns date language plpgsql stable set search_path = pg_catalog, pg_temp as $$
begin
  return nullif(btrim(coalesce(p ->> p_key, '')), '')::date;
exception when others then raise exception '% is a date.', p_what using errcode = 'P0001';
end $$;

create function app.sourcing_quote_json(q app.sourcing_quote) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('id', q.id, 'item_id', i.id, 'supplier_id', s.id, 'supplier', s.name, 'kind', s.kind, 'supplier_url', s.url, 'card', s.card, 'other_payment', s.other_payment,
    'quoted_on', q.quoted_on, 'valid_until', q.valid_until, 'ended', q.valid_until < (now() at time zone 'America/Toronto')::date, 'currency', q.currency, 'unit_price', trim_scale(q.unit_price), 'price_terms', q.price_terms, 'moq', q.moq,
    'shipping', q.shipping, 'lead_time', q.lead_time, 'samples', q.samples, 'link', q.link, 'notes', q.notes, 'asked', to_jsonb(q.asked), 'file', q.file_key is not null, 'rev', extract(epoch from q.updated_at)::text,
    'verified', q.verified_at is not null,
    'best', q.verified_at is not null and q.price_terms in ('all_in', 'exw', 'fob', 'cif', 'ddp') and (q.valid_until < (now() at time zone 'America/Toronto')::date) is not true and (q.moq <= i.quantity) is not false and not exists (
      select 1 from app.sourcing_quote x where x.item_id = q.item_id and x.currency = q.currency and x.price_terms = q.price_terms and x.verified_at is not null and x.set_aside_at is null
         and (x.valid_until < (now() at time zone 'America/Toronto')::date) is not true and x.unit_price < q.unit_price and (x.moq <= i.quantity) is not false))
  from app.sourcing_item i, app.sourcing_supplier s where i.id = q.item_id and s.id = q.supplier_id $$;

create function app.sourcing_item_save(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare i app.sourcing_item; v_id uuid := app.sourcing_id(p, 'id'); v_n numeric := app.sourcing_num(p, 'quantity', 'How many'); v_kind text := app.sourcing_txt(p, 'about_kind', null, 31); v_ref uuid := app.sourcing_id(p, 'about_ref');
begin
  if v_id is not null then
    select * into i from app.sourcing_item where id = v_id for update;
    if i.id is null then raise exception 'That was not found. Open the page again.' using errcode = 'P0001'; end if;
    if p ? 'rev' and p ->> 'rev' is distinct from extract(epoch from i.updated_at)::text then raise exception 'Somebody changed it since you opened it. Close it and look again.' using errcode = 'P0001'; end if;
    if (p ->> 'work')::boolean is distinct from i.work and p ? 'work' and exists (select 1 from app.sourcing_quote where item_id = i.id) then raise exception 'It has quotes. Add a new one for the %.', case when i.work then 'product' else 'work' end using errcode = 'P0001'; end if;   -- a price for one is not a price for the job
  else
    i.requested := true; i.work := false;
  end if;
  i.title := app.sourcing_txt(p, 'title', i.title, 200);
  if length(coalesce(i.title, '')) < 2 then raise exception 'Say what we want to buy.' using errcode = 'P0001'; end if;
  if v_n is not null and (v_n <> trunc(v_n) or v_n not between 1 and 100000000) then raise exception 'How many is a whole number above zero.' using errcode = 'P0001'; end if;
  i.requested := coalesce((p ->> 'requested')::boolean, i.requested);
  i.work := coalesce((p ->> 'work')::boolean, i.work);
  i.spec := app.sourcing_txt(p, 'spec', i.spec, 2000);
  if p ? 'quantity' then i.quantity := v_n; end if;
  if p ? 'closed' then i.closed_at := case when (p ->> 'closed')::boolean then coalesce(i.closed_at, now()) end; end if;
  if v_id is null then
    if v_ref is not null and app.sourcing_about(v_kind, v_ref) is null then raise exception 'What this is for was not found. Open the page again.' using errcode = 'P0001'; end if;
    insert into app.sourcing_item (title, work, requested, spec, quantity, about_kind, about_ref, created_by)
      values (i.title, i.work, i.requested, i.spec, i.quantity, case when v_ref is not null then v_kind end, v_ref, p_staff) returning * into i;
    perform app.sourcing_said('asked for quotes: ' || i.title, i.id, p_staff);
  else
    update app.sourcing_item set title = i.title, work = i.work, requested = i.requested, spec = i.spec, quantity = i.quantity, closed_at = i.closed_at, updated_at = now() where id = i.id;
    perform app.sourcing_said('changed ' || i.title, i.id, p_staff);
  end if;
  return jsonb_build_object('ok', true, 'id', i.id);
exception when unique_violation then raise exception 'There is an open one with that name. Use it, or give this one another name.' using errcode = 'P0001';
end $$;

create function app.sourcing_supplier_save(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.sourcing_supplier; v_id uuid := app.sourcing_id(p, 'id'); v_ref uuid := app.sourcing_id(p, 'ref'); k record;
begin
  if v_id is null and v_ref is null then   -- a name typed by hand that is one of our own
    v_ref := (select x.ref from app.sourcing_known() x where x.kind = p ->> 'kind' and lower(btrim(x.name)) = lower(btrim(p ->> 'name')) and not exists (select 1 from app.sourcing_supplier y where y.kind = x.kind and y.ref = x.ref) limit 1);
  end if;
  if v_id is not null then
    select * into s from app.sourcing_supplier where id = v_id for update;
    if s.id is null then raise exception 'That supplier was not found.' using errcode = 'P0001'; end if;
    if p ? 'rev' and p ->> 'rev' is distinct from extract(epoch from s.updated_at)::text then raise exception 'Somebody changed it since you opened it. Close it and look again.' using errcode = 'P0001'; end if;
  elsif v_ref is not null then   -- one the business has already
    select * into k from app.sourcing_known() x where x.kind = p ->> 'kind' and x.ref = v_ref;
    if k.ref is null then raise exception 'That supplier was not found.' using errcode = 'P0001'; end if;
    perform pg_advisory_xact_lock(hashtext('sourcing:' || v_ref));
    select * into s from app.sourcing_supplier where kind = k.kind and ref = v_ref for update;
    if s.id is null then   -- typed by hand earlier under the same name: that row becomes this supplier
      update app.sourcing_supplier set ref = k.ref where kind = k.kind and ref is null and lower(btrim(name)) = lower(btrim(k.name)) returning * into s;
    end if;
    if s.id is null then
      insert into app.sourcing_supplier (kind, ref, name, contact_name, contact_email, contact_phone, created_by)
        values (k.kind, k.ref, left(k.name, 160), left(k.contact_name, 160), left(k.contact_email, 320), left(k.contact_phone, 60), p_staff) returning * into s;
    end if;
  end if;
  s.kind := coalesce(app.sourcing_txt(p, 'kind', s.kind, 31), 'other');
  if s.kind !~ '^[a-z][a-z_]{1,30}$' then raise exception 'Choose what kind of supplier it is.' using errcode = 'P0001'; end if;
  s.name := app.sourcing_txt(p, 'name', s.name, 160);
  if length(coalesce(s.name, '')) < 2 then raise exception 'Give the supplier''s name.' using errcode = 'P0001'; end if;
  s.url := app.sourcing_txt(p, 'url', s.url, 1000);
  if s.url !~* '^https?://' then raise exception 'The supplier''s link starts with https://' using errcode = 'P0001'; end if;
  s.contact_name := app.sourcing_txt(p, 'contact_name', s.contact_name, 160);
  s.contact_email := lower(app.sourcing_txt(p, 'contact_email', s.contact_email, 320));
  s.contact_phone := app.sourcing_txt(p, 'contact_phone', s.contact_phone, 60);
  s.card := coalesce(app.sourcing_txt(p, 'card', s.card, 10), 'not_asked');
  if s.card not in ('yes', 'no', 'no_answer', 'not_asked') then raise exception 'Say whether they take a card.' using errcode = 'P0001'; end if;
  s.other_payment := app.sourcing_txt(p, 'other_payment', s.other_payment, 300);
  s.next_action := app.sourcing_txt(p, 'next_action', s.next_action, 300);
  if p ? 'next_action_on' then s.next_action_on := app.sourcing_day(p, 'next_action_on', 'The day of the next step'); end if;
  s.notes := app.sourcing_txt(p, 'notes', s.notes, 2000);
  if s.id is null then
    insert into app.sourcing_supplier (kind, name, url, contact_name, contact_email, contact_phone, card, other_payment, next_action, next_action_on, notes, created_by)
      values (s.kind, s.name, s.url, s.contact_name, s.contact_email, s.contact_phone, s.card, s.other_payment, s.next_action, s.next_action_on, s.notes, p_staff) returning * into s;
    perform app.sourcing_said('added the supplier ' || s.name, s.id, p_staff);
  else
    update app.sourcing_supplier set kind = s.kind, name = s.name, url = s.url, contact_name = s.contact_name, contact_email = s.contact_email, contact_phone = s.contact_phone, card = s.card,
      other_payment = s.other_payment, next_action = s.next_action, next_action_on = s.next_action_on, notes = s.notes, updated_at = now() where id = s.id;
  end if;
  return jsonb_build_object('ok', true, 'id', s.id);
exception when unique_violation then raise exception 'That supplier is already in the list.' using errcode = 'P0001';
end $$;

-- A quote added or changed. supplier_id is a supplier of the list; or ref and kind, one of the business's own; or supplier, a new
-- name (one already in the list under that name and kind is used). A changed price, currency, terms or smallest order,
-- another file or message, or a later last day takes the confirmation away. rev: the version the person opened; a newer one refuses the save. A price from a supplier we were waiting on fills the row that waits. file_key comes from the server only.
create function app.sourcing_quote_save(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare q app.sourcing_quote; o app.sourcing_quote; i app.sourcing_item; v_sup uuid := app.sourcing_id(p, 'supplier_id'); v_id uuid := app.sourcing_id(p, 'id'); v_pay jsonb; v_n numeric; v_name text;
begin
  if v_id is not null then
    select * into q from app.sourcing_quote where id = v_id for update;
    if q.id is null then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
    if q.set_aside_at is not null then raise exception 'That quote was set aside. Add a new one.' using errcode = 'P0001'; end if;
    if p ? 'rev' and p ->> 'rev' is distinct from extract(epoch from q.updated_at)::text then raise exception 'Somebody changed it since you opened it. Close it and look again.' using errcode = 'P0001'; end if;
  end if;
  select * into i from app.sourcing_item where id = coalesce(q.item_id, app.sourcing_id(p, 'item_id')) for share;
  if i.id is null then raise exception 'Choose what the quote is for.' using errcode = 'P0001'; end if;
  if q.id is null and i.closed_at is not null then raise exception '% is closed. Open it again to add a quote.', i.title using errcode = 'P0001'; end if;
  -- how they can be paid is often in the quote itself: kept on the supplier. "Not asked" never wipes an answer.
  v_pay := (select coalesce(jsonb_object_agg(k, v), '{}') from jsonb_each(p) e(k, v) where k in ('card', 'other_payment') and v not in ('"not_asked"', '""', 'null'));
  if q.id is not null then v_sup := q.supplier_id;
  elsif v_sup is null and app.sourcing_id(p, 'ref') is not null then v_sup := (app.sourcing_supplier_save(jsonb_build_object('ref', p ->> 'ref', 'kind', p ->> 'kind'), p_staff) ->> 'id')::uuid;
  elsif v_sup is null then
    v_name := app.sourcing_txt(p, 'supplier', null, 160);
    if v_name is null then raise exception 'Choose the supplier.' using errcode = 'P0001'; end if;
    select id into v_sup from app.sourcing_supplier where lower(btrim(name)) = lower(v_name) and kind = coalesce(app.sourcing_txt(p, 'kind', null, 31), 'other');
    if v_sup is null then v_sup := (app.sourcing_supplier_save(jsonb_build_object('name', v_name, 'kind', p ->> 'kind'), p_staff) ->> 'id')::uuid; end if;
  end if;
  if not exists (select 1 from app.sourcing_supplier where id = v_sup) then raise exception 'That supplier was not found.' using errcode = 'P0001'; end if;
  if v_pay <> '{}' then perform app.sourcing_supplier_save(v_pay || jsonb_build_object('id', v_sup), p_staff); end if;
  if q.id is null then select * into q from app.sourcing_quote where item_id = i.id and supplier_id = v_sup and set_aside_at is null and unit_price is null for update;
    if q.id is not null then p := (select coalesce(jsonb_object_agg(k, v), '{}') from jsonb_each(p) e(k, v) where v not in ('""', 'null')); end if;   -- what the waiting row says already stays
  end if;
  o := q;
  if p ? 'quoted_on' then q.quoted_on := app.sourcing_day(p, 'quoted_on', 'The day of the quote'); end if;
  if p ? 'valid_until' then q.valid_until := app.sourcing_day(p, 'valid_until', 'The last day of the price'); end if;
  if p ? 'unit_price' then q.unit_price := round(app.sourcing_num(p, 'unit_price', 'The price'), 4); end if;
  if p ? 'moq' then
    v_n := app.sourcing_num(p, 'moq', 'The smallest order');
    if v_n is not null and (v_n <> trunc(v_n) or v_n not between 1 and 100000000) then raise exception 'The smallest order is a whole number above zero.' using errcode = 'P0001'; end if;
    q.moq := v_n;
  end if;
  q.currency := upper(app.sourcing_txt(p, 'currency', q.currency, 3));
  q.price_terms := app.sourcing_txt(p, 'price_terms', q.price_terms, 10);
  q.shipping := app.sourcing_txt(p, 'shipping', q.shipping, 500);
  q.lead_time := app.sourcing_txt(p, 'lead_time', q.lead_time, 200);
  q.samples := app.sourcing_txt(p, 'samples', q.samples, 500);
  q.link := app.sourcing_txt(p, 'link', q.link, 1000);
  q.notes := app.sourcing_txt(p, 'notes', q.notes, 2000);
  q.source_text := app.sourcing_txt(p, 'source_text', q.source_text, 20000);
  q.file_key := app.sourcing_txt(p, 'file_key', q.file_key, 200);
  if i.work then q.price_terms := case when q.unit_price is not null then 'all_in' end; q.moq := null; q.shipping := null; q.samples := null; end if;   -- a piece of work has one price, everything in it
  if jsonb_typeof(p -> 'asked') = 'array' then q.asked := array(select distinct x from jsonb_array_elements_text(p -> 'asked') x order by x); end if;
  q.asked := coalesce(q.asked, '{}');
  if not q.asked <@ array['unit_price', 'price_terms', 'moq', 'shipping', 'lead_time', 'samples'] then raise exception 'Say which answers you wait for.' using errcode = 'P0001'; end if;
  if q.unit_price is null then
    q.currency := null;
    if not 'unit_price' = any (q.asked) then raise exception 'Give the price, or mark that you asked for it and have no answer yet.' using errcode = 'P0001'; end if;
  elsif q.unit_price <= 0 or q.unit_price > 1000000000 then raise exception 'The price is above zero.' using errcode = 'P0001';
  elsif coalesce(q.currency, '') !~ '^[A-Z]{3}$' then raise exception 'Choose the currency the supplier quoted in.' using errcode = 'P0001';
  end if;
  if q.price_terms not in ('all_in', 'exw', 'fob', 'cif', 'ddp', 'other') then raise exception 'Choose what the price includes.' using errcode = 'P0001'; end if;
  if q.link !~* '^https?://' then raise exception 'The link starts with https://' using errcode = 'P0001'; end if;
  if q.quoted_on > (now() at time zone 'America/Toronto')::date then raise exception 'The day of the quote is in the future.' using errcode = 'P0001'; end if;
  if q.valid_until < q.quoted_on then raise exception 'The price ends before the day of the quote.' using errcode = 'P0001'; end if;
  if (o.file_key, o.source_text) is distinct from (q.file_key, q.source_text) and (o.file_key is not null or o.source_text is not null) then
    q.earlier := q.earlier || jsonb_build_object('file_key', o.file_key, 'source_text', o.source_text, 'at', now()); end if;
  if (o.unit_price, o.currency, o.price_terms, o.moq, o.file_key, o.source_text) is distinct from (q.unit_price, q.currency, q.price_terms, q.moq, q.file_key, q.source_text)
    or coalesce(q.valid_until, 'infinity') > coalesce(o.valid_until, 'infinity') then q.verified_at := null; q.verified_by := null; end if;
  if q.id is null then
    insert into app.sourcing_quote (item_id, supplier_id, quoted_on, valid_until, currency, unit_price, price_terms, moq, shipping, lead_time, samples, link, notes, asked, source_text, file_key, created_by)
      values (i.id, v_sup, q.quoted_on, q.valid_until, q.currency, q.unit_price, q.price_terms, q.moq, q.shipping, q.lead_time, q.samples, q.link, q.notes, q.asked, q.source_text, q.file_key, p_staff) returning * into q;
  else
    update app.sourcing_quote set quoted_on = q.quoted_on, valid_until = q.valid_until, currency = q.currency, unit_price = q.unit_price, price_terms = q.price_terms, moq = q.moq, shipping = q.shipping, lead_time = q.lead_time,
      samples = q.samples, link = q.link, notes = q.notes, asked = q.asked, source_text = q.source_text, file_key = q.file_key, earlier = q.earlier, verified_at = q.verified_at, verified_by = q.verified_by, updated_at = now() where id = q.id;
  end if;
  perform app.sourcing_said(case when q.unit_price is null then 'waits for a quote: ' when o.id is null or o.unit_price is null then 'added a quote: ' else 'changed a quote: ' end || i.title, i.id, p_staff);
  return jsonb_build_object('ok', true, 'id', q.id);
exception when unique_violation then raise exception 'That quote is already in the list.' using errcode = 'P0001';
end $$;

create function app.sourcing_quote_confirm(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare q app.sourcing_quote;
begin
  select * into q from app.sourcing_quote where id = app.sourcing_id(p, 'id') and set_aside_at is null for update;
  if q.id is null then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
  if q.unit_price is null then raise exception 'There is no price to confirm.' using errcode = 'P0001'; end if;
  -- the price the person saw: one changed meanwhile is looked at again
  if (app.sourcing_num(p, 'unit_price', 'The price'), p ->> 'currency', p ->> 'price_terms', app.sourcing_num(p, 'moq', 'The smallest order')) is distinct from (q.unit_price, q.currency, q.price_terms, q.moq::numeric) then
    raise exception 'The quote changed. Look at it again.' using errcode = 'P0001'; end if;
  update app.sourcing_quote set verified_at = coalesce(verified_at, now()), verified_by = coalesce(verified_by, p_staff), updated_at = now() where id = q.id;
  perform app.sourcing_said('confirmed a price: ' || (select title from app.sourcing_item where id = q.item_id), q.item_id, p_staff);
  return jsonb_build_object('ok', true, 'id', q.id);
end $$;

create function app.sourcing_quote_aside(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_item uuid; v_why text := app.sourcing_txt(p, 'why', null, 300);
begin
  if v_why is null then raise exception 'Say why it is set aside.' using errcode = 'P0001'; end if;
  update app.sourcing_quote set set_aside_at = now(), set_aside_by = p_staff, set_aside_why = v_why, updated_at = now() where id = app.sourcing_id(p, 'id') and set_aside_at is null returning item_id into v_item;
  if v_item is null then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
  perform app.sourcing_said('set a quote aside: ' || (select title from app.sourcing_item where id = v_item), v_item, p_staff);
  return jsonb_build_object('ok', true);
end $$;

-- every item with its quotes side by side, the ones with no price yet first; then the suppliers, the business's own among them
create function app.sourcing_board(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'title', i.title, 'work', i.work, 'requested', i.requested, 'spec', i.spec, 'quantity', i.quantity, 'closed', i.closed_at is not null, 'rev', extract(epoch from i.updated_at)::text, 'needs_quote', n.needs,
        'about', case when i.about_ref is not null then app.sourcing_about(i.about_kind, i.about_ref) end,
        'quotes', coalesce((select jsonb_agg(app.sourcing_quote_json(q) order by q.unit_price is null, q.currency, q.price_terms, q.unit_price, q.created_at) from app.sourcing_quote q where q.item_id = i.id and q.set_aside_at is null), '[]'))
        order by i.closed_at is not null, n.needs desc, i.closed_at desc, lower(i.title))
      from (select * from app.sourcing_item x where x.closed_at is null union all (select * from app.sourcing_item x where x.closed_at is not null order by x.closed_at desc limit 50)) i
      cross join lateral (select i.requested and i.closed_at is null and not exists (select 1 from app.sourcing_quote q where q.item_id = i.id and q.set_aside_at is null and q.unit_price is not null) needs) n), '[]'),
    'suppliers', coalesce((select jsonb_agg(s.j order by lower(s.j ->> 'name')) from (
        select to_jsonb(x) - array['created_by', 'created_at', 'updated_at'] || jsonb_build_object('rev', extract(epoch from x.updated_at)::text, 'quotes', (select count(*) from app.sourcing_quote q where q.supplier_id = x.id and q.set_aside_at is null)) j from app.sourcing_supplier x
        union all
        select jsonb_build_object('id', null, 'kind', k.kind, 'ref', k.ref, 'name', k.name, 'url', null, 'contact_name', k.contact_name, 'contact_email', k.contact_email, 'contact_phone', k.contact_phone, 'card', 'not_asked',
          'other_payment', null, 'next_action', null, 'next_action_on', null, 'notes', null, 'quotes', 0)
          from app.sourcing_known() k where not exists (select 1 from app.sourcing_supplier x where x.kind = k.kind and x.ref = k.ref)) s), '[]')) $$;

-- The one way in, from the business's staff door.
create function app.sourcing_door(p_name text, p jsonb, p_staff uuid, p_role text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if app.sourcing_may(coalesce(p_role, '')) is not true then raise exception 'You do not have access to supplier quotes.' using errcode = '42501'; end if;
  p := coalesce(p, '{}');
  return case p_name when 'sourcing' then app.sourcing_board(p)
    when 'sourcing_file' then (select jsonb_build_object('key', q.file_key) from app.sourcing_quote q where q.id = app.sourcing_id(p, 'id') and q.file_key is not null)
    when 'sourcing_item_save' then app.sourcing_item_save(p, p_staff) when 'sourcing_supplier_save' then app.sourcing_supplier_save(p, p_staff)
    when 'sourcing_quote_save' then app.sourcing_quote_save(p, p_staff) when 'sourcing_quote_confirm' then app.sourcing_quote_confirm(p, p_staff)
    when 'sourcing_quote_aside' then app.sourcing_quote_aside(p, p_staff) end;
end $$;

do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'app'::regnamespace and proname like 'sourcing\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
grant select, insert, update, delete on app.sourcing_supplier, app.sourcing_item, app.sourcing_quote to service_role;
-- what the form opens with, from the repair or the item the person came from
create function app.s_sourcing_from(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  perform app.need_role('operations');
  return coalesce((select jsonb_build_object('about_kind', 'repair', 'about_ref', m.id, 'title', left(m.title || ', ' || l.title, 200), 'spec', m.detail, 'work', true) from app.maintenance_item m join app.listing l on l.id = m.listing_id where p ->> 'kind' = 'repair' and m.id = (p ->> 'id')::uuid),
    (select jsonb_build_object('about_kind', 'stock', 'about_ref', i.id, 'title', i.name || ', ' || app.stock_place(i), 'spec', 'Counted in ' || i.unit || coalesce('. ' || i.buy_note, ''), 'work', false) from app.stock_item i where p ->> 'kind' = 'stock' and i.id = (p ->> 'id')::uuid));
end $$;

-- ================================================================ 3. the person who gets the turnovers first
alter table app.staff add column first_crew boolean not null default false;
create unique index staff_first_crew on app.staff (first_crew) where first_crew;
-- the check-out day somebody was chosen for, by a person (also "nobody yet") or by the site: the first choice never takes that turnover back.
-- A stay that moves to another day is a new question.
alter table app.turnover add column chosen_for date;
update app.turnover t set chosen_for = k.check_out from app.booking k where k.id = t.booking_id and t.assignee_staff_id is not null and t.status <> 'done';
select pg_temp.patch_fn('app.d_turnover_assign(jsonb)'::regprocedure, 'set assignee_staff_id = s.id where', 'set assignee_staff_id = s.id, chosen_for = (select k.check_out from app.booking k where k.id = turnover.booking_id) where');

create function app.first_crew_ok(s app.staff) returns boolean language sql stable set search_path = app, pg_temp as $$ select s.active and s.role in ('crew', 'operations') and not app.is_agent(s.id) $$;
-- Every open turnover of the next 14 days that nobody has. It waits 15 minutes after it was made, so Operations can choose first.
-- What it gave goes out as one email.
create function app.first_crew_run(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.staff; r record; v_today date := (p_now at time zone 'America/Toronto')::date; v_jobs jsonb := '[]';
begin
  select * into s from app.staff x where x.first_crew and app.first_crew_ok(x);
  if s.id is null then return jsonb_build_object('jobs', v_jobs); end if;
  for r in select t.id, t.due_at, l.title, k.check_out from app.turnover t join app.booking k on k.id = t.booking_id join app.listing l on l.id = t.listing_id
            where t.status = 'open' and t.assignee_staff_id is null and t.created_at <= p_now - interval '15 minutes' and k.status in ('confirmed', 'checked_in', 'checked_out') and k.check_out between v_today and v_today + 14
              and t.chosen_for is distinct from k.check_out
            order by t.due_at limit 50 for update of t skip locked loop
    update app.turnover set assignee_staff_id = s.id, chosen_for = r.check_out where id = r.id;
    perform app.activity_add('assigned', 'turnover', r.id::text, 'Turnover given to ' || s.name || ', the first choice', '/staff/turnovers/' || r.id, null);
    v_jobs := v_jobs || jsonb_build_object('id', r.id, 'listing', r.title, 'due_at', r.due_at);
  end loop;
  if jsonb_array_length(v_jobs) > 0 then perform app.live_bump(array['turnovers']); end if;
  return jsonb_build_object('email', s.email, 'jobs', v_jobs);
end $$;
create function app.d_crew_first(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.staff; v_id uuid := nullif(p ->> 'staff_id', '')::uuid;
begin
  perform app.need_role('admin');
  perform pg_advisory_xact_lock(hashtext('crew_first'));
  if v_id is not null then
    select * into s from app.staff where id = v_id;
    if s.id is null or not app.first_crew_ok(s) then raise exception 'Pick a crew member who is active.'; end if;
  end if;
  update app.staff set first_crew = false where first_crew and id is distinct from v_id;
  update app.staff set first_crew = true where id = v_id and not first_crew;
  perform app.activity_add('changed', 'staff', coalesce(v_id::text, 'first_crew'), case when v_id is null then 'Nobody is the first choice for turnovers' else s.name || ' is the first choice for turnovers' end, '/staff/crew-plan', app.me());
  perform app.live_bump(array['turnovers']);
  return jsonb_build_object('ok', true);
end $$;
select pg_temp.patch_fn('app.s_crew_plan(jsonb)'::regprocedure, $o$'cap', v_cap,$o$, $n$'cap', v_cap, 'first', case when current_setting('app.staff_role', true) = 'crew' then null else (select jsonb_build_object('id', x.id, 'name', x.name, 'ok', app.first_crew_ok(x)) from app.staff x where x.first_crew) end,$n$);

-- ================================================================ 4. the owner's money
select pg_temp.patch_fn('app.owner_home(text)'::regprocedure, $o$    'to_sign',$o$, $n$    'coming_cents', (select coalesce(sum(y.amount_cents - y.reversed_cents), 0) from app.payout y where y.party_id = o.id and y.status in ('pending', 'held', 'sending', 'failed')),
    'paid_year_cents', (select coalesce(sum(y.amount_cents - y.reversed_cents), 0) from app.payout y where y.party_id = o.id and y.status = 'sent' and extract(year from y.sent_at at time zone 'America/Toronto') = extract(year from now() at time zone 'America/Toronto')),
    'to_sign',$n$);
-- the day in Toronto, as the two above; and what was paid in a year without the part that came back
select pg_temp.patch_fn('app.owner_home(text)'::regprocedure, $o$date_trunc('month', current_date)$o$, $n$date_trunc('month', now() at time zone 'America/Toronto')$n$);
select pg_temp.patch_fn('app.owner_year(text, integer)'::regprocedure, 'sum(y.amount_cents)', 'sum(y.amount_cents - y.reversed_cents)');

-- ================================================================ the staff door
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'staff_read:crew_plan' then$o$, $n$    when 'admin_do:crew_first' then return app.d_crew_first(p);
    when 'staff_read:sourcing_from' then return app.s_sourcing_from(p);
    when 'staff_read:sourcing', 'staff_read:sourcing_file', 'staff_do:sourcing_item_save', 'staff_do:sourcing_supplier_save', 'staff_do:sourcing_quote_save', 'staff_do:sourcing_quote_confirm', 'staff_do:sourcing_quote_aside'
      then return app.sourcing_door(p_name, p, p_staff, case when v_owner then 'admin' else v_role end);
    when 'staff_read:crew_plan' then$n$);

-- browsers call none of this; the server role calls every function here (db/tests/02_security.sql)
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('s_sourcing_from', 'first_crew_ok', 'first_crew_run', 'd_crew_first') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 221, applied_at = now();
