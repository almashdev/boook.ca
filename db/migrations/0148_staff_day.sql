-- 0148: the staff day. A daily summary email per role (each person may switch theirs off), a heat score with its reasons on every open lead
-- and the hottest first, one reminder to the guest before an offer ends, a To do when a visitor picks dates and stops (nobody
-- is emailed), a search over stays, payments and guests with CSV files (by role, every file in the audit log), and a
-- nightly sweep that finds stays whose data does not add up.
-- Tests: db/tests/61_staff_day.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, is_public) values
  ('staff_digest', '{"on": true, "hour": 7}', 'Daily summary email for staff: on or off, and the hour it goes out (Toronto time). Each person can switch theirs off', false),
  ('offer_reminder_hours', '12', 'Hours before an offer ends when the guest gets one reminder (0: no reminder)', false),
  ('abandoned_request_minutes', '45', 'Minutes after a visitor picks dates and sends nothing before Sales get a To do (0: never). Nobody is emailed', false)
on conflict (key) do nothing;

-- ------------------------------------------------------------------ lead heat: points for what is known, each with its reason
-- p_max keeps a list fast: the score reads the lead, its request and the same day's page signals; never what the person wrote.
create function app.lead_heat(d app.lead) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with k as (select b.check_in, coalesce(b.total_cents, b.estimate_cents) as cents, b.status from app.booking b where b.id = d.booking_id),
  pts(p, why) as (
    select case d.form when 'stay_request' then 30 when 'owner_application' then 30 when 'missed_call' then 25 when 'partner_application' then 15 when 'concierge_partner' then 15 when 'game_claim' then 5 else 15 end,
           case d.form when 'stay_request' then 'Asked for a stay' when 'owner_application' then 'Wants us to manage a property' when 'missed_call' then 'Called us' when 'partner_application' then 'Wants to be a partner' when 'concierge_partner' then 'Concierge enquiry' when 'game_claim' then 'Won a prize' else 'Wrote to us' end
    union all select 10, 'Left a phone number and an email' where d.phone is not null and d.email is not null
    union all select case when (select check_in from k) - current_date <= 7 then 25 when (select check_in from k) - current_date <= 21 then 15 else 5 end,
                     'Check-in ' || case (select check_in from k) - current_date when 0 then 'today' when 1 then 'tomorrow' else 'in ' || ((select check_in from k) - current_date) || ' days' end where (select check_in from k) >= current_date
    union all select case when v.c >= 300000 then 20 when v.c >= 100000 then 10 else 5 end, 'Worth about ' || app.money(v.c) from (select coalesce((select cents from k), d.value_cents)::integer as c) v where v.c > 0
    union all select 15, 'Has stayed with us before' where exists (select from app.booking b where b.customer_id = d.customer_id and b.status in ('checked_out', 'completed') and b.source <> 'owner')
    union all select s.p, s.why from (select sum(p)::integer as p, string_agg(w, ', ' order by p desc) as why from (
        select least(10, count(*) filter (where kind = 'contact_click') * 10)::integer as p, 'tapped to call or write' as w from app.visitor_signal where visitor = d.visitor and at > d.created_at - interval '1 day' having count(*) filter (where kind = 'contact_click') > 0
        union all select 8, 'picked dates' from app.visitor_signal where visitor = d.visitor and at > d.created_at - interval '1 day' having count(*) filter (where kind = 'dates_picked') > 0
        union all select 5, 'looked at ' || count(*) filter (where kind = 'page_view') || ' pages' from app.visitor_signal where visitor = d.visitor and at > d.created_at - interval '1 day' having count(*) filter (where kind = 'page_view') >= 4) q) s where s.p > 0 and d.visitor is not null
    union all select 10, 'Nobody has answered yet' where d.status = 'new' and d.last_contact_at is null
    union all select case when d.created_at > now() - interval '1 day' then 10 when d.created_at > now() - interval '3 days' then 0 when d.created_at > now() - interval '14 days' then -10 else -30 end,
                     case when d.created_at > now() - interval '1 day' then 'Arrived in the last day' else 'Arrived ' || (current_date - d.created_at::date) || ' days ago' end where d.created_at > now() - interval '1 day' or d.created_at <= now() - interval '3 days')
  select case when d.status in ('won', 'lost', 'spam', 'merged') then jsonb_build_object('score', 0, 'why', '[]'::jsonb)
    else (select jsonb_build_object('score', least(100, greatest(0, sum(p)))::integer, 'why', jsonb_agg(why order by p desc)) from pts) end $$;

