-- Reference platform release 50, ported to BOOOK: card payments off means e-Transfer (hotfix 3650, 3710), expenses say
-- whose money paid (3720), one photo look with no step that loops (3700, 3701) and owners sign before any property goes
-- live (3800). Changed for BOOOK: the expenses are the property expenses Operations and Finance record; the owner's
-- documents are the management agreement, sent at approval for every property and filled in from the owner's profile.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare v_def text := pg_get_functiondef(p_sig);
begin
  if position(p_old in v_def) = 0 then raise exception 'patch_fn: text not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(v_def, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ card payments off: the e-Transfer email
-- starts as the public desk address (an Admin changes it in Settings to the bank's e-Transfer address)
insert into app.setting (key, value, label, is_public)
select 'etransfer_email', coalesce((select value from app.setting where key = 'contact_email'), '""'::jsonb), 'Interac e-Transfer email shown on an offer while card payments are off', true
on conflict (key) do nothing;

-- ------------------------------------------------------------------ expenses: whose money paid
-- "My own money": BOOOK owes the person who paid; Finance pays it back or declines it with the reason, and the person
-- is told either way. "Company card or cash": nothing is owed. Expenses recorded before this were company money.
alter table app.owner_expense
  add column paid_with        text not null default 'company' check (paid_with in ('own', 'company')),
  add column reimburse_status text check (reimburse_status in ('owed', 'paid', 'declined')),
  add column reimburse_note   text check (length(reimburse_note) <= 300),
  add column reimbursed_by    uuid references app.staff (id) on delete set null,
  add column reimbursed_at    timestamptz,
  add constraint owner_expense_reimburse check ((paid_with = 'own') = (reimburse_status is not null));
create index owner_expense_owed on app.owner_expense (created_at) where reimburse_status = 'owed';
create index owner_expense_reimbursed_by on app.owner_expense (reimbursed_by);

select pg_temp.patch_fn('app.d_expense_add(jsonb)'::regprocedure,
  $o$  if coalesce(p ->> 'category', '') not in ('repair', 'supplies', 'cleaning', 'utilities', 'furnishing', 'other') then raise exception 'Pick what kind of expense it is.'; end if;$o$,
  $n$  if coalesce(p ->> 'category', '') not in ('repair', 'supplies', 'cleaning', 'utilities', 'furnishing', 'other') then raise exception 'Pick what kind of expense it is.'; end if;
  if coalesce(p ->> 'paid_with', '') not in ('own', 'company') then raise exception 'Choose whose money paid: your own (we pay you back) or the company card or cash.'; end if;$n$);
select pg_temp.patch_fn('app.d_expense_add(jsonb)'::regprocedure,
  $o$  insert into app.owner_expense (listing_id, owner_id, spent_on, amount_cents, category, note, charge_owner, created_by)
  values (l.id, l.owner_id, coalesce(nullif(p ->> 'spent_on', '')::date, current_date), v_cents, p ->> 'category', left(trim(p ->> 'note'), 500), v_charge and l.owner_id is not null, app.me()) returning id into v;$o$,
  $n$  insert into app.owner_expense (listing_id, owner_id, spent_on, amount_cents, category, note, charge_owner, created_by, paid_with, reimburse_status)
  values (l.id, l.owner_id, coalesce(nullif(p ->> 'spent_on', '')::date, current_date), v_cents, p ->> 'category', left(trim(p ->> 'note'), 500), v_charge and l.owner_id is not null, app.me(),
          p ->> 'paid_with', case when p ->> 'paid_with' = 'own' then 'owed' end) returning id into v;
  if p ->> 'paid_with' = 'own' then
    perform app.todo_open('reimbursement', 'Pay back ' || coalesce((select name from app.staff where id = app.me()), 'a staff member') || ': ' || app.money(v_cents),
      l.title || ': ' || left(trim(p ->> 'note'), 200) || '. Paid with their own money.', 'finance', '/staff/expenses?owed=1', 'reimbursement:' || v, 2);
  end if;$n$);

-- Finance pays back what is owed (recorded as paid, by bank transfer or on the payroll) or declines it with the reason.
create function app.d_reimbursement_decide(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare e app.owner_expense; v_reason text := nullif(trim(p ->> 'reason'), ''); v_paid boolean := p ->> 'decision' = 'paid';
begin
  perform app.need_role('finance');
  if coalesce(p ->> 'decision', '') not in ('paid', 'declined') then raise exception 'Choose to pay it back or to decline it.'; end if;
  if not v_paid and (v_reason is null or length(v_reason) < 3) then raise exception 'Say why it is declined. The person reads it.'; end if;
  select * into e from app.owner_expense where id = (p ->> 'id')::uuid for update;
  if not found or e.reimburse_status is null then raise exception 'That expense was not found.'; end if;
  if e.reimburse_status <> 'owed' then raise exception 'That expense was already decided.'; end if;
  if e.created_by = app.me() and current_setting('app.staff_role', true) <> 'admin' then raise exception 'Someone else in Finance decides your own expense.'; end if;
  update app.owner_expense set reimburse_status = case when v_paid then 'paid' else 'declined' end, reimburse_note = left(v_reason, 300), reimbursed_by = app.me(), reimbursed_at = now() where id = e.id;
  update app.todo set done_at = now(), closed_note = case when v_paid then 'Paid back' else 'Declined' end where ref = 'reimbursement:' || e.id and done_at is null;
  perform app.staff_tell(e.created_by,
    case when v_paid then 'Paid back: ' || app.money(e.amount_cents) else 'Not paid back: ' || app.money(e.amount_cents) end,
    case when v_paid then 'Finance paid back the expense you paid with your own money' || coalesce(' (' || v_reason || ')', '') || '.'
         else 'Finance declined the expense you paid with your own money: ' || v_reason end,
    '/staff/expenses', 'reimbursement:' || e.id || ':' || case when v_paid then 'paid' else 'declined' end);
  perform app.activity_add(case when v_paid then 'paid' else 'declined' end, 'listing', e.listing_id::text, 'Pay back ' || app.money(e.amount_cents) || case when v_paid then ': paid' else ': declined' end, '/staff/expenses', app.me());
  perform app.live_bump(array['statements', 'todos']);
  return jsonb_build_object('id', e.id, 'status', case when v_paid then 'paid' else 'declined' end);
end $$;

create or replace function app.s_expenses(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'listing', l.title, 'owner', (select c.name from app.owner o join app.customer c on c.id = o.customer_id where o.id = e.owner_id),
        'spent_on', e.spent_on, 'amount_cents', e.amount_cents, 'category', e.category, 'note', e.note, 'charge_owner', e.charge_owner, 'status', e.status, 'by', (select name from app.staff where id = e.created_by),
        'paid_with', e.paid_with, 'reimburse_status', e.reimburse_status, 'reimburse_note', e.reimburse_note, 'mine', e.created_by = app.me()) order by e.created_at desc), '[]'::jsonb)
      from (select * from app.owner_expense order by created_at desc limit 200) e join app.listing l on l.id = e.listing_id),
    'owed', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'listing', l.title, 'by', s.name, 'spent_on', e.spent_on, 'amount_cents', e.amount_cents, 'note', e.note, 'mine', e.created_by = app.me())
        order by e.created_at), '[]'::jsonb)
      from app.owner_expense e join app.listing l on l.id = e.listing_id left join app.staff s on s.id = e.created_by
      where e.reimburse_status = 'owed' and (current_setting('app.staff_role', true) in ('finance', 'admin') or current_setting('app.staff_owner', true) = 'true' or e.created_by = app.me())),
    'listings', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'owned', l.owner_id is not null) order by l.title), '[]'::jsonb) from app.listing l where not l.is_sample and l.category = 'property')) $$;

