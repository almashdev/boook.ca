-- 0047 the hub's admin bridge (kit internal/bridge.ts and sql/hub-bridge.sql.tmpl): approvals, the door catalogue and
-- door calls for the Almash hub, as the signed-in staff member through this business's own door and role rules.
-- Boook feeds: social posts, owner listings to review and reviews waiting for a reply (decided in the hub); offline requests, refunds, commissions and charges (listed; decided here).


create table app.hub_door_allow (
  call  text not null check (call in ('staff_read', 'staff_do', 'ops_read', 'ops_do', 'admin_read', 'admin_do')),
  name  text not null check (name ~ '^[a-z][a-z0-9_]{1,59}$'),
  area  text not null check (area ~ '^[a-z][a-z_]{1,30}$'),
  label text not null check (length(label) between 2 and 80),
  path  text check (path ~ '^/[a-z0-9/_-]*$'),
  primary key (call, name)
);
alter table app.hub_door_allow enable row level security;
revoke all on app.hub_door_allow from public, anon, authenticated;

-- one door call for the hub: on the list, as the staff member, second step passed at the hub (the actor token is only
-- issued to a session with it)
create function app._hub_door(p_staff uuid, p_call text, p_name text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not exists (select 1 from app.hub_door_allow a where a.call = p_call and a.name = p_name) then
    raise exception 'The hub cannot do that here. Open it in this business''s portal.' using errcode = '42883';
  end if;
  return coalesce(app.door(p_staff, 'aal2', p_call, p_name, (coalesce(p, '{}'::jsonb) - '_via') || jsonb_build_object('_via', 'hub')), 'null'::jsonb);
end $$;

create function app.hub_door(p_staff uuid, p_call text, p_name text, p jsonb, p_request text default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v jsonb; v_audit bigint;
begin
  v := app._hub_door(p_staff, p_call, p_name, p);
  if p_call like '%\_do' then
    insert into app.audit_log (actor, action, subject, detail)
    values (p_staff::text, 'hub_door', p_name, jsonb_build_object('via', 'hub', 'call', p_call, 'request_id', left(p_request, 80), 'target', left(p ->> 'id', 80)))
    returning id into v_audit;
  end if;
  return jsonb_build_object('result', v, 'audit_id', v_audit);
end $$;

create function app.hub_catalog() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('call', a.call, 'name', a.name, 'area', a.area, 'label', a.label, 'path', a.path) order by a.area, a.label), '[]'::jsonb)
    from app.hub_door_allow a $$;

