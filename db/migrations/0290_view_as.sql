-- 0290_view_as: an Admin looks at an account (guest, owner, partner) or at the staff portal of another role, and can change nothing there
-- (almash REQ-150, view-as-read-only and role-portals). See docs/changes/0290-view-as.md.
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

insert into app.setting (key, value, label, is_public) values ('view_as_minutes', '15', 'Minutes an Admin''s look at an account stays open', false) on conflict (key) do nothing;

-- one look: who looked, at what, from when until when. The rows stay: they are the log.
create table app.account_view (
  token_hash text primary key, staff_id uuid not null references app.staff(id) on delete cascade, sid text not null,
  customer_id uuid references app.customer(id) on delete cascade, partner_id uuid references app.partner(id) on delete cascade,
  role text check (role in ('sales', 'guest_support', 'operations', 'finance', 'crew')),
  started_at timestamptz not null default now(), expires_at timestamptz not null, ended_at timestamptz,
  check (num_nonnulls(customer_id, partner_id, role) = 1));
create index account_view_staff on app.account_view (staff_id, started_at desc);
create index account_view_customer on app.account_view (customer_id);
create index account_view_partner on app.account_view (partner_id);
alter table app.account_view enable row level security;
revoke all on app.account_view from public, anon, authenticated;

/* The look behind this token while it is open: not ended, its time not over, and its Admin still an Admin in the same sign-in. */
create function app.view_open(p_token text) returns app.account_view language sql stable security definer set search_path = app, pg_temp as $$
  select v from app.account_view v join app.staff s on s.id = v.staff_id
  where p_token is not null and v.token_hash = app.token_hash(p_token) and v.ended_at is null and v.expires_at > now() and s.active and (s.owner or s.role = 'admin') and app.session_ok(v.sid, v.staff_id) $$;
/* From here on Postgres itself refuses every change until the end of this request: a transaction that was made read only cannot be opened again. */
create function app.view_only() returns void language plpgsql stable set search_path = app, pg_temp as $$
begin perform set_config('transaction_read_only', 'on', true), set_config('app.viewing', 'on', true); end $$;
/* True while this request is an Admin's look: secrets are left out of what is read. */
create function app.viewing() returns boolean language sql stable as $$ select coalesce(current_setting('app.viewing', true), '') = 'on' $$;
/* A link that signs, pays or answers with no sign-in of its own: left out of a look. */
create function app.unless_viewing(p text) returns text language sql stable set search_path = app, pg_temp as $$ select case when app.viewing() then null else p end $$;
/* The role a person works as now: an Admin who looks at the portal as Sales counts as Sales. */
create function app.role_of(s app.staff) returns text language sql stable as $$ select coalesce(nullif(current_setting('app.view_role', true), ''), case when s.owner then 'admin' else s.role end) $$;

-- every function of an account asks these two who the person is, so the whole website and the whole API of the app are covered here
create or replace function app.account_who(p_session text) returns uuid language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  select s.customer_id into v from app.customer_session s join app.customer c on c.id = s.customer_id
    where s.token_hash = app.token_hash(p_session) and s.ended_at is null and s.expires_at > now() and c.deleted_at is null;
  if v is not null then return v; end if;
  select c.id into v from app.view_open(p_session) w join app.customer c on c.id = w.customer_id where c.deleted_at is null;
  if v is not null then perform app.view_only(); end if;
  return v;
end $$;
create or replace function app.partner_by_key(p_id uuid, p_key text) returns app.partner language plpgsql stable security definer set search_path = app, pg_temp as $$
declare x app.partner;
begin
  select * into x from app.partner where id = p_id and key_hash = app.token_hash(p_key) and status <> 'ended';
  if x.id is not null then return x; end if;
  select p.* into x from app.view_open(p_key) w join app.partner p on p.id = w.partner_id where p.id = p_id;
  if x.id is not null then perform app.view_only(); end if;
  return x;
