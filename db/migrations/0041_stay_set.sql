-- The stay set (owner port list 2026-11-20, the Boook part): guest charges adapted to a property, each with its
-- evidence and a dispute kit; check-in and check-out photos and the cleaner checklist as evidence; deposit holds kept
-- up to 30 days after check-out (renewed at the card provider before they lapse); charges shared with owners at each
-- owner's split; cleaner tips (10, 15, 20 percent or custom) split between the salesperson and the cleaner; listing
-- photos brought to one standard.
-- New build for this business (the generic rental set of the reference platform's release 48, re-written for stays):
-- no source row covers property charges, see docs/changes/r48-migrations.md.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare v_def text := pg_get_functiondef(p_sig);
begin
  if position(p_old in v_def) = 0 then raise exception 'patch_fn: text not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(v_def, p_old, p_new);
end $$;

insert into app.setting (key, value, label, is_public) values
  ('deposit_hold_days', '30', 'Deposit holds: days after check-out a hold may be kept while charges can still arrive (it is let go sooner when the place is fine)', false),
  ('deposit_reauth_days', '6', 'Deposit holds: renew a hold at the card provider after this many days, so it never lapses while it is still needed', false),
  ('charge_answer_days', '3', 'Charges: days the guest has to answer a charge before Finance decides', false),
  ('tips', '{"on": true, "choices": [10, 15, 20], "sales_pct": 50, "max_cents": 50000, "days": 14}', 'Cleaner tips: on, the percent buttons, the salesperson''s share in percent, the largest tip and the days after check-out a tip can be left', false),
  ('photo_standard', '{"on": true, "width": 1600, "height": 1200, "quality": 82}', 'Listing photos: brought to one size and look (4:3, colour and light levelled, location data removed)', false),
  ('turnover_checks', '[{"item": "Keys, fobs and remotes all returned", "charge": "keys"}, {"item": "No smoke or vape smell, no ash", "charge": "smoking"}, {"item": "No sign of a party or of more guests than booked", "charge": "party"}, {"item": "Normal cleaning was enough (no extra cleaning)", "charge": "cleaning"}]',
   'Turnovers: checklist lines that record evidence; a problem on one proposes the charge named', false)
on conflict (key) do nothing;

-- ------------------------------------------------------------------ charge types
create table app.charge_type (
  code          text primary key check (code ~ '^[a-z][a-z_]{2,29}$'),
  label         text not null check (length(label) between 3 and 60),
  help          text not null check (length(help) between 10 and 300),
  default_cents integer check (default_cents > 0),
  unit          text not null default 'once' check (unit in ('once', 'hour', 'guest_night')),
  evidence      text[] not null check (evidence <@ array['checkin_photo', 'checkout_photo', 'checklist', 'timeline', 'document', 'upload'] and cardinality(evidence) >= 1),
  owner_pct     numeric(5, 2) check (owner_pct between 0 and 100),   -- empty: shared like the nights (the owner's split)
  sort          integer not null,
  active        boolean not null default true
);
alter table app.charge_type enable row level security;
revoke all on app.charge_type from public, anon, authenticated;
insert into app.charge_type (code, label, help, default_cents, unit, evidence, owner_pct, sort) values
  ('damage', 'Damage', 'Something in the place was broken or damaged during the stay. The check-in and check-out photos show the difference.', null, 'once', array['checkout_photo'], 100, 10),
  ('smoking', 'Smoking', 'Smoke or vape smell, ash or burns inside, where smoking is not allowed. Covers the deep clean and airing out.', 25000, 'once', array['checklist', 'checkout_photo'], 50, 20),
  ('cleaning', 'Extra cleaning', 'The place was left much dirtier than normal use and needed cleaning beyond the usual turnover.', 15000, 'once', array['checklist', 'checkout_photo'], 0, 30),
  ('keys', 'Keys not returned', 'Keys, fobs or remotes were not left at check-out. Covers new keys or a lock change.', 15000, 'once', array['checklist', 'timeline'], 100, 40),
  ('late_check_out', 'Overstay', 'The guests stayed past the check-out time. Charged for each hour started past the time.', 5000, 'hour', array['timeline'], null, 50),
  ('guests', 'Unauthorised guests', 'More people stayed than the booking allows. Charged for each extra guest for each night.', 5000, 'guest_night', array['timeline', 'upload'], null, 60),
  ('party', 'Party or event', 'A party or event was held, which the house rules do not allow. Covers the extra cleaning and the neighbours'' complaints.', 50000, 'once', array['checklist', 'upload'], 50, 70),
  ('other', 'Something else', 'Anything the other types do not cover. Add a photo or a document.', null, 'once', array['upload'], 100, 900);

-- ------------------------------------------------------------------ a charge: typed, numbered, answered, with evidence
create sequence app.charge_number start 1001;
alter table app.stay_charge drop constraint stay_charge_kind_check;
alter table app.stay_charge add constraint stay_charge_kind_fkey foreign key (kind) references app.charge_type (code);
create index stay_charge_kind on app.stay_charge (kind);
alter table app.stay_charge
  add column number        text unique,
  add column units         integer not null default 1 check (units between 1 and 500),
  add column answer_by     timestamptz,
  add column guest_answer  text check (length(guest_answer) <= 2000),
  add column guest_agrees  boolean,
  add column answered_at   timestamptz,
  add column collected_cents integer not null default 0 check (collected_cents >= 0),
  add column claim_id      uuid references app.stay_claim (id) on delete set null;
create index stay_charge_claim on app.stay_charge (claim_id);
update app.stay_charge set number = 'BKC-' || nextval('app.charge_number'), collected_cents = case when status = 'captured' then coalesce(amount_cents, 0) else 0 end;
alter table app.stay_charge alter column number set default ('BKC-' || nextval('app.charge_number')), alter column number set not null;

create table app.charge_evidence (
  id           uuid primary key default gen_random_uuid(),
  charge_id    uuid not null references app.stay_charge (id) on delete cascade,
  kind         text not null check (kind in ('checkin_photo', 'checkout_photo', 'checklist', 'timeline', 'document', 'upload', 'note')),
  source       text not null check (source in ('auto', 'guest', 'staff')),
  by_staff     uuid references app.staff (id) on delete set null,
  by_customer  uuid references app.customer (id) on delete set null,
  label        text not null check (length(label) between 2 and 200),
  detail       jsonb not null default '{}'::jsonb,
  file_id      uuid references app.stay_file (id) on delete set null,
  storage_key  text check (length(storage_key) between 8 and 300),
  content_type text check (content_type in ('image/jpeg', 'image/png', 'application/pdf')),
  created_at   timestamptz not null default now(),
  check ((kind in ('timeline', 'checklist', 'note')) = (storage_key is null))
);
create index charge_evidence_charge on app.charge_evidence (charge_id, created_at);
create index charge_evidence_file on app.charge_evidence (file_id);
create index charge_evidence_by_staff on app.charge_evidence (by_staff);
create index charge_evidence_by_customer on app.charge_evidence (by_customer);
create unique index charge_evidence_once on app.charge_evidence (charge_id, storage_key) where storage_key is not null;
alter table app.charge_evidence enable row level security;
revoke all on app.charge_evidence from public, anon, authenticated;
-- evidence is added, never changed
create function app.charge_evidence_frozen() returns trigger language plpgsql set search_path = app as $$
begin raise exception 'Evidence cannot be changed. Add a new item instead.'; end $$;
create trigger charge_evidence_frozen before update on app.charge_evidence for each row execute function app.charge_evidence_frozen();

-- check-in photos: the guest's own on arrival, beside the crew's photos from the turnover before the stay
alter table app.stay_file drop constraint stay_file_kind_check;
alter table app.stay_file add constraint stay_file_kind_check check (kind in ('checkout_photo', 'damage_photo', 'guest_id', 'arrival_photo', 'issue_photo', 'charge_upload'));

-- the turnover that made the place ready for this stay (the last one done at the place before check-in)
create function app.turnover_before(k app.booking) returns app.turnover language sql stable security definer set search_path = app as $$
  select t.* from app.turnover t join app.booking b on b.id = t.booking_id
  where t.listing_id = k.listing_id and t.status = 'done' and b.check_out <= k.check_in and t.booking_id <> k.id order by t.done_at desc limit 1 $$;

-- What can be gathered by itself: the timeline, the check-in photos (the turnover before and the guest's own), the
-- check-out photos and the cleaner's checklist of this stay's turnover.
create function app.charge_evidence_collect(p_charge uuid) returns integer language plpgsql security definer set search_path = app as $$
declare c app.stay_charge; k app.booking; t app.turnover; t0 app.turnover; n integer := 0; m integer;
begin
  select * into c from app.stay_charge where id = p_charge; select * into k from app.booking where id = c.booking_id;
  select * into t from app.turnover where booking_id = k.id; t0 := app.turnover_before(k);
  if not exists (select from app.charge_evidence where charge_id = c.id and kind = 'timeline') then
    insert into app.charge_evidence (charge_id, kind, source, label, detail) values (c.id, 'timeline', 'auto', 'Stay timeline from BOOOK''s records',
      jsonb_build_object('number', k.number, 'check_in', k.check_in, 'check_out', k.check_out, 'check_in_time', app.setting_text('check_in_time'), 'check_out_time', app.setting_text('check_out_time'),
        'guests_booked', k.guests, 'booked_at', k.placed_at, 'agreement_signed_at', k.signed_at, 'paid_at', k.paid_at, 'checked_in_at', k.checked_in_at, 'checked_out_at', k.checked_out_at,
        'turnover_started_at', t.started_at, 'turnover_done_at', t.done_at,
        'late_alerts', (select count(*) from app.booking_moment bm where bm.booking_id = k.id and bm.moment like 'late_check_out%'),
        'issues', (select coalesce(jsonb_agg(jsonb_build_object('category', i.category, 'at', i.created_at, 'on_arrival', i.on_arrival) order by i.created_at), '[]'::jsonb) from app.stay_issue i where i.booking_id = k.id)));
    n := n + 1;
  end if;
  if t.id is not null and t.status = 'done' and not exists (select from app.charge_evidence where charge_id = c.id and kind = 'checklist') then
    insert into app.charge_evidence (charge_id, kind, source, label, detail) values (c.id, 'checklist', 'auto', 'Cleaner checklist after the stay',
      jsonb_build_object('lines', t.checklist, 'by', (select name from app.staff where id = t.done_by), 'started_at', t.started_at, 'done_at', t.done_at, 'notes', t.notes, 'damage_found', t.damage_found));
    n := n + 1;
  end if;
  insert into app.charge_evidence (charge_id, kind, source, label, detail, file_id, storage_key, content_type)
    select c.id, x.kind, 'auto', x.label, jsonb_build_object('taken_at', f.created_at), f.id, f.storage_key, f.content_type
    from (select f.id, case when f.turnover_id = t0.id or f.kind in ('arrival_photo', 'issue_photo') then 'checkin_photo' else 'checkout_photo' end as kind,
            case when f.turnover_id = t0.id then 'Ready for the stay, crew photo' when f.kind = 'arrival_photo' then 'On arrival, guest photo' when f.kind = 'issue_photo' then 'Found on arrival, reported by the guest'
                 when f.kind = 'damage_photo' then 'After the stay, damage photo' else 'After the stay, crew photo' end as label
          from app.stay_file f where f.purged_at is null and f.content_type in ('image/jpeg', 'image/png')
            and ((t0.id is not null and f.turnover_id = t0.id) or (f.booking_id = k.id and f.kind in ('arrival_photo', 'checkout_photo', 'damage_photo'))
              or (f.booking_id = k.id and f.kind = 'issue_photo' and exists (select from app.stay_issue i where i.id = f.issue_id and i.on_arrival)))) x
    join app.stay_file f on f.id = x.id
    where not exists (select from app.charge_evidence e where e.charge_id = c.id and e.storage_key = f.storage_key)
    order by f.created_at;
  get diagnostics m = row_count;
  return n + m;
end $$;

create function app.charge_evidence_missing(p_charge uuid) returns text[] language sql stable security definer set search_path = app as $$
  select coalesce(array_agg(k order by k), '{}') from app.stay_charge c join app.charge_type t on t.code = c.kind, unnest(t.evidence) k
  where c.id = p_charge and not exists (select from app.charge_evidence e where e.charge_id = c.id
    and (e.kind = k or (k = 'upload' and e.kind in ('document', 'checkout_photo', 'checkin_photo') and e.source <> 'auto') or (k = 'document' and e.kind = 'upload' and e.content_type = 'application/pdf'))) $$;

create function app.charge_evidence_json(p_charge uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'source', e.source, 'label', e.label, 'detail', e.detail, 'file_id', e.file_id, 'key', e.storage_key, 'content_type', e.content_type, 'at', e.created_at)
    order by case e.kind when 'timeline' then 0 when 'checklist' then 1 when 'checkin_photo' then 2 when 'checkout_photo' then 3 else 4 end, e.created_at), '[]'::jsonb)
  from app.charge_evidence e where e.charge_id = p_charge $$;

create function app.charge_json(c app.stay_charge) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', c.id, 'number', c.number, 'kind', c.kind, 'kind_label', t.label, 'help', t.help, 'unit', t.unit, 'units', c.units, 'amount_cents', c.amount_cents, 'reason', c.reason,
    'status', c.status, 'created_at', c.created_at, 'answer_by', c.answer_by, 'guest_answer', c.guest_answer, 'guest_agrees', c.guest_agrees, 'answered_at', c.answered_at,
    'decided_at', c.decided_at, 'decision_note', c.decision_note, 'collected_cents', c.collected_cents, 'claim_id', c.claim_id,
    'evidence', app.charge_evidence_json(c.id), 'missing', to_jsonb(app.charge_evidence_missing(c.id)))
  from app.charge_type t where t.code = c.kind $$;

