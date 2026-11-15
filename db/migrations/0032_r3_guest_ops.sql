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

-- R3 leftovers, guest-facing: self check-in and check-out, problems reported during a stay, damage claims beyond the
-- hold, the maintenance tracker, reviews (request, write, reply, publish on the listing page) and chat (the guest's stay
-- thread and the site chat for visitors), each with its notices: emailed in BOOOK's theme, kept in the account's
-- Updates, and texted through the hub's shared line only when urgent.
-- ported from carmacars 0020 and 2300 (self handover), 0008 (incidents and claims), 0089 (maintenance tracker),
-- 0146 and 2002 (review requests, reviews everywhere), 0060 and 0370 (live chat, auto-close); re-written for stays.

-- ------------------------------------------------------------------ settings (Admin, Settings)
insert into app.setting (key, value, label, is_public) values
  ('self_check_in',          'true',  'Guests mark their own arrival and departure on their stay page', false),
  ('review_request_days',    '1',     'Days after check-out when the guest is asked for a review', false),
  ('review_reminder_days',   '5',     'Days after the first ask when one reminder goes (0: no reminder)', false),
  ('review_low_rating',      '3',     'A review at or under this many stars alerts Guest support', false),
  ('google_review_url',      '""',    'Your Google review link, shown to guests who rated 4 or 5 stars (empty: hidden)', false),
  ('maintenance_ahead_days', '7',     'Days before a maintenance job is due when Operations get a To do', false),
  ('chat_on',                'true',  'The chat box on the site for visitors', false),
  ('chat_idle_close_hours',  '24',    'Hours with no message after which a chat closes by itself', false),
  ('chat_email_gap_minutes', '30',    'At most one email per chat in this many minutes when we reply', false),
  ('claim_reply_days',       '14',    'Days a guest has to answer a damage claim before Finance follows up', false)
on conflict (key) do nothing;

-- ------------------------------------------------------------------ stored files: guest photos and issue photos
alter table app.stay_file drop constraint stay_file_kind_check;
alter table app.stay_file add constraint stay_file_kind_check check (kind in ('checkout_photo', 'damage_photo', 'guest_id', 'arrival_photo', 'issue_photo'));
alter table app.stay_file drop constraint stay_file_check;
alter table app.stay_file add constraint stay_file_check check ((kind in ('checkout_photo', 'damage_photo')) = (turnover_id is not null));

-- ------------------------------------------------------------------ tables
create table app.stay_issue (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null references app.booking (id) on delete cascade,
  customer_id uuid references app.customer (id) on delete set null,
  category    text not null check (category in ('access', 'cleanliness', 'appliance', 'plumbing', 'heating_cooling', 'wifi', 'noise', 'safety', 'damage', 'other')),
  urgent      boolean not null default false,
  on_arrival  boolean not null default false,                    -- found when the guest arrived: not caused by them
  body        text not null check (length(body) between 5 and 2000),
  status      text not null default 'open' check (status in ('open', 'working', 'resolved')),
  reply       text check (length(reply) <= 1000),                -- the last answer the guest read
  by_staff    uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  resolved_at timestamptz
);
create index stay_issue_booking on app.stay_issue (booking_id, created_at);
create index stay_issue_customer on app.stay_issue (customer_id);
create index stay_issue_by_staff on app.stay_issue (by_staff);
create index stay_issue_open on app.stay_issue (created_at) where status <> 'resolved';
alter table app.stay_file add column issue_id uuid references app.stay_issue (id) on delete cascade;
create index stay_file_issue on app.stay_file (issue_id);