end $$;
/* Opens the payout form of the payment company, which changes things outside this database: never for a look. */
create or replace function app.payout_who(p_session text, p_partner uuid default null, p_key text default null) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v jsonb; v_customer uuid := case when p_session is not null then app.account_who(p_session) end; x app.partner := case when p_partner is not null then app.partner_by_key(p_partner, p_key) end;
begin
  if app.viewing() then raise exception 'You are only looking at this account. Nothing was changed.'; end if;
  select jsonb_build_object('party_id', o.id, 'email', c.email, 'account_id', (select account_id from app.connect_account where party_id = o.id)) into v
    from app.owner o join app.customer c on c.id = o.customer_id where o.customer_id = v_customer and o.status <> 'ended';
  if v is null and x.id is not null then v := jsonb_build_object('party_id', x.id, 'email', x.email, 'account_id', (select account_id from app.connect_account where party_id = x.id)); end if;
  return v;
end $$;

-- these asked who it is inside the change itself: by then Postgres has let the change begin. Ask first.
select pg_temp.patch_fn('app.push_forget(text, text)'::regprocedure, $o$  delete from app.push_device where$o$, $n$  select app.account_who(p_session);
  delete from app.push_device where$n$);
select pg_temp.patch_fn('app.notices_read(text)'::regprocedure, $o$  with u as (update app.notice$o$, $n$  select app.account_who(p_session);
  with u as (update app.notice$n$);
select pg_temp.patch_fn('app.account_contact_set(text, text, jsonb)'::regprocedure, $o$  update app.booking set secondary_contact$o$, $n$  perform app.account_who(p_session);
  update app.booking set secondary_contact$n$);

-- ---------------------------------------------------------------- what a look leaves out
select pg_temp.patch_fn('app.checkin_details(uuid)'::regprocedure, $o$'access_code', l.access_code, 'access_notes', l.access_notes,$o$,
  $n$'access_code', case when app.viewing() and l.access_code is not null then 'Hidden' else l.access_code end, 'access_notes', case when app.viewing() and l.access_notes is not null then 'Hidden' else l.access_notes end,$n$);
select pg_temp.patch_fn('app.house_guide_json(uuid)'::regprocedure, $o$'wifi_password', g.wifi_password,$o$, $n$'wifi_password', case when app.viewing() and g.wifi_password is not null then 'Hidden' else g.wifi_password end,$n$);
select pg_temp.patch_fn('app.owner_bank(text)'::regprocedure, $o$'last4', b.account_last4,$o$, $n$'last4', case when app.viewing() then 'hidden' else b.account_last4 end,$n$);
select pg_temp.patch_fn('app.owner_agreement(text, text)'::regprocedure, $o$'drawn_png', a.drawn_png)$o$, $n$'drawn_png', app.unless_viewing(a.drawn_png))$n$);
select pg_temp.patch_fn('app.owner_notices(text)'::regprocedure, $o$'body', n.body, 'url', n.url,$o$,
  $n$'body', case when app.viewing() then regexp_replace(n.body, 'ending in \S+', 'ending in (hidden)', 'g') else n.body end, 'url', case when app.viewing() and n.url !~ '^/(account|owner)' then null else n.url end,$n$);
