-- 0285_marketing_sends: campaigns, a newsletter and a win-back email, each approved by an Admin after a preview and a count, and one email about new
-- places to people who said yes to our emails (REQ-150). See docs/changes. Tests: db/tests/99_zzzzzzz_marketing_sends.sql.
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

insert into app.setting (key, value, label, is_public) values
  ('marketing_sends', '{"on": false, "daily": 200, "gap_days": 7, "quiet_days": 90}', 'Email campaigns: on or off, the most emails a day, the days between two marketing emails to one person, and the days after a stay when a guest counts as quiet', false),
  ('new_places_digest', '{"on": false, "weekday": 4, "hour": 10}', 'One email a week about new places, to past guests and subscribers who said yes: on or off, the day (1 Monday to 7 Sunday) and the hour', false)
on conflict (key) do nothing;

create table app.campaign (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind in ('campaign', 'newsletter', 'win_back', 'new_places')),
  audience     text not null check (audience in ('everyone', 'guests', 'subscribers', 'owners', 'quiet')),
  subject      text not null check (char_length(btrim(subject)) between 3 and 90),
  heading      text not null check (char_length(btrim(heading)) between 3 and 90),
  body         text not null check (char_length(btrim(body)) between 10 and 4000),
  button_label text check (char_length(btrim(button_label)) between 2 and 40),
  button_path  text check (char_length(button_path) <= 290 and button_path ~ '^/([^/\\[:space:]][^\\[:space:]]*)?$'),
  listing_ids  uuid[] not null default '{}',
  status       text not null default 'draft' check (status in ('draft', 'sending', 'sent', 'stopped')),
  version      integer not null default 1,
  created_by   uuid references app.staff (id) on delete set null,
  approved_by  uuid references app.staff (id) on delete set null,
  approved_at  timestamptz,
  ends_at      timestamptz,
  finished_at  timestamptz,
  created_at   timestamptz not null default now(),
  check ((button_label is null) = (button_path is null)),
  check (status = 'draft' or (approved_at is not null and ends_at is not null))
);
create index campaign_created_by on app.campaign (created_by);
create index campaign_approved_by on app.campaign (approved_by);
create table app.campaign_send (
  campaign_id uuid not null references app.campaign (id) on delete cascade,
  email       text not null check (email = lower(btrim(email))),
  name        text,
  status      text not null default 'waiting' check (status in ('waiting', 'queued', 'skipped')),
  reason      text,
  tries       integer not null default 0,
  at          timestamptz,
  primary key (campaign_id, email)
);
create index campaign_send_waiting on app.campaign_send (campaign_id) where status = 'waiting';
create index campaign_send_email on app.campaign_send (email);
-- when a place was first live, and when it was told. What is live today is not new.
create table app.listing_new (
  listing_id uuid primary key references app.listing (id) on delete cascade,
  live_at    timestamptz not null default now(),
  told_at    timestamptz
);
insert into app.listing_new (listing_id, told_at) select id, now() from app.listing where status = 'live';
do $$ declare t text; begin
  foreach t in array array['campaign', 'campaign_send', 'listing_new'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on app.%I to service_role', t);
  end loop;
end $$;
-- "had one from us lately" is asked for every person
create index notification_outbox_marketing_to on app.notification_outbox (to_address, created_at desc) where category = 'marketing';

-- ------------------------------------------------------------------ who
-- People whose last word about our emails is yes: customers, and people who ticked the box on a form and have no account. Never staff,
-- a deleted account, a customer who owes money or has an open problem (app.greeting_people), or anyone who unsubscribed, bounced or texted STOP.
create function app.marketing_people(p_audience text) returns table (email text, name text)
language sql stable security definer set search_path = app, pg_temp as $$
  with yes as (select distinct lower(btrim(c.email)) as e from app.contact_consent c where c.channel = 'email' and c.status = 'granted' and c.brand_id = 'boook' and c.email is not null),
  cust as (select c.id, c.kind, lower(btrim(c.email)) as e, c.name from app.customer c where c.email is not null and c.deleted_at is null),
  ok as (select lower(btrim(g.email)) as e from app.greeting_people() g)
  select y.e, left(split_part(btrim(coalesce(k.name, d.name, '')), ' ', 1), 60)
    from yes y left join lateral (select x.* from cust x where x.e = y.e order by x.kind limit 1) k on true
    left join lateral (select l.name from app.lead l where lower(btrim(l.email)) = y.e and l.status not in ('spam', 'merged') order by l.created_at desc limit 1) d on true
   where y.e ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' and app.may_market(y.e) and app.greeting_may(y.e) and app.email_may_send(y.e, 'marketing')
     and not exists (select from app.staff s where lower(s.email) = y.e)
     and case when k.id is null then not exists (select from app.lead l where lower(btrim(l.email)) = y.e and l.status = 'spam') else y.e in (select e from ok) end
     and case p_audience
       when 'everyone' then true
       when 'owners' then exists (select from cust x where x.e = y.e and x.kind = 'property_owner')
       when 'subscribers' then not exists (select from cust x where x.e = y.e and x.kind = 'property_owner')
       when 'guests' then exists (select from app.booking b join cust x on x.id = b.customer_id where x.e = y.e and b.source <> 'owner' and b.status in ('checked_out', 'completed'))
       when 'quiet' then exists (select from app.booking b join cust x on x.id = b.customer_id where x.e = y.e and b.source <> 'owner' and b.status in ('checked_out', 'completed'))
         and not exists (select from app.booking b join cust x on x.id = b.customer_id where x.e = y.e and b.status not in ('cancelled', 'declined')
                           and (b.check_out > current_date - coalesce((app.setting('marketing_sends') ->> 'quiet_days')::integer, 90) or b.status not in ('checked_out', 'completed')))
         and not exists (select from app.campaign_send z join app.campaign m on m.id = z.campaign_id where m.kind = 'win_back' and z.email = y.e and z.status = 'queued' and z.at > now() - interval '1 year')
       else false end $$;
-- a marketing email of any kind to this person in the last days: then we wait
create function app.marketing_lately(p_email text, p_now timestamptz default now()) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select from app.notification_outbox o where o.to_address = p_email and o.category = 'marketing' and o.status in ('queued', 'sent') and o.created_at > p_now - make_interval(days => coalesce((app.setting('marketing_sends') ->> 'gap_days')::integer, 7))) $$;
create function app.marketing_count(p_audience text) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('people', count(*) filter (where not l), 'lately', count(*) filter (where l)) from (select app.marketing_lately(p.email) as l from app.marketing_people(p_audience) p) x $$;
-- what every marketing email needs before one can leave: our mailing address in its foot, and the list of people who texted STOP
create function app.marketing_block() returns text
language sql stable security definer set search_path = app, pg_temp as $$
  select case when length(btrim(coalesce(app.setting_text('supply_mail_address'), ''))) < 10 then 'The law needs our mailing address in each email. Add it in Settings, Partners and links.'
    when not app.text_stops_known() then 'The list of people who texted STOP has not arrived from the staff hub yet.' end $$;