-- the hub's Admin inbox lists what is owed (it moves money, so it is decided here, in the portal)
select pg_temp.patch_fn('app.internal_approvals()'::regprocedure,
  $o$    limit 200) q(x)$o$,
  $n$    union all
    select jsonb_build_object('id', 'reimbursement:' || e.id, 'kind', 'reimbursement', 'title', 'Pay back ' || coalesce(s.name, 'staff') || ' for ' || l.title, 'detail', left(e.note, 280),
             'amount_cents', e.amount_cents, 'currency', 'CAD', 'money', true, 'decide', 'portal', 'role', 'finance', 'requested_by', s.name,
             'url', '/staff/expenses?owed=1', 'raised_at', e.created_at, 'due_at', null)
      from app.owner_expense e join app.listing l on l.id = e.listing_id left join app.staff s on s.id = e.created_by where e.reimburse_status = 'owed'
    limit 200) q(x)$n$);
select pg_temp.patch_fn('app.internal_approval_decide(uuid,text,boolean,text,text)'::regprocedure, $o$    when 'other', 'refund' then perform app._hub_money();$o$,
  $n$    when 'other', 'refund', 'reimbursement' then perform app._hub_money();$n$);

-- ------------------------------------------------------------------ photos: one look, no step that loops
-- A photo the job took and never answered (the process stopped) was taken again for ever. Now each take counts; after
-- three the photo is flagged "failed" with the reason and Operations get a To do, and the rest of the queue goes on.
alter table app.listing_photo add column std_tries integer not null default 0 check (std_tries >= 0);
create or replace function app.photo_std_take(p_limit integer default 5) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb; v_cfg jsonb := coalesce(app.setting('photo_standard'), '{}'::jsonb); r record;
begin
  if not coalesce((v_cfg ->> 'on')::boolean, true) then return '[]'::jsonb; end if;
  -- taken three times and never finished: flagged, never taken again until someone asks for it again
  for r in update app.listing_photo f set std_status = 'failed', std_error = 'The photo did not finish in time three times. Try a smaller photo, or Standardise again.', std_at = now()
           where f.std_status = 'working' and f.std_at < now() - interval '15 minutes' and f.std_tries >= 3 returning f.id, f.listing_id loop
    perform app.todo_open('photo_failed', 'A listing photo could not be standardised', (select title from app.listing where id = r.listing_id) || ': it did not finish three times.',
      'operations', '/staff/owners/listing/' || r.listing_id, 'photo_failed:' || r.id, 3);
  end loop;
  with c as (update app.listing_photo f set std_status = 'working', std_at = now(), std_tries = f.std_tries + 1 where f.id in (
      select id from app.listing_photo where std_status = 'queued' or (std_status = 'working' and std_at < now() - interval '15 minutes' and std_tries < 3)
      order by created_at limit greatest(1, least(coalesce(p_limit, 5), 20)) for update skip locked) returning f.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'key', c.storage_key, 'listing_id', c.listing_id)), '[]'::jsonb) into v from c;
  return jsonb_build_object('photos', v, 'width', coalesce((v_cfg ->> 'width')::integer, 1600), 'height', coalesce((v_cfg ->> 'height')::integer, 1200), 'quality', coalesce((v_cfg ->> 'quality')::integer, 82));