select pg_temp.patch_fn('app.partner_portal(uuid, text, text)'::regprocedure, $o$jsonb_build_object('id', x.id, 'name', x.name,$o$, $n$jsonb_build_object('view', app.viewing(), 'id', x.id, 'name', x.name,$n$);
select pg_temp.patch_fn('app.partner_portal(uuid, text, text)'::regprocedure, $o$'title', n.title, 'body', n.body,$o$, $n$'title', n.title, 'body', case when app.viewing() then regexp_replace(n.body, 'ending in \S+', 'ending in (hidden)', 'g') else n.body end,$n$);
-- the tokens of offers, of payments and of the stay itself work for anybody who has them
select pg_temp.patch_fn('app.account_stay(text, text)'::regprocedure, $o$'token', k.token,$o$, $n$'token', app.unless_viewing(k.token),$n$);
select pg_temp.patch_fn('app.account_stay(text, text)'::regprocedure, $o$jsonb_build_object('token', o.token,$o$, $n$jsonb_build_object('token', app.unless_viewing(o.token),$n$);
select pg_temp.patch_fn('app.account_stay_plan(text, text)'::regprocedure, $o$'offer_token', (select o.token$o$, $n$'offer_token', (select app.unless_viewing(o.token)$n$);
select pg_temp.patch_fn('app.account_stay_plan(text, text)'::regprocedure, $o$then (select o.token from$o$, $n$then (select app.unless_viewing(o.token) from$n$);
select pg_temp.patch_fn('app.account_stays(text)'::regprocedure, $o$'offer_token', (select o.token$o$, $n$'offer_token', (select app.unless_viewing(o.token)$n$);
select pg_temp.patch_fn('app.account_owed(text, text)'::regprocedure, $o$o.token as offer_token$o$, $n$app.unless_viewing(o.token) as offer_token$n$);
select pg_temp.patch_fn('app.account_me(text)'::regprocedure, $o$'kind', c.kind) from$o$, $n$'kind', c.kind) || case when app.viewing() then '{"view": true}'::jsonb else '{}'::jsonb end from$n$);

-- ---------------------------------------------------------------- the staff portal as another role
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$  if v_role is null then raise exception 'You do not have access.' using errcode = '42501'; end if;$o$, $n$  if v_role is null then raise exception 'You do not have access.' using errcode = '42501'; end if;
  -- an Admin who looks at the portal as another role (door_view) gets that role's answers
  if coalesce(current_setting('app.view_role', true), '') <> '' then v_role := current_setting('app.view_role', true); v_owner := false; end if;$n$);
/* The door of a look at the portal as another role: the same reads with that role's rights, and no change at all. */
create function app.door_view(p_view text, p_staff uuid, p_aal text, p_call text, p_name text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare w app.account_view := app.view_open(p_view);
begin
  if w.role is null or w.staff_id is distinct from p_staff then raise exception 'This look at the portal has ended. Close it to work as yourself.' using errcode = '42501'; end if;
  if p_call not in ('staff_read', 'admin_read') then raise exception 'You are only looking. Nothing was changed.'; end if;
  perform app.view_only(), set_config('app.view_role', w.role, true);
  return app.door(p_staff, p_aal, p_call, p_name, p);
end $$;
-- these read the role of a person from their own row
select pg_temp.patch_fn('app._inbox_role(uuid)'::regprocedure, $o$select case when s.owner then 'admin' else s.role end from$o$, $n$select app.role_of(s) from$n$);
select pg_temp.patch_fn('app.todo_seen(text, uuid)'::regprocedure, $o$(s.role = 'admin' or s.owner or s.id = p_person)$o$, $n$(app.role_of(s) = 'admin' or s.id = p_person)$n$);
select pg_temp.patch_fn('app.s_today(jsonb)'::regprocedure, $o$(s.role in (d.role, 'admin') or s.owner)$o$, $n$app.role_of(s) in (d.role, 'admin')$n$);
select pg_temp.patch_fn('app.lead_may(uuid, uuid)'::regprocedure, $o$(s.owner or s.role in ('admin', 'guest_support') or (s.role = 'sales' and$o$, $n$(app.role_of(s) in ('admin', 'guest_support') or (app.role_of(s) = 'sales' and$n$);
select pg_temp.patch_fn('app._bank_may(uuid)'::regprocedure, $o$(s.owner or s.role in ('admin', 'finance'))$o$, $n$app.role_of(s) in ('admin', 'finance')$n$);
select pg_temp.patch_fn('app.staff_day(uuid)'::regprocedure, $o$  if not found then return out; end if;$o$, $n$  if not found then return out; end if;
  if coalesce(current_setting('app.view_role', true), '') <> '' then s.role := current_setting('app.view_role', true); s.owner := false; end if;$n$);
-- a look marks nothing as read
select pg_temp.patch_fn('app.s_thread(jsonb)'::regprocedure, $o$if not app.is_agent(app.me()) then$o$, $n$if not app.viewing() and not app.is_agent(app.me()) then$n$);
select pg_temp.patch_fn('app.inbox_read(uuid, jsonb)'::regprocedure, $o$    perform app._inbox_fresh();$o$, $n$    if not app.viewing() then perform app._inbox_fresh(); end if;$n$);
select pg_temp.patch_fn('app.inbox_read(uuid, jsonb)'::regprocedure, $o$  if v_ways <> '[]' then$o$, $n$  if v_ways <> '[]' and not app.viewing() then$n$);

-- ---------------------------------------------------------------- start, end and the log
create function app.view_words(w app.account_view) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when w.role is not null then 'the staff portal as ' || replace(w.role, '_', ' ')
    when w.partner_id is not null then 'the partner page of ' || (select name from app.partner where id = w.partner_id)
    else 'the account of ' || (select coalesce(nullif(btrim(name), ''), 'a guest with no name') from app.customer where id = w.customer_id) end $$;
create function app.d_view_start(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare w app.account_view; v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); v_path text;
  v_minutes integer := least(60, greatest(1, coalesce(app.setting_int('view_as_minutes'), 15)));
begin
  if app.is_agent(app.me()) then raise exception 'Only a person may look at an account.' using errcode = '42501'; end if;
  if not app.session_ok(p ->> 'sid', app.me()) or coalesce(p ->> 'sid', '') = '' then raise exception 'Sign in again to continue.' using errcode = '42501'; end if;
  w.customer_id := nullif(p ->> 'customer_id', '')::uuid; w.partner_id := nullif(p ->> 'partner_id', '')::uuid; w.role := nullif(p ->> 'role', '');
  if num_nonnulls(w.customer_id, w.partner_id, w.role) <> 1 then raise exception 'Pick one account or one role.'; end if;
  if w.role is not null and w.role not in ('sales', 'guest_support', 'operations', 'finance', 'crew') then raise exception 'Pick a staff role.'; end if;
  if w.customer_id is not null and not exists (select from app.customer where id = w.customer_id and deleted_at is null) or w.partner_id is not null and not exists (select from app.partner where id = w.partner_id) then raise exception 'That account was not found.'; end if;
  update app.account_view set ended_at = now() where staff_id = app.me() and ended_at is null and expires_at > now();
  insert into app.account_view (token_hash, staff_id, sid, customer_id, partner_id, role, expires_at)
    values (app.token_hash(v_token), app.me(), p ->> 'sid', w.customer_id, w.partner_id, w.role, now() + make_interval(mins => v_minutes)) returning * into w;
  v_path := case when w.role = 'crew' then '/staff/turnovers' when w.role is not null then '/staff' when w.partner_id is not null then '/partners/portal/' || w.partner_id || '/' || v_token
    when exists (select from app.owner where customer_id = w.customer_id and status <> 'ended') then '/owner' when exists (select from app.supply_business where customer_id = w.customer_id and status <> 'removed') then '/account/listings' else '/account' end;
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'view_started', coalesce(w.customer_id::text, w.partner_id::text, w.role), jsonb_build_object('what', case when w.role is not null then 'role' when w.partner_id is not null then 'partner' else 'customer' end, 'until', w.expires_at));
  if w.role is null then perform app.activity_add('looked', case when w.partner_id is not null then 'partner' else 'customer' end, coalesce(w.customer_id, w.partner_id)::text, 'Looked at ' || app.view_words(w) || ', read only', '/staff/accounts?' || case when w.partner_id is not null then 'partner=' || w.partner_id else 'id=' || w.customer_id end, app.me()); end if;
  return jsonb_build_object('token', v_token, 'path', v_path, 'minutes', v_minutes, 'until', w.expires_at);
end $$;
create function app.d_view_end(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  update app.account_view set ended_at = now() where staff_id = app.me() and ended_at is null and expires_at > now();
  get diagnostics n = row_count;
  return jsonb_build_object('ended', n);
end $$;
/* What the page shows above a look; null when it is over. */
create function app.view_state(p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('staff_id', w.staff_id, 'role', w.role, 'partner_id', w.partner_id, 'customer_id', w.customer_id, 'what', app.view_words(w), 'until', w.expires_at) from app.view_open(p_token) w where w.token_hash is not null $$;

/* Accounts: guests, owners and businesses of the site, and referral partners, found by name, email, phone or stay number. And who looked lately. */
create function app.s_accounts(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare q text := nullif(lower(btrim(left(p ->> 'q', 80))), ''); v_digits text := regexp_replace(coalesce(p ->> 'q', ''), '\D', '', 'g'); v_like text; v_id uuid := nullif(p ->> 'id', '')::uuid; v_partner uuid := nullif(p ->> 'partner', '')::uuid;
begin
  v_like := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return jsonb_build_object(
    'people', (select coalesce(jsonb_agg(app.account_row(c) order by c.created_at desc), '[]'::jsonb) from (select x.* from app.customer x where x.deleted_at is null and v_partner is null and (x.id = v_id or v_id is null and (q is null or lower(concat_ws(' ', x.name, x.email)) like v_like or length(v_digits) >= 4 and x.phone like '%' || v_digits || '%' or exists (select from app.booking k where k.customer_id = x.id and lower(k.number) = q)))
        order by x.created_at desc limit 40) c),
    'partners', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'email', x.email, 'phone', x.phone, 'status', x.status) order by x.created_at desc), '[]'::jsonb) from (select * from app.partner y where v_id is null and (y.id = v_partner or v_partner is null and q is not null and lower(concat_ws(' ', y.name, y.business, y.email)) like v_like) order by y.created_at desc limit 20) x),
    'looks', (select coalesce(jsonb_agg(jsonb_build_object('by', (select name from app.staff where id = w.staff_id), 'what', app.view_words(w), 'at', w.started_at, 'until', least(w.expires_at, w.ended_at), 'open', w.expires_at > now() and w.ended_at is null) order by w.started_at desc), '[]'::jsonb) from (select * from app.account_view order by started_at desc limit 20) w),
    'minutes', least(60, greatest(1, coalesce(app.setting_int('view_as_minutes'), 15))));
end $$;
create function app.account_row(c app.customer) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'email', c.email, 'phone', c.phone, 'proven', c.email_verified, 'since', c.created_at, 'kind', case when o.id is not null then 'owner' when exists (select from app.supply_business b where b.customer_id = c.id and b.status <> 'removed') then 'business' else 'guest' end,
    'owner_id', o.id, 'stays', (select count(*) from app.booking k where k.customer_id = c.id and not k.is_placeholder), 'last_id', (select k.id from app.booking k where k.customer_id = c.id and not k.is_placeholder order by k.placed_at desc nulls last limit 1))
  from (select 1) one left join app.owner o on o.customer_id = c.id $$;

do $$ declare f regprocedure; begin
  foreach f in array array['app.view_open(text)', 'app.view_only()', 'app.viewing()', 'app.unless_viewing(text)', 'app.role_of(app.staff)', 'app.door_view(text, uuid, text, text, text, jsonb)', 'app.view_words(app.account_view)', 'app.d_view_start(jsonb)', 'app.d_view_end(jsonb)', 'app.view_state(text)', 'app.s_accounts(jsonb)', 'app.account_row(app.customer)']::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated', f); execute format('grant execute on function %s to service_role', f);
  end loop; end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'admin_read:kpis' then return app.s_kpis(p);$o$, $n$    when 'admin_read:kpis' then return app.s_kpis(p);
    when 'admin_read:accounts' then return app.s_accounts(p);
    when 'admin_do:view_start' then return app.d_view_start(p);
    when 'admin_do:view_end' then return app.d_view_end(p);$n$);

update app.schema_marker set version = 290, applied_at = now();
