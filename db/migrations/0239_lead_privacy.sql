-- 0239: what a business reads about interest never follows from a contact somebody typed (REQ-140; kit 0.108.0 supplier-leads).
-- A person is their signed-in account, else their browser. The business's own account is not interest. Deleting captures forgets
-- only what went with them, and an unsent form is listed after half an hour. Test: db/tests/74_supplier_leads.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app.biz_own(p_business uuid, p_account uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.supply_business b where b.id = p_business and b.customer_id = p_account) $$;
-- p: business_id (null: our own item), item_id, item, stage, email, phone, from, to, quantity, needs. True when it is new. Interest
-- after a request is not told again. A request removes nothing: its address is typed, and anyone can type another person's.
create or replace function app.biz_lead_add(p jsonb) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
declare v_item uuid := (p ->> 'item_id')::uuid; v_stage text := p ->> 'stage'; e text := app.biz_email_key(p ->> 'email'); f text := app.biz_phone_key(p ->> 'phone'); v_old text[];
begin
  if v_item is null or (e is null and f is null) then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('app.biz_lead:' || v_item, 0));
  select array_agg(stage) into v_old from app.biz_lead where item_id = v_item and (email_key = e or phone_key = f);
  if v_stage <> 'request' and (v_old && array['request'] or v_old && array[v_stage] or (v_stage = 'look' and v_old && array['unfinished'])) then return false; end if;
  if v_stage = 'unfinished' then delete from app.biz_lead where item_id = v_item and email_key = e and stage = 'look'; end if;
  insert into app.biz_lead (business_id, item_id, item, stage, email_key, phone_key, from_date, to_date, quantity, needs)
    values ((p ->> 'business_id')::uuid, v_item, left(app.mask_contact(p ->> 'item'), 200), v_stage, e, f,
      nullif(p ->> 'from', '')::date, nullif(p ->> 'to', '')::date, (p ->> 'quantity')::integer, nullif(left(app.mask_contact(btrim(p ->> 'needs')), 2000), ''));
  return true;
end $$;

-- the business's own list: interest that did not become a request (requests have their own list in the brand). An unsent form shows
-- after half an hour, so one that is being filled in is never listed.
create or replace function app.biz_leads(p_business uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'item', x.item, 'stage', x.stage, 'from', x.from_date, 'to', x.to_date, 'quantity', x.quantity, 'needs', x.needs, 'at', x.at) order by x.at desc), '[]'::jsonb)
    from (select * from app.biz_lead where business_id = p_business and stage <> 'request' and (stage <> 'unfinished' or at < now() - interval '30 minutes') order by at desc limit 100) x $$;

-- businesses with news, each at most once a day; what is older than half a year goes. A brand whose email cannot be queued calls
-- app.biz_lead_undo, and the news comes again.
create or replace function app.biz_lead_due(p_limit integer default 50) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb;
begin
  delete from app.biz_lead where at < now() - interval '180 days';
  with due as (
    select business_id from app.biz_lead x where x.business_id is not null and x.told_at is null and x.stage <> 'request' and x.at < now() - case when x.stage = 'unfinished' then interval '30 minutes' else interval '10 minutes' end
      and not exists (select 1 from app.biz_told t where t.business_id = x.business_id and t.at > now() - interval '1 day')
    group by business_id order by min(x.at) limit p_limit
  ), stamped as (
    insert into app.biz_told (business_id, at) select business_id, now() from due on conflict (business_id) do update set at = excluded.at returning business_id
  ), told as (
    update app.biz_lead l set told_at = now() from stamped s where l.business_id = s.business_id and l.told_at is null and l.stage <> 'request' and (l.stage <> 'unfinished' or l.at < now() - interval '30 minutes') returning l.business_id, l.item
  )
  select coalesce(jsonb_agg(jsonb_build_object('business_id', business_id, 'n', n, 'items', items)), '[]'::jsonb) into v
    from (select business_id, count(*) n, jsonb_agg(distinct item) items from told group by business_id) t;
  return v;
end $$;
-- who a person is to a business: the signed-in account's address, else the browser. Never a typed address.
create function app.biz_key(p_account uuid, p_browser uuid) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(nullif(lower(app.lead_account(p_account) ->> 'email'), ''), 'guest:' || p_browser) $$;
-- ---------------------------------------------------------------- a form about an item was typed and not sent
create or replace function app.biz_lead_unsent() returns trigger language plpgsql set search_path = app, pg_temp as $$
declare b record;
begin
  -- never in the way of the team's own lead
  begin
    select * into b from app.biz_about(new.about);
    if found and not coalesce(app.biz_own(b.business_id, new.account_id), false) then
      perform app.biz_lead_add(jsonb_build_object('business_id', b.business_id, 'item_id', b.item_id, 'item', b.item, 'stage', 'unfinished', 'email', app.biz_key(new.account_id, new.browser)));
      -- the half hour runs from the last thing typed
      update app.biz_lead set at = now() where item_id = b.item_id and stage = 'unfinished' and told_at is null and email_key = app.biz_email_key(app.biz_key(new.account_id, new.browser));
    end if;
  exception when others then raise warning 'biz_lead_unsent: not told (%)', sqlstate;
  end;
  return new;