end $$;
-- "Standardise again" starts the tries again
select pg_temp.patch_fn('app.photo_change(uuid,uuid,text)'::regprocedure,
  $o$update app.listing_photo set std_status = case p_action when 'original' then 'original' else 'queued' end, std_error = null where id = p_photo and listing_id = p_listing;$o$,
  $n$update app.listing_photo set std_status = case p_action when 'original' then 'original' else 'queued' end, std_error = null, std_tries = 0 where id = p_photo and listing_id = p_listing;$n$);

-- Guests see one look: only photos made to the standard (or ones someone chose to keep as they are), never a raw upload
-- next to standard ones. A property whose photos are still being made shows one "Photos coming soon" picture. The
-- cards, the property page, the home and area pages and the feeds all read listing.images, so they agree.
create or replace function app.listing_photos_sync() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare v_listing uuid := coalesce(new.listing_id, old.listing_id); v jsonb; v_any boolean;
begin
  select coalesce(jsonb_agg('/api/photos/' || p.id order by p.is_cover desc, p.sort, p.created_at) filter (where p.std_status in ('done', 'original')), '[]'::jsonb), count(*) > 0
    into v, v_any from app.listing_photo p where p.listing_id = v_listing;
  update app.listing set images = case when jsonb_array_length(v) = 0 and v_any then '["/studio/coming-soon.jpg"]'::jsonb else v end where id = v_listing;
  return null;
end $$;
update app.listing l set images = x.v from (
  select p.listing_id, case when count(*) filter (where p.std_status in ('done', 'original')) = 0 then '["/studio/coming-soon.jpg"]'::jsonb
    else jsonb_agg('/api/photos/' || p.id order by p.is_cover desc, p.sort, p.created_at) filter (where p.std_status in ('done', 'original')) end as v
  from app.listing_photo p group by p.listing_id) x where x.listing_id = l.id;

