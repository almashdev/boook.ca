-- What staff can read and do (all through app.door, which sets app.staff_id and app.staff_role), the jobs of the minute
-- tick, the outbox reads and the visitor beacon. Every function takes and returns JSON so the same call works over the
-- Postgres driver and over PostgREST. Business rules live here; the portal only mirrors them.
-- ported from carmacars 0017, 0118, 0235, 0283, 0284, 0433, 0440 (staff queue, notes, holds), re-written for stays.
create function app.me() returns uuid language sql stable as $$ select nullif(current_setting('app.staff_id', true), '')::uuid $$;
create function app.need_role(variadic p_roles text[]) returns void language plpgsql stable set search_path = app as $$
begin
  if current_setting('app.staff_owner', true) = 'true' or current_setting('app.staff_role', true) = 'admin' then return; end if;
  if not (current_setting('app.staff_role', true) = any (p_roles)) then raise exception 'Your role does not allow this.' using errcode = '42501'; end if;
end $$;
create function app.mask_phone(p text) returns text language sql immutable as $$ select case when p is null then null else repeat('•', greatest(length(p) - 4, 0)) || right(p, 4) end $$;

-- ------------------------------------------------------------------ reads
create function app.s_today(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'counts', jsonb_build_object(
      'new_requests', (select count(*) from app.booking where status = 'requested'),
      'waiting_requests', (select count(*) from app.booking where status = 'needs_info'),
      'open_leads', (select count(*) from app.lead where status in ('new', 'contacted', 'qualified', 'quoted')),
      'unassigned_leads', (select count(*) from app.lead where status = 'new' and owner_id is null),
      'open_todos', (select count(*) from app.todo where done_at is null),
      'unread_alerts', (select count(*) from app.alert where staff_id = app.me() and read_at is null)),
    'todos', (select coalesce(jsonb_agg(to_jsonb(t) order by t.priority, t.created_at desc), '[]'::jsonb) from
      (select id, kind, title, detail, role, url, priority, due, created_at, assignee_staff_id, snoozed_until from app.todo
       where done_at is null and (snoozed_until is null or snoozed_until < now()) order by priority, created_at desc limit 30) t),
    'alerts', (select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc), '[]'::jsonb) from
      (select id, code, tier, title, body, url, created_at from app.alert where staff_id = app.me() and read_at is null order by created_at desc limit 20) a)) $$;

create function app.s_requests(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(r order by (r ->> 'placed_at') desc), '[]'::jsonb) from (
    select jsonb_build_object('id', k.id, 'number', k.number, 'status', k.status, 'check_in', k.check_in, 'check_out', k.check_out, 'guests', k.guests,
      'placed_at', k.placed_at, 'estimate_cents', k.estimate_cents, 'listing', l.title, 'listing_id', l.id, 'customer', c.name,
      'assignee_staff_id', k.assignee_staff_id, 'conflicts', jsonb_array_length(app.date_conflicts(k.listing_id, k.check_in, k.check_out, k.id))) as r
    from app.booking k join app.listing l on l.id = k.listing_id join app.customer c on c.id = k.customer_id
    where (p ->> 'status' is null or k.status = p ->> 'status')
    order by k.placed_at desc limit 200) x $$;

create function app.s_request(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', k.id, 'number', k.number, 'status', k.status, 'check_in', k.check_in, 'check_out', k.check_out, 'guests', k.guests,
    'purpose', k.purpose, 'message', k.message, 'placed_at', k.placed_at, 'answered_at', k.answered_at, 'estimate_cents', k.estimate_cents, 'staff_reply', k.staff_reply,
    'listing', jsonb_build_object('id', l.id, 'slug', l.slug, 'title', l.title, 'max_guests', l.max_guests, 'price_cents', l.price_cents, 'price_unit', l.price_unit),
    'customer', jsonb_build_object('id', c.id, 'name', c.name, 'email', c.email, 'phone', c.phone, 'kind', c.kind),
    'lead_id', (select id from app.lead where booking_id = k.id order by created_at limit 1),
    'conflicts', app.date_conflicts(k.listing_id, k.check_in, k.check_out, k.id),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('at', n.at, 'body', n.body, 'author', (select name from app.staff where id = n.author), 'via', n.via) order by n.at), '[]'::jsonb) from app.booking_note n where n.booking_id = k.id))
  from app.booking k join app.listing l on l.id = k.listing_id join app.customer c on c.id = k.customer_id
  where k.id = (p ->> 'id')::uuid $$;