-- A damage claim beyond the deposit hold (or after it was let go): sent to the guest, answered, settled by Finance.
create table app.stay_claim (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null references app.booking (id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  reason       text not null check (length(reason) between 10 and 1000),
  outside_ref  text check (length(outside_ref) <= 120),          -- a listing site's claim number, when one is open there too
  status       text not null default 'draft' check (status in ('draft', 'sent', 'disputed', 'paid', 'written_off', 'withdrawn')),
  guest_reply  text check (length(guest_reply) <= 2000),
  paid_cents   integer check (paid_cents > 0),
  paid_ref     text check (length(paid_ref) <= 120),
  note         text check (length(note) <= 500),
  created_by   uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  sent_at      timestamptz,
  settled_by   uuid references app.staff (id) on delete set null,
  settled_at   timestamptz
);
create index stay_claim_booking on app.stay_claim (booking_id);
create index stay_claim_created_by on app.stay_claim (created_by);
create index stay_claim_settled_by on app.stay_claim (settled_by);
create index stay_claim_open on app.stay_claim (sent_at) where status in ('sent', 'disputed');

create table app.maintenance_item (
  id            uuid primary key default gen_random_uuid(),
  listing_id    uuid not null references app.listing (id) on delete cascade,
  title         text not null check (length(title) between 3 and 160),
  detail        text check (length(detail) <= 1000),
  kind          text not null default 'repair' check (kind in ('repair', 'check')),
  priority      text not null default 'normal' check (priority in ('urgent', 'normal', 'low')),
  status        text not null default 'open' check (status in ('open', 'scheduled', 'done', 'cancelled')),
  due_on        date,
  every_days    integer check (every_days between 7 and 730),    -- a check that comes back
  issue_id      uuid references app.stay_issue (id) on delete set null,
  turnover_id   uuid references app.turnover (id) on delete set null,
  cost_cents    integer check (cost_cents > 0),
  expense_id    uuid references app.owner_expense (id) on delete set null,
  created_by    uuid references app.staff (id) on delete set null,
  created_at    timestamptz not null default now(),
  done_by       uuid references app.staff (id) on delete set null,
  done_at       timestamptz,
  done_note     text check (length(done_note) <= 1000),
  check (kind = 'check' or every_days is null)
);
create index maintenance_listing on app.maintenance_item (listing_id, status);
create index maintenance_open_due on app.maintenance_item (due_on) where status in ('open', 'scheduled');
create index maintenance_issue on app.maintenance_item (issue_id);
create index maintenance_turnover on app.maintenance_item (turnover_id);
create index maintenance_expense on app.maintenance_item (expense_id);
create index maintenance_created_by on app.maintenance_item (created_by);
create index maintenance_done_by on app.maintenance_item (done_by);

create table app.review (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid unique references app.booking (id) on delete set null,
  listing_id    uuid not null references app.listing (id) on delete cascade,
  customer_id   uuid references app.customer (id) on delete set null,
  source        text not null default 'boook' check (source in ('boook', 'google', 'airbnb', 'vrbo', 'other')),
  rating        integer not null check (rating between 1 and 5),
  cleanliness   integer check (cleanliness between 1 and 5),
  accuracy      integer check (accuracy between 1 and 5),
  communication integer check (communication between 1 and 5),
  location      integer check (location between 1 and 5),
  body          text check (length(body) <= 2000),
  author        text not null check (length(author) between 1 and 60),   -- first name and last initial
  stayed_on     date,
  status        text not null default 'published' check (status in ('published', 'hidden')),
  hidden_reason text check (length(hidden_reason) <= 300),
  reply         text check (length(reply) <= 1000),
  replied_by    uuid references app.staff (id) on delete set null,
  replied_at    timestamptz,
  added_by      uuid references app.staff (id) on delete set null,      -- an outside review copied in by staff
  outside_url   text check (outside_url ~ '^https://'),
  created_at    timestamptz not null default now(),
  check (source = 'boook' or added_by is not null)
);
create index review_listing on app.review (listing_id, status, created_at desc);
create index review_customer on app.review (customer_id);
create index review_replied_by on app.review (replied_by);
create index review_added_by on app.review (added_by);

create table app.chat_thread (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid references app.booking (id) on delete cascade,  -- a guest's stay thread
  customer_id uuid references app.customer (id) on delete cascade,
  visitor_key text check (visitor_key ~ '^[a-f0-9]{64}$'),         -- the site chat of a visitor (a hash of a device cookie)
  name        text check (length(name) <= 120),
  email       text check (email = lower(email) and length(email) <= 200),
  page        text check (page ~ '^/' and length(page) <= 300),
  status      text not null default 'open' check (status in ('open', 'waiting', 'closed')),  -- waiting: a guest wrote last
  assignee    uuid references app.staff (id) on delete set null,
  last_at     timestamptz not null default now(),
  staff_seen_at timestamptz,
  guest_seen_at timestamptz,
  created_at  timestamptz not null default now(),
  closed_at   timestamptz,
  check (booking_id is not null or visitor_key is not null)
);
create unique index chat_thread_booking on app.chat_thread (booking_id) where booking_id is not null;
create index chat_thread_visitor on app.chat_thread (visitor_key, created_at desc) where visitor_key is not null;
create index chat_thread_customer on app.chat_thread (customer_id);
create index chat_thread_assignee on app.chat_thread (assignee);
create index chat_thread_waiting on app.chat_thread (last_at) where status <> 'closed';

create table app.chat_message (
  id         bigserial primary key,
  thread_id  uuid not null references app.chat_thread (id) on delete cascade,
  author     text not null check (author in ('guest', 'staff', 'system')),
  staff_id   uuid references app.staff (id) on delete set null,
  body       text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index chat_message_thread on app.chat_message (thread_id, id);
create index chat_message_staff on app.chat_message (staff_id);

do $$
declare t text;
begin
  foreach t in array array['stay_issue', 'stay_claim', 'maintenance_item', 'review', 'chat_thread', 'chat_message'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;

insert into app.alert_rule (rule, label, grp, who, tier, topic, fixed, hint) values
  ('stay_issue',      'A guest reported a problem',      'requests', '{admin,guest_support,operations}', 'urgent', 'requests', false, 'A guest reported a problem during their stay. Answer it from the stay page.'),
  ('guest_left',      'A guest checked themselves out',  'calendar', '{admin,operations}',               'normal', 'calendar', false, 'The guest pressed I have left. The crew can start the turnover.'),
  ('claim_answer',    'A guest answered a damage claim', 'money',    '{admin,finance}',                  'normal', 'money',    false, 'The guest replied to a damage claim. Read it and settle the claim.'),
  ('review_low',      'A low review came in',            'requests', '{admin,guest_support}',            'urgent', 'requests', false, 'A guest left a low rating. Read it and reply within a day.'),
  ('chat_waiting',    'A chat is waiting for a reply',   'requests', '{admin,guest_support,sales}',      'urgent', 'requests', false, 'Someone wrote in the chat. Answer it from Inbox.'),
  ('maintenance_due', 'Maintenance is overdue',          'calendar', '{admin,operations}',               'normal', 'calendar', false, 'A maintenance job passed its date. Do it or move the date.')
on conflict (rule) do nothing;

-- the guest's first name and last initial, the way a review is signed
create function app.short_name(p_name text) returns text language sql immutable as $$
  select coalesce(nullif(trim(split_part(trim(p_name), ' ', 1) || coalesce(' ' || nullif(left(trim(substring(trim(p_name) from '\s(\S+)$')), 1), '') || '.', '')), ''), 'Guest') $$;

-- the owner account behind a listing, or null for BOOOK's own places
create function app.listing_owner_customer(p_listing uuid) returns uuid language sql stable security definer set search_path = app as $$
  select o.customer_id from app.listing l join app.owner o on o.id = l.owner_id where l.id = p_listing $$;

-- ------------------------------------------------------------------ self check-in and check-out
-- The guest presses I have arrived on the check-in day (the details are open: signed, paid, ID approved), and I have
-- left when they go. Leaving starts the deposit review exactly as staff checking the stay out does, and the crew may
-- start the turnover the same minute.
create function app.account_self_check(p_session text, p_number text, p_step text, p_note text default null) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_customer uuid := app.account_who(p_session); k app.booking; v_today date := (now() at time zone 'America/Toronto')::date; l app.listing;
begin
  if v_customer is null then raise exception 'Sign in again to continue.' using errcode = '42501'; end if;
  if not coalesce((app.setting('self_check_in'))::boolean, true) then raise exception 'Our team checks you in and out. Call or write to us when you arrive.'; end if;
  select * into k from app.booking where number = p_number and customer_id = v_customer for update;
  if not found then raise exception 'That stay is not in your account.' using errcode = '42501'; end if;
  select * into l from app.listing where id = k.listing_id;
  if p_step = 'in' then
    if k.status = 'checked_in' then return jsonb_build_object('already', true); end if;
    if k.status <> 'confirmed' then raise exception 'Only a confirmed stay can be checked in.'; end if;
    if k.check_in > v_today then raise exception 'Your stay starts on %. Press I have arrived when you get there.', to_char(k.check_in, 'Mon DD'); end if;
    if app.checkin_details(k.id) is null then raise exception 'Your check-in details are not open yet. Finish the steps above first.'; end if;
    update app.booking set status = 'checked_in', checked_in_at = now() where id = k.id returning * into k;
    perform app.activity_add('checked_in', 'booking', k.id::text, 'Guest checked themselves in: ' || k.number, '/staff/requests/' || k.id, null);
    perform app.notice_add(v_customer, null, 'stay_checked_in', 'Welcome to ' || l.title, 'You are checked in. If anything is not right, report it from your stay page and we answer fast. Check-out is on '
      || to_char(k.check_out, 'Mon DD') || ' by ' || coalesce(l.check_out_time, app.setting_text('check_out_time')) || '.', '/account/stays/' || k.number, false,
      jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number), jsonb_build_array('Place', l.title), jsonb_build_array('Check-out', to_char(k.check_out, 'Dy Mon DD, YYYY')))), 'selfin:' || k.id);
  elsif p_step = 'out' then
    if k.status = 'checked_out' then return jsonb_build_object('already', true); end if;
    if k.status <> 'checked_in' then raise exception 'You can check out once you are checked in.'; end if;
    perform app.stay_check_out(k.id);
    perform app.alert_raise('guest_left', 'Guest left ' || l.title, k.number || coalesce(': ' || left(nullif(trim(p_note), ''), 200), '') || '. The turnover can start.', '/staff/requests/' || k.id, 'left:' || k.id);
    perform app.notice_add(v_customer, null, 'stay_checked_out', 'Thanks for staying at ' || l.title, 'You are checked out. Our crew checks the place next; the damage deposit hold is let go once that is done. We will ask how your stay was.',
      '/account/stays/' || k.number, false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number), jsonb_build_array('Place', l.title)), 'note', nullif(trim(p_note), '')), 'selfout:' || k.id);
  else raise exception 'Pick arrived or left.';
  end if;
  perform app.live_bump(array['requests', 'calendar', 'turnovers']);
  return jsonb_build_object('status', k.status);
end $$;