-- ------------------------------------------------------------------ owners sign first
-- The management agreement for every property is sent the moment an owner is approved, filled in from the profile (the
-- owner's name, the default fee), so the owner signs before any property is reviewed; a property still goes live only
-- once it is signed (listing_blockers). Sales or customer service send a reminder in one tap.
select pg_temp.patch_fn('app.d_owner_approve(jsonb)'::regprocedure,
  $o$  perform app.live_bump(array['owners', 'leads']);
  return jsonb_build_object('id', o.id, 'email', c.email, 'name', c.name, 'token', v_token);$o$,
  $n$  perform app.d_agreement_send(jsonb_build_object('owner_id', o.id));
  perform app.live_bump(array['owners', 'leads']);
  return jsonb_build_object('id', o.id, 'email', c.email, 'name', c.name, 'token', v_token);$n$);
select pg_temp.patch_fn('app.d_owner_approve(jsonb)'::regprocedure,
  $o$'Sign in to add your property, sign the management agreement and set up your payouts.'$o$,
  $n$'Sign your management agreement first (it is filled in from your profile), then add your property and set up your payouts.'$n$);

create function app.d_agreement_remind(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare a app.party_agreement; o app.owner; v_title text;
begin
  perform app.need_role('sales', 'guest_support');
  select * into o from app.owner where id = (p ->> 'owner_id')::uuid;
  if not found or o.status = 'ended' then raise exception 'That owner was not found.'; end if;
  select * into a from app.party_agreement where owner_id = o.id and status = 'sent' order by sent_at desc limit 1;
  if not found then raise exception 'Nothing is waiting for this owner''s signature.'; end if;
  v_title := coalesce((select title from app.listing where id = a.listing_id), 'all your properties');
  perform app.notice_add(o.customer_id, null, 'owner_agreement_ready', 'Your management agreement is waiting for your signature',
    'Sign it in your owner account for ' || v_title || '. Your property goes live only once it is signed. It takes two minutes.', '/owner/agreements/' || a.token, false,
    jsonb_build_object('place', v_title), 'agreement_remind:' || a.id || ':' || to_char(now() at time zone 'America/Toronto', 'YYYY-MM-DD'));
  perform app.activity_add('reminded', 'owner', o.id::text, 'Reminder to sign the management agreement', '/staff/owners/' || o.id, app.me());
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ Book instantly or Request to book (3900)
-- On a property with instant book the guest chooses: Book instantly (the offer comes at once when the nights are free,
-- then sign and pay) or Request to book (Guest support answers first). A Book instantly whose nights are taken goes as a
-- request and says why. Requests waiting for an answer are listed in the hub's Admin inbox (decided here).
alter table app.booking
  add column book_choice      text check (book_choice in ('instant', 'request')),
  add column book_choice_note text check (length(book_choice_note) <= 300);
select pg_temp.patch_fn('app.capture(jsonb,text,text)'::regprocedure,
  $o$      if v_listing.instant_book and jsonb_array_length(v_conflicts) = 0 then$o$,
  $n$      if v_listing.instant_book then
        update app.booking set book_choice = case when p ->> 'how' = 'request' then 'request' else 'instant' end,
          book_choice_note = case when coalesce(p ->> 'how', 'instant') <> 'request' and jsonb_array_length(v_conflicts) > 0
            then 'Asked to book instantly, but some nights are taken: sent as a request so we can suggest the closest free dates.' end
        where id = v_booking.id;
      end if;
      if v_listing.instant_book and jsonb_array_length(v_conflicts) = 0 and coalesce(p ->> 'how', 'instant') <> 'request' then$n$);
select pg_temp.patch_fn('app.internal_approvals()'::regprocedure,
  $o$      from app.owner_expense e join app.listing l on l.id = e.listing_id left join app.staff s on s.id = e.created_by where e.reimburse_status = 'owed'$o$,
  $n$      from app.owner_expense e join app.listing l on l.id = e.listing_id left join app.staff s on s.id = e.created_by where e.reimburse_status = 'owed'
    union all
    select jsonb_build_object('id', 'booking_request:' || k.id, 'kind', 'booking_request', 'title', 'Stay request ' || k.number || ' for ' || l.title,
             'detail', coalesce(k.book_choice_note, to_char(k.check_in, 'FMMon FMDD') || ' to ' || to_char(k.check_out, 'FMMon FMDD') || ', ' || k.guests || ' guests'),
             'amount_cents', null, 'currency', null, 'money', false, 'decide', 'portal', 'role', 'guest_support', 'requested_by', 'Guest',
             'url', '/staff/requests/' || k.id, 'raised_at', k.placed_at, 'due_at', null)
      from app.booking k join app.listing l on l.id = k.listing_id where k.status = 'requested'$n$);
select pg_temp.patch_fn('app.internal_approval_decide(uuid,text,boolean,text,text)'::regprocedure, $o$    when 'other', 'refund', 'reimbursement' then perform app._hub_money();$o$,
  $n$    when 'other', 'refund', 'reimbursement' then perform app._hub_money();
    when 'booking_request' then raise exception 'A stay request is answered with an offer, in this business''s portal.' using errcode = 'P0001';$n$);

select pg_temp.patch_fn('app.s_request(jsonb)'::regprocedure,
  $o$  select jsonb_build_object('id', k.id, 'number', k.number,$o$,
  $n$  select jsonb_build_object('book_choice', k.book_choice, 'book_choice_note', k.book_choice_note) || jsonb_build_object('id', k.id, 'number', k.number,$n$);

-- ------------------------------------------------------------------ the door
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_do:expense_void'' then return app.d_expense_void(p);', 'when ''staff_do:expense_void'' then return app.d_expense_void(p);
    when ''staff_do:reimbursement_decide'' then return app.d_reimbursement_decide(p);
    when ''staff_do:agreement_remind'' then return app.d_agreement_remind(p);');

do $$
declare f text;
begin
  foreach f in array array['app.d_reimbursement_decide(jsonb)', 'app.d_agreement_remind(jsonb)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

update app.schema_marker set version = 48, applied_at = now();