-- The audit row of a decision made from the hub, and its id for the hub's own audit row.
create function app._hub_decided(p_staff uuid, p_id text, p_approve boolean, p_reason text, p_request text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v bigint;
begin
  insert into app.audit_log (actor, action, subject, detail)
  values (p_staff::text, case when p_approve then 'hub_approve' else 'hub_decline' end, left(p_id, 90),
          jsonb_build_object('via', 'hub', 'request_id', left(p_request, 80), 'reason', left(p_reason, 500)))
  returning id into v;
  return jsonb_build_object('ok', true, 'audit_id', v::text);
end $$;

-- An approval that moves money: listed in the hub, decided in the portal.
create function app._hub_money() returns void language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  raise exception 'This moves money, so it is decided in this business''s portal.' using errcode = 'P0001';
end $$;

insert into app.hub_door_allow (call, name, area, label, path) values
  ('admin_do', 'review_hide', 'content', 'Review hide', '/staff/reviews'),
  ('admin_read', 'assistant', 'running', 'Assistant', '/admin'),
  ('admin_read', 'audit', 'running', 'Audit', '/admin'),
  ('admin_read', 'health', 'running', 'Health', '/admin/health'),
  ('admin_read', 'help_stuck', 'running', 'Help stuck', '/admin'),
  ('admin_read', 'kpis', 'running', 'Kpis', '/admin/kpis'),
  ('admin_read', 'listing', 'running', 'Listing', '/admin/listings'),
  ('admin_read', 'outbox', 'running', 'Outbox', '/admin'),
  ('admin_read', 'pay_terms', 'money', 'Pay terms', '/staff/pay'),
  ('admin_read', 'rewards', 'running', 'Rewards', '/admin/rewards'),
  ('admin_read', 'seo', 'content', 'Seo', '/admin/seo'),
  ('admin_read', 'settings', 'running', 'Settings', '/admin/settings'),
  ('admin_read', 'staff', 'people', 'Staff', '/admin/staff'),
  ('admin_read', 'taxes', 'running', 'Taxes', '/admin/taxes'),
  ('admin_read', 'terms_notices', 'running', 'Terms notices', '/admin/terms'),
  ('staff_do', 'listing_review', 'content', 'Listing review', '/admin/listings'),
  ('staff_do', 'review_reply', 'content', 'Review reply', '/staff/reviews'),
  ('staff_do', 'social', 'content', 'Social', '/staff/social'),
  ('staff_read', 'accounting', 'money', 'Accounting', '/staff/accounting'),
  ('staff_read', 'activity', 'running', 'Activity', '/staff/activity'),
  ('staff_read', 'alerts', 'running', 'Alerts', '/staff/alerts'),
  ('staff_read', 'approvals', 'approvals', 'Approvals', '/staff/approvals'),
  ('staff_read', 'availability', 'work', 'Availability', '/staff'),
  ('staff_read', 'calendar', 'work', 'Calendar', '/staff/calendar'),
  ('staff_read', 'charge_kit', 'money', 'Charge kit', '/staff'),
  ('staff_read', 'charges', 'money', 'Charges', '/staff'),
  ('staff_read', 'commissions', 'money', 'Commissions', '/staff/commissions'),
  ('staff_read', 'company', 'customers', 'Company', '/staff/company'),
  ('staff_read', 'drive_imports', 'running', 'Drive imports', '/staff'),
  ('staff_read', 'expenses', 'money', 'Expenses', '/staff/expenses'),
  ('staff_read', 'feeds', 'money', 'Feeds', '/staff'),
  ('staff_read', 'file', 'running', 'File', '/staff'),
  ('staff_read', 'id_queue', 'approvals', 'Id queue', '/staff'),
  ('staff_read', 'inbox', 'inbox', 'Inbox', '/staff/inbox'),
  ('staff_read', 'issue', 'work', 'Issue', '/staff/issues'),
  ('staff_read', 'issues', 'work', 'Issues', '/staff/issues'),
  ('staff_read', 'lead', 'leads', 'Lead', '/staff/leads'),
  ('staff_read', 'lead_call', 'leads', 'Lead call', '/staff/leads'),
  ('staff_read', 'lead_duplicates', 'leads', 'Lead duplicates', '/staff/leads'),
  ('staff_read', 'leads', 'leads', 'Leads', '/staff/leads'),
  ('staff_read', 'listing_review', 'content', 'Listing review', '/admin/listings'),
  ('staff_read', 'listings', 'running', 'Listings', '/admin/listings'),
  ('staff_read', 'maintenance', 'work', 'Maintenance', '/staff/maintenance'),
  ('staff_read', 'money', 'money', 'Money', '/staff/money'),
  ('staff_read', 'my_pay', 'money', 'My pay', '/staff'),
  ('staff_read', 'now', 'running', 'Now', '/staff/now'),
  ('staff_read', 'owner', 'customers', 'Owner', '/staff/owners'),
  ('staff_read', 'owners', 'customers', 'Owners', '/staff/owners'),
  ('staff_read', 'partners', 'customers', 'Partners', '/staff/partners'),
  ('staff_read', 'payouts', 'money', 'Payouts', '/staff/payouts'),
  ('staff_read', 'payroll', 'money', 'Payroll', '/staff/payroll'),
  ('staff_read', 'request', 'work', 'Request', '/staff/requests'),
  ('staff_read', 'requests', 'work', 'Requests', '/staff/requests'),
  ('staff_read', 'reviews', 'content', 'Reviews', '/staff/reviews'),
  ('staff_read', 'scripts', 'running', 'Scripts', '/staff'),
  ('staff_read', 'social', 'content', 'Social', '/staff/social'),
  ('staff_read', 'statement', 'money', 'Statement', '/staff/statements'),
  ('staff_read', 'statements', 'money', 'Statements', '/staff/statements'),
  ('staff_read', 'stay', 'work', 'Stay', '/staff'),
  ('staff_read', 'terms_pending', 'running', 'Terms pending', '/admin/terms'),
  ('staff_read', 'thread', 'inbox', 'Thread', '/staff'),
  ('staff_read', 'tips', 'money', 'Tips', '/staff/tips'),
  ('staff_read', 'today', 'running', 'Today', '/staff'),
  ('staff_read', 'turnover', 'work', 'Turnover', '/staff/turnovers'),
  ('staff_read', 'turnovers', 'work', 'Turnovers', '/staff/turnovers'),
  ('staff_read', 'unanswered', 'inbox', 'Unanswered', '/staff/unanswered'),
  ('staff_read', 'visitors', 'visitors', 'Visitors', '/staff/visitors');

-- Everything waiting for an Admin decision, newest first, in the bridge shape (at most 200).
create function app.internal_approvals() returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(x order by x ->> 'raised_at' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', 'social_post:' || s.id, 'kind', 'social_post', 'title', initcap(s.channel) || ' post for ' || to_char(s.day, 'FMMon FMDD'),
             'detail', left(s.caption, 280), 'amount_cents', null, 'currency', null, 'money', false, 'decide', 'hub', 'role', 'marketing', 'requested_by', 'Monthly plan',
             'url', '/staff/social', 'raised_at', s.created_at, 'due_at', (s.day::timestamp at time zone 'America/Toronto'))
      from app.social_post s where s.status = 'draft'
    union all
    select jsonb_build_object('id', 'listing:' || l.id, 'kind', 'listing', 'title', 'Owner property to review: ' || l.title, 'detail', null,
             'amount_cents', null, 'currency', null, 'money', false, 'decide', 'hub', 'role', 'operations', 'requested_by', 'Owner',
             'url', '/staff/owners/listing/' || l.id, 'raised_at', l.created_at, 'due_at', null)
      from app.listing l where l.review = 'submitted'
    union all
    select jsonb_build_object('id', 'review_reply:' || r.id, 'kind', 'review_reply', 'title', r.rating || ' star review from ' || r.author, 'detail', left(r.body, 280),
             'amount_cents', null, 'currency', null, 'money', false, 'decide', 'hub', 'role', 'guest_support', 'requested_by', r.author,
             'url', '/staff/reviews', 'raised_at', r.created_at, 'due_at', null)
      from app.review r where r.status = 'published' and r.reply is null and r.source = 'boook'
    union all
    select jsonb_build_object('id', 'other:' || r.id, 'kind', 'other', 'title', 'Owner asks to take ' || l.title || ' offline', 'detail', left(r.reason, 280),
             'amount_cents', null, 'currency', null, 'money', true, 'decide', 'portal', 'role', 'admin', 'requested_by', 'Owner',
             'url', '/staff/approvals', 'raised_at', r.created_at, 'due_at', null)
      from app.offline_request r join app.listing l on l.id = r.listing_id where r.status = 'asked'
    union all
    select jsonb_build_object('id', 'refund:' || a.id, 'kind', 'refund', 'title', 'Refund on ' || k.number, 'detail', left(a.reason, 280),
             'amount_cents', a.amount_cents, 'currency', 'CAD', 'money', true, 'decide', 'portal', 'role', 'admin', 'requested_by', s.name,
             'url', '/staff/approvals', 'raised_at', a.created_at, 'due_at', null)
      from app.refund_ask a join app.booking k on k.id = a.booking_id left join app.staff s on s.id = a.asked_by where a.status = 'waiting'
    limit 200) q(x) $$;