-- the list: open leads by heat, then the closed ones newest first; "newest" keeps the old order
create or replace function app.s_leads(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(r order by n), '[]'::jsonb) from (
    select row_number() over (order by case when p ->> 'sort' = 'newest' then 0 when x.status in ('won', 'lost', 'spam', 'merged') then 1 else 0 end,
                                       case when p ->> 'sort' = 'newest' then 0 else -(x.heat ->> 'score')::integer end, x.created_at desc) as n,
      jsonb_build_object('id', x.id, 'created_at', x.created_at, 'status', x.status, 'source', x.source, 'form', x.form, 'name', x.name,
      'has_email', x.email is not null, 'phone_masked', app.mask_phone(x.phone), 'owner_id', x.owner_id, 'owner', (select name from app.staff where id = x.owner_id),
      'role_hint', x.role_hint, 'market', x.market, 'booking_id', x.booking_id, 'next_step', x.next_step, 'heat', x.heat,
      'held_by', case when x.hold_until > now() then (select name from app.staff where id = x.held_by) end) as r
    from (select d.*, app.lead_heat(d) as heat from app.lead d where (p ->> 'status' is null or d.status = p ->> 'status') and app.lead_seen(d.owner_id) order by d.created_at desc limit 500) x
    order by n limit 200) y $$;
