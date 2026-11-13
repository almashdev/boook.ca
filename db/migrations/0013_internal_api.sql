-- The read models behind the hub contract (/internal/v1, spec section 7) and the grants for the server role.
-- Lists are keyset paged in SQL: p.limit rows and p.cursor_t / p.cursor_id from the row before. One query per list.
-- Titles and summaries never carry an email address or a phone number.
create function app.api_page(p_rows jsonb, p_limit integer, p_tkey text) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'data', coalesce((select jsonb_agg(e order by o) from jsonb_array_elements(p_rows) with ordinality x(e, o) where o <= p_limit), '[]'::jsonb),
    'next', case when jsonb_array_length(p_rows) > p_limit then jsonb_build_object('t', p_rows -> (p_limit - 1) ->> p_tkey, 'id', p_rows -> (p_limit - 1) ->> 'id') end) $$;
create function app.api_limit(p jsonb) returns integer language sql immutable as $$ select least(greatest(coalesce((p ->> 'limit')::integer, 50), 1), 200) $$;

create function app.api_todo(t app.todo) returns jsonb language sql stable as $$
  select jsonb_build_object('id', t.id::text, 'kind', t.kind, 'title', t.title, 'detail', t.detail,
    'priority', case t.priority when 1 then 'high' when 3 then 'low' else 'normal' end, 'due_at', (t.due::timestamp at time zone 'UTC'),
    'role', t.role, 'assignee_staff_id', t.assignee_staff_id::text, 'status', case when t.done_at is not null then 'closed' when t.snoozed_until > now() then 'snoozed' else 'open' end,
    'url', t.url, 'opened_at', t.created_at, 'closed_at', t.done_at) $$;

