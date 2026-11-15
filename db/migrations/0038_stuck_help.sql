-- R4: "Stuck?" help in every portal. When someone works on a page without getting anywhere (busy for some minutes
-- with nothing saved, a few form errors, or back and forth between two steps), a small prompt offers the guide
-- section of that page. The guide opens beside the page, which keeps everything typed. Never on signing or payment.
-- ported from carmacars 0510 (stuck help: settings, the event log, the Admin view); re-written for this site's portals.
insert into app.setting (key, value, label, is_public) values
  ('stuck_help', '{"on": true, "idle_minutes": 3, "errors": 3}', 'Stuck? help: on or off, minutes busy on a page with nothing saved, and form errors before the guide is offered', false)
on conflict (key) do nothing;

create table app.help_stuck_event (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  staff_id    uuid references app.staff (id) on delete set null,
  customer_id uuid references app.customer (id) on delete set null,
  portal      text not null check (portal in ('staff', 'admin', 'crew', 'owner', 'guest')),
  route       text not null check (length(route) between 1 and 120),
  tab         text check (length(tab) <= 40),
  trigger     text check (trigger in ('idle', 'errors', 'loop')),
  action      text not null check (action in ('shown', 'guide', 'back', 'snooze'))
);
create index help_stuck_event_at on app.help_stuck_event (at desc);
create index help_stuck_event_route on app.help_stuck_event (route, at desc);
create index help_stuck_event_staff on app.help_stuck_event (staff_id);
create index help_stuck_event_customer on app.help_stuck_event (customer_id);
alter table app.help_stuck_event enable row level security;
revoke all on app.help_stuck_event from public, anon, authenticated;

-- the server logs what the signed-in person saw and chose (at most 60 a person an hour)
create function app.help_stuck_log(p jsonb) returns void language plpgsql security definer set search_path = app as $$
declare v_staff uuid := nullif(p ->> 'staff_id', '')::uuid; v_cust uuid := nullif(p ->> 'customer_id', '')::uuid;
begin
  if v_staff is null and v_cust is null then return; end if;
  if (select count(*) from app.help_stuck_event where (staff_id = v_staff or customer_id = v_cust) and at > now() - interval '1 hour') >= 60 then return; end if;
  insert into app.help_stuck_event (staff_id, customer_id, portal, route, tab, trigger, action)
  values (v_staff, v_cust, p ->> 'portal', left(p ->> 'route', 120), left(nullif(p ->> 'tab', ''), 40), nullif(p ->> 'trigger', ''), p ->> 'action');
end $$;

-- one guide section for the side panel (published guide text only)
create function app.help_section(p_portal text, p_slug text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('slug', s.slug, 'title', s.title, 'blurb', nullif(s.blurb, ''), 'html', s.html) from app.guide_section s where s.portal = p_portal and s.slug = p_slug $$;

-- Admin: where people got stuck in the last 30 days, and whether the guide helped (opened, then back to work)
create function app.s_help_stuck(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('settings', app.setting('stuck_help'), 'routes', coalesce(jsonb_agg(r order by (r ->> 'shown')::integer desc), '[]'::jsonb)) from (
    select jsonb_build_object('portal', portal, 'route', route, 'shown', count(*) filter (where action = 'shown'), 'guide', count(*) filter (where action = 'guide'),
      'snooze', count(*) filter (where action = 'snooze'), 'idle', count(*) filter (where trigger = 'idle' and action = 'shown'), 'errors', count(*) filter (where trigger = 'errors' and action = 'shown'),
      'loop', count(*) filter (where trigger = 'loop' and action = 'shown'), 'last', max(at)) as r
    from app.help_stuck_event where at > now() - interval '30 days' group by portal, route limit 100) x $$;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare v_def text := pg_get_functiondef(p_sig);
begin
  if position(p_old in v_def) = 0 then raise exception 'patch_fn: text not found in %', p_sig; end if;
  execute replace(v_def, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_read:whoami'' then', 'when ''admin_read:help_stuck'' then return app.s_help_stuck(p);
    when ''staff_read:whoami'' then');

-- old events are trimmed with the other logs
create function app.help_stuck_trim() returns integer language sql security definer set search_path = app as $$
  with d as (delete from app.help_stuck_event where at < now() - interval '180 days' returning 1) select count(*)::integer from d $$;

update app.schema_marker set version = 38, applied_at = now();