select pg_temp.patch_fn('app.s_lead(jsonb)'::regprocedure, $o$    'owner', (select name$o$, $n$    'heat', app.lead_heat(d), 'owner', (select name$n$);

-- ------------------------------------------------------------------ the offer reminder: once per offer, before it ends
select pg_temp.patch_fn('app.tick_stays()'::regprocedure, $o$  -- a request whose last offer ended long ago is closed$o$, $n$  -- an open offer that ends soon and was sent long enough ago to have been read: one reminder
  for o in select x.id, x.booking_id, x.token, x.expires_at from app.offer x join app.booking b on b.id = x.booking_id where x.status = 'sent' and b.status = 'offered' and coalesce((app.setting('offer_reminder_hours'))::integer, 0) > 0
           and x.expires_at > now() and x.expires_at < now() + make_interval(hours => (app.setting('offer_reminder_hours'))::integer) and x.sent_at < now() - make_interval(hours => (app.setting('offer_reminder_hours'))::integer) loop
    insert into app.booking_moment (booking_id, moment) values (o.booking_id, 'offer_reminder:' || o.id) on conflict do nothing;
    if found then v_mails := v_mails || (app.booking_mail((select b from app.booking b where b.id = o.booking_id)) || jsonb_build_object('mail', 'stay_offer_reminder', 'offer_id', o.id, 'offer_token', o.token, 'expires_at', o.expires_at)); end if;
  end loop;
  -- a request whose last offer ended long ago is closed$n$);
select pg_temp.patch_fn('app.notify_type_of(text)'::regprocedure, $o$'^check_in_soon|^check_out_due|^checkin_visit'$o$, $n$'^check_in_soon|^check_out_due|^checkin_visit|^stay_offer_reminder'$n$);

-- ------------------------------------------------------------------ dates picked, nothing sent
-- The quote route notes the place and the dates under the visitor's daily key. After the set minutes with no request, Sales
-- get one To do a day per place. A visitor who left their details in another form that day gets a call back To do on that
-- lead. No email or text goes to anyone.
create function app.abandoned_requests() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare v_min integer := coalesce((app.setting('abandoned_request_minutes'))::integer, 0); a record; n integer := 0; v_ref text; v_day date := (now() at time zone 'America/Toronto')::date;
begin
  if v_min <= 0 then return 0; end if;
  create temp table if not exists pg_temp._left (visitor text, listing_id uuid, title text, check_in text, check_out text, refused boolean, lead_id uuid) on commit drop;
  truncate pg_temp._left;
  insert into pg_temp._left
  select s.visitor, l.id, l.title, s.detail ->> 'check_in', s.detail ->> 'check_out', coalesce((s.detail ->> 'refused')::boolean, false),
         (select d.id from app.lead d where d.visitor = s.visitor and d.status in ('new', 'contacted', 'qualified', 'quoted') and d.booking_id is null and d.created_at > now() - interval '1 day' order by d.created_at desc limit 1)
  from (select distinct on (v.visitor, v.detail ->> 'listing') v.* from app.visitor_signal v where v.kind = 'dates_picked' and (v.at at time zone 'America/Toronto')::date = v_day order by v.visitor, v.detail ->> 'listing', v.at desc) s
  join app.listing l on l.slug = s.detail ->> 'listing' and l.status = 'live' and not l.is_sample
  where s.at < now() - make_interval(mins => v_min) and s.detail ->> 'check_in' ~ '^\d{4}-\d{2}-\d{2}$' and s.detail ->> 'check_out' ~ '^\d{4}-\d{2}-\d{2}$'
    and not exists (select from app.lead d where d.visitor = s.visitor and d.form = 'stay_request' and d.created_at > now() - interval '1 day');
  for a in select * from pg_temp._left where lead_id is not null loop
    if app.todo_open('abandoned_request', 'Call back: they picked dates and stopped', a.title || ', ' || a.check_in || ' to ' || a.check_out || '. They wrote to us today, so answer that message and offer help with the dates.', 'sales', '/staff/leads/' || a.lead_id, 'abandoned_lead:' || a.lead_id, 2, v_day) is not null then n := n + 1; end if;
  end loop;
  for a in select x.listing_id, x.title, count(*)::integer as c, count(*) filter (where x.refused)::integer as r, string_agg(distinct x.check_in || ' to ' || x.check_out, ', ') as dates from pg_temp._left x where x.lead_id is null group by x.listing_id, x.title loop
    v_ref := 'abandoned:' || a.listing_id || ':' || v_day;
    if app.todo_open('abandoned_request', a.title || ': dates picked, no request sent', null, 'sales', '/staff/pricing?listing=' || a.listing_id, v_ref, 3, v_day) is not null then n := n + 1; end if;
    update app.todo set detail = left(a.c || case when a.c = 1 then ' visitor' else ' visitors' end || ' picked dates today and stopped: ' || a.dates || '.'
        || case when a.r > 0 then ' ' || a.r || ' met the minimum stay or a rule on the dates.' else '' end || ' They left no contact details. Check the price and the minimum nights for these dates.', 600)
      where ref = v_ref and done_at is null;
  end loop;
  return n;
end $$;

-- ------------------------------------------------------------------ the daily summary
create table app.staff_digest_pref (
  staff_id uuid primary key references app.staff (id) on delete cascade,
  off      boolean not null default false,
  sent_on  date
);
-- the day this goes live is already under way: the first summary is tomorrow's
insert into app.staff_digest_pref (staff_id, sent_on) select id, (now() at time zone 'America/Toronto')::date from app.staff;
alter table app.staff_digest_pref enable row level security;
revoke all on app.staff_digest_pref from public, anon, authenticated;
grant select on app.staff_digest_pref to service_role;
-- an Admin's summary goes out at once, not inside the next day's held emails
insert into app.admin_email_rule (template, mode, label) values ('staff_daily', 'now', 'Your daily summary') on conflict (template) do nothing;

-- One person's day: only the parts their role looks after, only parts with something in them. Stay numbers and places, never a guest's name or contact.
create function app.staff_day(p_staff uuid) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare s app.staff; v_day date := (now() at time zone 'America/Toronto')::date; out jsonb := '[]'::jsonb; r record;
begin
  select * into s from app.staff where id = p_staff and active;
  if not found then return out; end if;
  for r in
    with rows as (
      select 1 as n, 'Arriving today' as title, '/staff/now' as url, array['admin', 'guest_support', 'operations'] as who, k.number || ', ' || l.title as line, '/staff/requests/' || k.id as go, k.number as ord
        from app.booking k join app.listing l on l.id = k.listing_id where k.status = 'confirmed' and k.check_in = v_day
      union all select 2, 'Leaving today', '/staff/now', array['admin', 'guest_support', 'operations'], k.number || ', ' || l.title, '/staff/requests/' || k.id, k.number
        from app.booking k join app.listing l on l.id = k.listing_id where k.status in ('confirmed', 'checked_in') and k.check_out = v_day
      union all select 3, 'Turnovers today', '/staff/turnovers', array['admin', 'operations', 'crew'], l.title || ', ready by ' || to_char(t.due_at at time zone 'America/Toronto', 'FMMon FMDD, HH24:MI') || case when t.assignee_staff_id is null then ', nobody yet' else '' end, '/staff/turnovers/' || t.id, to_char(t.due_at, 'YYYYMMDDHH24MI')
        from app.turnover t join app.booking k on k.id = t.booking_id join app.listing l on l.id = t.listing_id where t.status <> 'done' and k.check_out <= v_day and k.status not in ('cancelled', 'declined') and (s.role <> 'crew' or t.assignee_staff_id = s.id or t.assignee_staff_id is null)
      union all select 4, 'Requests waiting for an answer', '/staff/unanswered', array['admin', 'guest_support', 'sales'], k.number || ', ' || l.title || ', asked ' || to_char(k.placed_at at time zone 'America/Toronto', 'FMMon FMDD, HH24:MI'), '/staff/requests/' || k.id, to_char(k.placed_at, 'YYYYMMDDHH24MISS')
        from app.booking k join app.listing l on l.id = k.listing_id where k.status = 'requested' and not k.is_placeholder
      union all select 5, 'Offers that end today', '/staff/requests?status=offered', array['admin', 'guest_support', 'sales'], k.number || ', ' || l.title || ', ends ' || to_char(o.expires_at at time zone 'America/Toronto', 'HH24:MI'), '/staff/requests/' || k.id, to_char(o.expires_at, 'YYYYMMDDHH24MI')
        from app.offer o join app.booking k on k.id = o.booking_id join app.listing l on l.id = k.listing_id where o.status = 'sent' and o.expires_at > now() and (o.expires_at at time zone 'America/Toronto')::date = v_day
      union all select 6, 'Hottest leads', '/staff/leads', array['admin', 'sales'], 'Heat ' || (h.heat ->> 'score') || ': ' || array_to_string(array(select x from jsonb_array_elements_text(h.heat -> 'why') with ordinality y(x, i) where i <= 2), ', '), '/staff/leads/' || h.id, lpad((100 - (h.heat ->> 'score')::integer)::text, 3, '0') || h.id
        from (select d.id, app.lead_heat(d) as heat from app.lead d where d.status in ('new', 'contacted', 'qualified', 'quoted') and (s.role <> 'sales' or s.owner or d.owner_id is null or d.owner_id = s.id)) h where (h.heat ->> 'score')::integer >= 40
      union all select 7, 'Tasks past their day', '/staff/tasks', array['admin', 'sales', 'guest_support', 'operations', 'finance'], t.title, coalesce(t.url, '/staff/tasks'), t.priority || to_char(t.due, 'YYYYMMDD')
        from app.todo t where t.done_at is null and t.due < v_day and (t.snoozed_until is null or t.snoozed_until < now()) and (t.assignee_staff_id = s.id or (t.assignee_staff_id is null and (t.role = s.role or s.role = 'admin')))
      union all select 8, 'Money to collect', '/staff/now', array['admin', 'finance'], k.number || ', ' || l.title || ': ' || app.money(coalesce(k.total_cents, k.estimate_cents) - app.booking_paid_cents(k.id)) || ', check-in ' || to_char(k.check_in, 'FMMon FMDD'), '/staff/requests/' || k.id, to_char(k.check_in, 'YYYYMMDD')
        from app.booking k join app.listing l on l.id = k.listing_id where k.status in ('accepted', 'confirmed', 'checked_in') and k.source <> 'owner' and app.booking_paid_cents(k.id) < coalesce(k.total_cents, k.estimate_cents)
      union all select 9, 'Deposit holds to settle', '/staff/deposits', array['admin', 'finance'], k.number || ': ' || app.money(y.amount_cents), '/staff/requests/' || k.id, k.number
        from app.payment y join app.booking k on k.id = y.booking_id where y.kind = 'deposit_hold' and y.status = 'held' and k.status in ('checked_out', 'completed', 'cancelled')
      union all select 10, 'Repairs due', '/staff/maintenance', array['admin', 'operations'], m.title || ', ' || l.title, '/staff/maintenance', to_char(m.due_on, 'YYYYMMDD')
        from app.maintenance_item m join app.listing l on l.id = m.listing_id where m.status not in ('done', 'cancelled') and m.due_on <= v_day)
    select n, title, url, count(*)::integer as c, (array_agg(jsonb_build_array(line, go) order by ord))[1:5] as items from rows where s.role = any (who) group by n, title, url order by n
  loop
    out := out || jsonb_build_object('title', r.title, 'url', r.url, 'count', r.c, 'items', to_jsonb(r.items));
  end loop;
  return out;
end $$;
-- Whose summary goes out now: once a day, from the set hour; a day with nothing in it sends nothing.
create function app.staff_digest_due(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_cfg jsonb := coalesce(app.setting('staff_digest'), '{}'::jsonb); v_at timestamp := p_now at time zone 'America/Toronto'; s record; v_day jsonb; out jsonb := '[]'::jsonb;
begin
  if not coalesce((v_cfg ->> 'on')::boolean, false) or extract(hour from v_at) < coalesce((v_cfg ->> 'hour')::integer, 7) then return out; end if;
  for s in select x.* from app.staff x left join app.staff_digest_pref f on f.staff_id = x.id where x.active and not app.is_agent(x.id) and not coalesce(f.off, false) and f.sent_on is distinct from v_at::date order by x.id for update of x skip locked loop
    insert into app.staff_digest_pref (staff_id, sent_on) values (s.id, v_at::date) on conflict (staff_id) do update set sent_on = excluded.sent_on;
    v_day := app.staff_day(s.id);
    if jsonb_array_length(v_day) > 0 then out := out || jsonb_build_object('staff_id', s.id, 'email', s.email, 'name', s.name, 'day', v_at::date, 'parts', v_day); end if;
  end loop;
  return out;
end $$;
create function app.s_my_day(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('parts', app.staff_day(app.me()), 'email_on', not coalesce((select off from app.staff_digest_pref where staff_id = app.me()), false), 'hour', coalesce((app.setting('staff_digest') ->> 'hour')::integer, 7), 'all_on', coalesce((app.setting('staff_digest') ->> 'on')::boolean, false)) $$;
create function app.d_my_day_email(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.staff_digest_pref (staff_id, off) values (app.me(), not coalesce((p ->> 'on')::boolean, true)) on conflict (staff_id) do update set off = excluded.off;
  return jsonb_build_object('on', coalesce((p ->> 'on')::boolean, true));
end $$;

-- ------------------------------------------------------------------ find and export
-- One search for the three lists. The words are looked for in the stay number, the place, the guest's name, email and the end of the phone number.
create function app.records(p jsonb, p_limit integer, p_full boolean) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_kind text := p ->> 'kind'; q text := lower(left(trim(coalesce(p ->> 'q', '')), 80)); v_dig text := regexp_replace(coalesce(p ->> 'q', ''), '\D', '', 'g'); v_from date; v_to date; v_status text := nullif(p ->> 'status', ''); v_off integer := greatest(coalesce(nullif(p ->> 'page', '')::integer, 1) - 1, 0) * p_limit; out jsonb;
begin
  begin v_from := nullif(p ->> 'from', '')::date; v_to := nullif(p ->> 'to', '')::date; exception when others then raise exception 'Pick the dates again.'; end;
  if v_kind = 'stays' then
    perform app.need_role('sales', 'guest_support', 'operations', 'finance');
    with f as (select k.*, l.title, c.name as guest from app.booking k join app.listing l on l.id = k.listing_id join app.customer c on c.id = k.customer_id
      where not k.is_placeholder and (v_status is null or k.status = v_status) and (v_from is null or k.check_out >= v_from) and (v_to is null or k.check_in <= v_to)
        and (q = '' or position(q in lower(k.number)) > 0 or position(q in lower(l.title)) > 0 or position(q in lower(coalesce(c.name, ''))) > 0 or position(q in lower(coalesce(c.email, ''))) > 0 or (length(v_dig) >= 4 and right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 10) like '%' || v_dig)))
    select jsonb_build_object('total', (select count(*) from f), 'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'number', x.number, 'status', x.status, 'place', x.title, 'guest', x.guest, 'check_in', x.check_in, 'check_out', x.check_out, 'nights', x.check_out - x.check_in, 'guests', x.guests,
        'total_cents', coalesce(x.total_cents, x.estimate_cents), 'received_cents', app.booking_paid_cents(x.id), 'source', x.source, 'asked_at', x.placed_at) order by x.placed_at desc), '[]'::jsonb) from (select * from f order by placed_at desc limit p_limit offset v_off) x)) into out;
  elsif v_kind = 'payments' then
    perform app.need_role('finance');
    with f as (select y.*, coalesce(y.settled_at, y.created_at) as at, k.number, l.title, c.name as guest from app.payment y join app.booking k on k.id = y.booking_id join app.listing l on l.id = k.listing_id join app.customer c on c.id = k.customer_id
      where y.status <> 'pending' and (v_status is null or y.status = v_status) and (v_from is null or (coalesce(y.settled_at, y.created_at) at time zone 'America/Toronto')::date >= v_from) and (v_to is null or (coalesce(y.settled_at, y.created_at) at time zone 'America/Toronto')::date <= v_to)
        and (q = '' or position(q in lower(k.number)) > 0 or position(q in lower(l.title)) > 0 or position(q in lower(coalesce(c.name, ''))) > 0 or position(q in lower(coalesce(c.email, ''))) > 0))
    select jsonb_build_object('total', (select count(*) from f), 'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', x.booking_id, 'payment_id', x.id, 'at', x.at, 'number', x.number, 'place', x.title, 'guest', x.guest, 'kind', x.kind, 'method', x.method, 'provider', x.provider,
        'amount_cents', case when x.kind = 'refund' then -x.amount_cents else x.amount_cents end, 'status', x.status) order by x.at desc), '[]'::jsonb) from (select * from f order by at desc limit p_limit offset v_off) x)) into out;
  elsif v_kind = 'guests' then
    perform app.need_role('guest_support', 'sales');
    with f as (select c.*, b.stays, b.last_out, b.spent from app.customer c join lateral (select count(*) filter (where k.status in ('confirmed', 'checked_in', 'checked_out', 'completed')) as stays, max(k.check_out) filter (where k.status in ('confirmed', 'checked_in', 'checked_out', 'completed')) as last_out,
          coalesce(sum(app.booking_paid_cents(k.id)), 0) as spent, count(*) as asked from app.booking k where k.customer_id = c.id and k.source <> 'owner') b on b.asked > 0
      where c.deleted_at is null and (v_from is null or (c.created_at at time zone 'America/Toronto')::date >= v_from) and (v_to is null or (c.created_at at time zone 'America/Toronto')::date <= v_to)
        and (q = '' or position(q in lower(coalesce(c.name, ''))) > 0 or position(q in lower(coalesce(c.email, ''))) > 0 or (length(v_dig) >= 4 and right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 10) like '%' || v_dig)))
    select jsonb_build_object('total', (select count(*) from f), 'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'email', case when p_full then x.email when x.email is not null then left(x.email, 2) || '***@' || split_part(x.email, '@', 2) end, 'phone', case when p_full then x.phone else app.mask_phone(x.phone) end,
        'stays', x.stays, 'last_out', x.last_out, 'spent_cents', x.spent, 'since', x.created_at, 'latest_id', (select k.id from app.booking k where k.customer_id = x.id and k.source <> 'owner' order by k.placed_at desc limit 1)) order by x.created_at desc), '[]'::jsonb) from (select * from f order by created_at desc limit p_limit offset v_off) x)) into out;
  else raise exception 'Pick stays, payments or guests.'; end if;
  return out;