-- the amount of a charge from its type: the default per unit times the units, unless staff wrote an amount
create function app.charge_amount(p_kind text, p_units integer, p_cents integer) returns integer language sql stable security definer set search_path = app as $$
  select coalesce(p_cents, (select default_cents * greatest(coalesce(p_units, 1), 1) from app.charge_type where code = p_kind)) $$;

-- A charge is proposed: numbered, evidence gathered, the guest told with the evidence and the days to answer, Finance
-- given the To do. Used by staff, the turnover checklist and the overstay tick.
create function app.charge_open(p_booking uuid, p_kind text, p_units integer, p_cents integer, p_reason text, p_by uuid) returns uuid language plpgsql security definer set search_path = app as $$
declare k app.booking; c app.stay_charge; t app.charge_type; v_missing text[];
begin
  select * into k from app.booking where id = p_booking;
  select * into t from app.charge_type where code = p_kind and active;
  if t.code is null then raise exception 'Pick what the charge is for.'; end if;
  if exists (select from app.stay_charge x where x.booking_id = k.id and x.kind = p_kind and x.status = 'proposed') then raise exception 'A % charge is already open on this stay.', lower(t.label); end if;
  insert into app.stay_charge (booking_id, kind, units, amount_cents, reason, created_by, answer_by)
  values (k.id, p_kind, greatest(coalesce(p_units, 1), 1), app.charge_amount(p_kind, p_units, p_cents), left(btrim(p_reason), 500), p_by,
          now() + make_interval(days => coalesce((app.setting('charge_answer_days'))::integer, 3))) returning * into c;
  perform app.charge_evidence_collect(c.id);
  v_missing := app.charge_evidence_missing(c.id);
  perform app.todo_open('charge', 'Charge ' || c.number || ' (' || t.label || ') on ' || k.number || ' to decide', left(c.reason, 300), 'finance', '/staff/requests/' || k.id || '#charges', 'charge:' || c.id, 2, current_date);
  if cardinality(v_missing) > 0 then
    perform app.todo_open('charge_evidence', 'Charge ' || c.number || ' needs evidence: ' || array_to_string(v_missing, ', '), 'A charge cannot be taken while required evidence is missing.', 'operations', '/staff/requests/' || k.id || '#charges', 'charge-evidence:' || c.id, 1, current_date);
  end if;
  perform app.notice_add(k.customer_id, null, 'stay_charge_proposed', t.label || ' charge on stay ' || k.number,
    'We found ' || lower(t.label) || ' after your stay' || case when c.amount_cents is not null then ': ' || app.money(c.amount_cents) else '' end || '. The evidence is on your stay page. You can answer until ' || to_char(c.answer_by at time zone 'America/Toronto', 'FMMonth FMDD') || '.',
    '/account/stays/' || k.number || '#charges', true, jsonb_build_object('number', k.number, 'charge', c.number, 'kind', t.label, 'amount', app.money(c.amount_cents)), 'charge-proposed:' || c.id);
  perform app.activity_add('proposed', 'booking', k.id::text, 'Charge ' || c.number || ' (' || t.label || ') proposed on ' || k.number, '/staff/requests/' || k.id, p_by);
  perform app.live_bump(array['money', 'requests']);
  return c.id;