-- A guest who left early: the crew may start the turnover before the check-out day.
select pg_temp.patch_fn('app.d_turnover_start(jsonb)'::regprocedure, 'if k.check_out > (now() at time zone ''America/Toronto'')::date then', 'if k.check_out > (now() at time zone ''America/Toronto'')::date and k.status <> ''checked_out'' then');
-- staff checking a stay out by hand: the guest gets the same thank-you
select pg_temp.patch_fn('app.stay_check_out(uuid)'::regprocedure, '  perform app.activity_add(''checked_out'', ''booking'', k.id::text, ''Guest checked out: '' || k.number, ''/staff/requests/'' || k.id, app.me());',
  '  perform app.activity_add(''checked_out'', ''booking'', k.id::text, ''Guest checked out: '' || k.number, ''/staff/requests/'' || k.id, app.me());
  perform app.notice_add(k.customer_id, null, ''stay_checked_out'', ''Thanks for staying at '' || (select title from app.listing where id = k.listing_id), ''You are checked out. Our crew checks the place next; the damage deposit hold is let go once that is done. We will ask how your stay was.'',
    ''/account/stays/'' || k.number, false, jsonb_build_object(''facts'', jsonb_build_array(jsonb_build_array(''Stay'', k.number), jsonb_build_array(''Place'', (select title from app.listing where id = k.listing_id)))), ''selfout:'' || k.id);');

-- ------------------------------------------------------------------ problems during a stay
create function app.issue_words(p text) returns text language sql immutable as $$
  select case p when 'access' then 'Cannot get in' when 'cleanliness' then 'Not clean' when 'appliance' then 'Appliance not working' when 'plumbing' then 'Water or plumbing'
    when 'heating_cooling' then 'Heating or cooling' when 'wifi' then 'Wifi' when 'noise' then 'Noise or neighbours' when 'safety' then 'Safety' when 'damage' then 'Something is damaged' else 'Something else' end $$;

-- The guest reports a problem; the server stored the photos. Access, safety, water and heating are urgent by nature.
create function app.account_issue_add(p_session text, p_number text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_customer uuid := app.account_who(p_session); k app.booking; l app.listing; v uuid; f jsonb; v_cat text := p ->> 'category';
  v_urgent boolean; v_owner uuid; v_body text := nullif(trim(p ->> 'body'), '');
begin
  if v_customer is null then raise exception 'Sign in again to continue.' using errcode = '42501'; end if;
  select * into k from app.booking where number = p_number and customer_id = v_customer;
  if not found then raise exception 'That stay is not in your account.' using errcode = '42501'; end if;
  if k.status not in ('confirmed', 'checked_in', 'checked_out') then raise exception 'Problems are reported for a confirmed stay.'; end if;
  if k.status = 'checked_out' and k.checked_out_at < now() - interval '3 days' then raise exception 'This stay ended. Write to us by email instead.'; end if;
  if v_cat is null or v_cat not in ('access', 'cleanliness', 'appliance', 'plumbing', 'heating_cooling', 'wifi', 'noise', 'safety', 'damage', 'other') then raise exception 'Pick what the problem is about.'; end if;
  if v_body is null or length(v_body) < 5 then raise exception 'Tell us what is wrong in a few words.'; end if;
  if (select count(*) from app.stay_issue where booking_id = k.id and created_at > now() - interval '1 day') >= 10 then raise exception 'You sent 10 reports today. Please call us instead.'; end if;
  v_urgent := v_cat in ('access', 'safety', 'plumbing', 'heating_cooling') or coalesce((p ->> 'urgent')::boolean, false);
  select * into l from app.listing where id = k.listing_id;
  insert into app.stay_issue (booking_id, customer_id, category, urgent, on_arrival, body) values (k.id, v_customer, v_cat, v_urgent, coalesce((p ->> 'on_arrival')::boolean, false), left(v_body, 2000)) returning id into v;
  for f in select * from jsonb_array_elements(coalesce(p -> 'files', '[]'::jsonb)) limit 6 loop
    insert into app.stay_file (booking_id, issue_id, kind, storage_key, content_type, bytes, by_customer) values (k.id, v, 'issue_photo', f ->> 'key', f ->> 'content_type', (f ->> 'bytes')::integer, v_customer);
  end loop;
  perform app.todo_open('issue', case when v_urgent then 'Urgent: ' else '' end || app.issue_words(v_cat) || ' at ' || l.title, left(v_body, 300), 'guest_support', '/staff/issues/' || v, 'issue:' || v, case when v_urgent then 1 else 2 end, current_date);
  perform app.alert_raise('stay_issue', case when v_urgent then 'Urgent problem: ' else 'Problem reported: ' end || app.issue_words(v_cat) || ', ' || k.number, left(v_body, 300), '/staff/issues/' || v, 'issue:' || v);
  perform app.notice_add(v_customer, null, 'stay_issue_received', 'We have your report: ' || lower(app.issue_words(v_cat)),
    case when v_urgent then 'A person on our team is on it now and calls or writes to you shortly.' else 'A person on our team reads it and answers you here and by email.' end,
    '/account/stays/' || k.number || '#issues', false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number), jsonb_build_array('Place', l.title)), 'note', left(v_body, 500)), 'issue:' || v);
  v_owner := app.listing_owner_customer(l.id);
  if v_owner is not null and v_cat in ('appliance', 'plumbing', 'heating_cooling', 'damage', 'safety', 'access') and k.source <> 'owner' then
    perform app.notice_add(v_owner, null, 'owner_issue_reported', 'A guest reported a problem at ' || l.title, app.issue_words(v_cat) || '. Our team is handling it; we tell you if a repair is needed.',
      '/owner', false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Place', l.title), jsonb_build_array('Problem', app.issue_words(v_cat)), jsonb_build_array('Stay dates', to_char(k.check_in, 'Mon DD') || ' to ' || to_char(k.check_out, 'Mon DD')))), 'ownerissue:' || v);
  end if;
  perform app.activity_add('reported', 'booking', k.id::text, 'Guest reported a problem on ' || k.number, '/staff/issues/' || v, null);
  perform app.live_bump(array['requests', 'issues']);
  return jsonb_build_object('id', v, 'urgent', v_urgent);
end $$;

create function app.s_issues(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'number', k.number, 'listing', l.title, 'category', i.category, 'label', app.issue_words(i.category), 'urgent', i.urgent, 'on_arrival', i.on_arrival,
      'status', i.status, 'body', left(i.body, 200), 'at', i.created_at, 'by', (select name from app.staff where id = i.by_staff)) order by i.status = 'resolved', i.urgent desc, i.created_at desc), '[]'::jsonb)
  from app.stay_issue i join app.booking k on k.id = i.booking_id join app.listing l on l.id = k.listing_id
  where i.status <> 'resolved' or i.resolved_at > now() - interval '14 days' or coalesce((p ->> 'all')::boolean, false) $$;

create function app.s_issue(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', i.id, 'booking_id', k.id, 'number', k.number, 'listing_id', l.id, 'listing', l.title, 'guest', c.name, 'phone', c.phone, 'email', c.email, 'check_in', k.check_in, 'check_out', k.check_out,
    'category', i.category, 'label', app.issue_words(i.category), 'urgent', i.urgent, 'on_arrival', i.on_arrival, 'status', i.status, 'body', i.body, 'reply', i.reply, 'at', i.created_at, 'resolved_at', i.resolved_at,
    'by', (select name from app.staff where id = i.by_staff),
    'photos', (select coalesce(jsonb_agg(f.id order by f.created_at), '[]'::jsonb) from app.stay_file f where f.issue_id = i.id and f.purged_at is null),
    'repair', (select jsonb_build_object('id', m.id, 'status', m.status) from app.maintenance_item m where m.issue_id = i.id order by m.created_at desc limit 1))
  from app.stay_issue i join app.booking k on k.id = i.booking_id join app.listing l on l.id = k.listing_id left join app.customer c on c.id = i.customer_id
  where i.id = (p ->> 'id')::uuid $$;

-- Staff answer: the guest reads it in the stay and by email; the first answer to an urgent problem is also texted.
create function app.d_issue_update(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare i app.stay_issue; k app.booking; v_status text := coalesce(p ->> 'status', 'working'); v_reply text := nullif(trim(p ->> 'reply'), ''); v_first boolean;
begin
  perform app.need_role('guest_support', 'operations');
  if v_status not in ('working', 'resolved') then raise exception 'Pick working on it or resolved.'; end if;
  if v_reply is null or length(v_reply) < 5 then raise exception 'Write the answer the guest will read.'; end if;
  select * into i from app.stay_issue where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That report is gone.'; end if;
  if i.status = 'resolved' then raise exception 'That report is resolved already.'; end if;
  v_first := i.reply is null;
  update app.stay_issue set status = v_status, reply = left(v_reply, 1000), by_staff = coalesce(by_staff, app.me()), updated_at = now(), resolved_at = case when v_status = 'resolved' then now() end where id = i.id returning * into i;
  select * into k from app.booking where id = i.booking_id;
  if i.customer_id is not null then
    perform app.notice_add(i.customer_id, null, 'stay_issue_update', case when v_status = 'resolved' then 'Fixed: ' else 'Update: ' end || lower(app.issue_words(i.category)), v_reply,
      '/account/stays/' || k.number || '#issues', i.urgent and v_first, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number), jsonb_build_array('Place', (select title from app.listing where id = k.listing_id)))),
      'issueupd:' || i.id || ':' || extract(epoch from now())::bigint);
  end if;
  if v_status = 'resolved' then update app.todo set done_at = now() where ref = 'issue:' || i.id and done_at is null; end if;
  perform app.activity_add(case when v_status = 'resolved' then 'resolved' else 'answered' end, 'booking', k.id::text, 'Problem on ' || k.number || ' ' || case when v_status = 'resolved' then 'resolved' else 'answered' end, '/staff/issues/' || i.id, app.me());
  perform app.live_bump(array['requests', 'issues']);
  return jsonb_build_object('id', i.id, 'status', i.status);
end $$;