create function app.api_todos(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select app.api_page(coalesce(jsonb_agg(app.api_todo(t) order by t.created_at desc, t.id desc), '[]'::jsonb), app.api_limit(p), 'opened_at') from (
    select * from app.todo t
    where (coalesce(p ->> 'status', 'all') = 'all' or (p ->> 'status' = 'open') = (t.done_at is null))
      and (p ->> 'assignee' is null or t.assignee_staff_id::text = p ->> 'assignee') and (p ->> 'role' is null or t.role = p ->> 'role')
      and (p ->> 'cursor_t' is null or (t.created_at, t.id) < ((p ->> 'cursor_t')::timestamptz, (p ->> 'cursor_id')::uuid))
    order by t.created_at desc, t.id desc limit app.api_limit(p) + 1) t $$;

-- Alerts are stored one row per staff member; the hub sees one per thing.
create function app.api_alerts(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select app.api_page(coalesce(jsonb_agg(a.j order by a.raised_at desc, a.id desc), '[]'::jsonb), app.api_limit(p), 'raised_at') from (
    select g.id, g.raised_at, jsonb_build_object('id', g.id::text, 'severity', case g.tier when 'urgent' then 'high' when 'digest' then 'low' else 'normal' end,
      'title', g.title, 'detail', g.body, 'role', null, 'url', g.url, 'raised_at', g.raised_at, 'cleared_at', g.cleared_at) as j
    from (select (array_agg(id order by id))[1] as id, min(created_at) as raised_at, min(tier) as tier, min(title) as title, min(body) as body, min(url) as url,
                 case when bool_and(read_at is not null) then max(read_at) end as cleared_at
          from app.alert group by code, coalesce(ref, id::text)) g
    where (coalesce(p ->> 'open', '0') <> '1' or g.cleared_at is null)
      and (p ->> 'cursor_t' is null or (g.raised_at, g.id) < ((p ->> 'cursor_t')::timestamptz, (p ->> 'cursor_id')::uuid))
    order by g.raised_at desc, g.id desc limit app.api_limit(p) + 1) a $$;

create function app.api_activity(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select app.api_page(coalesce(jsonb_agg(jsonb_build_object('id', a.id::text, 'at', a.at, 'actor_staff_id', a.actor_staff_id::text, 'actor_label', coalesce(a.actor, 'Website'),
      'verb', a.kind, 'object_kind', a.object_kind, 'object_id', a.object_id, 'summary', a.summary, 'url', a.url) order by a.id desc), '[]'::jsonb), app.api_limit(p), 'id') from (
    select * from app.activity a where (p ->> 'cursor_id' is null or a.id < (p ->> 'cursor_id')::bigint) order by a.id desc limit app.api_limit(p) + 1) a $$;

create function app.api_lead_row(d app.lead) returns jsonb language sql stable as $$
  select jsonb_build_object('id', d.id::text, 'created_at', d.created_at, 'status', d.status, 'source', d.source, 'name', d.name, 'has_email', d.email is not null,
    'has_phone', d.phone is not null, 'assignee_staff_id', d.owner_id::text, 'last_contact_at', d.last_contact_at, 'next_step', d.next_step,
    'value_cents', d.value_cents, 'currency', case when d.value_cents is not null then 'CAD' end, 'customer_id', d.customer_id::text, 'url', '/staff/leads/' || d.id) $$;

create function app.api_leads(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select app.api_page(coalesce(jsonb_agg(app.api_lead_row(d) order by d.created_at desc, d.id desc), '[]'::jsonb), app.api_limit(p), 'created_at') from (
    select * from app.lead d
    where (p ->> 'status' is null or d.status = p ->> 'status') and (p ->> 'assignee' is null or d.owner_id::text = p ->> 'assignee')
      and (p ->> 'from' is null or d.created_at >= (p ->> 'from')::date) and (p ->> 'to' is null or d.created_at < (p ->> 'to')::date + 1)
      and (p ->> 'q' is null or d.name ilike '%' || (p ->> 'q') || '%')
      and (p ->> 'cursor_t' is null or (d.created_at, d.id) < ((p ->> 'cursor_t')::timestamptz, (p ->> 'cursor_id')::uuid))
    order by d.created_at desc, d.id desc limit app.api_limit(p) + 1) d $$;

create function app.api_lead(p_id text) returns jsonb language sql stable security definer set search_path = app as $$
  select app.api_lead_row(d) || jsonb_build_object('email', d.email, 'phone', d.phone,
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('at', n.at, 'staff_id', n.author::text, 'text', n.body) order by n.at), '[]'::jsonb) from app.lead_note n where n.lead_id = d.id))
  from app.lead d where d.id::text = p_id $$;

create function app.api_order_row(k app.booking) returns jsonb language sql stable set search_path = app as $$
  select jsonb_build_object('id', k.id::text, 'kind', 'booking', 'number', k.number, 'status', k.status, 'status_group', app.booking_status_group(k.status),
    'placed_at', k.placed_at, 'starts_at', (k.check_in::timestamp at time zone 'UTC'), 'ends_at', (k.check_out::timestamp at time zone 'UTC'),
    'customer_id', k.customer_id::text, 'customer_name', (select name from app.customer where id = k.customer_id),
    'total_cents', k.estimate_cents, 'paid_cents', 0, 'balance_cents', case when k.status = 'confirmed' then k.estimate_cents else 0 end, 'currency', k.currency,
    'assignee_staff_id', k.assignee_staff_id::text, 'url', '/staff/requests/' || k.id) $$;

create function app.api_orders(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select app.api_page(coalesce(jsonb_agg(app.api_order_row(k) order by k.placed_at desc, k.id desc), '[]'::jsonb), app.api_limit(p), 'placed_at') from (
    select * from app.booking k
    where (p ->> 'status' is null or k.status = p ->> 'status') and (p ->> 'customer_id' is null or k.customer_id::text = p ->> 'customer_id')
      and (p ->> 'from' is null or k.placed_at >= (p ->> 'from')::date) and (p ->> 'to' is null or k.placed_at < (p ->> 'to')::date + 1)
      and (p ->> 'q' is null or k.number ilike '%' || (p ->> 'q') || '%')
      and (p ->> 'cursor_t' is null or (k.placed_at, k.id) < ((p ->> 'cursor_t')::timestamptz, (p ->> 'cursor_id')::uuid))
    order by k.placed_at desc, k.id desc limit app.api_limit(p) + 1) k $$;

create function app.api_order(p_id text) returns jsonb language sql stable security definer set search_path = app as $$
  select app.api_order_row(k) || jsonb_build_object(
    'lines', jsonb_build_array(jsonb_build_object('label', l.title || ', ' || (k.check_out - k.check_in) || ' nights (estimate)', 'qty', k.check_out - k.check_in, 'amount_cents', k.estimate_cents)),
    'payments', '[]'::jsonb,
    'timeline', jsonb_build_array(jsonb_build_object('at', k.placed_at, 'label', 'Requested')) || case when k.answered_at is not null then jsonb_build_array(jsonb_build_object('at', k.answered_at, 'label', 'Answered: ' || replace(k.status, '_', ' '))) else '[]'::jsonb end)
  from app.booking k join app.listing l on l.id = k.listing_id where k.id::text = p_id $$;

-- Money: there is no payment ledger until stays are paid on the site, so every figure is a true zero.
create function app.api_money_days(p_from date, p_to date) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', to_char(d, 'YYYY-MM-DD'), 'currency', 'CAD', 'gross_cents', 0, 'refunds_cents', 0, 'fees_cents', 0, 'net_cents', 0, 'payouts_cents', 0,
    'outstanding_cents', 0, 'orders_count', (select count(*) from app.booking k where k.placed_at::date = d)::integer, 'average_order_cents', 0,
    'by_method', jsonb_build_object('card', 0, 'etransfer', 0, 'cash', 0, 'other', 0)) order by d), '[]'::jsonb)
  from generate_series(greatest(p_from, p_to - 399), p_to, interval '1 day') d $$;