end $$;

create or replace function app.d_charge_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking; v uuid; v_cents integer := round(nullif(p ->> 'amount', '')::numeric * 100)::integer; v_units integer := nullif(p ->> 'units', '')::integer;
begin
  perform app.need_role('operations', 'guest_support', 'finance');
  select * into k from app.booking where id = (p ->> 'id')::uuid;
  if not found or k.status not in ('checked_in', 'checked_out', 'completed') then raise exception 'Charges after the stay are for a stay that has started.'; end if;
  if k.checked_out_at is not null and k.checked_out_at < now() - make_interval(days => coalesce((app.setting('deposit_hold_days'))::integer, 30)) then
    raise exception 'Charges can be opened up to % days after check-out.', coalesce((app.setting('deposit_hold_days'))::integer, 30); end if;
  if v_cents is not null and v_cents <= 0 then raise exception 'The amount must be more than zero.'; end if;
  if v_units is not null and (v_units < 1 or v_units > 500) then raise exception 'Write how many hours or guest nights (1 to 500).'; end if;
  if length(coalesce(trim(p ->> 'reason'), '')) < 3 then raise exception 'Give the reason the guest will read.'; end if;
  v := app.charge_open(k.id, coalesce(p ->> 'kind', ''), v_units, v_cents, p ->> 'reason', app.me());
  return jsonb_build_object('id', v, 'number', (select number from app.stay_charge where id = v), 'missing', to_jsonb(app.charge_evidence_missing(v)));
end $$;