-- ------------------------------------------------------------------ damage claims beyond the hold
create function app.d_claim_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking; v uuid; v_cents integer := round(nullif(p ->> 'amount', '')::numeric * 100)::integer; v_reason text := nullif(trim(p ->> 'reason'), '');
begin
  perform app.need_role('operations', 'guest_support', 'finance');
  select * into k from app.booking where id = (p ->> 'booking_id')::uuid;
  if not found or k.status not in ('checked_in', 'checked_out', 'completed') then raise exception 'A claim is for a stay that has started.'; end if;
  if v_cents is null or v_cents <= 0 then raise exception 'Set the amount of the claim.'; end if;
  if v_reason is null or length(v_reason) < 10 then raise exception 'Say what was damaged and how the amount was worked out. The guest reads it.'; end if;
  insert into app.stay_claim (booking_id, amount_cents, reason, outside_ref, created_by) values (k.id, v_cents, left(v_reason, 1000), left(nullif(trim(p ->> 'outside_ref'), ''), 120), app.me()) returning id into v;
  perform app.activity_add('claim', 'booking', k.id::text, 'Damage claim of ' || app.money(v_cents) || ' drafted on ' || k.number, '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['money', 'requests']);
  return jsonb_build_object('id', v);
end $$;

-- Sending is a second look: someone other than the person who drafted it, or an Admin.
create function app.d_claim_send(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare c app.stay_claim; k app.booking; l app.listing;
  v_admin boolean := current_setting('app.staff_role', true) = 'admin' or current_setting('app.staff_owner', true) = 'true';
begin
  perform app.need_role('finance');
  select * into c from app.stay_claim where id = (p ->> 'id')::uuid for update;
  if not found or c.status <> 'draft' then raise exception 'That claim is not a draft.'; end if;
  if c.created_by = app.me() and not v_admin then raise exception 'Someone else sends a claim you drafted.'; end if;
  select * into k from app.booking where id = c.booking_id;
  select * into l from app.listing where id = k.listing_id;
  update app.stay_claim set status = 'sent', sent_at = now() where id = c.id;
  perform app.notice_add(k.customer_id, null, 'damage_claim', 'A damage claim for your stay at ' || l.title,
    'After your stay we found damage that the deposit hold did not cover. The reason and the amount are below. Open your stay to answer: you can accept it or tell us why you disagree. To pay, reply to this email or call us, and Finance takes the payment by card or e-Transfer.',
    '/account/stays/' || k.number || '#claims', false,
    jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number), jsonb_build_array('Place', l.title), jsonb_build_array('Claim', app.money(c.amount_cents))), 'reason', c.reason), 'claim:' || c.id);
  perform app.todo_open('claim', 'Follow up the damage claim on ' || k.number, 'Sent ' || to_char(now(), 'Mon DD') || '. Settle it when paid, or write it off.', 'finance', '/staff/requests/' || k.id, 'claim:' || c.id, 3,
    (now() at time zone 'America/Toronto')::date + (app.setting('claim_reply_days'))::integer);
  perform app.activity_add('claim_sent', 'booking', k.id::text, 'Damage claim of ' || app.money(c.amount_cents) || ' sent on ' || k.number, '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['money', 'requests']);
  return jsonb_build_object('id', c.id);
end $$;

create function app.account_claim_answer(p_session text, p_claim uuid, p_accept boolean, p_text text) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_customer uuid := app.account_who(p_session); c app.stay_claim; k app.booking; v_text text := nullif(trim(p_text), '');
begin
  if v_customer is null then raise exception 'Sign in again to continue.' using errcode = '42501'; end if;
  select c2.* into c from app.stay_claim c2 join app.booking b on b.id = c2.booking_id where c2.id = p_claim and b.customer_id = v_customer for update of c2;
  if not found then raise exception 'That claim is not in your account.' using errcode = '42501'; end if;
  if c.status not in ('sent', 'disputed') then raise exception 'This claim is settled.'; end if;
  if not coalesce(p_accept, false) and (v_text is null or length(v_text) < 10) then raise exception 'Tell us why you disagree, in a sentence or two.'; end if;
  select * into k from app.booking where id = c.booking_id;
  update app.stay_claim set status = case when p_accept then 'sent' else 'disputed' end,
    guest_reply = left(case when p_accept then 'I accept the claim and will pay it.' || coalesce(' ' || v_text, '') else v_text end, 2000) where id = c.id;
  perform app.alert_raise('claim_answer', case when p_accept then 'Guest accepts the claim on ' else 'Guest disputes the claim on ' end || k.number, left(coalesce(v_text, 'Accepted.'), 300), '/staff/requests/' || k.id, 'claimans:' || c.id || ':' || extract(epoch from now())::bigint);
  perform app.live_bump(array['money']);
  return jsonb_build_object('id', c.id);
end $$;

-- Finance settles: paid (with the reference), written off (an Admin) or withdrawn. Paid damage reaches the owner like a
-- charge from the hold, when the setting passes damage to owners.
create function app.d_claim_settle(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare c app.stay_claim; k app.booking; l app.listing; v_out text := p ->> 'outcome'; v_cents integer := round(nullif(p ->> 'amount', '')::numeric * 100)::integer; v_ref text := nullif(trim(p ->> 'reference'), '');
  v_admin boolean := current_setting('app.staff_role', true) = 'admin' or current_setting('app.staff_owner', true) = 'true'; v_on_sent boolean;
begin
  perform app.need_role('finance');
  if v_out not in ('paid', 'written_off', 'withdrawn') then raise exception 'Pick paid, written off or withdrawn.'; end if;
  select * into c from app.stay_claim where id = (p ->> 'id')::uuid for update;
  if not found or c.status not in ('draft', 'sent', 'disputed') then raise exception 'That claim is settled already.'; end if;
  if v_out = 'written_off' and not v_admin then raise exception 'Only an Admin writes off a claim.'; end if;
  if v_out = 'paid' then
    v_cents := coalesce(v_cents, c.amount_cents);
    if v_cents <= 0 or v_cents > c.amount_cents then raise exception 'The amount paid is between $0.01 and the claim.'; end if;
    if v_ref is null then raise exception 'Give the payment reference (the card receipt or the e-Transfer number).'; end if;
  end if;
  select * into k from app.booking where id = c.booking_id;
  select * into l from app.listing where id = k.listing_id;
  update app.stay_claim set status = v_out, paid_cents = case when v_out = 'paid' then v_cents end, paid_ref = left(v_ref, 120), note = left(nullif(trim(p ->> 'note'), ''), 500), settled_by = app.me(), settled_at = now() where id = c.id;
  if v_out = 'paid' then
    insert into app.stay_charge (booking_id, kind, amount_cents, reason, status, created_by, decided_by, decided_at, decision_note)
    values (k.id, 'damage', v_cents, left('Damage claim: ' || c.reason, 500), 'captured', c.created_by, app.me(), now(), left('Paid: ' || v_ref, 500));
    v_on_sent := exists (select from app.owner_statement x, jsonb_array_elements(x.lines) e where x.status = 'sent' and e ->> 'booking_id' = k.id::text);
    if v_on_sent and l.owner_id is not null and coalesce((app.setting('owner_damage_to_owner'))::boolean, true) then
      perform app.todo_open('claim', 'Pass ' || app.money(v_cents) || ' of damage paid on ' || k.number || ' to the owner', 'The stay is on a statement already sent. Add it to the owner''s next payout.', 'finance', '/staff/statements', 'claimowner:' || c.id, 2, current_date);
    end if;
  end if;
  if c.status <> 'draft' then
    perform app.notice_add(k.customer_id, null, 'damage_claim_settled', case v_out when 'paid' then 'Thank you: the damage claim is paid' when 'withdrawn' then 'We withdrew the damage claim' else 'The damage claim is closed' end,
      case v_out when 'paid' then 'We received ' || app.money(v_cents) || ' for the damage claim on your stay at ' || l.title || '. Nothing more is owed.'
        when 'withdrawn' then 'We looked again at the damage claim on your stay at ' || l.title || ' and withdrew it. You owe nothing for it.'
        else 'The damage claim on your stay at ' || l.title || ' is closed. You owe nothing more for it.' end,
      '/account/stays/' || k.number || '#claims', false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number), jsonb_build_array('Place', l.title))), 'claimdone:' || c.id);
  end if;
  update app.todo set done_at = now() where ref = 'claim:' || c.id and done_at is null;
  perform app.activity_add(v_out, 'booking', k.id::text, 'Damage claim on ' || k.number || ': ' || replace(v_out, '_', ' '), '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['money', 'requests']);
  return jsonb_build_object('id', c.id, 'status', v_out);
end $$;

-- ------------------------------------------------------------------ the guest's extra view of one stay
create function app.account_stay_more(p_session text, p_number text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'self_check', coalesce((app.setting('self_check_in'))::boolean, true),
    'can_arrive', k.status = 'confirmed' and k.check_in <= (now() at time zone 'America/Toronto')::date and app.checkin_details(k.id) is not null,
    'can_leave', k.status = 'checked_in',
    'can_report', k.status in ('confirmed', 'checked_in') or (k.status = 'checked_out' and k.checked_out_at > now() - interval '3 days'),
    'issues', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'label', app.issue_words(i.category), 'urgent', i.urgent, 'status', i.status, 'body', i.body, 'reply', i.reply, 'at', i.created_at) order by i.created_at desc), '[]'::jsonb)
               from app.stay_issue i where i.booking_id = k.id),
    'claims', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'amount_cents', c.amount_cents, 'reason', c.reason, 'status', c.status, 'sent_at', c.sent_at, 'reply', c.guest_reply, 'paid_cents', c.paid_cents) order by c.sent_at), '[]'::jsonb)
               from app.stay_claim c where c.booking_id = k.id and c.status <> 'draft'),
    'review', (select jsonb_build_object('rating', r.rating, 'body', r.body, 'reply', r.reply, 'status', r.status) from app.review r where r.booking_id = k.id),
    'can_review', k.status in ('checked_out', 'completed') and not exists (select from app.review r where r.booking_id = k.id) and k.source <> 'owner',
    'google_review_url', nullif(app.setting_text('google_review_url'), ''),
    'chat', (select jsonb_build_object('id', t.id, 'status', t.status, 'messages', (select coalesce(jsonb_agg(jsonb_build_object('author', m.author, 'body', m.body, 'at', m.created_at,
                 'by', case when m.author = 'staff' then coalesce(split_part((select name from app.staff where id = m.staff_id), ' ', 1), 'BOOOK') end) order by m.id), '[]'::jsonb) from app.chat_message m where m.thread_id = t.id))
             from app.chat_thread t where t.booking_id = k.id))
  from app.booking k where k.number = p_number and k.customer_id = app.account_who(p_session) $$;