-- ------------------------------------------------------------------ new places: live, real, complete and never told
create function app.new_places(p_now timestamptz default now()) returns setof app.listing
language sql stable security definer set search_path = app, pg_temp as $$
  select l.* from app.listing l left join app.listing_new n on n.listing_id = l.id
   where l.status = 'live' and l.available and not l.is_sample and l.price_cents > 0 and char_length(btrim(l.description)) >= 40
     and jsonb_array_length(l.images) >= greatest(1, coalesce(app.setting_int('listing_min_photos'), 1))
     and n.told_at is null and coalesce(n.live_at, p_now) > p_now - interval '30 days'
   order by coalesce(n.live_at, p_now) desc, l.id $$;
create function app.new_places_open(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_cfg jsonb := coalesce(app.setting('new_places_digest'), '{}'); v_at timestamp := p_now at time zone 'America/Toronto'; v_ids uuid[]; v uuid; n integer;
begin
  insert into app.listing_new (listing_id, live_at) select id, p_now from app.listing where status = 'live' and not is_sample on conflict do nothing;
  if not coalesce((v_cfg ->> 'on')::boolean, false) or extract(isodow from v_at) <> coalesce((v_cfg ->> 'weekday')::integer, 4) or extract(hour from v_at) < coalesce((v_cfg ->> 'hour')::integer, 10)
     or extract(hour from v_at) >= 18 or app.marketing_block() is not null then return 0; end if;
  perform pg_advisory_xact_lock(hashtext('app.new_places_open'));
  if exists (select from app.campaign where kind = 'new_places' and approved_at > p_now - interval '6 days') then return 0; end if;
  select array_agg(x.id) into v_ids from app.new_places(p_now) x;
  if v_ids is null then return 0; end if;
  insert into app.campaign (kind, audience, subject, heading, body, listing_ids, status, approved_at, ends_at)
  values ('new_places', 'subscribers', case when cardinality(v_ids) = 1 then 'A new place to stay' else cardinality(v_ids) || ' new places to stay' end, 'New on BOOOK',
    'These places are new since our last email. Pick your dates and see the price before you ask.', v_ids, 'sending', p_now, p_now + interval '2 days') returning id into v;
  insert into app.campaign_send (campaign_id, email, name) select v, p.email, p.name from app.marketing_people('subscribers') p where not app.marketing_lately(p.email, p_now);
  get diagnostics n = row_count;
  update app.listing_new set told_at = p_now where listing_id = any (v_ids);
  return n;
end $$;

-- ------------------------------------------------------------------ sending, a few a minute
create function app.campaign_body(c app.campaign) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('id', c.id, 'kind', c.kind, 'audience', c.audience, 'subject', c.subject, 'heading', c.heading, 'body', c.body, 'button_label', c.button_label, 'button_path', c.button_path, 'version', c.version, 'status', c.status,
    'address', btrim(app.setting_text('supply_mail_address')),
    'places', (select coalesce(jsonb_agg(jsonb_build_object('title', l.title, 'location', l.location_label, 'path', '/book/' || l.slug, 'price', app.money(l.price_cents) || ' a ' || l.price_unit) order by array_position(c.listing_ids, l.id)), '[]')
                 from app.listing l where l.id = any (c.listing_ids) and l.status = 'live')) $$;
create function app.campaign_next(p_limit integer default 25, p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_cfg jsonb := coalesce(app.setting('marketing_sends'), '{}'); v_new boolean := coalesce((app.setting('new_places_digest') ->> 'on')::boolean, false);
  v_hour integer := extract(hour from p_now at time zone 'America/Toronto'); v_day timestamptz := date_trunc('day', p_now at time zone 'America/Toronto') at time zone 'America/Toronto';
  v_room integer; v_may text[]; w record; v_out jsonb := '[]';
begin
  -- over: nobody gets it late
  update app.campaign_send s set status = 'skipped', reason = 'not sent in time', at = p_now from app.campaign c where c.id = s.campaign_id and s.status = 'waiting' and c.ends_at <= p_now;
  update app.campaign c set status = 'sent', finished_at = p_now where c.status = 'sending' and not exists (select from app.campaign_send s where s.campaign_id = c.id and s.status = 'waiting');
  if v_hour < 9 or v_hour >= 19 or app.marketing_block() is not null or not exists (select from app.campaign where status = 'sending') then return v_out; end if;
  v_room := least(p_limit, 50, (app.greeting_ready() ->> 'room')::integer, coalesce((v_cfg ->> 'daily')::integer, 200) - (select count(*)::integer from app.campaign_send where status = 'queued' and at >= v_day));
  if v_room < 1 then return v_out; end if;
  for w in select s.campaign_id, s.email, s.name, c as camp from app.campaign_send s join app.campaign c on c.id = s.campaign_id
            where s.status = 'waiting' and c.status = 'sending' and case when c.kind = 'new_places' then v_new else coalesce((v_cfg ->> 'on')::boolean, false) end
            order by s.tries, c.approved_at, s.email limit v_room for update of s skip locked loop
    v_may := coalesce(v_may, array(select p.email from app.marketing_people('everyone') p));
    if not w.email = any (v_may) or app.marketing_lately(w.email, p_now) then
      update app.campaign_send set status = 'skipped', at = p_now, reason = case when w.email = any (v_may) then 'had another email from us' else 'said no since, or not to be emailed now' end where campaign_id = w.campaign_id and email = w.email;
      continue;
    end if;
    update app.campaign_send set tries = tries + 1 where campaign_id = w.campaign_id and email = w.email;
    v_out := v_out || jsonb_build_object('email', w.email, 'name', w.name, 'mail', app.campaign_body(w.camp));
  end loop;
  return v_out;
end $$;
create function app.sends_on(p_kind text) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((app.setting(case p_kind when 'new_places' then 'new_places_digest' else 'marketing_sends' end) ->> 'on')::boolean, false) $$;
-- switched off, on whichever page: what waits in the outbox does not leave either
create function app.sends_off() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.notification_outbox set status = 'suppressed', last_error = 'switched off' where status = 'queued' and category = 'marketing' and template = case new.key when 'new_places_digest' then 'new_places' else 'campaign_email' end;
  return null;
end $$;
create trigger setting_sends_off after update of value on app.setting for each row
  when (new.key in ('marketing_sends', 'new_places_digest') and not coalesce((new.value ->> 'on')::boolean, false)) execute function app.sends_off();
-- the email goes in the outbox and the person is marked in one step, so nobody gets two
create function app.campaign_queue(p_campaign uuid, p_email text, p_subject text, p_html text, p_text text, p_unsubscribe text, p_now timestamptz default now()) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_kind text;
begin
  update app.campaign_send s set status = 'queued', at = p_now from app.campaign c where c.id = s.campaign_id and c.status = 'sending' and app.sends_on(c.kind) and s.campaign_id = p_campaign and s.email = p_email and s.status = 'waiting' returning c.kind into v_kind;
  if v_kind is null then return false; end if;
  insert into app.notification_outbox (to_address, subject, html, body_text, category, template, unsubscribe_url, dedupe_key, created_at, expires_at)
  values (p_email, p_subject, p_html, p_text, 'marketing', case v_kind when 'new_places' then 'new_places' else 'campaign_email' end, p_unsubscribe, 'campaign:' || p_campaign || ':' || md5(p_email), p_now, p_now + interval '2 days');
  return true;
end $$;

-- ------------------------------------------------------------------ the page: Sales and Admins write, an Admin approves
create function app.s_campaigns(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  perform app.need_role('sales');
  return jsonb_build_object('on', coalesce((app.setting('marketing_sends') ->> 'on')::boolean, false), 'daily', (app.setting('marketing_sends') ->> 'daily')::integer, 'gap_days', (app.setting('marketing_sends') ->> 'gap_days')::integer, 'quiet_days', (app.setting('marketing_sends') ->> 'quiet_days')::integer,
    'block', app.marketing_block(), 'admin', current_setting('app.staff_role', true) = 'admin' or current_setting('app.staff_owner', true) = 'true',
    'counts', (select jsonb_object_agg(a, app.marketing_count(a)) from unnest(array['everyone', 'guests', 'owners', 'quiet']) a),
    'rows', (select coalesce(jsonb_agg(r.j order by r.created_at desc), '[]') from (select c.created_at, app.campaign_body(c) - 'address' || jsonb_build_object('created_at', c.created_at, 'approved_at', c.approved_at, 'by', (select name from app.staff where id = c.created_by), 'approved_by', (select name from app.staff where id = c.approved_by),
        'waiting', n.waiting, 'queued', n.queued, 'skipped', n.skipped, 'sent', (select count(*) from app.notification_outbox o where o.dedupe_key like 'campaign:' || c.id || ':%' and o.status = 'sent')) as j
      from app.campaign c cross join lateral (select count(*) filter (where s.status = 'waiting') as waiting, count(*) filter (where s.status = 'queued') as queued, count(*) filter (where s.status = 'skipped') as skipped from app.campaign_send s where s.campaign_id = c.id) n
      order by c.created_at desc limit 60) r));
end $$;
-- the exact email and who would get it now; the count goes back with the approval
create function app.s_campaign(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare c app.campaign;
begin
  perform app.need_role('sales');
  select * into c from app.campaign where id = (p ->> 'id')::uuid;
  if c.id is null then raise exception 'That email is no longer here.'; end if;
  return app.campaign_body(c) || app.marketing_count(c.audience);
end $$;
create function app.d_campaign_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := nullif(p ->> 'id', '')::uuid; v_kind text := coalesce(nullif(p ->> 'kind', ''), 'campaign'); v_label text := nullif(btrim(coalesce(p ->> 'button_label', '')), ''); v_path text := nullif(btrim(coalesce(p ->> 'button_path', '')), ''); v_to text := p ->> 'audience';
begin
  perform app.need_role('sales');
  if v_kind not in ('campaign', 'newsletter', 'win_back') then raise exception 'Pick campaign, newsletter or win-back.'; end if;
  if v_kind = 'win_back' then v_to := 'quiet'; end if;
  if coalesce(v_to, '') not in ('everyone', 'guests', 'owners', 'quiet') then raise exception 'Pick who gets it.'; end if;
  if char_length(btrim(coalesce(p ->> 'subject', ''))) not between 3 and 90 then raise exception 'The subject needs 3 to 90 letters.'; end if;
  if char_length(btrim(coalesce(p ->> 'heading', ''))) not between 3 and 90 then raise exception 'The heading needs 3 to 90 letters.'; end if;
  if char_length(btrim(coalesce(p ->> 'body', ''))) not between 10 and 4000 then raise exception 'The text needs 10 to 4,000 letters.'; end if;
  if (v_label is null) <> (v_path is null) then raise exception 'A button needs its words and its page. Fill in both, or leave both empty.'; end if;
  if v_label is not null and char_length(v_label) not between 2 and 40 then raise exception 'The button needs 2 to 40 letters.'; end if;
  if char_length(v_path) > 290 or v_path !~ '^/([^/\\[:space:]][^\\[:space:]]*)?$' then raise exception 'The button opens a page of this site, for example /book.'; end if;
  if v is null then
    insert into app.campaign (kind, audience, subject, heading, body, button_label, button_path, created_by) values (v_kind, v_to, btrim(p ->> 'subject'), btrim(p ->> 'heading'), btrim(p ->> 'body'), v_label, v_path, app.me()) returning id into v;
  else
    update app.campaign set kind = v_kind, audience = v_to, subject = btrim(p ->> 'subject'), heading = btrim(p ->> 'heading'), body = btrim(p ->> 'body'), button_label = v_label, button_path = v_path, version = version + 1 where id = v and status = 'draft' and kind <> 'new_places';
    if not found then raise exception 'This email was approved or taken away, so it cannot be changed.'; end if;
  end if;
  return jsonb_build_object('id', v);
end $$;
create function app.d_campaign_approve(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.campaign; n integer; v_stop text := app.marketing_block();
begin
  perform app.need_role('admin');
  if app.is_agent(app.me()) then raise exception 'Only a person approves an email to many people.' using errcode = '42501'; end if;
  select * into c from app.campaign where id = (p ->> 'id')::uuid for update;
  if c.id is null or c.status <> 'draft' then raise exception 'This email was approved or taken away already.'; end if;
  if not coalesce((app.setting('marketing_sends') ->> 'on')::boolean, false) then raise exception 'Email campaigns are off. Switch them on first.'; end if;
  if v_stop is not null then raise exception '%', v_stop; end if;
  if (p ->> 'version')::integer is distinct from c.version then raise exception 'The words changed after you looked. Look at the email again.'; end if;
  insert into app.campaign_send (campaign_id, email, name) select c.id, x.email, x.name from app.marketing_people(c.audience) x where not app.marketing_lately(x.email);
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Nobody would get this email now.'; end if;
  if (p ->> 'people')::integer is distinct from n then raise exception 'The list changed: % people would get it now. Look again, then approve.', n; end if;
  update app.campaign set status = 'sending', approved_by = app.me(), approved_at = now(), ends_at = now() + interval '7 days' where id = c.id;
  perform app.activity_add('approved', 'campaign', c.id::text, 'Email "' || c.subject || '" approved for ' || n || case when n = 1 then ' person' else ' people' end, '/staff/campaigns?on=' || c.id, app.me());
  return jsonb_build_object('id', c.id, 'people', n);
end $$;
-- stops what has not left yet
create function app.d_campaign_stop(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := (p ->> 'id')::uuid; n integer; m integer;
begin
  perform app.need_role('admin');
  update app.campaign set status = 'stopped', finished_at = now() where id = v and status = 'sending';
  if not found then raise exception 'This email is not being sent now.'; end if;
  update app.campaign_send set status = 'skipped', reason = 'stopped', at = now() where campaign_id = v and status = 'waiting';
  get diagnostics n = row_count;
  update app.notification_outbox set status = 'suppressed', last_error = 'stopped by an Admin' where dedupe_key like 'campaign:' || v || ':%' and status = 'queued';
  get diagnostics m = row_count;
  return jsonb_build_object('stopped', n + m);
end $$;
create function app.d_campaign_remove(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  perform app.need_role('sales');
  delete from app.campaign where id = (p ->> 'id')::uuid and status = 'draft';
  if not found then raise exception 'Only a draft can be removed.'; end if;
  return '{"ok": true}';
end $$;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, $o$    when 'admin_do:greeting_save' then return app.d_greeting_save(p);$o$, $n$    when 'admin_do:greeting_save' then return app.d_greeting_save(p);
    when 'staff_read:campaigns' then return app.s_campaigns(p);
    when 'staff_read:campaign' then return app.s_campaign(p);
    when 'staff_do:campaign_save' then return app.d_campaign_save(p);
    when 'staff_do:campaign_remove' then return app.d_campaign_remove(p);
    when 'admin_do:campaign_approve' then return app.d_campaign_approve(p);
    when 'admin_do:campaign_stop' then return app.d_campaign_stop(p);$n$);
-- an account that is deleted leaves the lists too
select pg_temp.patch_fn('app.account_delete(text)'::regprocedure, $o$  delete from app.greeting_send where email = lower(btrim(v_email));$o$, $n$  delete from app.greeting_send where email = lower(btrim(v_email));
  delete from app.campaign_send where email = lower(btrim(v_email));$n$);

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('marketing_people', 'marketing_lately', 'marketing_count', 'marketing_block', 'new_places', 'new_places_open', 'campaign_body', 'sends_on', 'sends_off', 'campaign_next', 'campaign_queue', 's_campaigns', 's_campaign', 'd_campaign_save', 'd_campaign_approve', 'd_campaign_stop', 'd_campaign_remove') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 285, applied_at = now();