end $$;
create function app.may_export(p_kind text) returns boolean language sql stable set search_path = app, pg_temp as $$
  select current_setting('app.staff_owner', true) = 'true' or current_setting('app.staff_role', true) = any (case p_kind when 'stays' then array['admin', 'finance', 'operations', 'guest_support'] when 'payments' then array['admin', 'finance'] when 'guests' then array['admin'] else '{}'::text[] end) $$;
create function app.s_records(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.records(p, 50, false) || jsonb_build_object('may_export', app.may_export(p ->> 'kind')) $$;
-- The file: the whole search (5,000 rows at most). The audit log keeps who, which list, the dates and how many rows; never the words searched for.
create function app.d_records_export(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb; n integer;
begin
  if not app.may_export(p ->> 'kind') then raise exception 'Your role does not allow this.' using errcode = '42501'; end if;
  v := app.records(p - 'page', 5000, true); n := jsonb_array_length(v -> 'rows');
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'export', p ->> 'kind', jsonb_build_object('rows', n, 'from', nullif(p ->> 'from', ''), 'to', nullif(p ->> 'to', ''), 'status', nullif(p ->> 'status', ''), 'searched', coalesce(trim(p ->> 'q'), '') <> ''));
  perform app.activity_add('exported', 'records', p ->> 'kind', initcap(p ->> 'kind') || ' exported: ' || n || case when n = 1 then ' row' else ' rows' end, '/staff/records?kind=' || (p ->> 'kind'), app.me());
  return v;
end $$;

-- ------------------------------------------------------------------ the nightly sweep of stay data
-- One function per check, on the registry of 0088, so a warning takes "Remind me later" and "It is correct" like the others.
create function app.dc_stay_clash(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue('Stay ' || k.number || ' shares nights with ' || string_agg(e ->> 'label', ', ') || '.', 'Move one of them, or remove the block, before the guest arrives.', string_agg(e ->> 'id', ',' order by e ->> 'id'))
    from app.booking k cross join lateral jsonb_array_elements(app.date_conflicts(k.listing_id, k.check_in, k.check_out, k.id)) e
   where k.id = p and k.status in ('confirmed', 'checked_in') and k.check_out >= current_date and (e ->> 'kind' = 'block' or e ->> 'status' in ('accepted', 'confirmed', 'checked_in')) group by k.number $$;
create function app.dc_stay_money(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when m.got > k.total_cents then app.dc_issue('Stay ' || k.number || ' received ' || app.money(m.got) || ' for a total of ' || app.money(k.total_cents) || '.', 'Refund the difference, or say why the guest paid more.', m.got || ':' || k.total_cents)
              when m.back = 0 and k.paid_at is not null and m.got < k.total_cents then app.dc_issue('Stay ' || k.number || ' is marked paid with ' || app.money(m.got) || ' of ' || app.money(k.total_cents) || ' received.', 'Record the missing payment, or ask the guest for it.', m.got || ':' || k.total_cents) end
    from app.booking k cross join lateral (select coalesce(sum(case y.kind when 'refund' then -y.amount_cents else y.amount_cents end), 0)::integer as got, coalesce(sum(y.amount_cents) filter (where y.kind = 'refund'), 0) as back from app.payment y where y.booking_id = k.id and y.status = 'succeeded' and y.kind in ('stay', 'refund')) m
   where k.id = p and k.source <> 'owner' and k.status in ('confirmed', 'checked_in', 'checked_out', 'completed') and k.total_cents is not null $$;
create function app.dc_stay_hold(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case
    when h.held and (k.status in ('cancelled', 'declined') or (k.status = 'completed') or (k.status = 'checked_out' and k.check_out < current_date - (app.setting('deposit_hold_days'))::integer)) then
      app.dc_issue('A deposit hold is still open on stay ' || k.number || ', which is ' || replace(k.status, '_', ' ') || '.', 'Release the hold, or decide the charge it waits for.', 'open:' || k.status)
    when not h.any_hold and k.status in ('confirmed', 'checked_in') and k.check_in <= current_date and k.check_out >= current_date and o.deposit_cents > 0 then
      app.dc_issue('Stay ' || k.number || ' has started with no deposit hold of ' || app.money(o.deposit_cents) || '.', 'Place the hold, or take the deposit another way and say how.', 'none') end
    from app.booking k cross join lateral (select coalesce(bool_or(y.status = 'held'), false) as held, coalesce(bool_or(y.status in ('held', 'captured', 'released')), false) as any_hold from app.payment y where y.booking_id = k.id and y.kind = 'deposit_hold') h
    left join lateral (select deposit_cents from app.offer x where x.booking_id = k.id and x.status = 'accepted' order by x.sent_at desc limit 1) o on true
   where k.id = p and k.source <> 'owner' $$;
create function app.dc_stay_turnover(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue('Stay ' || k.number || ' has no turnover job after it.', 'Ask Operations to clean and check the place, and report this: the job should appear by itself.', 'none')
    from app.booking k join app.listing l on l.id = k.listing_id where k.id = p and l.category = 'property' and k.status in ('confirmed', 'checked_in', 'checked_out') and k.check_out >= current_date - 14 and not exists (select from app.turnover t where t.booking_id = k.id) $$;
create function app.dc_stay_offer(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue('Request ' || k.number || ' is marked offered, and its offer has ended.', 'Send a new offer or close the request.', 'ended')
    from app.booking k where k.id = p and k.status = 'offered' and not exists (select from app.offer o where o.booking_id = k.id and o.status = 'sent' and o.expires_at > now() - interval '1 hour') $$;
create function app.dc_stay_late(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when k.status = 'confirmed' and k.check_in < current_date then app.dc_issue('Stay ' || k.number || ' was to start on ' || k.check_in || ' and nobody has checked it in.', 'Call the guest. Check the stay in, or cancel it if they never came.', 'in:' || k.check_in)
              when k.status = 'checked_in' and k.check_out < current_date then app.dc_issue('Stay ' || k.number || ' was to end on ' || k.check_out || ' and is still checked in.', 'Check the place, then check the stay out so its nights are free again.', 'out:' || k.check_out)
              when k.status in ('requested', 'needs_info') and k.check_in < current_date then app.dc_issue('Request ' || k.number || ' is open and its check-in date has passed.', 'Change the dates with the guest or close the request.', 'past:' || k.check_in) end
    from app.booking k where k.id = p and not k.is_placeholder $$;
create function app.dc_stay_signature(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.dc_issue('Stay ' || k.number || ' is ' || replace(k.status, '_', ' ') || ' with no signed agreement on file.', 'Have the guest sign, or record the paper agreement.', 'none')
    from app.booking k where k.id = p and k.source <> 'owner' and k.status in ('confirmed', 'checked_in') and not exists (select from app.signature s where s.booking_id = k.id) $$;
insert into app.data_check (key, subject, severity, label, sort) values
  ('stay_clash', 'stay', 'blocking', 'Two stays on the same nights', 20), ('stay_money', 'stay', 'warning', 'Payments do not add up', 21), ('stay_hold', 'stay', 'warning', 'Deposit hold missing or left open', 22),
  ('stay_signature', 'stay', 'warning', 'No signed agreement', 23), ('stay_turnover', 'stay', 'warning', 'No turnover after the stay', 24), ('stay_offer', 'stay', 'warning', 'Offer ended, request still open', 25), ('stay_late', 'stay', 'warning', 'Dates passed, status not changed', 26);

create function app.stay_issues() returns table (id uuid, number text, place text, check_in date, check_out date, status text, issues jsonb) language sql stable security definer set search_path = app, pg_temp as $$
  select k.id, k.number, l.title, k.check_in, k.check_out, k.status, x.i from app.booking k join app.listing l on l.id = k.listing_id cross join lateral (select app.data_issues_of('stay', k.id) i) x
   where not k.is_placeholder and not l.is_sample and (k.check_out >= current_date - 60 or k.status in ('checked_in', 'offered')) and jsonb_array_length(x.i) > 0 order by k.check_in $$;
create table app.stay_sweep (
  id     bigint generated always as identity primary key,
  day    date not null unique,
  at     timestamptz not null default now(),
  stays  integer not null, issues integer not null, opened integer not null, closed integer not null
);
alter table app.stay_sweep enable row level security;
revoke all on app.stay_sweep from public, anon, authenticated;
grant select on app.stay_sweep to service_role;
-- Once a night from 03:00 Toronto, the latest stays first and 20 new To dos at most (the rest the next night; the Data checks
-- page shows them all): a To do for each new problem, for the role that fixes it; one that is fixed closes by itself.
create function app.stay_sweep_run(p_now timestamptz default now(), p_max integer default 20) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_at timestamp := p_now at time zone 'America/Toronto'; s record; i jsonb; v_refs text[] := '{}'; v_ref text; n_s integer := 0; n_i integer := 0; n_o integer := 0; n_c integer := 0;
begin
  if extract(hour from v_at) < 3 or exists (select from app.stay_sweep where day = v_at::date) then return null; end if;
  for s in select * from app.stay_issues() x order by x.check_in desc loop
    n_s := n_s + 1;
    for i in select * from jsonb_array_elements(s.issues) loop
      n_i := n_i + 1; v_ref := 'stay_check:' || s.id || ':' || (i ->> 'key') || ':' || left(i ->> 'fingerprint', 8); v_refs := v_refs || v_ref;
      continue when n_o >= p_max;
      if app.todo_open('stay_check', i ->> 'label' || ': ' || s.number, (i ->> 'message') || ' ' || (i ->> 'fix'), case when i ->> 'key' in ('stay_money', 'stay_hold') then 'finance' when i ->> 'key' = 'stay_turnover' then 'operations' else 'guest_support' end,
          '/staff/requests/' || s.id, v_ref, case when i ->> 'severity' = 'blocking' then 1 else 2 end, v_at::date) is not null then n_o := n_o + 1; end if;
    end loop;
  end loop;
  update app.todo set done_at = now(), closed_note = 'Fixed: the nightly check no longer finds it' where kind = 'stay_check' and done_at is null and not (ref = any (v_refs));
  get diagnostics n_c = row_count;
  if n_o + n_c > 0 then perform app.live_bump(array['todos']); end if;
  insert into app.stay_sweep (day, stays, issues, opened, closed) values (v_at::date, n_s, n_i, n_o, n_c);
  delete from app.stay_sweep where day < v_at::date - 90;
  return jsonb_build_object('stays', n_s, 'issues', n_i, 'opened', n_o, 'closed', n_c);
end $$;
select pg_temp.patch_fn('app.s_data_checks(jsonb)'::regprocedure, $o$  select jsonb_build_object($o$, $n$  select jsonb_build_object(
    'stays', (select coalesce(jsonb_agg(to_jsonb(s) order by s.check_in), '[]'::jsonb) from app.stay_issues() s), 'swept', (select to_jsonb(w) - 'id' from app.stay_sweep w order by w.day desc limit 1),$n$);

do $$ declare f text; begin
  foreach f in array array['app.lead_heat(app.lead)', 'app.abandoned_requests()', 'app.staff_day(uuid)', 'app.staff_digest_due(timestamptz)', 'app.s_my_day(jsonb)', 'app.d_my_day_email(jsonb)', 'app.records(jsonb, integer, boolean)', 'app.may_export(text)',
      'app.s_records(jsonb)', 'app.d_records_export(jsonb)', 'app.dc_stay_clash(uuid)', 'app.dc_stay_money(uuid)', 'app.dc_stay_hold(uuid)', 'app.dc_stay_turnover(uuid)', 'app.dc_stay_offer(uuid)', 'app.dc_stay_late(uuid)', 'app.dc_stay_signature(uuid)', 'app.stay_issues()', 'app.stay_sweep_run(timestamptz, integer)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'staff_read:pricing' then$o$, $n$    when 'staff_read:my_day' then return app.s_my_day(p);
    when 'staff_do:my_day_email' then return app.d_my_day_email(p);
    when 'staff_read:records' then return app.s_records(p);
    when 'staff_do:records_export' then return app.d_records_export(p);
    when 'staff_read:pricing' then$n$);
-- a crew member has a day too: their turnovers
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$'terms_ack', 'tips', $o$, $n$'terms_ack', 'tips', 'my_day', 'my_day_email', $n$);

-- An open balance, a payment without its stay and what the nightly check finds are money work too: a person closes those To dos.
select pg_temp.patch_fn('app._agent_call(app.agent_role,app.agent_item,text,jsonb,boolean)'::regprocedure, '(payout|refund|deposit)', '(payout|refund|deposit|payment_unmatched|balance|stay_check)');

update app.schema_marker set version = 148, applied_at = now();