-- The stay calendar: every real listing with its blocks and the stays that hold nights in the window.
create function app.s_calendar(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  with w as (select coalesce((p ->> 'from')::date, date_trunc('month', current_date)::date) as f,
                    coalesce((p ->> 'to')::date, (date_trunc('month', current_date) + interval '2 months')::date) as t)
  select jsonb_build_object('from', (select f from w), 'to', (select t from w), 'listings', coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'title', l.title, 'slug', l.slug,
    'blocks', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'from', b.start_date, 'to', b.end_date, 'reason', b.reason) order by b.start_date), '[]'::jsonb)
               from app.calendar_block b, w where b.listing_id = l.id and b.start_date < w.t and w.f < b.end_date),
    'stays', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'number', k.number, 'status', k.status, 'from', k.check_in, 'to', k.check_out,
                 'clash', jsonb_array_length(app.date_conflicts(k.listing_id, k.check_in, k.check_out, k.id)) > 0) order by k.check_in), '[]'::jsonb)
              from app.booking k, w where k.listing_id = l.id and app.booking_holds(k.status) and k.check_in < w.t and w.f < k.check_out)
  ) order by l.title), '[]'::jsonb))
  from app.listing l where not l.is_sample and l.status <> 'hidden' and (p ->> 'listing' is null or l.id = (p ->> 'listing')::uuid) $$;

create function app.s_leads(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(r order by (r ->> 'created_at') desc), '[]'::jsonb) from (
    select jsonb_build_object('id', d.id, 'created_at', d.created_at, 'status', d.status, 'source', d.source, 'form', d.form, 'name', d.name,
      'has_email', d.email is not null, 'phone_masked', app.mask_phone(d.phone), 'owner_id', d.owner_id, 'owner', (select name from app.staff where id = d.owner_id),
      'role_hint', d.role_hint, 'market', d.market, 'booking_id', d.booking_id, 'next_step', d.next_step,
      'held_by', case when d.hold_until > now() then (select name from app.staff where id = d.held_by) end) as r
    from app.lead d where (p ->> 'status' is null or d.status = p ->> 'status')
    order by d.created_at desc limit 200) x $$;

create function app.s_lead(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select to_jsonb(d) - 'visitor' || jsonb_build_object(
    'owner', (select name from app.staff where id = d.owner_id),
    'held_by_name', case when d.hold_until > now() then (select name from app.staff where id = d.held_by) end,
    'booking_number', (select number from app.booking where id = d.booking_id),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'role', s.role) order by s.name), '[]'::jsonb) from app.staff s where s.active),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('at', n.at, 'body', n.body, 'author', (select name from app.staff where id = n.author), 'via', n.via) order by n.at), '[]'::jsonb) from app.lead_note n where n.lead_id = d.id))
  from app.lead d where d.id = (p ->> 'id')::uuid $$;

create function app.s_listings(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'slug', l.slug, 'title', l.title, 'category', l.category, 'status', l.status, 'is_sample', l.is_sample,
    'city', (select name from app.city where id = l.city_id), 'price_cents', l.price_cents, 'price_unit', l.price_unit, 'available', l.available, 'updated_at', l.updated_at)
    order by l.is_sample, l.title), '[]'::jsonb) from app.listing l $$;

-- Admin only: the full record, the private exact address included.
create function app.s_listing(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('listing', (select to_jsonb(l) from app.listing l where l.id = (p ->> 'id')::uuid),
    'cities', (select coalesce(jsonb_agg(to_jsonb(c) order by c.name), '[]'::jsonb) from app.city c),
    'areas', (select coalesce(jsonb_agg(to_jsonb(a) order by a.name), '[]'::jsonb) from app.area a),
    'types', (select coalesce(jsonb_agg(to_jsonb(t) order by t.sort, t.label), '[]'::jsonb) from app.property_type t)) $$;

create function app.s_visitors(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(v order by (v ->> 'last_at') desc), '[]'::jsonb) from (
    select jsonb_build_object('visitor', left(s.visitor, 8), 'views', count(*), 'first_at', min(s.at), 'last_at', max(s.at),
      'last_path', (array_agg(s.path order by s.at desc))[1], 'referrer', (array_agg(s.referrer order by s.at) filter (where s.referrer is not null))[1],
      'forms', count(*) filter (where s.kind like 'form%')) as v
    from app.visitor_signal s where s.at > now() - interval '24 hours' group by s.visitor order by max(s.at) desc limit 200) x $$;

create function app.s_settings(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', key, 'value', value, 'label', label, 'is_public', is_public, 'updated_at', updated_at) order by key), '[]'::jsonb) from app.setting $$;

create function app.s_activity(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(to_jsonb(a) order by a.at desc), '[]'::jsonb) from (select id, at, kind, summary, url, actor from app.activity order by at desc limit 200) a $$;

create function app.s_alerts(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc), '[]'::jsonb) from
    (select id, code, tier, title, body, url, created_at, read_at from app.alert where staff_id = app.me() order by created_at desc limit 200) a $$;

create function app.s_scripts(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('scripts', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'code', code, 'title', title, 'body', body) order by kind desc, title), '[]'::jsonb) from app.call_script where brand_id = 'boook'),
    'tokens', app.public_settings()) $$;