-- ------------------------------------------------------------------ maintenance
create function app.maint_row(m app.maintenance_item) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', m.id, 'listing_id', m.listing_id, 'listing', (select title from app.listing where id = m.listing_id), 'title', m.title, 'detail', m.detail, 'kind', m.kind, 'priority', m.priority,
    'status', m.status, 'due_on', m.due_on, 'every_days', m.every_days, 'issue_id', m.issue_id, 'turnover_id', m.turnover_id, 'cost_cents', m.cost_cents, 'done_at', m.done_at, 'done_note', m.done_note,
    'by', (select name from app.staff where id = m.created_by), 'done_by', (select name from app.staff where id = m.done_by),
    'overdue', m.status in ('open', 'scheduled') and m.due_on < (now() at time zone 'America/Toronto')::date) $$;

create function app.s_maintenance(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(app.maint_row(m) order by m.status in ('done', 'cancelled'), m.priority = 'urgent' desc, m.due_on nulls last, m.created_at desc), '[]'::jsonb) from app.maintenance_item m
             where (nullif(p ->> 'listing_id', '') is null or m.listing_id = (p ->> 'listing_id')::uuid) and (m.status in ('open', 'scheduled') or m.done_at > now() - interval '60 days' or coalesce((p ->> 'all')::boolean, false))),
    'listings', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'owned', l.owner_id is not null) order by l.title), '[]'::jsonb) from app.listing l where l.category = 'property' and not coalesce(l.is_sample, false))) $$;

-- Operations, Admin and the crew (from a turnover) add a job. A repair at an owner's property is told to the owner.
create function app.d_maint_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v uuid; l app.listing; v_kind text := coalesce(p ->> 'kind', 'repair'); v_pri text := coalesce(p ->> 'priority', 'normal'); v_title text := nullif(trim(p ->> 'title'), '');
  v_turn uuid := nullif(p ->> 'turnover_id', '')::uuid; v_issue uuid := nullif(p ->> 'issue_id', '')::uuid; v_owner uuid; v_every integer := nullif(p ->> 'every_days', '')::integer; t app.turnover;
begin
  perform app.need_role('operations', 'crew', 'guest_support');
  if v_turn is not null then
    select * into t from app.turnover where id = v_turn;
    if not found or not app.turnover_visible(t) then raise exception 'That turnover is not yours.'; end if;
    select * into l from app.listing where id = t.listing_id;
  elsif v_issue is not null then
    select l2.* into l from app.stay_issue i join app.booking k on k.id = i.booking_id join app.listing l2 on l2.id = k.listing_id where i.id = v_issue;
  else
    select * into l from app.listing where id = nullif(p ->> 'listing_id', '')::uuid;
  end if;
  if l.id is null then raise exception 'Pick the property.'; end if;
  if current_setting('app.staff_role', true) = 'crew' and v_turn is null then raise exception 'Report a repair from your turnover.'; end if;
  if v_title is null or length(v_title) < 3 then raise exception 'Say what needs doing.'; end if;
  if v_kind not in ('repair', 'check') then raise exception 'Pick a repair or a regular check.'; end if;
  if v_pri not in ('urgent', 'normal', 'low') then raise exception 'Pick how urgent it is.'; end if;
  if v_kind = 'repair' then v_every := null; end if;
  if v_every is not null and v_every not between 7 and 730 then raise exception 'A regular check comes back every 7 to 730 days.'; end if;
  insert into app.maintenance_item (listing_id, title, detail, kind, priority, due_on, every_days, issue_id, turnover_id, created_by)
  values (l.id, left(v_title, 160), left(nullif(trim(p ->> 'detail'), ''), 1000), v_kind, v_pri,
    coalesce(nullif(p ->> 'due_on', '')::date, case when v_pri = 'urgent' then (now() at time zone 'America/Toronto')::date when v_kind = 'repair' then (now() at time zone 'America/Toronto')::date + 7 end),
    v_every, v_issue, v_turn, app.me()) returning id into v;
  if v_pri = 'urgent' then
    perform app.todo_open('maintenance', 'Urgent repair at ' || l.title || ': ' || left(v_title, 80), coalesce(left(p ->> 'detail', 300), ''), 'operations', '/staff/maintenance?id=' || v, 'maint:' || v, 1, current_date);
  end if;
  v_owner := app.listing_owner_customer(l.id);
  if v_owner is not null and v_kind = 'repair' then
    perform app.notice_add(v_owner, null, 'owner_maintenance', 'A repair is needed at ' || l.title, left(v_title, 160) || '. We arrange it. Repairs up to the limit in your agreement are done without asking first and show on your statement.',
      '/owner', false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Place', l.title), jsonb_build_array('Repair', left(v_title, 160)), jsonb_build_array('How urgent', v_pri))), 'maintadd:' || v);
  end if;
  perform app.activity_add('added', 'maintenance', v::text, 'Maintenance added at ' || l.title || ': ' || left(v_title, 80), '/staff/maintenance', app.me());
  perform app.live_bump(array['maintenance']);
  return jsonb_build_object('id', v);
end $$;

create function app.d_maint_update(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare m app.maintenance_item; v_status text := p ->> 'status';
begin
  perform app.need_role('operations');
  if v_status not in ('open', 'scheduled', 'cancelled') then raise exception 'Pick open, scheduled or cancelled.'; end if;
  update app.maintenance_item set status = v_status, due_on = coalesce(nullif(p ->> 'due_on', '')::date, due_on), priority = coalesce(nullif(p ->> 'priority', ''), priority)
  where id = (p ->> 'id')::uuid and status in ('open', 'scheduled') returning * into m;
  if not found then raise exception 'That job is done or gone.'; end if;
  if v_status = 'cancelled' then update app.todo set done_at = now() where ref = 'maint:' || m.id and done_at is null; end if;
  perform app.live_bump(array['maintenance']);
  return app.maint_row(m);
end $$;

-- Done: the cost becomes an expense (charged to the owner when the property has one and Operations say so), a regular
-- check comes back after its interval, and the owner is told what was done.
create function app.d_maint_done(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare m app.maintenance_item; l app.listing; v_cost integer := round(nullif(p ->> 'cost', '')::numeric * 100)::integer; v_exp uuid; v_note text := nullif(trim(p ->> 'note'), ''); v_next uuid; v_owner uuid;
  v_charge boolean := coalesce((p ->> 'charge_owner')::boolean, true);
begin
  perform app.need_role('operations');
  select * into m from app.maintenance_item where id = (p ->> 'id')::uuid and status in ('open', 'scheduled') for update;
  if not found then raise exception 'That job is done or gone.'; end if;
  if v_note is null or length(v_note) < 3 then raise exception 'Say what was done.'; end if;
  if v_cost is not null and v_cost <= 0 then raise exception 'The cost must be more than zero, or empty.'; end if;
  select * into l from app.listing where id = m.listing_id;
  if v_cost is not null then
    insert into app.owner_expense (listing_id, owner_id, spent_on, amount_cents, category, note, charge_owner, created_by)
    values (l.id, l.owner_id, (now() at time zone 'America/Toronto')::date, v_cost, 'repair', left(m.title || ': ' || v_note, 500), v_charge and l.owner_id is not null, app.me()) returning id into v_exp;
  end if;
  update app.maintenance_item set status = 'done', done_at = now(), done_by = app.me(), done_note = left(v_note, 1000), cost_cents = v_cost, expense_id = v_exp where id = m.id;
  if m.every_days is not null then
    insert into app.maintenance_item (listing_id, title, detail, kind, priority, due_on, every_days, created_by)
    values (m.listing_id, m.title, m.detail, 'check', m.priority, (now() at time zone 'America/Toronto')::date + m.every_days, m.every_days, app.me()) returning id into v_next;
  end if;
  update app.todo set done_at = now() where ref = 'maint:' || m.id and done_at is null;
  v_owner := app.listing_owner_customer(l.id);
  if v_owner is not null and m.kind = 'repair' then
    perform app.notice_add(v_owner, null, 'owner_maintenance', 'Repair done at ' || l.title, m.title || ': ' || left(v_note, 300)
      || case when v_cost is not null and v_charge then ' The cost of ' || app.money(v_cost) || ' comes off your next statement.' else '' end,
      '/owner/statements', false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Place', l.title), jsonb_build_array('Repair', m.title)) ||
        case when v_cost is not null then jsonb_build_array(jsonb_build_array('Cost', app.money(v_cost))) else '[]'::jsonb end), 'maintdone:' || m.id);
  end if;
  perform app.activity_add('done', 'maintenance', m.id::text, 'Maintenance done at ' || l.title || ': ' || left(m.title, 80), '/staff/maintenance', app.me());
  perform app.live_bump(array['maintenance', 'money']);
  return jsonb_build_object('id', m.id, 'next', v_next, 'expense_id', v_exp);
end $$;

-- ------------------------------------------------------------------ reviews
-- The guest writes one review per stay from their account. Every review is published (low ones too); a review is
-- hidden only by an Admin, with a reason, when it breaks the rules (personal details, hate, not about the stay).
create function app.account_review_submit(p_session text, p_number text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_customer uuid := app.account_who(p_session); k app.booking; c app.customer; l app.listing; v uuid; v_rating integer := nullif(p ->> 'rating', '')::integer; v_owner uuid; v_body text := nullif(trim(p ->> 'body'), '');
  v_sub integer; v_key text;
begin
  if v_customer is null then raise exception 'Sign in again to continue.' using errcode = '42501'; end if;
  select * into k from app.booking where number = p_number and customer_id = v_customer;
  if not found then raise exception 'That stay is not in your account.' using errcode = '42501'; end if;
  if k.status not in ('checked_out', 'completed') then raise exception 'You can review a stay once you have checked out.'; end if;
  if k.source = 'owner' then raise exception 'Owner stays are not reviewed.'; end if;
  if exists (select from app.review where booking_id = k.id) then raise exception 'You reviewed this stay already. Thank you.'; end if;
  if v_rating is null or v_rating not between 1 and 5 then raise exception 'Pick from 1 to 5 stars.'; end if;
  foreach v_key in array array['cleanliness', 'accuracy', 'communication', 'location'] loop
    v_sub := nullif(p ->> v_key, '')::integer;
    if v_sub is not null and v_sub not between 1 and 5 then raise exception 'Each score is from 1 to 5.'; end if;
  end loop;
  select * into c from app.customer where id = v_customer;
  select * into l from app.listing where id = k.listing_id;
  insert into app.review (booking_id, listing_id, customer_id, rating, cleanliness, accuracy, communication, location, body, author, stayed_on)
  values (k.id, k.listing_id, v_customer, v_rating, nullif(p ->> 'cleanliness', '')::integer, nullif(p ->> 'accuracy', '')::integer, nullif(p ->> 'communication', '')::integer, nullif(p ->> 'location', '')::integer,
    left(v_body, 2000), app.short_name(c.name), date_trunc('month', k.check_in)::date) returning id into v;
  if v_rating <= coalesce((app.setting('review_low_rating'))::integer, 3) then
    perform app.alert_raise('review_low', v_rating || ' star review for ' || l.title, left(coalesce(v_body, 'No words.'), 300), '/staff/reviews', 'review:' || v);
    perform app.todo_open('review', 'Reply to a ' || v_rating || ' star review of ' || l.title, left(coalesce(v_body, ''), 300), 'guest_support', '/staff/reviews', 'review:' || v, 1, current_date);
  end if;
  v_owner := app.listing_owner_customer(l.id);
  if v_owner is not null then
    perform app.notice_add(v_owner, null, 'owner_review', 'New ' || v_rating || ' star review of ' || l.title, coalesce(app.short_name(c.name) || ' wrote: ' || left(v_body, 600), app.short_name(c.name) || ' left a rating without words.'),
      '/owner', false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Place', l.title), jsonb_build_array('Rating', v_rating || ' of 5'))), 'ownerreview:' || v);
  end if;
  perform app.activity_add('reviewed', 'listing', l.id::text, v_rating || ' star review of ' || l.title, '/staff/reviews', null);
  perform app.page_refresh_listing(l.id);
  perform app.live_bump(array['reviews']);
  return jsonb_build_object('id', v, 'rating', v_rating, 'google', case when v_rating >= 4 then nullif(app.setting_text('google_review_url'), '') end);
end $$;

-- the listing page is rebuilt for search engines when its reviews change (IndexNow queue when a key is set)
create function app.page_refresh_listing(p_listing uuid) returns void language plpgsql security definer set search_path = app as $$
begin
  if to_regclass('app.indexnow_queue') is not null then
    execute 'insert into app.indexnow_queue (path) select ''/book/'' || slug from app.listing where id = $1 and status = ''live''' using p_listing;
  end if;
exception when others then null;
end $$;

create function app.s_reviews(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'listing', l.title, 'listing_id', l.id, 'source', r.source, 'rating', r.rating, 'cleanliness', r.cleanliness, 'accuracy', r.accuracy, 'communication', r.communication,
      'location', r.location, 'body', r.body, 'author', r.author, 'status', r.status, 'hidden_reason', r.hidden_reason, 'reply', r.reply, 'at', r.created_at, 'number', (select number from app.booking where id = r.booking_id),
      'replied_by', (select name from app.staff where id = r.replied_by), 'outside_url', r.outside_url) order by r.reply is null and r.rating <= 3 desc, r.created_at desc), '[]'::jsonb)
      from app.review r join app.listing l on l.id = r.listing_id),
    'listings', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title) order by l.title), '[]'::jsonb) from app.listing l where l.category = 'property' and not coalesce(l.is_sample, false)),
    'summary', (select jsonb_build_object('count', count(*), 'average', round(avg(rating), 2), 'unanswered_low', count(*) filter (where rating <= 3 and reply is null)) from app.review where status = 'published')) $$;