end $$;
-- as it is typed, and not when the team's lead is made: whether that happens depends on the address typed
drop trigger biz_lead_unsent on app.lead_capture;
create trigger biz_lead_unsent after insert or update of about, account_id, typed_at on app.lead_capture for each row
  when (new.sent_at is null) execute function app.biz_lead_unsent();
-- the form went through (lead_form_done): it is not unfinished, and the look before it is not news either
create function app.biz_form_done(p_account uuid, p_browser uuid, p_about text) returns void language sql security definer set search_path = app, pg_temp as $$
  delete from app.biz_lead where stage <> 'request' and item_id in (select item_id from app.biz_about(p_about))
     and email_key in (app.biz_email_key(app.biz_key(p_account, p_browser)), app.biz_email_key('guest:' || p_browser)) $$;
-- what was typed is taken back or grows old: the unsent form goes with it, and a browser with nothing left is forgotten
create or replace function app.biz_capture_gone() returns trigger language plpgsql set search_path = app, pg_temp as $$
begin
  if old.sent_at is null and not exists (select 1 from app.lead_capture where browser = old.browser and sent_at is null and about = old.about) then
    perform app.biz_form_done(old.account_id, old.browser, old.about);
  end if;
  if not exists (select 1 from app.lead_capture where browser = old.browser) then
    delete from app.biz_lead where email_key = app.biz_email_key('guest:' || old.browser) and stage <> 'request';
  end if;
  return old;
end $$;
select pg_temp.patch_fn('app.lead_form_done(jsonb)'::regprocedure, $o$sent_at is null returning * into c;$o$,
  $n$sent_at is null returning * into c;
  if c.id is not null then perform app.biz_form_done(c.account_id, c.browser, c.about); end if;$n$);
-- a visitor who chose the least is forgotten, forms sent before or not
select pg_temp.patch_fn('app.lead_forget(jsonb)'::regprocedure, $o$  return jsonb_build_object('ok', true);$o$,
  $n$  delete from app.biz_lead where email_key = app.biz_email_key('guest:' || v_browser) and stage <> 'request';
  return jsonb_build_object('ok', true);$n$);

-- p: browser, account_id, about (the page), visitor. Known: signed in, or this browser left a contact before. Nobody else is a
-- lead: there is no way to reach them. One lead per person and item.
create or replace function app.lead_look(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b record; v jsonb := '{}'; v_account uuid := nullif(p ->> 'account_id', '')::uuid; v_browser uuid := (p ->> 'browser')::uuid; v_key text; v_name text; v_email text; v_phone text; v_lead jsonb; v_who app.lead_who; v_no jsonb := jsonb_build_object('ok', false);
begin
  if app.lead_opt('capture_on') is distinct from 1 then return v_no; end if;
  select * into b from app.biz_about(p ->> 'about');
  if not found then return v_no; end if;
  if v_account is not null then v := coalesce(app.lead_account(v_account), '{}'); end if;
  v_name := v ->> 'name'; v_email := lower(nullif(v ->> 'email', '')); v_phone := nullif(v ->> 'phone', '');
  v_key := app.biz_key(v_account, v_browser);
  if coalesce(app.biz_own(b.business_id, v_account), false) then return v_no; end if;
  if v_email is null and v_phone is null then
    v_account := null;
    select x.name, x.email, x.phone into v_name, v_email, v_phone from app.lead_capture x where x.browser = v_browser and x.typed_at > now() - interval '90 days' order by x.typed_at desc limit 1;
  end if;
  if v_email is null and v_phone is null then return v_no; end if;
  -- counted before the limits, so a repeat look spends none of them
  if exists (select 1 from app.biz_lead x where x.item_id = b.item_id and x.email_key = app.biz_email_key(v_key)) then return v_no; end if;
  -- the browser mark is the visitor's to choose: the address it comes from has its own limit
  if not (app.rate_check('lead-look:' || v_browser, 20, '1 day') and app.rate_check('lead-look-from:' || coalesce(p ->> 'visitor', ''), 20, '1 day') and app.rate_check('lead-look', 300, '1 day')) then return v_no; end if;
  if not app.biz_lead_add(jsonb_build_object('business_id', b.business_id, 'item_id', b.item_id, 'item', b.item, 'stage', 'look', 'email', v_key)) then return v_no; end if;
  -- the business has its news; whether our team gets a lead depends on the contact, and the business never sees which
  v_who := row(v_name, v_email, v_phone, v_account, 'long_look', now() - interval '30 days')::app.lead_who;
  if app.lead_quiet(v_who) or app.lead_sent_since(v_who) then return v_no; end if;
  v_lead := app.lead_open(jsonb_build_object('name', v_name, 'email', v_email, 'phone', v_phone, 'source', 'unfinished_form', 'form', 'long_look', 'about', p ->> 'about', 'visitor', p ->> 'visitor', 'account_id', v_account));
  if (v_lead ->> 'new')::boolean then update app.lead set follow_up_at = now() + make_interval(mins => app.lead_opt('follow_minutes')) where id = (v_lead ->> 'id')::uuid; end if;
  return jsonb_build_object('ok', true) || v_lead;
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('biz_own', 'biz_key', 'biz_form_done') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
update app.schema_marker set version = 239, applied_at = now();