create function app.api_money_summary(p_from date, p_to date) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('currency', 'CAD', 'gross_cents', 0, 'refunds_cents', 0, 'fees_cents', 0, 'net_cents', 0, 'payouts_cents', 0, 'outstanding_cents', 0,
    'orders_count', (select count(*) from app.booking k where k.placed_at::date between p_from and p_to)::integer, 'average_order_cents', 0,
    'by_method', jsonb_build_object('card', 0, 'etransfer', 0, 'cash', 0, 'other', 0)) $$;

create function app.api_customers_changes(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select app.api_page(coalesce(jsonb_agg(jsonb_build_object('id', c.id::text, 'kind', c.kind, 'name', c.name, 'email', c.email, 'email_verified', c.email_verified,
      'phone', c.phone, 'phone_verified', c.phone_verified, 'updated_at', c.updated_at, 'deleted', c.deleted_at is not null) order by c.updated_at, c.id), '[]'::jsonb), app.api_limit(p), 'updated_at') from (
    select * from app.customer c where (p ->> 'cursor_t' is null or (c.updated_at, c.id) > ((p ->> 'cursor_t')::timestamptz, (p ->> 'cursor_id')::uuid))
    order by c.updated_at, c.id limit app.api_limit(p) + 1) c $$;

-- The shared phone line asks this on every call and text: one indexed read by id, email or E.164 phone.
create function app.api_customer_lookup(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', c.id::text, 'kind', c.kind, 'name', c.name, 'since', c.created_at,
    'orders_count', (select count(*) from app.booking k where k.customer_id = c.id)::integer, 'lifetime_cents', 0, 'currency', 'CAD',
    'last_order_at', (select max(placed_at) from app.booking k where k.customer_id = c.id),
    'open_orders', (select count(*) from app.booking k where k.customer_id = c.id and app.booking_holds(k.status))::integer,
    'consent', jsonb_build_object(
      'email', coalesce((select status from app.contact_consent where email = c.email and brand_id = 'boook' and channel = 'email' order by at desc, id desc limit 1), 'none'),
      'text', coalesce((select status from app.contact_consent where phone = c.phone and brand_id = 'boook' and channel = 'text' order by at desc, id desc limit 1), 'none')),
    'flags', to_jsonb(c.flags), 'url', '/staff/leads?customer=' || c.id,
    'open_items', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select jsonb_build_object('kind', 'booking', 'label', k.number || ', ' || replace(k.status, '_', ' '), 'url', '/staff/requests/' || k.id) as x
        from app.booking k where k.customer_id = c.id and app.booking_holds(k.status)
        union all
        select jsonb_build_object('kind', 'lead', 'label', 'Lead, ' || d.status, 'url', '/staff/leads/' || d.id)
        from app.lead d where d.customer_id = c.id and d.booking_id is null and d.status in ('new', 'contacted', 'qualified', 'quoted')) i),
    'balance_cents', 0)
  from app.customer c
  where c.deleted_at is null and ((p ->> 'id' is not null and c.id::text = p ->> 'id')
     or (p ->> 'email' is not null and c.email = lower(p ->> 'email')) or (p ->> 'phone' is not null and c.phone = p ->> 'phone'))
  order by c.created_at limit 1 $$;

