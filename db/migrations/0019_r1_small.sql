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

-- R1 small rows: one message per moment, the visitor's place, the unanswered queue and the audit log page.
-- ported from carmacars 0090 (dedupe keys), 1061 (unanswered), 0850 (logs); re-written for stays.
alter table app.notification_outbox add column dedupe_key text;
create unique index notification_outbox_dedupe on app.notification_outbox (dedupe_key) where dedupe_key is not null;
-- The same moment is mailed once: a second queue call with the same key does nothing and returns null.
create function app.outbox_queue_once(p_key text, p_to text, p_subject text, p_html text, p_text text, p_category text, p_unsubscribe_url text default null) returns uuid
language sql security definer set search_path = app as $$
  insert into app.notification_outbox (to_address, subject, html, body_text, category, unsubscribe_url, dedupe_key)
  values (lower(trim(p_to)), p_subject, p_html, p_text, p_category, p_unsubscribe_url, left(p_key, 200))
  on conflict (dedupe_key) where dedupe_key is not null do nothing returning id $$;

-- Visitor place: the country, region and city the proxy in front reports (never the address itself).
select pg_temp.patch_fn('app.s_visitors(jsonb)'::regprocedure, '''forms'', count(*) filter (where s.kind like ''form%''))',
  '''forms'', count(*) filter (where s.kind like ''form%''), ''place'', (array_agg(nullif(concat_ws('', '', s.detail ->> ''city'', s.detail ->> ''region'', s.detail ->> ''country''), '''') order by s.at desc) filter (where s.detail ? ''country''))[1])');

-- Unanswered: everything a customer is waiting on, oldest first. Requests with no answer and new leads nobody has contacted.
create function app.s_unanswered(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(x order by (x ->> 'since')), '[]'::jsonb) from (
    select jsonb_build_object('kind', 'request', 'id', k.id, 'label', 'Stay request ' || k.number, 'since', k.placed_at, 'url', '/staff/requests/' || k.id,
      'owner', (select name from app.staff where id = k.assignee_staff_id)) as x
    from app.booking k where k.status = 'requested' and not k.is_placeholder
    union all
    select jsonb_build_object('kind', 'lead', 'id', d.id, 'label', 'Lead from the ' || replace(d.form, '_', ' ') || ' form', 'since', d.created_at, 'url', '/staff/leads/' || d.id,
      'owner', (select name from app.staff where id = d.owner_id))
    from app.lead d where d.status = 'new' and d.booking_id is null and d.last_contact_at is null) q $$;

-- Admin logs: the audit log, newest first, with the person's name.
create function app.s_audit(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(to_jsonb(a) order by a.at desc), '[]'::jsonb) from (
    select l.id, l.at, l.action, l.subject, l.detail ->> 'id' as target, l.detail ->> 'via' as via,
      coalesce((select name from app.staff s where s.id::text = l.actor), l.actor) as actor
    from app.audit_log l where (p ->> 'actor' is null or l.actor = p ->> 'actor') order by l.at desc limit 300) a $$;

select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''admin_read:health'' then return app.s_health(p);', 'when ''admin_read:health'' then return app.s_health(p);
    when ''admin_read:audit'' then return app.s_audit(p);
    when ''staff_read:unanswered'' then return app.s_unanswered(p);');
update app.schema_marker set version = 19, applied_at = now();