create function app.internal_approval_decide(p_staff uuid, p_id text, p_approve boolean, p_reason text, p_request text default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_kind text := split_part(p_id, ':', 1); v_ref uuid;
begin
  if not p_approve and length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Say why it is declined.' using errcode = 'P0001'; end if;
  begin v_ref := split_part(p_id, ':', 2)::uuid; exception when others then raise exception 'That item was not found.' using errcode = 'P0001'; end;
  case v_kind
    when 'social_post' then
      perform app._hub_door(p_staff, 'staff_do', 'social', jsonb_build_object('id', v_ref, 'do', case when p_approve then 'approve' else 'reject' end));
    when 'listing' then
      perform app._hub_door(p_staff, 'staff_do', 'listing_review', jsonb_build_object('id', v_ref, 'decision', case when p_approve then 'publish' else 'changes' end, 'note', p_reason));
    when 'review_reply' then
      if p_approve then perform app._hub_door(p_staff, 'staff_do', 'review_reply', jsonb_build_object('id', v_ref, 'reply', p_reason));
      else perform app._hub_door(p_staff, 'admin_do', 'review_hide', jsonb_build_object('id', v_ref, 'hide', true, 'reason', p_reason)); end if;
    when 'other', 'refund' then perform app._hub_money();
    else raise exception 'That item was not found.' using errcode = 'P0001';
  end case;
  return app._hub_decided(p_staff, p_id, p_approve, p_reason, p_request);
end $$;

do $$
declare f text;
begin
  foreach f in array array['app._hub_door(uuid, text, text, jsonb)', 'app._hub_decided(uuid, text, boolean, text, text)', 'app._hub_money()'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
  foreach f in array array['app.hub_door(uuid, text, text, jsonb, text)', 'app.hub_catalog()', 'app.internal_approvals()', 'app.internal_approval_decide(uuid, text, boolean, text, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- Boook's rule: the server role may call every app function (the door decides); the internal helpers are granted too.
grant execute on function app._hub_door(uuid, text, text, jsonb), app._hub_decided(uuid, text, boolean, text, text), app._hub_money() to service_role;

update app.schema_marker set version = 47, applied_at = now();