create function app.api_staff(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select app.api_page(coalesce(jsonb_agg(jsonb_build_object('id', s.id::text, 'staff_id', s.id::text, 'role', s.role, 'functions', '[]'::jsonb, 'last_active_at', s.last_sign_in_at,
      'open_todos', (select count(*) from app.todo t where t.assignee_staff_id = s.id and t.done_at is null)::integer, 'on_shift', false, 'created_at', s.created_at) order by s.created_at desc, s.id desc), '[]'::jsonb), app.api_limit(p), 'created_at') from (
    select * from app.staff s where s.active and (p ->> 'cursor_t' is null or (s.created_at, s.id) < ((p ->> 'cursor_t')::timestamptz, (p ->> 'cursor_id')::uuid))
    order by s.created_at desc, s.id desc limit app.api_limit(p) + 1) s $$;

-- Everything the hub sync needs in one call: open rows on the first call, rows changed since the cursor after it.
create function app.api_changes(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  with since as (select (p ->> 'cursor_t')::timestamptz as since_at)
  select jsonb_build_object(
    'todos', (select coalesce(jsonb_agg(app.api_todo(t) order by t.updated_at), '[]'::jsonb) from (select t.* from app.todo t, since where case when since.since_at is null then t.done_at is null else t.updated_at > since.since_at end order by t.updated_at limit 500) t),
    'alerts', (app.api_alerts(jsonb_build_object('open', case when (select since_at from since) is null then '1' else '0' end, 'limit', 200)) -> 'data'),
    'activity', (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(app.api_activity(jsonb_build_object('limit', 200)) -> 'data') x, since where since.since_at is null or (x ->> 'at')::timestamptz > since.since_at),
    'counts', jsonb_build_object(
      'open_todos', (select count(*) from app.todo where done_at is null),
      'open_leads', (select count(*) from app.lead where status in ('new', 'contacted', 'qualified', 'quoted')),
      'open_orders', (select count(*) from app.booking where app.booking_holds(status)),
      'unanswered', (select count(*) from app.booking where status = 'requested')),
    'cursor', jsonb_build_object('t', now())) $$;

create function app.api_staff_sync(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
begin
  if p ->> 'status' = 'ended' then
    update app.staff set active = false where id = (p ->> 'staff_id')::uuid;
    insert into app.revoked_sessions (sid, reason) values ('staff:' || (p ->> 'staff_id'), 'ended') on conflict do nothing;
    update app.todo set assignee_staff_id = null where assignee_staff_id = (p ->> 'staff_id')::uuid and done_at is null;
  else
    if p ->> 'role' not in ('admin', 'sales', 'guest_support', 'operations', 'finance') then raise exception 'That role is not known here.'; end if;
    insert into app.staff (id, email, name, role) values ((p ->> 'staff_id')::uuid, lower(p ->> 'email'), p ->> 'name', p ->> 'role')
    on conflict (id) do update set email = excluded.email, name = excluded.name, role = excluded.role, active = true;
    delete from app.revoked_sessions where sid = 'staff:' || (p ->> 'staff_id');
  end if;
  insert into app.audit_log (actor, action, subject, detail) values ('hub', 'staff_sync', p ->> 'staff_id', jsonb_build_object('status', p ->> 'status', 'role', p ->> 'role'));
  return jsonb_build_object('ok', true);
end $$;

create function app.api_staff_revoke(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
begin
  if p ->> 'sid' is not null then insert into app.revoked_sessions (sid, reason) values (p ->> 'sid', 'hub') on conflict do nothing; end if;
  if p ->> 'staff_id' is not null then insert into app.revoked_sessions (sid, reason) values ('staff:' || (p ->> 'staff_id'), 'hub') on conflict do nothing; end if;
  return jsonb_build_object('ok', true);
end $$;

-- Idempotency for POST /actions: the first answer for a key is kept for a day.
create table app.action_once (
  key        text primary key check (length(key) between 8 and 200),
  answer     jsonb not null,
  created_at timestamptz not null default now()
);
alter table app.action_once enable row level security;
revoke all on app.action_once from public, anon, authenticated;

-- Runs one hub action through the door as the acting staff member and remembers the answer by key.
create function app.api_action(p_key text, p_staff uuid, p_action text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v jsonb; v_audit bigint;
begin
  delete from app.action_once where created_at < now() - interval '1 day';
  select answer into v from app.action_once where key = p_key;
  if found then return v; end if;
  v := app.door(p_staff, 'aal2', 'ops_do', p_action, p || jsonb_build_object('via', 'hub'));
  select max(id) into v_audit from app.audit_log where actor = p_staff::text and subject = p_action;
  v := jsonb_build_object('ok', true, 'result', v, 'audit_id', v_audit::text);
  insert into app.action_once (key, answer) values (p_key, v) on conflict do nothing;
  return v;
end $$;

-- ------------------------------------------------------------------ grants
-- The server connects as service_role (the Postgres driver, or PostgREST with the service key). Browser roles
-- get nothing: every function is revoked from public, anon and authenticated, here and for functions made later.
grant usage on schema app to service_role;
grant select, insert, update, delete on all tables in schema app to service_role;
grant usage, select on all sequences in schema app to service_role;
alter default privileges in schema app grant select, insert, update, delete on tables to service_role;
alter default privileges in schema app grant usage, select on sequences to service_role;
alter default privileges in schema app grant execute on functions to service_role;
alter default privileges revoke execute on functions from public;
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

update app.schema_marker set version = 13, applied_at = now();