create function app.s_seo(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'cities', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'region', c.region, 'active', c.active,
        'properties', (select count(*) from app.listing l where l.city_id = c.id and l.category = 'property' and l.status = 'live' and not l.is_sample)) order by c.name), '[]'::jsonb) from app.city c),
    'pages', (select coalesce(jsonb_agg(jsonb_build_object('path', g.path, 'title', g.title, 'lastmod', g.lastmod)), '[]'::jsonb) from app.seo_gated_pages() g),
    'indexnow', (select coalesce(jsonb_agg(to_jsonb(q) order by q.queued_at desc), '[]'::jsonb) from (select path, queued_at, sent_at, outcome from app.indexnow_queue order by queued_at desc limit 100) q),
    'search_console', (select jsonb_build_object('status', status, 'last_sync_at', last_sync_at, 'clicks', clicks, 'impressions', impressions) from app.gsc_link)) $$;

create function app.s_outbox(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(to_jsonb(o) order by o.created_at desc), '[]'::jsonb) from
    (select id, subject, category, status, attempts, provider, created_at, sent_at, left(last_error, 200) as last_error from app.notification_outbox order by created_at desc limit 200) o $$;

create function app.s_staff(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role, 'owner', owner, 'active', active, 'last_sign_in_at', last_sign_in_at) order by name), '[]'::jsonb) from app.staff $$;