create function app.d_review_reply(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare r app.review; k app.booking; v_reply text := nullif(trim(p ->> 'reply'), '');
begin
  perform app.need_role('guest_support');
  if v_reply is null or length(v_reply) < 10 then raise exception 'Write a reply of a sentence or more. Everyone can read it.'; end if;
  update app.review set reply = left(v_reply, 1000), replied_by = app.me(), replied_at = now() where id = (p ->> 'id')::uuid returning * into r;
  if not found then raise exception 'That review is gone.'; end if;
  update app.todo set done_at = now() where ref = 'review:' || r.id and done_at is null;
  select * into k from app.booking where id = r.booking_id;
  if r.customer_id is not null and k.id is not null then
    perform app.notice_add(r.customer_id, null, 'review_replied', 'We replied to your review', left(v_reply, 600), '/account/stays/' || k.number || '#review', false,
      jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Place', (select title from app.listing where id = r.listing_id)), jsonb_build_array('Your rating', r.rating || ' of 5'))), 'reviewreply:' || r.id || ':' || extract(epoch from now())::bigint);
  end if;
  perform app.page_refresh_listing(r.listing_id);
  perform app.live_bump(array['reviews']);
  return jsonb_build_object('id', r.id);
end $$;

create function app.d_review_hide(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare r app.review; v_hide boolean := coalesce((p ->> 'hide')::boolean, true); v_reason text := nullif(trim(p ->> 'reason'), '');
begin
  if v_hide and (v_reason is null or length(v_reason) < 5) then raise exception 'Give the reason: which rule the review breaks.'; end if;
  update app.review set status = case when v_hide then 'hidden' else 'published' end, hidden_reason = case when v_hide then left(v_reason, 300) end where id = (p ->> 'id')::uuid returning * into r;
  if not found then raise exception 'That review is gone.'; end if;
  perform app.activity_add(case when v_hide then 'hidden' else 'published' end, 'review', r.id::text, 'Review ' || case when v_hide then 'hidden: ' || v_reason else 'published again' end, '/staff/reviews', app.me());
  perform app.page_refresh_listing(r.listing_id);
  perform app.live_bump(array['reviews']);
  return jsonb_build_object('id', r.id, 'status', r.status);
end $$;

-- A review a guest left on another site, copied in by staff with its link (shown with its source).
create function app.d_review_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v uuid; v_rating integer := nullif(p ->> 'rating', '')::integer;
begin
  perform app.need_role('guest_support');
  if coalesce(p ->> 'source', '') not in ('google', 'airbnb', 'vrbo', 'other') then raise exception 'Pick where the review was left.'; end if;
  if v_rating is null or v_rating not between 1 and 5 then raise exception 'Pick from 1 to 5 stars.'; end if;
  if coalesce(p ->> 'url', '') !~ '^https://' then raise exception 'Paste the link to the review (https).'; end if;
  if length(coalesce(trim(p ->> 'author'), '')) < 1 then raise exception 'Type the name shown on the review.'; end if;
  if not exists (select from app.listing where id = (p ->> 'listing_id')::uuid) then raise exception 'Pick the property.'; end if;
  insert into app.review (listing_id, source, rating, body, author, stayed_on, added_by, outside_url)
  values ((p ->> 'listing_id')::uuid, p ->> 'source', v_rating, left(nullif(trim(p ->> 'body'), ''), 2000), left(app.short_name(p ->> 'author'), 60), nullif(p ->> 'stayed_on', '')::date, app.me(), left(p ->> 'url', 500)) returning id into v;
  perform app.page_refresh_listing((p ->> 'listing_id')::uuid);
  perform app.live_bump(array['reviews']);
  return jsonb_build_object('id', v);
end $$;

-- What the listing page shows: the average and the newest published reviews, with their source. No guest contact.
create function app.listing_reviews(p_slug text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('count', count(r.id), 'average', round(avg(r.rating), 1),
    'items', coalesce((select jsonb_agg(x order by x ->> 'at' desc) from (select jsonb_build_object('rating', r2.rating, 'body', r2.body, 'author', r2.author, 'stayed_on', r2.stayed_on, 'source', r2.source, 'reply', r2.reply, 'at', r2.created_at) x
      from app.review r2 where r2.listing_id = l.id and r2.status = 'published' order by r2.created_at desc limit 6) s), '[]'::jsonb))
  from app.listing l left join app.review r on r.listing_id = l.id and r.status = 'published'
  where l.slug = p_slug group by l.id $$;

-- ------------------------------------------------------------------ chat
-- A message from the guest on their stay page; the thread is made on the first one.
create function app.account_chat_send(p_session text, p_number text, p_body text) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_customer uuid := app.account_who(p_session); k app.booking; t app.chat_thread; v_body text := nullif(trim(p_body), ''); c app.customer;
begin
  if v_customer is null then raise exception 'Sign in again to continue.' using errcode = '42501'; end if;
  select * into k from app.booking where number = p_number and customer_id = v_customer;
  if not found then raise exception 'That stay is not in your account.' using errcode = '42501'; end if;
  if v_body is null then raise exception 'Type your message.'; end if;
  if not app.rate_check('chat:' || v_customer, 30, '1 hour') then raise exception 'You sent many messages this hour. Please call us instead.'; end if;
  select * into c from app.customer where id = v_customer;
  insert into app.chat_thread (booking_id, customer_id, name, email, page, status) values (k.id, v_customer, c.name, c.email, '/account/stays/' || k.number, 'waiting')
  on conflict (booking_id) where booking_id is not null do update set status = 'waiting', last_at = now(), closed_at = null returning * into t;
  insert into app.chat_message (thread_id, author, body) values (t.id, 'guest', left(v_body, 2000));
  update app.chat_thread set last_at = now(), guest_seen_at = now() where id = t.id;
  perform app.alert_raise('chat_waiting', 'Message from a guest on ' || k.number, left(v_body, 200), '/staff/inbox/' || t.id, 'chat:' || t.id || ':' || extract(epoch from date_trunc('hour', now()))::bigint);
  perform app.live_bump(array['inbox']);
  return jsonb_build_object('thread_id', t.id);
end $$;

-- The site chat for a visitor (a hash of a device cookie). A deliberate visitor function: it rate checks.
create function app.visitor_chat_send(p_key text, p_rate_key text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare t app.chat_thread; v_body text := nullif(trim(p ->> 'body'), ''); v_email text := lower(nullif(trim(p ->> 'email'), ''));
begin
  if p_key is null or p_key !~ '^[a-f0-9]{64}$' then raise exception 'Reload the page and try again.'; end if;
  if not coalesce((app.setting('chat_on'))::boolean, true) then raise exception 'Chat is closed. Please use the contact form.'; end if;
  if not app.rate_check('vchat:' || coalesce(p_rate_key, p_key), 20, '1 hour') then raise exception 'You sent many messages this hour. Please use the contact form.'; end if;
  if v_body is null or length(v_body) > 2000 then raise exception 'Type your message (up to 2000 characters).'; end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'That email address does not look right.'; end if;
  select * into t from app.chat_thread where visitor_key = p_key and status <> 'closed' order by created_at desc limit 1 for update;
  if not found then
    insert into app.chat_thread (visitor_key, name, email, page, status) values (p_key, left(nullif(trim(p ->> 'name'), ''), 120), v_email, case when coalesce(p ->> 'page', '') ~ '^/' then left(p ->> 'page', 300) end, 'waiting') returning * into t;
  else
    update app.chat_thread set status = 'waiting', last_at = now(), name = coalesce(left(nullif(trim(p ->> 'name'), ''), 120), name), email = coalesce(v_email, email) where id = t.id returning * into t;
  end if;
  insert into app.chat_message (thread_id, author, body) values (t.id, 'guest', v_body);
  update app.chat_thread set last_at = now(), guest_seen_at = now() where id = t.id;
  perform app.alert_raise('chat_waiting', 'Chat from ' || coalesce(t.name, 'a visitor') || coalesce(' on ' || t.page, ''), left(v_body, 200), '/staff/inbox/' || t.id, 'chat:' || t.id || ':' || extract(epoch from date_trunc('hour', now()))::bigint);
  perform app.live_bump(array['inbox']);
  return app.visitor_chat_read(p_key);
end $$;

create function app.visitor_chat_read(p_key text) returns jsonb language plpgsql security definer set search_path = app as $$
declare t app.chat_thread;
begin
  if p_key is null or p_key !~ '^[a-f0-9]{64}$' then return jsonb_build_object('on', coalesce((app.setting('chat_on'))::boolean, true), 'messages', '[]'::jsonb); end if;
  select * into t from app.chat_thread where visitor_key = p_key and (status <> 'closed' or closed_at > now() - interval '1 hour') order by created_at desc limit 1;
  if found then update app.chat_thread set guest_seen_at = now() where id = t.id; end if;
  return jsonb_build_object('on', coalesce((app.setting('chat_on'))::boolean, true), 'status', t.status, 'name', t.name, 'email', t.email,
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'author', m.author, 'body', m.body, 'at', m.created_at,
      'by', case when m.author = 'staff' then coalesce(split_part((select name from app.staff where id = m.staff_id), ' ', 1), 'BOOOK') end) order by m.id), '[]'::jsonb)
      from app.chat_message m where m.thread_id = t.id));
end $$;

create function app.s_inbox(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'status', t.status, 'name', coalesce(t.name, 'Visitor'), 'email', t.email, 'page', t.page, 'number', k.number, 'last_at', t.last_at,
      'assignee', (select name from app.staff where id = t.assignee), 'last', (select left(m.body, 140) from app.chat_message m where m.thread_id = t.id order by m.id desc limit 1),
      'unread', t.status = 'waiting' and (t.staff_seen_at is null or t.staff_seen_at < t.last_at)) order by t.status = 'closed', t.status = 'waiting' desc, t.last_at desc), '[]'::jsonb)
  from app.chat_thread t left join app.booking k on k.id = t.booking_id
  where t.status <> 'closed' or t.closed_at > now() - interval '3 days' $$;