-- evidence added by a person: the guest while the charge is open, or staff
create function app.charge_evidence_put(p_charge uuid, p_source text, p_staff uuid, p_customer uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare c app.stay_charge; v_kind text := coalesce(nullif(p ->> 'kind', ''), 'upload'); v_label text := btrim(left(coalesce(p ->> 'label', ''), 200)); e app.charge_evidence; v_file uuid;
begin
  select * into c from app.stay_charge where id = p_charge for update;
  if c.id is null or c.status <> 'proposed' then raise exception 'Evidence can be added while the charge is open.'; end if;
  if (select count(*) from app.charge_evidence where charge_id = c.id and source = p_source) >= 40 then raise exception 'That is the most evidence one side can add to a charge.'; end if;
  if p_source = 'guest' and v_kind not in ('upload', 'document', 'note') then v_kind := 'upload'; end if;
  if v_kind not in ('upload', 'document', 'note', 'checkin_photo', 'checkout_photo') then raise exception 'That kind of evidence is not known.'; end if;
  if v_kind = 'note' then
    if length(v_label) < 10 then raise exception 'Write the note in a sentence or two (at least 10 characters).'; end if;
    insert into app.charge_evidence (charge_id, kind, source, by_staff, by_customer, label) values (c.id, 'note', p_source, p_staff, p_customer, v_label) returning * into e;
  else
    if coalesce(p ->> 'key', '') !~ '^charges/BKC-[0-9]+/[0-9a-f-]{36}\.(jpg|png|pdf)$' then raise exception 'The file did not arrive. Try again.'; end if;
    if p ->> 'content_type' = 'application/pdf' and v_kind = 'upload' then v_kind := 'document'; end if;
    insert into app.stay_file (booking_id, kind, storage_key, content_type, bytes, by_staff, by_customer) values (c.booking_id, 'charge_upload', p ->> 'key', p ->> 'content_type', (p ->> 'bytes')::integer, p_staff, p_customer) returning id into v_file;
    insert into app.charge_evidence (charge_id, kind, source, by_staff, by_customer, label, file_id, storage_key, content_type)
    values (c.id, v_kind, p_source, p_staff, p_customer, case when length(v_label) >= 2 then v_label when p_source = 'guest' then 'The guest''s upload' else 'Staff upload' end, v_file, p ->> 'key', p ->> 'content_type') returning * into e;
  end if;
  if cardinality(app.charge_evidence_missing(c.id)) = 0 then update app.todo set done_at = now() where ref = 'charge-evidence:' || c.id and done_at is null; end if;
  perform app.live_bump(array['money', 'requests']);
  return jsonb_build_object('id', e.id, 'kind', e.kind, 'missing', to_jsonb(app.charge_evidence_missing(c.id)));
end $$;
create function app.d_charge_evidence(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
begin
  perform app.need_role('operations', 'guest_support', 'finance');
  return app.charge_evidence_put((p ->> 'charge_id')::uuid, 'staff', app.me(), null, p);
end $$;
-- the guest's answer: agree, or say why not (with their own photos or documents); once, while the charge is open
create function app.account_charge_answer(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare c app.stay_charge; k app.booking; v_who uuid := app.account_who(p_session); v_text text := btrim(coalesce(p ->> 'answer', ''));
begin
  select x.* into c from app.stay_charge x join app.booking b on b.id = x.booking_id where x.number = p ->> 'charge' and b.customer_id = v_who for update of x;
  if c.id is null then raise exception 'That charge was not found.'; end if;
  if c.status <> 'proposed' then raise exception 'This charge is already decided.'; end if;
  select * into k from app.booking where id = c.booking_id;
  if p ? 'key' then return app.charge_evidence_put(c.id, 'guest', null, v_who, p); end if;
  if c.answered_at is not null then raise exception 'Your answer is in. Add photos or documents if you have more.'; end if;
  if not coalesce((p ->> 'agree')::boolean, false) and length(v_text) < 20 then raise exception 'Say in a few sentences why the charge is not right (at least 20 characters).'; end if;
  update app.stay_charge set guest_agrees = coalesce((p ->> 'agree')::boolean, false), guest_answer = left(nullif(v_text, ''), 2000), answered_at = now() where id = c.id;
  perform app.alert_raise('damage_found', 'The guest answered charge ' || c.number || ' on ' || k.number, case when coalesce((p ->> 'agree')::boolean, false) then 'The guest agrees.' else left(v_text, 300) end, '/staff/requests/' || k.id || '#charges', 'charge-answer:' || c.id);
  perform app.activity_add('answered', 'booking', k.id::text, 'The guest answered charge ' || c.number, '/staff/requests/' || k.id, null);
  perform app.live_bump(array['money', 'requests']);
  return jsonb_build_object('ok', true);
end $$;
create function app.account_charge_upload_ok(p_session text, p_charge text) returns text language sql stable security definer set search_path = app as $$
  select c.number from app.stay_charge c join app.booking b on b.id = c.booking_id where c.number = p_charge and c.status = 'proposed' and b.customer_id = app.account_who(p_session) $$;

-- Finance decides. A charge needs its evidence, and the guest's answer or the end of the answer window. The hold pays
-- first; what the hold cannot cover becomes a claim sent to the guest (stay_claim). Nobody decides a charge they
-- proposed; above the limit only an Admin decides.
create or replace function app.d_charge_decide(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare c app.stay_charge; k app.booking; h app.payment; v_cents integer := round(nullif(p ->> 'amount', '')::numeric * 100)::integer; v_pay uuid; v_take integer; v_rest integer; v_claim uuid;
  v_admin boolean := current_setting('app.staff_role', true) = 'admin' or current_setting('app.staff_owner', true) = 'true'; t app.charge_type;
begin
  perform app.need_role('finance');
  select * into c from app.stay_charge where id = (p ->> 'charge_id')::uuid for update;
  if not found or c.status <> 'proposed' then raise exception 'That charge is already decided.'; end if;
  if c.created_by = app.me() and not v_admin then raise exception 'Someone else decides a charge you proposed.'; end if;
  select * into k from app.booking where id = c.booking_id; select * into t from app.charge_type where code = c.kind;
  if p ->> 'decision' = 'waive' then
    update app.stay_charge set status = 'waived', decided_by = app.me(), decided_at = now(), decision_note = left(nullif(trim(p ->> 'note'), ''), 500) where id = c.id;
    update app.todo set done_at = now() where ref in ('charge:' || c.id, 'charge-evidence:' || c.id) and done_at is null;
    update app.todo set done_at = now() where ref = 'damage:' || k.id and done_at is null and not exists (select from app.stay_charge x where x.booking_id = k.id and x.status = 'proposed');
    perform app.notice_add(k.customer_id, null, 'stay_charge_decided', 'Charge ' || c.number || ' was dropped', 'We looked at the ' || lower(t.label) || ' charge on stay ' || k.number || ' again and dropped it. Nothing is taken.',
      '/account/stays/' || k.number || '#charges', false, jsonb_build_object('number', k.number, 'charge', c.number), 'charge-decided:' || c.id);
    perform app.activity_add('waived', 'booking', k.id::text, 'Charge ' || c.number || ' waived on ' || k.number, '/staff/requests/' || k.id, app.me());
    perform app.live_bump(array['money', 'requests']);
    return jsonb_build_object('waived', true);
  end if;
  if p ->> 'decision' <> 'capture' then raise exception 'Choose to charge or to waive.'; end if;
  if cardinality(app.charge_evidence_missing(c.id)) > 0 then raise exception 'This charge cannot be taken yet. Evidence is missing: %.', array_to_string(app.charge_evidence_missing(c.id), ', '); end if;
  if c.answered_at is null and c.answer_by > now() then raise exception 'The guest can answer until %. Decide after that, or once they answer.', to_char(c.answer_by at time zone 'America/Toronto', 'FMMonth FMDD HH24:MI'); end if;
  v_cents := coalesce(v_cents, c.amount_cents);
  if v_cents is null or v_cents <= 0 then raise exception 'Set the amount to charge.'; end if;
  if v_cents > (app.setting('damage_capture_limit_cents'))::integer and not v_admin then raise exception 'Charges above % are decided by an Admin.', app.money((app.setting('damage_capture_limit_cents'))::integer); end if;
  select * into h from app.payment where booking_id = k.id and kind = 'deposit_hold' and status = 'held' order by created_at desc limit 1 for update;
  v_take := least(v_cents, coalesce(h.amount_cents, 0)); v_rest := v_cents - v_take;
  if v_take > 0 then
    update app.payment set status = 'captured', captured_cents = v_take, settled_at = now(), created_by = coalesce(created_by, app.me()) where id = h.id;
    insert into app.payment (booking_id, kind, method, amount_cents, status, provider, provider_ref, payment_intent, note, created_by, settled_at)
    values (k.id, 'extra', 'card', v_take, 'succeeded', h.provider, 'capture:' || h.id, h.payment_intent, left('Charge ' || c.number || ' from the deposit hold: ' || c.reason, 500), app.me(), now()) returning id into v_pay;
  end if;
  if v_rest > 0 then
    insert into app.stay_claim (booking_id, amount_cents, reason, status, created_by, note)
    values (k.id, v_rest, left('The rest of charge ' || c.number || ' (' || t.label || ') the deposit hold did not cover: ' || c.reason, 1000), 'draft', app.me(), 'From charge ' || c.number) returning id into v_claim;
    perform app.todo_open('claim', 'Send the claim for the rest of charge ' || c.number || ' on ' || k.number, app.money(v_rest) || ' was more than the hold.', 'finance', '/staff/requests/' || k.id || '#claims', 'claim:' || v_claim, 2, current_date);
  end if;
  update app.stay_charge set status = 'captured', amount_cents = v_cents, collected_cents = v_take, claim_id = v_claim, decided_by = app.me(), decided_at = now(), decision_note = left(nullif(trim(p ->> 'note'), ''), 500), payment_id = v_pay where id = c.id;
  update app.todo set done_at = now() where ref in ('charge:' || c.id, 'charge-evidence:' || c.id, 'damage:' || k.id, 'deposit:' || k.id) and done_at is null;
  perform app.notice_add(k.customer_id, null, 'stay_charge_decided', 'Charge ' || c.number || ': ' || app.money(v_cents), 'The ' || lower(t.label) || ' charge on stay ' || k.number || ' is ' || app.money(v_cents)
      || case when v_take > 0 then '. ' || app.money(v_take) || ' was taken from your deposit hold' else '' end || case when v_rest > 0 then '. We will send you a request for the other ' || app.money(v_rest) else '' end || '.',
    '/account/stays/' || k.number || '#charges', true, jsonb_build_object('number', k.number, 'charge', c.number, 'amount', app.money(v_cents)), 'charge-decided:' || c.id);
  perform app.activity_add('captured', 'booking', k.id::text, 'Charge ' || c.number || ': ' || app.money(v_cents) || ' on ' || k.number, '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['money', 'requests']);
  return app.booking_mail(k) || jsonb_build_object('provider', h.provider, 'payment_intent', h.payment_intent, 'capture_cents', v_take, 'amount', app.money(v_cents), 'hold', app.money(coalesce(h.amount_cents, 0)),
    'reason', c.reason, 'charge_id', c.id, 'rest_cents', v_rest, 'claim_id', v_claim, 'has_hold', h.id is not null);
end $$;

-- the dispute kit: everything about one charge, for the guest (contact details left out) or the team (with payments)
create function app.charge_kit(p_charge uuid, p_team boolean) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('charge', app.charge_json(c), 'made_at', now(), 'team', p_team,
    'stay', jsonb_build_object('number', k.number, 'listing', l.title, 'area', l.location_label, 'check_in', k.check_in, 'check_out', k.check_out, 'guests', k.guests, 'total_cents', k.total_cents,
      'signed_at', k.signed_at, 'paid_at', k.paid_at, 'checked_in_at', k.checked_in_at, 'checked_out_at', k.checked_out_at, 'guest', app.short_name(g.name),
      'house_rules', l.house_rules, 'agreement', (select left(s.document, 6000) from app.signature s where s.booking_id = k.id order by s.signed_at desc limit 1)),
    'team_facts', case when p_team then jsonb_build_object('guest_name', g.name, 'guest_email', g.email, 'decided_by', (select name from app.staff where id = c.decided_by), 'proposed_by', (select name from app.staff where id = c.created_by),
      'payments', (select coalesce(jsonb_agg(jsonb_build_object('kind', y.kind, 'status', y.status, 'amount_cents', y.amount_cents, 'captured_cents', y.captured_cents, 'ref', y.provider_ref, 'intent', y.payment_intent, 'at', y.settled_at) order by y.created_at), '[]'::jsonb) from app.payment y where y.booking_id = k.id)) end)
  from app.stay_charge c join app.booking k on k.id = c.booking_id join app.listing l on l.id = k.listing_id join app.customer g on g.id = k.customer_id where c.id = p_charge $$;
create function app.s_charge_kit(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app as $$
begin
  perform app.need_role('finance', 'guest_support', 'operations');
  return app.charge_kit((p ->> 'id')::uuid, true);
end $$;
create function app.account_charge_kit(p_session text, p_charge text) returns jsonb language sql stable security definer set search_path = app as $$
  select app.charge_kit(c.id, false) from app.stay_charge c join app.booking b on b.id = c.booking_id where c.number = p_charge and b.customer_id = app.account_who(p_session) $$;
-- an evidence file for the guest of the stay (photos of the place and their own uploads; never the ID or other files)
create function app.account_evidence_file(p_session text, p_evidence uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('key', e.storage_key, 'content_type', e.content_type) from app.charge_evidence e join app.stay_charge c on c.id = e.charge_id join app.booking b on b.id = c.booking_id
  where e.id = p_evidence and e.storage_key is not null and b.customer_id = app.account_who(p_session) $$;
create function app.s_evidence_file(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('key', e.storage_key, 'content_type', e.content_type) from app.charge_evidence e where e.id = (p ->> 'id')::uuid and e.storage_key is not null $$;

-- the guest's own photos on arrival (up to 30): evidence of how they found the place
create function app.account_checkin_photo(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking; v uuid;
begin
  select * into k from app.booking where number = p ->> 'number' and customer_id = app.account_who(p_session);
  if k.id is null then raise exception 'That stay was not found.'; end if;
  if k.status not in ('confirmed', 'checked_in') or k.check_in > (now() at time zone 'America/Toronto')::date then raise exception 'Arrival photos can be added from the check-in day until you check out.'; end if;
  if (select count(*) from app.stay_file where booking_id = k.id and kind = 'arrival_photo') >= 30 then raise exception 'That is 30 arrival photos already.'; end if;
  if coalesce(p ->> 'key', '') !~ ('^checkin/' || k.number || '/[0-9a-f-]{36}\.(jpg|png)$') then raise exception 'The photo did not arrive. Try again.'; end if;
  insert into app.stay_file (booking_id, kind, storage_key, content_type, bytes, by_customer) values (k.id, 'arrival_photo', p ->> 'key', p ->> 'content_type', (p ->> 'bytes')::integer, k.customer_id) returning id into v;
  return jsonb_build_object('id', v);
end $$;

-- staff read a stay's charges with their evidence (the stay page)
create function app.s_charges(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('charges', (select coalesce(jsonb_agg(app.charge_json(c) order by c.created_at desc), '[]'::jsonb) from app.stay_charge c where c.booking_id = (p ->> 'id')::uuid),
    'types', (select coalesce(jsonb_agg(jsonb_build_object('code', t.code, 'label', t.label, 'help', t.help, 'cents', t.default_cents, 'unit', t.unit, 'evidence', to_jsonb(t.evidence)) order by t.sort), '[]'::jsonb) from app.charge_type t where t.active),
    'hold', (select jsonb_build_object('amount_cents', y.amount_cents, 'status', y.status, 'placed_at', y.settled_at) from app.payment y where y.booking_id = (p ->> 'id')::uuid and y.kind = 'deposit_hold' order by y.created_at desc limit 1)) $$;

-- ------------------------------------------------------------------ the cleaner checklist as evidence
-- The checklist lines from Settings that carry a charge are added to every new turnover; the crew marks a line "a
-- problem" with a note, and finishing the turnover proposes the charge with the checklist and photos as its evidence.
create or replace function app.turnover_make(p_booking uuid) returns uuid language plpgsql security definer set search_path = app as $$
declare k app.booking; v uuid; v_list text[];
begin
  select * into k from app.booking where id = p_booking;
  select coalesce(nullif(l.turnover_checklist, '{}'), array(select jsonb_array_elements_text(app.setting('turnover_checklist')))) into v_list from app.listing l where l.id = k.listing_id;
  insert into app.turnover (booking_id, listing_id, due_at, checklist)
  values (k.id, k.listing_id, app.turnover_due(k.listing_id, k.check_out, k.id),
    (select coalesce(jsonb_agg(jsonb_build_object('item', i, 'done', false) order by n), '[]'::jsonb) from unnest(v_list) with ordinality as u(i, n))
    || (select coalesce(jsonb_agg(jsonb_build_object('item', c ->> 'item', 'done', false, 'charge', c ->> 'charge') order by n), '[]'::jsonb)
        from jsonb_array_elements(coalesce(app.setting('turnover_checks'), '[]'::jsonb)) with ordinality as u(c, n) where exists (select from app.charge_type t where t.code = c ->> 'charge' and t.active)))
  on conflict (booking_id) do nothing returning id into v;
  if v is not null then perform app.live_bump(array['turnovers']); end if;
  return v;
end $$;
update app.turnover t set checklist = t.checklist || (select coalesce(jsonb_agg(jsonb_build_object('item', c ->> 'item', 'done', false, 'charge', c ->> 'charge') order by n), '[]'::jsonb)
  from jsonb_array_elements(app.setting('turnover_checks')) with ordinality as u(c, n)) where t.status = 'open';

select pg_temp.patch_fn('app.d_turnover_check(jsonb)'::regprocedure,
  $o$  update app.turnover set checklist = jsonb_set(checklist, array[i::text, 'done'], to_jsonb(coalesce((p ->> 'done')::boolean, true))) where id = t.id;$o$,
  $n$  if coalesce((p ->> 'problem')::boolean, false) then
    if t.checklist -> i ->> 'charge' is null then raise exception 'That line cannot be marked a problem. Use the damage box for anything else.'; end if;
    if length(coalesce(btrim(p ->> 'note'), '')) < 5 then raise exception 'Say what you found (a few words).'; end if;
    update app.turnover set checklist = jsonb_set(checklist, array[i::text], (checklist -> i) || jsonb_build_object('done', true, 'problem', true, 'note', left(btrim(p ->> 'note'), 300), 'at', now())) where id = t.id;
  else
    update app.turnover set checklist = jsonb_set(checklist, array[i::text], ((checklist -> i) - 'problem' - 'note') || jsonb_build_object('done', coalesce((p ->> 'done')::boolean, true), 'at', now())) where id = t.id;
  end if;$n$);

select pg_temp.patch_fn('app.d_turnover_done(jsonb)'::regprocedure,
  $o$  perform app.activity_add('done', 'turnover', t.id::text,$o$,
  $n$  -- every problem line proposes its charge (once a stay and kind), with the checklist and photos as evidence
  declare x jsonb;
  begin
    for x in select e from jsonb_array_elements(t.checklist) e where (e ->> 'problem')::boolean and e ->> 'charge' is not null loop
      if not exists (select from app.stay_charge sc where sc.booking_id = k.id and sc.kind = x ->> 'charge' and sc.status = 'proposed') then
        perform app.charge_open(k.id, x ->> 'charge', 1, null, x ->> 'note', app.me());
      end if;
    end loop;
  end;
  -- the post-service link: the guest may thank the cleaner
  perform app.tip_invite(k.id);
  perform app.activity_add('done', 'turnover', t.id::text,$n$);
-- damage found at the turnover now goes through charge_open too (numbered, evidence, the guest told)
select pg_temp.patch_fn('app.d_turnover_done(jsonb)'::regprocedure,
  $o$    insert into app.stay_charge (booking_id, kind, reason, created_by) values (k.id, 'damage', left(v_note, 500), app.me());$o$,
  $n$    if not exists (select from app.stay_charge sc where sc.booking_id = k.id and sc.kind = 'damage' and sc.status = 'proposed') then perform app.charge_open(k.id, 'damage', 1, null, v_note, app.me()); end if;$n$);
-- overstay from the tick goes through charge_open with its hours
select pg_temp.patch_fn('app.tick_operations()'::regprocedure,
  $o$insert into app.stay_charge (booking_id, kind, amount_cents, reason) values (k.id, 'late_check_out', v_fee, 'Late check-out');$o$,
  $n$perform app.charge_open(k.id, 'late_check_out', 1, v_fee, 'The guests were still in after the check-out time.', null);$n$);

-- ------------------------------------------------------------------ deposits: kept up to 30 days, renewed before they lapse
-- A hold is let go by itself once the stay is out and no charge is open, after the turnover is done with no problem, or
-- at the latest deposit_hold_days after check-out. Finance can still let it go sooner.
create function app.deposits_to_release() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('payment_id', y.id, 'booking_id', k.id)), '[]'::jsonb)
  from app.payment y join app.booking k on k.id = y.booking_id
  where y.kind = 'deposit_hold' and y.status = 'held' and k.status in ('checked_out', 'completed', 'cancelled')
    and not exists (select from app.stay_charge c where c.booking_id = k.id and c.status = 'proposed')
    and (k.status = 'cancelled'
      or exists (select from app.turnover t where t.booking_id = k.id and t.status = 'done' and not t.damage_found and t.done_at < now() - interval '24 hours'
                 and not exists (select from jsonb_array_elements(t.checklist) e where (e ->> 'problem')::boolean))
      or k.checked_out_at < now() - make_interval(days => coalesce((app.setting('deposit_hold_days'))::integer, 30))) $$;
create function app.deposit_auto_release(p_payment uuid) returns jsonb language plpgsql security definer set search_path = app as $$
declare y app.payment; k app.booking;
begin
  update app.payment set status = 'released', settled_at = now(), note = left(coalesce(note || ' ', '') || 'Let go by itself: no charge open.', 500) where id = p_payment and kind = 'deposit_hold' and status = 'held' returning * into y;
  if not found then return null; end if;
  select * into k from app.booking where id = y.booking_id;
  update app.todo set done_at = now() where ref = 'deposit:' || k.id and done_at is null;
  perform app.activity_add('released', 'booking', k.id::text, 'Deposit hold let go on ' || k.number || ' (no charge open)', '/staff/requests/' || k.id, null);
  perform app.live_bump(array['money', 'requests']);
  return app.booking_mail(k) || jsonb_build_object('provider', y.provider, 'payment_intent', y.payment_intent, 'amount', app.money(y.amount_cents));
end $$;
-- holds older than deposit_reauth_days that are still needed are renewed (a new hold, then the old one let go)
create function app.deposits_reauth_due() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('payment_id', y.id, 'booking_id', k.id, 'number', k.number, 'amount_cents', y.amount_cents, 'provider', y.provider, 'payment_intent', y.payment_intent, 'customer', y.provider_customer)), '[]'::jsonb)
  from app.payment y join app.booking k on k.id = y.booking_id
  where y.kind = 'deposit_hold' and y.status = 'held' and y.settled_at < now() - make_interval(days => coalesce((app.setting('deposit_reauth_days'))::integer, 6))
    and k.status in ('confirmed', 'checked_in', 'checked_out', 'completed') $$;
create function app.deposit_renewed(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare y app.payment; v uuid;
begin
  select * into y from app.payment where id = (p ->> 'payment_id')::uuid and kind = 'deposit_hold' and status = 'held' for update;
  if not found then return null; end if;
  if not coalesce((p ->> 'ok')::boolean, false) then
    perform app.todo_open('deposit', 'The deposit hold on ' || (select number from app.booking where id = y.booking_id) || ' could not be renewed', 'Decide any charge before the hold lapses at the card provider.', 'finance', '/staff/requests/' || y.booking_id, 'reauth:' || y.id, 1, current_date);
    return jsonb_build_object('ok', false);
  end if;
  insert into app.payment (booking_id, kind, method, amount_cents, status, provider, provider_ref, payment_intent, provider_customer, note, settled_at)
  values (y.booking_id, 'deposit_hold', 'card', y.amount_cents, 'held', y.provider, p ->> 'ref', p ->> 'ref', y.provider_customer, 'Renewed hold', now()) returning id into v;
  update app.payment set status = 'released', note = left(coalesce(note || ' ', '') || 'Renewed by a new hold.', 500) where id = y.id;
  return jsonb_build_object('ok', true, 'id', v, 'old_intent', y.payment_intent);
end $$;
-- the place the stay used: the hold's card is kept on file for renewals
select pg_temp.patch_fn('app.deposit_result(jsonb)'::regprocedure,
  $o$values (k.id, 'deposit_hold', 'card', (p ->> 'amount_cents')::integer, case when v_ok then 'held' else 'failed' end, coalesce(p ->> 'provider', 'stripe'), p ->> 'ref', p ->> 'ref', left(p ->> 'error', 300), now());$o$,
  $n$values (k.id, 'deposit_hold', 'card', (p ->> 'amount_cents')::integer, case when v_ok then 'held' else 'failed' end, coalesce(p ->> 'provider', 'stripe'), p ->> 'ref', p ->> 'ref', left(p ->> 'error', 300), now());
  update app.payment set provider_customer = (select x.provider_customer from app.payment x where x.booking_id = k.id and x.kind = 'stay' and x.provider_customer is not null order by x.settled_at desc limit 1)
   where booking_id = k.id and kind = 'deposit_hold' and provider_ref = p ->> 'ref';$n$);

-- ------------------------------------------------------------------ owners: each charge shared at the type's split
-- owner_pct on the type, or (empty) the owner's own split of the nights. Damage stays 100% the owner's. A charge whose
-- rest became a claim counts only what the hold paid; the claim, once paid, is a charge of its own (0032).
select pg_temp.patch_fn('app.stay_split(uuid)'::regprocedure,
  $o$    v_damage := coalesce((select sum(amount_cents) from app.stay_charge where booking_id = k.id and kind = 'damage' and status = 'captured'), 0)::integer;$o$,
  $n$    v_damage := coalesce((select sum(round(case when c.claim_id is null then coalesce(c.amount_cents, 0) else c.collected_cents end * coalesce(t.owner_pct, 100 - app.owner_fee_pct(l.owner_id, l.id)) / 100.0)) from app.stay_charge c join app.charge_type t on t.code = c.kind where c.booking_id = k.id and c.status = 'captured'), 0)::integer;$n$);

-- ------------------------------------------------------------------ cleaner tips
alter table app.payment drop constraint payment_kind_check;
alter table app.payment add constraint payment_kind_check check (kind in ('stay', 'deposit_hold', 'extra', 'refund', 'tip'));
create table app.tip (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid not null references app.booking (id) on delete restrict,
  payment_id    uuid not null unique references app.payment (id) on delete restrict,
  amount_cents  integer not null check (amount_cents > 0),
  pct           integer check (pct between 1 and 100),
  note          text check (length(note) <= 300),
  status        text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  cleaner_id    uuid references app.staff (id) on delete set null,
  sales_id      uuid references app.staff (id) on delete set null,
  cleaner_cents integer not null default 0 check (cleaner_cents >= 0),
  sales_cents   integer not null default 0 check (sales_cents >= 0),
  created_at    timestamptz not null default now(),
  paid_at       timestamptz,
  check (status <> 'paid' or cleaner_cents + sales_cents = amount_cents)
);
create index tip_booking on app.tip (booking_id);
create index tip_cleaner on app.tip (cleaner_id, paid_at);
create index tip_sales on app.tip (sales_id, paid_at);
create unique index tip_one_paid on app.tip (booking_id) where status = 'paid';
alter table app.tip enable row level security;
revoke all on app.tip from public, anon, authenticated;
-- a tip share is paid with the next pay run (CAD lines) or recorded paid by Finance
create table app.tip_share (
  id              uuid primary key default gen_random_uuid(),
  tip_id          uuid not null references app.tip (id) on delete cascade,
  staff_id        uuid not null references app.staff (id) on delete restrict,
  role            text not null check (role in ('cleaner', 'sales')),
  cents           integer not null check (cents > 0),
  payroll_line_id uuid references app.payroll_line (id) on delete set null,
  paid_at         timestamptz,
  paid_ref        text check (length(paid_ref) <= 120),
  unique (tip_id, role)
);
create index tip_share_staff on app.tip_share (staff_id, paid_at);
create index tip_share_line on app.tip_share (payroll_line_id);
alter table app.tip_share enable row level security;
revoke all on app.tip_share from public, anon, authenticated;

-- who cleaned: the person who finished the turnover after the stay
create function app.tip_cleaner(p_booking uuid) returns uuid language sql stable security definer set search_path = app as $$
  select coalesce(t.done_by, t.assignee_staff_id) from app.turnover t where t.booking_id = p_booking and t.status = 'done' $$;
create function app.tip_state(k app.booking) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('open', coalesce((app.setting('tips') ->> 'on')::boolean, true) and app.tip_cleaner(k.id) is not null and k.status in ('checked_out', 'completed')
      and coalesce(k.checked_out_at, (k.check_out::timestamp at time zone 'America/Toronto')) > now() - make_interval(days => coalesce((app.setting('tips') ->> 'days')::integer, 14))
      and not exists (select from app.tip x where x.booking_id = k.id and x.status = 'paid'),
    'paid_cents', (select amount_cents from app.tip x where x.booking_id = k.id and x.status = 'paid'),
    'choices', coalesce(app.setting('tips') -> 'choices', '[10, 15, 20]'::jsonb), 'base_cents', coalesce((select (o.quote ->> 'nights_cents')::integer from app.offer o where o.booking_id = k.id and o.status = 'accepted' order by o.accepted_at desc nulls last limit 1), k.total_cents, 0),
    'cleaner', (select split_part(s.name, ' ', 1) from app.staff s where s.id = app.tip_cleaner(k.id))) $$;

-- the post-service link, once a stay: the guest may thank the cleaner from their stay page
create function app.tip_invite(p_booking uuid) returns void language plpgsql security definer set search_path = app as $$
declare k app.booking; v jsonb;
begin
  select * into k from app.booking where id = p_booking;
  v := app.tip_state(k);
  if not (v ->> 'open')::boolean or k.source = 'owner' then return; end if;
  perform app.notice_add(k.customer_id, null, 'tip_invite', 'Thank ' || coalesce(v ->> 'cleaner', 'your cleaner') || ' for getting the place ready',
    'If you liked how the place was looked after, you can leave a tip. All of it goes to our team.', '/account/stays/' || k.number || '#tip', false, jsonb_build_object('number', k.number), 'tip-invite:' || k.id);
end $$;

-- the guest picks 10/15/20 percent of the nights or writes an amount; a pending card payment is made for the server
create function app.account_tip_start(p_session text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare k app.booking; v_state jsonb; v_cents integer; v_pct integer := nullif(p ->> 'pct', '')::integer; y app.payment; v_tip uuid; v_cfg jsonb := coalesce(app.setting('tips'), '{}'::jsonb);
begin
  select * into k from app.booking where number = p ->> 'number' and customer_id = app.account_who(p_session);
  if k.id is null then raise exception 'That stay was not found.'; end if;
  v_state := app.tip_state(k);
  if not (v_state ->> 'open')::boolean then raise exception 'A tip can be left once the place is cleaned, for % days after check-out.', coalesce((v_cfg ->> 'days')::integer, 14); end if;
  if not app.rate_limit('tip:' || k.id, 10, interval '1 hour') then raise exception 'That is a lot of tries. Wait a moment and try again.'; end if;
  if v_pct is not null then
    if not (v_cfg -> 'choices') @> to_jsonb(v_pct) then raise exception 'Pick one of the amounts shown, or write your own.'; end if;
    v_cents := round((v_state ->> 'base_cents')::integer * v_pct / 100.0)::integer;
  else
    begin v_cents := round((p ->> 'amount')::numeric * 100)::integer; exception when others then v_cents := null; end;
  end if;
  if v_cents is null or v_cents < 100 then raise exception 'A tip starts at $1.'; end if;
  if v_cents > coalesce((v_cfg ->> 'max_cents')::integer, 50000) then raise exception 'The largest tip here is %.', app.money(coalesce((v_cfg ->> 'max_cents')::integer, 50000)); end if;
  delete from app.tip x where x.booking_id = k.id and x.status = 'pending' and x.created_at < now() - interval '1 hour';
  delete from app.payment x where x.booking_id = k.id and x.kind = 'tip' and x.status = 'pending' and not exists (select from app.tip t where t.payment_id = x.id);
  insert into app.payment (booking_id, kind, method, amount_cents, note) values (k.id, 'tip', 'card', v_cents, 'Tip for the cleaning team') returning * into y;
  insert into app.tip (booking_id, payment_id, amount_cents, pct, note) values (k.id, y.id, v_cents, v_pct, left(nullif(btrim(p ->> 'note'), ''), 300)) returning id into v_tip;
  return app.booking_mail(k) || jsonb_build_object('payment_id', y.id, 'tip_id', v_tip, 'amount_cents', v_cents, 'amount', app.money(v_cents));
end $$;

-- paid: split between the salesperson and the cleaner (sales_pct from Settings; all to the cleaner when no salesperson)
create function app.tip_paid(p_payment uuid) returns jsonb language plpgsql security definer set search_path = app as $$
declare x app.tip; k app.booking; v_cleaner uuid; v_sales uuid; v_sales_cents integer := 0; v_pct numeric := coalesce((app.setting('tips') ->> 'sales_pct')::numeric, 50);
begin
  select * into x from app.tip where payment_id = p_payment for update;
  if x.id is null or x.status = 'paid' then return null; end if;
  select * into k from app.booking where id = x.booking_id;
  v_cleaner := app.tip_cleaner(k.id);
  v_sales := (select s.id from app.staff s where s.id = k.sales_staff_id and s.active);
  if v_sales is not null and v_sales is distinct from v_cleaner then v_sales_cents := floor(x.amount_cents * v_pct / 100.0)::integer; end if;
  if v_cleaner is null then v_sales_cents := case when v_sales is null then 0 else x.amount_cents end; end if;
  update app.tip set status = 'paid', paid_at = now(), cleaner_id = v_cleaner, sales_id = v_sales, sales_cents = v_sales_cents, cleaner_cents = x.amount_cents - v_sales_cents where id = x.id;
  if v_cleaner is not null and x.amount_cents - v_sales_cents > 0 then
    insert into app.tip_share (tip_id, staff_id, role, cents) values (x.id, v_cleaner, 'cleaner', x.amount_cents - v_sales_cents);
    perform app.staff_tell(v_cleaner, 'You got a tip: ' || app.money(x.amount_cents - v_sales_cents), 'The guests of ' || k.number || ' thanked you for the clean. It is added to your next pay.', '/staff/pay', 'tip:' || x.id || ':cleaner');
  end if;
  if v_sales_cents > 0 then
    insert into app.tip_share (tip_id, staff_id, role, cents) values (x.id, v_sales, 'sales', v_sales_cents);
    perform app.staff_tell(v_sales, 'You got a tip share: ' || app.money(v_sales_cents), 'The guests of ' || k.number || ' left a tip. It is added to your next pay.', '/staff/pay', 'tip:' || x.id || ':sales');
  end if;
  if v_cleaner is null and v_sales is null then
    perform app.todo_open('tip', 'A tip on ' || k.number || ' has nobody to go to', 'Mark who cleaned the place, then record the tip.', 'operations', '/staff/requests/' || k.id, 'tip:' || x.id, 2, current_date);
  end if;
  perform app.notice_add(k.customer_id, null, 'tip_receipt', 'Thank you for your tip of ' || app.money(x.amount_cents), 'Your tip on stay ' || k.number || ' goes in full to our team.', '/account/stays/' || k.number, false,
    jsonb_build_object('number', k.number, 'amount', app.money(x.amount_cents)), 'tip-paid:' || x.id);
  perform app.activity_add('tipped', 'booking', k.id::text, 'Tip of ' || app.money(x.amount_cents) || ' on ' || k.number, '/staff/requests/' || k.id, null);
  return jsonb_build_object('tip_id', x.id, 'amount', app.money(x.amount_cents));
end $$;
-- a tip payment's provider event: never settles the stay
select pg_temp.patch_fn('app.payment_event(jsonb)'::regprocedure,
  $o$    update app.payment set status = 'succeeded', settled_at = now(), payment_intent = coalesce(p ->> 'payment_intent', payment_intent), provider_customer = coalesce(p ->> 'customer', provider_customer) where id = y.id;$o$,
  $n$    update app.payment set status = 'succeeded', settled_at = now(), payment_intent = coalesce(p ->> 'payment_intent', payment_intent), provider_customer = coalesce(p ->> 'customer', provider_customer) where id = y.id;
    if y.kind = 'tip' then perform app.tip_paid(y.id); return jsonb_build_object('seen', false, 'matched', true, 'tip', true); end if;$n$);
select pg_temp.patch_fn('app.payment_event(jsonb)'::regprocedure,
  $o$    if y.status = 'pending' then update app.payment set status = 'failed', settled_at = now() where id = y.id; end if;$o$,
  $n$    if y.status = 'pending' then update app.payment set status = 'failed', settled_at = now() where id = y.id; end if;
    if y.kind = 'tip' then update app.tip set status = 'failed' where payment_id = y.id and status = 'pending'; return jsonb_build_object('seen', false, 'matched', true, 'tip', true); end if;$n$);

-- tips join the next pay run on CAD lines (in-person staff); other shares are recorded paid by Finance
alter table app.payroll_line add column tip_cents integer not null default 0 check (tip_cents >= 0);
create or replace function app.payroll_line_total(l app.payroll_line) returns integer language sql immutable as $$
  select l.salary_cents + round(l.hours * l.hourly_cents)::integer + l.commission_cents + l.adjust_cents + l.tip_cents $$;
select pg_temp.patch_fn('app.payroll_refresh(uuid)'::regprocedure,
  $o$  update app.payroll_line l set total_cents = app.payroll_line_total(l) where l.run_id = r.id;$o$,
  $n$  insert into app.payroll_line (run_id, staff_id, currency)
    select distinct r.id, ts.staff_id, 'CAD' from app.tip_share ts join app.staff s on s.id = ts.staff_id where s.active and not s.owner and ts.paid_at is null and ts.payroll_line_id is null
  on conflict (run_id, staff_id) do nothing;
  update app.tip_share set payroll_line_id = null where payroll_line_id in (select id from app.payroll_line where run_id = r.id) and paid_at is null;
  update app.tip_share ts set payroll_line_id = l.id from app.payroll_line l where l.run_id = r.id and l.currency = 'CAD' and ts.staff_id = l.staff_id and ts.paid_at is null and ts.payroll_line_id is null;
  update app.payroll_line l set tip_cents = coalesce((select sum(cents) from app.tip_share ts where ts.payroll_line_id = l.id), 0)::integer where l.run_id = r.id;
  update app.payroll_line l set total_cents = app.payroll_line_total(l) where l.run_id = r.id;$n$);
select pg_temp.patch_fn('app.payroll_run_row(app.payroll_run)'::regprocedure, $o$'commission_cents', l.commission_cents,$o$, $n$'commission_cents', l.commission_cents, 'tip_cents', l.tip_cents,$n$);
-- a pay line marked paid pays its tip shares
create function app.tip_share_paid() returns trigger language plpgsql security definer set search_path = app as $$
begin
  if new.paid_at is not null and old.paid_at is null then update app.tip_share set paid_at = new.paid_at, paid_ref = left('Pay run ' || coalesce(new.paid_ref, ''), 120) where payroll_line_id = new.id and paid_at is null; end if;
  return null;
end $$;
create trigger payroll_line_tips after update of paid_at on app.payroll_line for each row execute function app.tip_share_paid();
create function app.d_tip_share_paid(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare n integer;
begin
  perform app.need_role('finance');
  if length(coalesce(btrim(p ->> 'ref'), '')) < 3 then raise exception 'Write how it was paid (an e-transfer number, for example).'; end if;
  update app.tip_share set paid_at = now(), paid_ref = left(btrim(p ->> 'ref'), 120) where id = (p ->> 'id')::uuid and paid_at is null and payroll_line_id is null;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'That tip share is paid or is on a pay run.'; end if;
  return jsonb_build_object('ok', true);
end $$;
create function app.s_tips(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('shares', coalesce(jsonb_agg(jsonb_build_object('id', ts.id, 'staff', s.name, 'role', ts.role, 'cents', ts.cents, 'number', k.number, 'paid_at', ts.paid_at, 'paid_ref', ts.paid_ref,
      'on_run', ts.payroll_line_id is not null, 'at', x.paid_at) order by x.paid_at desc), '[]'::jsonb))
  from app.tip_share ts join app.tip x on x.id = ts.tip_id join app.booking k on k.id = x.booking_id join app.staff s on s.id = ts.staff_id
  where (current_setting('app.staff_role', true) in ('admin', 'finance') or ts.staff_id = app.me()) and x.paid_at > now() - interval '180 days' $$;

-- ------------------------------------------------------------------ listing photos brought to one standard
alter table app.listing_photo
  add column std_key    text unique check (length(std_key) between 8 and 300),
  add column std_status text not null default 'queued' check (std_status in ('queued', 'working', 'done', 'failed', 'original')),
  add column std_error  text check (length(std_error) <= 300),
  add column std_at     timestamptz;
create index listing_photo_std_queue on app.listing_photo (created_at) where std_status in ('queued', 'working');
create function app.photo_std_take(p_limit integer default 5) returns jsonb language plpgsql security definer set search_path = app as $$
declare v jsonb; v_cfg jsonb := coalesce(app.setting('photo_standard'), '{}'::jsonb);
begin
  if not coalesce((v_cfg ->> 'on')::boolean, true) then return '[]'::jsonb; end if;
  with c as (update app.listing_photo f set std_status = 'working', std_at = now() where f.id in (
      select id from app.listing_photo where std_status = 'queued' or (std_status = 'working' and std_at < now() - interval '15 minutes')
      order by created_at limit greatest(1, least(coalesce(p_limit, 5), 20)) for update skip locked) returning f.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'key', c.storage_key, 'listing_id', c.listing_id)), '[]'::jsonb) into v from c;
  return jsonb_build_object('photos', v, 'width', coalesce((v_cfg ->> 'width')::integer, 1600), 'height', coalesce((v_cfg ->> 'height')::integer, 1200), 'quality', coalesce((v_cfg ->> 'quality')::integer, 82));
end $$;
create function app.photo_std_done(p jsonb) returns void language plpgsql security definer set search_path = app as $$
begin
  update app.listing_photo set std_status = case when nullif(p ->> 'error', '') is null then 'done' else 'failed' end, std_key = case when nullif(p ->> 'error', '') is null then p ->> 'std_key' end,
    std_error = left(nullif(p ->> 'error', ''), 300), std_at = now() where id = (p ->> 'id')::uuid and std_status = 'working';
end $$;
-- the standard copy is served once it exists, unless someone chose the original
create or replace function app.photo_get(p_id uuid, p_session text default null, p_staff uuid default null) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('key', case when f.std_status = 'done' and f.std_key is not null then f.std_key else f.storage_key end, 'content_type', case when f.std_status = 'done' and f.std_key is not null then 'image/jpeg' else f.content_type end, 'public', l.status = 'live')
  from app.listing_photo f join app.listing l on l.id = f.listing_id
  where f.id = p_id and (l.status = 'live' or (p_staff is not null and exists (select from app.staff s where s.id = p_staff and s.active))
    or (p_session is not null and l.owner_id = (select o.id from app.owner o where o.customer_id = app.account_who(p_session)))) $$;
-- "Use the original" and "Standardise again", for staff (Operations) and the owner of the place
select pg_temp.patch_fn('app.photo_change(uuid,uuid,text)'::regprocedure, $o$begin$o$, $n$begin
  if p_action in ('original', 'standard') then
    update app.listing_photo set std_status = case p_action when 'original' then 'original' else 'queued' end, std_error = null where id = p_photo and listing_id = p_listing;
    if not found then raise exception 'That photo was not found.'; end if;
    perform app.listing_photos_bump(p_listing);
    return jsonb_build_object('ok', true);
  end if;$n$);
create function app.listing_photos_bump(p_listing uuid) returns void language sql security definer set search_path = app as $$
  update app.listing set updated_at = now() where id = p_listing $$;

-- what the guest reads about charges on their stay page: every charge, open or decided, with its evidence
create or replace function app.account_stay_ops(p_session text, p_number text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'id_required', coalesce((app.setting('guest_id_required'))::boolean, true) and k.status in ('accepted', 'confirmed', 'checked_in'),
    'id_status', g.status, 'id_reason', g.reason,
    'charges', (select coalesce(jsonb_agg(app.charge_json(c) order by c.created_at desc), '[]'::jsonb) from app.stay_charge c where c.booking_id = k.id and c.status in ('proposed', 'captured')),
    'checkin_photos', (select count(*) from app.stay_file f where f.booking_id = k.id and f.kind = 'arrival_photo' and f.purged_at is null),
    'can_add_checkin', k.status in ('confirmed', 'checked_in') and k.check_in <= (now() at time zone 'America/Toronto')::date,
    'tip', app.tip_state(k))
  from app.booking k left join app.guest_id g on g.booking_id = k.id
  where k.number = p_number and k.customer_id = app.account_who(p_session) $$;

-- ------------------------------------------------------------------ the door
select pg_temp.patch_fn('app.door(uuid,text,text,text,jsonb)'::regprocedure, 'when ''staff_read:whoami'' then', 'when ''staff_read:charges'' then return app.s_charges(p);
    when ''staff_read:charge_kit'' then return app.s_charge_kit(p);
    when ''staff_read:evidence_file'' then return app.s_evidence_file(p);
    when ''staff_read:tips'' then return app.s_tips(p);
    when ''staff_do:charge_evidence'' then return app.d_charge_evidence(p);
    when ''staff_do:tip_share_paid'' then return app.d_tip_share_paid(p);
    when ''staff_read:whoami'' then');

update app.schema_marker set version = 41, applied_at = now();