-- ------------------------------------------------------------------ writes
create function app.d_booking_status(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking; v_to text := p ->> 'status'; v_reply text := nullif(trim(p ->> 'reply'), ''); c app.customer; l app.listing;
begin
  perform app.need_role('guest_support', 'sales');
  select * into k from app.booking where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That request was not found.'; end if;
  if not ((k.status = 'requested' and v_to in ('needs_info', 'confirmed', 'declined', 'cancelled'))
       or (k.status = 'needs_info' and v_to in ('requested', 'confirmed', 'declined', 'cancelled'))
       or (k.status = 'confirmed' and v_to in ('cancelled', 'completed'))) then
    raise exception 'A request that is % cannot become %.', replace(k.status, '_', ' '), replace(coalesce(v_to, 'that'), '_', ' ');
  end if;
  if v_to = 'needs_info' and v_reply is null then raise exception 'Write what you need from the guest.'; end if;
  begin
    update app.booking set status = v_to, staff_reply = coalesce(v_reply, staff_reply), assignee_staff_id = coalesce(assignee_staff_id, app.me()) where id = k.id returning * into k;
  exception when exclusion_violation then
    raise exception 'Another confirmed stay already has some of these nights. Change the dates or decline one of them.';
  end;
  select * into c from app.customer where id = k.customer_id; select * into l from app.listing where id = k.listing_id;
  perform app.activity_add(v_to, 'booking', k.id::text, 'Stay request ' || k.number || ' is now ' || replace(v_to, '_', ' '), '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['requests', 'calendar', 'todos']);
  return jsonb_build_object('id', k.id, 'number', k.number, 'status', k.status, 'token', k.token, 'reply', k.staff_reply, 'check_in', k.check_in, 'check_out', k.check_out,
    'guests', k.guests, 'listing_title', l.title, 'customer_name', c.name, 'customer_email', c.email);
end $$;

create function app.d_booking_note(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v uuid; v_text text := trim(coalesce(p ->> 'text', ''));
begin
  if length(v_text) = 0 or length(v_text) > 2000 then raise exception 'A note is 1 to 2,000 characters.'; end if;
  insert into app.booking_note (booking_id, body, author, via) values ((p ->> 'id')::uuid, v_text, app.me(), coalesce(p ->> 'via', 'portal')) returning id into v;
  perform app.live_bump(array['requests']);
  return jsonb_build_object('note_id', v);
exception when foreign_key_violation or invalid_text_representation then raise exception 'That request was not found.';
end $$;

create function app.d_block_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare b app.calendar_block; v_clash jsonb; k record;
begin
  perform app.need_role('guest_support', 'operations');
  if (p ->> 'to')::date <= (p ->> 'from')::date then raise exception 'The last blocked night must be on or after the first.'; end if;
  insert into app.calendar_block (listing_id, start_date, end_date, reason, created_by)
  values ((p ->> 'listing_id')::uuid, (p ->> 'from')::date, (p ->> 'to')::date, coalesce(nullif(trim(p ->> 'reason'), ''), 'Blocked'), app.me()) returning * into b;
  v_clash := app.date_conflicts(b.listing_id, b.start_date, b.end_date);
  -- a block over a confirmed stay is refused; over an open request it is allowed and flagged on both
  if exists (select from jsonb_array_elements(v_clash) e where e ->> 'kind' = 'booking' and e ->> 'status' = 'confirmed') then
    raise exception 'A confirmed stay already has some of these nights. Cancel or move the stay first.';
  end if;
  for k in select (e ->> 'id')::uuid as id, e ->> 'label' as number from jsonb_array_elements(v_clash) e where e ->> 'kind' = 'booking' loop
    perform app.alert_raise('calendar_conflict', 'Dates clash on ' || k.number, 'A new block overlaps this open request.', '/staff/requests/' || k.id, 'conflict:' || k.id);
  end loop;
  perform app.live_bump(array['calendar', 'requests']);
  return jsonb_build_object('id', b.id, 'conflicts', (select coalesce(jsonb_agg(e), '[]'::jsonb) from jsonb_array_elements(v_clash) e where e ->> 'kind' = 'booking'));
end $$;

create function app.d_block_remove(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare n integer;
begin
  perform app.need_role('guest_support', 'operations');
  delete from app.calendar_block where id = (p ->> 'id')::uuid;
  get diagnostics n = row_count;
  perform app.live_bump(array['calendar', 'requests']);
  return jsonb_build_object('removed', n);
end $$;

create function app.d_lead_assign(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_staff uuid := (p ->> 'staff_id')::uuid;
begin
  perform app.need_role('sales', 'guest_support');
  if not exists (select from app.staff where id = v_staff and active) then raise exception 'That person does not hold a role in this business.'; end if;
  update app.lead set owner_id = v_staff, hold_until = null, held_by = null where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That lead was not found.'; end if;
  update app.todo set assignee_staff_id = v_staff where ref = 'lead:' || (p ->> 'id') and done_at is null;
  update app.alert set read_at = now() where code = 'lead_unassigned' and ref = 'lead:' || (p ->> 'id') and read_at is null;
  perform app.live_bump(array['leads', 'todos']);
  return jsonb_build_object('id', p ->> 'id', 'owner_id', v_staff);
end $$;

create function app.d_lead_note(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v uuid; v_text text := trim(coalesce(p ->> 'text', ''));
begin
  perform app.need_role('sales', 'guest_support');
  if length(v_text) = 0 or length(v_text) > 2000 then raise exception 'A note is 1 to 2,000 characters.'; end if;
  if not exists (select from app.lead where id = (p ->> 'id')::uuid) then raise exception 'That lead was not found.'; end if;
  insert into app.lead_note (lead_id, body, author, via) values ((p ->> 'id')::uuid, v_text, app.me(), coalesce(p ->> 'via', 'portal')) returning id into v;
  update app.lead set last_contact_at = now() where id = (p ->> 'id')::uuid;
  perform app.live_bump(array['leads']);
  return jsonb_build_object('note_id', v);
end $$;

create function app.d_lead_status(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_to text := p ->> 'status';
begin
  perform app.need_role('sales', 'guest_support');
  if v_to is null or v_to not in ('new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam') then raise exception 'That is not a lead status.'; end if;
  update app.lead set status = v_to, next_step = coalesce(nullif(trim(p ->> 'next_step'), ''), next_step),
    last_contact_at = case when v_to = 'new' then last_contact_at else now() end where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That lead was not found.'; end if;
  if v_to <> 'new' then
    update app.todo set done_at = now(), closed_note = 'Lead ' || v_to where ref = 'lead:' || (p ->> 'id') and done_at is null;
    update app.alert set read_at = now() where ref = 'lead:' || (p ->> 'id') and read_at is null;
  end if;
  perform app.live_bump(array['leads', 'todos']);
  return jsonb_build_object('id', p ->> 'id', 'status', v_to);
end $$;

-- Lead hold: the person who opens a lead keeps it for a few minutes, so two people do not call the same caller.
create function app.d_lead_hold(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare d app.lead;
begin
  select * into d from app.lead where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That lead was not found.'; end if;
  if d.hold_until > now() and d.held_by is distinct from app.me() then
    return jsonb_build_object('held', false, 'held_by', (select name from app.staff where id = d.held_by));
  end if;
  update app.lead set held_by = app.me(), hold_until = now() + make_interval(mins => (app.setting('lead_hold_minutes'))::integer) where id = d.id;
  return jsonb_build_object('held', true);
end $$;

create function app.d_todo_close(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare t app.todo;
begin
  select * into t from app.todo where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That to-do was not found.'; end if;
  -- a to-do that closes itself stays open while its reason holds
  if t.kind = 'stay_request' and exists (select from app.booking k where 'booking:' || k.id = t.ref and k.status = 'requested') then
    raise exception 'This to-do closes by itself when the stay request is answered.' using errcode = 'P0409';
  end if;
  if t.kind = 'lead' and exists (select from app.lead d where 'lead:' || d.id = t.ref and d.status = 'new') then
    raise exception 'This to-do closes by itself when the lead is moved on from new.' using errcode = 'P0409';
  end if;
  update app.todo set done_at = coalesce(done_at, now()), closed_note = nullif(trim(p ->> 'note'), '') where id = t.id;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('id', t.id, 'status', 'closed');
end $$;

create function app.d_todo_assign(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
begin
  if not exists (select from app.staff where id = (p ->> 'staff_id')::uuid and active) then raise exception 'That person does not hold a role in this business.'; end if;
  update app.todo set assignee_staff_id = (p ->> 'staff_id')::uuid where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That to-do was not found.'; end if;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('id', p ->> 'id', 'assignee_staff_id', p ->> 'staff_id');
end $$;

create function app.d_todo_snooze(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_until timestamptz := (p ->> 'until')::timestamptz;
begin
  if v_until is null or v_until <= now() then raise exception 'Pick a time in the future.'; end if;
  if v_until > now() + interval '7 days' then raise exception 'A to-do can be snoozed for at most 7 days.'; end if;
  update app.todo set snoozed_until = v_until where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That to-do was not found.'; end if;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('id', p ->> 'id', 'snoozed_until', v_until);
end $$;

create function app.d_alerts_read(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare n integer;
begin
  update app.alert set read_at = now() where staff_id = app.me() and read_at is null and (p ->> 'id' is null or id = (p ->> 'id')::uuid);
  get diagnostics n = row_count;
  perform app.live_bump(array['alerts']);
  return jsonb_build_object('read', n);
end $$;

-- Admin: create or change a listing. Only the named fields are read (no merge of whatever the body holds).
create function app.d_listing_save(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v uuid := nullif(p ->> 'id', '')::uuid; v_slug text;
begin
  if nullif(trim(p ->> 'title'), '') is null then raise exception 'Give the listing a title.'; end if;
  if (p ->> 'price')::numeric is null or (p ->> 'price')::numeric < 0 then raise exception 'Give the listing a price.'; end if;
  if p ->> 'category' = 'property' and not coalesce((p ->> 'is_sample')::boolean, false) and nullif(p ->> 'property_type', '') is null then raise exception 'Pick the property type.'; end if;
  v_slug := coalesce(nullif(p ->> 'slug', ''), trim(both '-' from regexp_replace(lower(p ->> 'title'), '[^a-z0-9]+', '-', 'g')));
  if v is null then
    if exists (select from app.listing where slug = v_slug) then v_slug := v_slug || '-' || substr(md5(gen_random_uuid()::text), 1, 4); end if;
    insert into app.listing (slug, category, title, location_label, price_cents, price_unit, property_type, is_sample, status)
    values (v_slug, p ->> 'category', trim(p ->> 'title'), coalesce(nullif(trim(p ->> 'location_label'), ''), 'Toronto'), 0, coalesce(nullif(p ->> 'price_unit', ''), 'night'),
            nullif(p ->> 'property_type', ''), coalesce((p ->> 'is_sample')::boolean, false), 'draft')
    returning id into v;
  end if;
  update app.listing set
    category = p ->> 'category', title = trim(p ->> 'title'), description = coalesce(p ->> 'description', ''), search_copy = nullif(trim(p ->> 'search_copy'), ''),
    location_label = coalesce(nullif(trim(p ->> 'location_label'), ''), location_label), market = coalesce(nullif(p ->> 'market', ''), market), city_id = nullif(p ->> 'city_id', ''), area_id = nullif(p ->> 'area_id', ''),
    price_cents = round((p ->> 'price')::numeric * 100)::integer, price_unit = coalesce(nullif(p ->> 'price_unit', ''), price_unit),
    monthly_price_cents = round(nullif(p ->> 'monthly_price', '')::numeric * 100)::integer, max_guests = coalesce(nullif(p ->> 'max_guests', '')::integer, 1),
    images = coalesce((select jsonb_agg(trim(u)) from regexp_split_to_table(coalesce(p ->> 'images', ''), '\s+') u where trim(u) ~ '^(https://|/)'), '[]'::jsonb),
    property_type = nullif(p ->> 'property_type', ''), bedrooms = nullif(p ->> 'bedrooms', '')::integer, beds = nullif(p ->> 'beds', '')::integer, baths = nullif(p ->> 'baths', '')::numeric,
    amenities = coalesce((select array_agg(trim(a)) from regexp_split_to_table(coalesce(p ->> 'amenities', ''), ',') a where trim(a) <> ''), '{}'),
    house_rules = nullif(trim(p ->> 'house_rules'), ''), check_in_time = nullif(p ->> 'check_in_time', ''), check_out_time = nullif(p ->> 'check_out_time', ''),
    exact_address = nullif(trim(p ->> 'exact_address'), ''), status = coalesce(nullif(p ->> 'status', ''), status),
    is_sample = coalesce((p ->> 'is_sample')::boolean, false), featured = coalesce((p ->> 'featured')::boolean, false), available = coalesce((p ->> 'available')::boolean, false)
  where id = v;
  perform app.activity_add('saved', 'listing', v::text, 'Listing saved: ' || trim(p ->> 'title'), '/admin/listings/' || v, app.me());
  perform app.live_bump(array['catalogue']);
  return jsonb_build_object('id', v);
end $$;

create function app.d_setting_set(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
begin
  update app.setting set value = p -> 'value', updated_at = now(), updated_by = app.me() where key = p ->> 'key';
  if not found then raise exception 'That setting does not exist.'; end if;
  perform app.live_bump(array['settings', 'catalogue']);
  return jsonb_build_object('key', p ->> 'key');
end $$;

create function app.d_city_set(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
begin
  update app.city set active = (p ->> 'active')::boolean where id = p ->> 'id';
  if not found then raise exception 'That city was not found.'; end if;
  perform app.activity_add('changed', 'city', p ->> 'id', 'City pages turned ' || case when (p ->> 'active')::boolean then 'on' else 'off' end || ' for ' || (p ->> 'id'), '/admin/seo', app.me());
  return jsonb_build_object('id', p ->> 'id', 'active', (p ->> 'active')::boolean);
end $$;

-- ------------------------------------------------------------------ the door
-- from @almash/kit sql/door.sql.tmpl, with Boook's roles and allow-list. Tiers: admin (admin or the owner), staff and ops
-- (any active staff member; each function then checks its own roles). The hub's actions arrive as ops_do.
create function app.door(p_staff uuid, p_aal text, p_call text, p_name text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = app, public as $$
declare
  v_role  text;
  v_owner boolean;
  v_write boolean := p_call like '%\_do';
  v_tier  text := split_part(p_call, '_', 1);
begin
  select role, owner into v_role, v_owner from app.staff where id = p_staff and active;
  if v_role is null then raise exception 'You do not have access.' using errcode = '42501'; end if;
  if p_aal is distinct from 'aal2' then raise exception 'Confirm your second step to continue.' using errcode = '42501'; end if;
  if p_call not in ('admin_read', 'admin_do', 'staff_read', 'staff_do', 'ops_read', 'ops_do') then raise exception 'That action is not available.' using errcode = '42883'; end if;
  if v_tier = 'admin' and not (v_owner or v_role = 'admin') then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  perform set_config('app.staff_id', p_staff::text, true);
  perform set_config('app.staff_role', v_role, true);
  perform set_config('app.staff_owner', v_owner::text, true);
  if v_write then insert into app.audit_log (actor, action, subject, detail)
    values (p_staff::text, p_call, p_name, jsonb_build_object('keys', (select coalesce(jsonb_agg(k), '[]') from jsonb_object_keys(p) k), 'id', p ->> 'id', 'via', coalesce(p ->> 'via', 'portal'), 'request_id', p ->> 'request_id')); end if;

  case p_call || ':' || p_name
    when 'staff_read:whoami' then return jsonb_build_object('id', p_staff, 'role', v_role, 'owner', v_owner);
    when 'staff_read:today' then return app.s_today(p);
    when 'staff_read:requests' then return app.s_requests(p);
    when 'staff_read:request' then return app.s_request(p);
    when 'staff_read:calendar' then return app.s_calendar(p);
    when 'staff_read:leads' then return app.s_leads(p);
    when 'staff_read:lead' then return app.s_lead(p);
    when 'staff_read:listings' then return app.s_listings(p);
    when 'staff_read:visitors' then return app.s_visitors(p);
    when 'staff_read:activity' then return app.s_activity(p);
    when 'staff_read:alerts' then return app.s_alerts(p);
    when 'staff_read:scripts' then return app.s_scripts(p);
    when 'admin_read:listing' then return app.s_listing(p);
    when 'admin_read:settings' then return app.s_settings(p);
    when 'admin_read:seo' then return app.s_seo(p);
    when 'admin_read:outbox' then return app.s_outbox(p);
    when 'admin_read:staff' then return app.s_staff(p);
    when 'staff_do:booking_status' then return app.d_booking_status(p);
    when 'staff_do:booking_note' then return app.d_booking_note(p);
    when 'staff_do:block_add' then return app.d_block_add(p);
    when 'staff_do:block_remove' then return app.d_block_remove(p);
    when 'staff_do:lead_assign' then return app.d_lead_assign(p);
    when 'staff_do:lead_note' then return app.d_lead_note(p);
    when 'staff_do:lead_status' then return app.d_lead_status(p);
    when 'staff_do:lead_hold' then return app.d_lead_hold(p);
    when 'staff_do:todo_close' then return app.d_todo_close(p);
    when 'staff_do:todo_assign' then return app.d_todo_assign(p);
    when 'staff_do:todo_snooze' then return app.d_todo_snooze(p);
    when 'staff_do:alerts_read' then return app.d_alerts_read(p);
    when 'admin_do:listing_save' then return app.d_listing_save(p);
    when 'admin_do:setting_set' then return app.d_setting_set(p);
    when 'admin_do:city_set' then return app.d_city_set(p);
    when 'ops_do:todo.close' then return app.d_todo_close(p);
    when 'ops_do:todo.assign' then return app.d_todo_assign(p);
    when 'ops_do:todo.snooze' then return app.d_todo_snooze(p);
    when 'ops_do:lead.assign' then return app.d_lead_assign(p);
    when 'ops_do:lead.note' then return app.d_lead_note(p);
    when 'ops_do:lead.status' then return app.d_lead_status(p);
    when 'ops_do:order.note' then return app.d_booking_note(p);
    else raise exception 'That action is not available.' using errcode = '42883';
  end case;
end $$;

-- ------------------------------------------------------------------ sessions (hub sign-in)
create function app.staff_sign_in(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
begin
  if p ->> 'role' not in ('admin', 'sales', 'guest_support', 'operations', 'finance') then raise exception 'That role is not known here.'; end if;
  insert into app.staff (id, email, name, role, owner, active, last_sign_in_at)
  values ((p ->> 'id')::uuid, lower(p ->> 'email'), p ->> 'name', p ->> 'role', coalesce((p ->> 'owner')::boolean, false), true, now())
  on conflict (id) do update set email = excluded.email, name = excluded.name, role = excluded.role, owner = excluded.owner, last_sign_in_at = now()
  where app.staff.active;
  if not found then raise exception 'Your access to this business has ended.' using errcode = '42501'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p ->> 'id', 'sign_in', 'sso', jsonb_build_object('sid', p ->> 'sid'));
  return jsonb_build_object('ok', true);
end $$;

create function app.session_ok(p_sid text, p_staff uuid) returns boolean language sql stable security definer set search_path = app as $$
  select exists (select from app.staff where id = p_staff and active)
     and not exists (select from app.revoked_sessions where sid in (p_sid, 'staff:' || p_staff)) $$;

create function app.session_end(p_sid text, p_reason text default 'sign_out') returns void language sql security definer set search_path = app as $$
  insert into app.revoked_sessions (sid, reason) values (p_sid, p_reason) on conflict do nothing $$;

-- ------------------------------------------------------------------ visitor beacon, the tick and the outbox
create function app.track(p jsonb) returns void language sql security definer set search_path = app as $$
  insert into app.visitor_signal (visitor, kind, path, referrer, utm, detail, brand_id)
  select p ->> 'visitor', left(p ->> 'kind', 40), left(p ->> 'path', 500), nullif(left(p ->> 'referrer', 300), ''), coalesce(p -> 'utm', '{}'::jsonb), coalesce(p -> 'detail', '{}'::jsonb), 'boook'
  where p ->> 'path' ~ '^/[^ ]*$' and length(p ->> 'visitor') between 8 and 64
    and app.rate_limit('track:' || (p ->> 'visitor'), 600, interval '1 hour') $$;

create function app.tick_minutely() returns jsonb language plpgsql security definer set search_path = app as $$
declare d record; k record; n_leads integer := 0; n_wait integer := 0;
begin
  for d in update app.lead set unassigned_alerted_at = now()
           where status = 'new' and owner_id is null and unassigned_alerted_at is null
             and created_at < now() - make_interval(mins => (app.setting('lead_unassigned_minutes'))::integer) returning id loop
    perform app.alert_raise('lead_unassigned', 'Lead with no owner', 'A lead has waited without an owner. Open it and take it.', '/staff/leads/' || d.id, 'lead:' || d.id);
    n_leads := n_leads + 1;
  end loop;
  for k in select id, number from app.booking where status = 'requested'
           and placed_at < now() - make_interval(hours => (app.setting('request_waiting_hours'))::integer) loop
    n_wait := n_wait + app.alert_raise('request_waiting', 'Stay request ' || k.number || ' is waiting', 'The guest has had no answer yet.', '/staff/requests/' || k.id, 'waiting:' || k.id);
  end loop;
  delete from app.sso_jti where expires_at < now();
  perform app.rate_limit_purge();
  delete from app.visitor_signal where at < now() - interval '90 days';
  return jsonb_build_object('unassigned', n_leads, 'waiting', n_wait);
end $$;

create function app.outbox_due(p_limit integer default 50) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'to', o.to_address, 'subject', o.subject, 'html', o.html, 'text', o.body_text, 'category', o.category,
                'attempts', o.attempts, 'unsubscribeUrl', o.unsubscribe_url) order by o.send_after), '[]'::jsonb)
             from (select * from app.notification_outbox where status = 'queued' and send_after <= now() order by send_after limit p_limit) o),
    'suppressed', (select coalesce(jsonb_agg(s.address), '[]'::jsonb) from app.email_suppression s
                   where s.address in (select to_address from app.notification_outbox where status = 'queued' and send_after <= now())),
    'ses_today', (select count(*) from app.notification_outbox where provider in ('ses', 'cloudflare') and sent_at >= date_trunc('day', now())),
    'resend_today', (select count(*) from app.notification_outbox where provider = 'resend' and sent_at >= date_trunc('day', now())),
    'ses_cap', app.setting('ses_daily_cap'), 'resend_cap', app.setting('resend_daily_cap'), 'quiet', app.setting('marketing_quiet')) $$;

create function app.outbox_result(p jsonb) returns integer language plpgsql security definer set search_path = app as $$
declare o jsonb; n integer := 0;
begin
  for o in select * from jsonb_array_elements(p) loop
    update app.notification_outbox set
      status = case o ->> 'status' when 'sent' then 'sent' when 'suppressed' then 'suppressed' when 'failed' then 'failed' else 'queued' end,
      attempts = attempts + case when o ->> 'status' in ('sent', 'retry', 'failed') then 1 else 0 end,
      provider = coalesce(o ->> 'provider', provider), message_id = coalesce(o ->> 'messageId', message_id), last_error = left(o ->> 'error', 500),
      sent_at = case when o ->> 'status' = 'sent' then now() else sent_at end,
      send_after = case when o ->> 'status' = 'retry' then to_timestamp((o ->> 'retryAt')::bigint / 1000.0) else send_after end
    where id = (o ->> 'id')::uuid;
    n := n + 1;
  end loop;
  if exists (select from jsonb_array_elements(p) o2 where o2 ->> 'status' = 'failed') then
    perform app.alert_raise('site_health', 'An email could not be sent', 'Open Admin, Email log to see which one.', '/admin/email', 'outbox:' || current_date);
  end if;
  return n;
end $$;

create function app.email_suppress(p_address text, p_reason text) returns void language sql security definer set search_path = app as $$
  insert into app.email_suppression (address, reason) values (lower(trim(p_address)), p_reason) on conflict (address) do nothing $$;

create function app.health() returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('db_schema', (select version from app.schema_marker), 'catalogue', app.catalogue_signature()) $$;

update app.schema_marker set version = 12, applied_at = now();