create function app.s_thread(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare t app.chat_thread;
begin
  update app.chat_thread set staff_seen_at = now() where id = (p ->> 'id')::uuid returning * into t;
  if not found then return null; end if;
  return jsonb_build_object('id', t.id, 'status', t.status, 'name', coalesce(t.name, 'Visitor'), 'email', t.email, 'page', t.page, 'created_at', t.created_at,
    'booking', (select jsonb_build_object('id', k.id, 'number', k.number, 'listing', l.title, 'check_in', k.check_in, 'check_out', k.check_out, 'status', k.status) from app.booking k join app.listing l on l.id = k.listing_id where k.id = t.booking_id),
    'assignee', (select name from app.staff where id = t.assignee),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'author', m.author, 'body', m.body, 'at', m.created_at, 'by', (select name from app.staff where id = m.staff_id)) order by m.id), '[]'::jsonb) from app.chat_message m where m.thread_id = t.id));
end $$;

-- Staff reply. The guest of a stay gets a notice (email and Updates) at most once per gap; a visitor with an email
-- address is emailed by the server (the reply comes back for that).
create function app.d_chat_reply(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare t app.chat_thread; v_body text := nullif(trim(p ->> 'body'), ''); k app.booking; v_gap integer := coalesce((app.setting('chat_email_gap_minutes'))::integer, 30);
  v_mail boolean := false; v_bucket bigint;
begin
  perform app.need_role('guest_support', 'sales', 'operations');
  if v_body is null then raise exception 'Type the reply.'; end if;
  select * into t from app.chat_thread where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That chat is gone.'; end if;
  insert into app.chat_message (thread_id, author, staff_id, body) values (t.id, 'staff', app.me(), left(v_body, 2000));
  update app.chat_thread set status = 'open', last_at = now(), staff_seen_at = now(), assignee = coalesce(assignee, app.me()), closed_at = null where id = t.id;
  v_bucket := floor(extract(epoch from now()) / (greatest(v_gap, 1) * 60))::bigint;
  if t.booking_id is not null and t.customer_id is not null then
    select * into k from app.booking where id = t.booking_id;
    perform app.notice_add(t.customer_id, null, 'chat_reply', 'A reply about your stay ' || k.number, left(v_body, 600), '/account/stays/' || k.number || '#messages', false, '{}'::jsonb, 'chat:' || t.id || ':' || v_bucket);
  elsif t.email is not null and (t.guest_seen_at is null or t.guest_seen_at < now() - interval '2 minutes') then
    v_mail := true;
  end if;
  update app.todo set done_at = now() where ref = 'chat:' || t.id and done_at is null;
  perform app.live_bump(array['inbox']);
  return jsonb_build_object('id', t.id, 'email', case when v_mail then t.email end, 'name', t.name, 'once', 'chatmail:' || t.id || ':' || v_bucket);
end $$;

create function app.d_chat_close(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare t app.chat_thread;
begin
  perform app.need_role('guest_support', 'sales', 'operations');
  update app.chat_thread set status = 'closed', closed_at = now() where id = (p ->> 'id')::uuid and status <> 'closed' returning * into t;
  if not found then raise exception 'That chat is closed already.'; end if;
  perform app.live_bump(array['inbox']);
  return jsonb_build_object('id', t.id, 'email', case when t.booking_id is null then t.email end, 'name', t.name,
    'messages', (select coalesce(jsonb_agg(jsonb_build_array(case m.author when 'staff' then coalesce(split_part((select name from app.staff where id = m.staff_id), ' ', 1), 'BOOOK') when 'guest' then coalesce(t.name, 'You') else 'BOOOK' end, m.body) order by m.id), '[]'::jsonb) from app.chat_message m where m.thread_id = t.id));
end $$;

-- ------------------------------------------------------------------ the tick: review asks, maintenance due, chats idle
create function app.tick_guest_ops() returns jsonb language plpgsql security definer set search_path = app as $$
declare k record; m record; v_days integer := coalesce((app.setting('review_request_days'))::integer, 1); v_rem integer := coalesce((app.setting('review_reminder_days'))::integer, 5);
  v_today date := (now() at time zone 'America/Toronto')::date; v_n integer := 0; v_transcripts jsonb := '[]'::jsonb; t record;
begin
  -- the review ask, the day after check-out by default, and one reminder
  for k in select b.id, b.number, b.customer_id, l.title from app.booking b join app.listing l on l.id = b.listing_id
           where b.status in ('checked_out', 'completed') and b.source <> 'owner' and b.check_out + v_days <= v_today and b.check_out > v_today - 60
             and not exists (select from app.review r where r.booking_id = b.id) loop
    insert into app.booking_moment (booking_id, moment) values (k.id, 'review_request') on conflict do nothing;
    if found then
      perform app.notice_add(k.customer_id, null, 'review_request', 'How was your stay at ' || k.title || '?', 'It takes a minute: pick the stars and, if you like, a few words. Other guests read every review, and our team reads them all.',
        '/account/stays/' || k.number || '#review', false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number), jsonb_build_array('Place', k.title))), 'reviewask:' || k.id);
      v_n := v_n + 1;
    elsif v_rem > 0 and (select at from app.booking_moment where booking_id = k.id and moment = 'review_request') < now() - make_interval(days => v_rem) then
      insert into app.booking_moment (booking_id, moment) values (k.id, 'review_reminder') on conflict do nothing;
      if found then
        perform app.notice_add(k.customer_id, null, 'review_request', 'One minute for a review of ' || k.title || '?', 'If you have a moment, tell other guests what the stay was like. This is the only reminder we send.',
          '/account/stays/' || k.number || '#review', false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Stay', k.number), jsonb_build_array('Place', k.title))), 'reviewrem:' || k.id);
      end if;
    end if;
  end loop;
  -- maintenance coming due: a To do for Operations; past due: an alert
  for m in select i.id, i.title, i.due_on, l.title as place from app.maintenance_item i join app.listing l on l.id = i.listing_id
           where i.status in ('open', 'scheduled') and i.due_on is not null and i.due_on <= v_today + coalesce((app.setting('maintenance_ahead_days'))::integer, 7) loop
    perform app.todo_open('maintenance', 'Maintenance at ' || m.place || ': ' || left(m.title, 80), 'Due ' || to_char(m.due_on, 'Mon DD') || '.', 'operations', '/staff/maintenance?id=' || m.id, 'maint:' || m.id, 2, m.due_on);
    if m.due_on < v_today then perform app.alert_raise('maintenance_due', 'Maintenance overdue at ' || m.place, left(m.title, 120) || ', due ' || to_char(m.due_on, 'Mon DD') || '.', '/staff/maintenance?id=' || m.id, 'maintdue:' || m.id); end if;
  end loop;
  -- chats with no message for a while close by themselves; a visitor with an email gets the transcript
  for t in update app.chat_thread x set status = 'closed', closed_at = now() where x.status <> 'closed' and x.last_at < now() - make_interval(hours => coalesce((app.setting('chat_idle_close_hours'))::integer, 24))
           returning x.id, x.booking_id, x.email, x.name loop
    if t.booking_id is null and t.email is not null then
      v_transcripts := v_transcripts || jsonb_build_object('id', t.id, 'email', t.email, 'name', t.name,
        'messages', (select coalesce(jsonb_agg(jsonb_build_array(case cm.author when 'staff' then coalesce(split_part((select name from app.staff where id = cm.staff_id), ' ', 1), 'BOOOK') when 'guest' then coalesce(t.name, 'You') else 'BOOOK' end, cm.body) order by cm.id), '[]'::jsonb) from app.chat_message cm where cm.thread_id = t.id));
    end if;
  end loop;
  return jsonb_build_object('review_asks', v_n, 'transcripts', v_transcripts);
end $$;

-- ------------------------------------------------------------------ the door
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, '''turnover_done'', ''file'',', '''turnover_done'', ''maint_add'', ''file'',');
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_read:stay'' then return app.s_stay(p);', 'when ''staff_read:stay'' then return app.s_stay(p);
    when ''staff_read:issues'' then return app.s_issues(p);
    when ''staff_read:issue'' then return app.s_issue(p);
    when ''staff_read:maintenance'' then return app.s_maintenance(p);
    when ''staff_read:reviews'' then return app.s_reviews(p);
    when ''staff_read:inbox'' then return app.s_inbox(p);
    when ''staff_read:thread'' then return app.s_thread(p);
    when ''staff_do:issue_update'' then return app.d_issue_update(p);
    when ''staff_do:claim_add'' then return app.d_claim_add(p);
    when ''staff_do:claim_send'' then return app.d_claim_send(p);
    when ''staff_do:claim_settle'' then return app.d_claim_settle(p);
    when ''staff_do:maint_add'' then return app.d_maint_add(p);
    when ''staff_do:maint_update'' then return app.d_maint_update(p);
    when ''staff_do:maint_done'' then return app.d_maint_done(p);
    when ''staff_do:review_reply'' then return app.d_review_reply(p);
    when ''staff_do:review_add'' then return app.d_review_add(p);
    when ''staff_do:chat_reply'' then return app.d_chat_reply(p);
    when ''staff_do:chat_close'' then return app.d_chat_close(p);
    when ''admin_do:review_hide'' then return app.d_review_hide(p);');

-- staff see the claims and problems of a stay on its page
select pg_temp.patch_fn('app.stay_ops(uuid)'::regprocedure, '''id_required'', coalesce((app.setting(''guest_id_required''))::boolean, true))', '''id_required'', coalesce((app.setting(''guest_id_required''))::boolean, true),
    ''claims'', (select coalesce(jsonb_agg(jsonb_build_object(''id'', c.id, ''amount_cents'', c.amount_cents, ''reason'', c.reason, ''status'', c.status, ''outside_ref'', c.outside_ref, ''reply'', c.guest_reply, ''paid_cents'', c.paid_cents, ''paid_ref'', c.paid_ref,
                   ''mine'', c.created_by = app.me(), ''by'', (select name from app.staff where id = c.created_by), ''at'', c.created_at, ''sent_at'', c.sent_at) order by c.created_at), ''[]''::jsonb) from app.stay_claim c where c.booking_id = p_booking),
    ''issues'', (select coalesce(jsonb_agg(jsonb_build_object(''id'', i.id, ''label'', app.issue_words(i.category), ''urgent'', i.urgent, ''status'', i.status, ''at'', i.created_at) order by i.created_at), ''[]''::jsonb) from app.stay_issue i where i.booking_id = p_booking))');

update app.schema_marker set version = 32, applied_at = now();
