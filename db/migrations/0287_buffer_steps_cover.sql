-- 0287_buffer_steps_cover: nights kept for cleaning between stays, a check-in or check-out put right after the fact, and the cover
-- picked from the real photos (platform REQ-150). See docs/changes/0287-buffer-steps-cover.md.
-- ported from carmacars: the buffer between two hires with its recorded Admin override, and the handover time corrected with a reason.
-- locks-ok: buffer_override is new, listing and listing_photo are a few thousand rows and get columns with constant defaults.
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

-- ---------------------------------------------------------------- nights kept for cleaning
insert into app.setting (key, value, label, is_public) values ('turnover_buffer_nights', '0', 'Nights kept for cleaning between two stays', false) on conflict (key) do nothing;

create function app.turnover_nights() returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select greatest(0, least(7, coalesce(app.setting_int('turnover_buffer_nights'), 0))) $$;

/* An Admin let one request use the nights kept for cleaning. It counts for that place and those dates only. */
create table app.buffer_override (
  booking_id uuid primary key references app.booking(id) on delete cascade,
  listing_id uuid not null references app.listing(id) on delete cascade,
  check_in date not null, check_out date not null check (check_out > check_in),
  reason text not null check (length(reason) between 5 and 300),
  by_staff uuid references app.staff(id) on delete set null,
  at timestamptz not null default now());
create index buffer_override_listing on app.buffer_override (listing_id);
create index buffer_override_by_staff on app.buffer_override (by_staff);
alter table app.buffer_override enable row level security;
revoke all on app.buffer_override from public, anon, authenticated;

/* The last day a stay uses its place: one that left early gives the nights after it back. */
create function app.stay_left(k app.booking) returns date language sql stable security definer set search_path = app, pg_temp as $$
  select case when k.status in ('checked_out', 'completed') and k.checked_out_at is not null then least(k.check_out, greatest(k.check_in, (k.checked_out_at at time zone 'America/Toronto')::date)) else app.stay_until(k) end $$;

/* The nights next to another stay that are kept for cleaning and that these dates would use. Empty while the setting is 0. A stay that
   already holds its nights is not measured again on a side it does not move, so turning the setting on never marks stays made before. */
create function app.buffer_conflicts(p_listing uuid, p_in date, p_out date, p_except uuid) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', 'buffer', 'id', o.id, 'from', case when o.t <= p_in then o.t else o.f - s.n end, 'to', case when o.t <= p_in then o.t + s.n else o.f end, 'label', o.label, 'status', o.st)), '[]'::jsonb)
    from (select (select app.turnover_nights()) as n,
            not exists (select from app.booking k where k.id = p_except and k.listing_id = p_listing and k.status in ('accepted', 'confirmed', 'checked_in', 'checked_out', 'completed') and p_in >= k.check_in) as before_on,
            not exists (select from app.booking k where k.id = p_except and k.listing_id = p_listing and k.status in ('accepted', 'confirmed', 'checked_in', 'checked_out', 'completed') and p_out <= k.check_out) as after_on) s
    cross join lateral (
      select k.id, k.number as label, k.check_in as f, app.stay_left(k) as t, case when k.status = 'accepted' then 'accepted' else 'confirmed' end as st
        from app.booking k where k.listing_id = p_listing and k.status in ('accepted', 'confirmed', 'checked_in', 'checked_out', 'completed') and k.id is distinct from p_except and k.check_in < p_out + s.n
      union all
      select b.id, b.reason, b.start_date, b.end_date, 'confirmed' from app.calendar_block b where b.listing_id = p_listing and b.feed_id is not null and b.start_date < p_out + s.n) o
   where s.n > 0 and ((s.before_on and o.t <= p_in and p_in < o.t + s.n) or (s.after_on and o.f >= p_out and o.f < p_out + s.n))
     and not exists (select from app.buffer_override v where v.booking_id = p_except and v.listing_id = p_listing and p_in >= v.check_in and p_out <= v.check_out) $$;
revoke all on function app.turnover_nights(), app.stay_left(app.booking), app.buffer_conflicts(uuid, date, date, uuid) from public, anon, authenticated;
grant execute on function app.turnover_nights(), app.stay_left(app.booking), app.buffer_conflicts(uuid, date, date, uuid) to service_role;

-- every check of dates reads date_conflicts: a request, a quote, an offer, a move, more nights, an owner's own stay
select pg_temp.patch_fn('app.date_conflicts(uuid, date, date, uuid)'::regprocedure, $o$      and k.id is distinct from p_except
  ) x$o$, $n$      and k.id is distinct from p_except
    union all
    select e from jsonb_array_elements(app.buffer_conflicts(p_listing, p_in, p_out, p_except)) e
  ) x$n$);
select pg_temp.patch_fn('app.s_availability(jsonb)'::regprocedure, $o$then 'feed' else 'block' end,$o$,
  $n$then 'feed' when not exists (select from jsonb_array_elements(c.c) e where e ->> 'kind' = 'block') then 'cleaning' else 'block' end,$n$);
-- the public calendar and search, and the length of a gap between two stays
select pg_temp.patch_fn('app.listing_taken(uuid)'::regprocedure, $o$  select b.start_date, b.end_date from app.calendar_block b where b.listing_id = p_listing and b.end_date > current_date$o$,
  $n$  select b.start_date - case when b.feed_id is null then 0 else app.turnover_nights() end, b.end_date + case when b.feed_id is null then 0 else app.turnover_nights() end from app.calendar_block b where b.listing_id = p_listing and b.end_date + app.turnover_nights() > current_date$n$);
select pg_temp.patch_fn('app.listing_taken(uuid)'::regprocedure, $o$  select k.check_in, app.stay_until(k) from app.booking k where k.listing_id = p_listing and k.status in ('confirmed', 'checked_in') and app.stay_until(k) > current_date$o$,
  $n$  select k.check_in - app.turnover_nights(), app.stay_left(k) + app.turnover_nights() from app.booking k where k.listing_id = p_listing
    and (k.status in ('confirmed', 'checked_in') or (k.status in ('checked_out', 'completed') and app.turnover_nights() > 0)) and app.stay_left(k) + app.turnover_nights() > current_date$n$);
select pg_temp.patch_fn('app.gap_length(uuid, date)'::regprocedure, $o$select k.check_in as f, app.stay_until(k) as t from$o$, $n$select k.check_in - app.turnover_nights() as f, app.stay_until(k) + app.turnover_nights() as t from$n$);
select pg_temp.patch_fn('app.gap_length(uuid, date)'::regprocedure, $o$select b.start_date, b.end_date from$o$,
  $n$select b.start_date - case when b.feed_id is null then 0 else app.turnover_nights() end, b.end_date + case when b.feed_id is null then 0 else app.turnover_nights() end from$n$);

create function app.d_buffer_override(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking; v_why text := nullif(btrim(p ->> 'reason'), ''); v_near text;
begin
  perform app.need_role('admin');
  select * into k from app.booking where id = (p ->> 'id')::uuid for update;
  if not found or k.status not in ('requested', 'needs_info', 'offered') then raise exception 'Only an open request can use the nights kept for cleaning.'; end if;
  if length(coalesce(v_why, '')) < 5 then raise exception 'Write why this stay may use the nights kept for cleaning.'; end if;
  select string_agg(distinct e ->> 'label', ', ') into v_near from jsonb_array_elements(app.buffer_conflicts(k.listing_id, k.check_in, k.check_out, k.id)) e;
  if v_near is null then raise exception 'These dates do not use any night kept for cleaning.'; end if;
  insert into app.buffer_override (booking_id, listing_id, check_in, check_out, reason, by_staff) values (k.id, k.listing_id, k.check_in, k.check_out, left(v_why, 300), app.me())
  on conflict (booking_id) do update set listing_id = excluded.listing_id, check_in = excluded.check_in, check_out = excluded.check_out, reason = excluded.reason, by_staff = excluded.by_staff, at = now();
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'buffer_override', k.id::text, jsonb_build_object('check_in', k.check_in, 'check_out', k.check_out, 'beside', v_near, 'reason', v_why));
  perform app.activity_add('changed', 'booking', k.id::text, left(k.number || ' may use the nights kept for cleaning beside ' || v_near || '. Why: ' || v_why, 500), '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['requests', 'calendar']);
  return jsonb_build_object('id', k.id);
end $$;

-- ---------------------------------------------------------------- a check-in or check-out put right
-- while this is on, no guest, owner or partner is told anything by a change
select pg_temp.patch_fn('app.notice_add(uuid, uuid, text, text, text, text, boolean, jsonb, text, boolean)'::regprocedure, $o$begin
  insert into app.notice$o$, $n$begin
  if current_setting('app.silent', true) = 'on' then return null; end if;
  insert into app.notice$n$);

/* Why a recorded step cannot be taken back, or null when it can. */
create function app.step_stop(k app.booking) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case
    when k.status = 'completed' then 'This stay is closed. Put the time right instead.'
    when k.status not in ('checked_in', 'checked_out') then 'Nothing is recorded that can be taken back.'
    when k.status = 'checked_out' and exists (select from app.turnover t where t.booking_id = k.id and t.status = 'done') then 'The place is already cleaned after this stay. Put the time right instead.'
    when k.status = 'checked_out' and exists (select from app.owner_statement s, jsonb_array_elements(s.lines) e where s.status = 'sent' and e ->> 'booking_id' = k.id::text) then 'This stay is on a statement the owner has. Put the time right instead.'
  end $$;

create function app.d_step_fix(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare k app.booking; v_step text := p ->> 'step'; v_why text := nullif(btrim(p ->> 'reason'), ''); v_at timestamptz; v_was timestamptz; v_said text; v_stop text; v_words text := case when p ->> 'step' = 'check_in' then 'check-in' else 'check-out' end; v_draft app.owner_statement;
begin
  perform app.need_role('operations', 'guest_support');
  if v_step is null or v_step not in ('check_in', 'check_out') or coalesce(p ->> 'op', '') not in ('undo', 'set') then raise exception 'Choose what to put right.'; end if;
  if length(coalesce(v_why, '')) < 5 then raise exception 'Write why, in a few words.'; end if;
  select * into k from app.booking where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That stay was not found.'; end if;
  perform set_config('app.silent', 'on', true);
  if p ->> 'op' = 'undo' then
    if k.status is distinct from (case v_step when 'check_in' then 'checked_in' else 'checked_out' end) then
      raise exception '%', case when v_step = 'check_in' and k.status in ('checked_out', 'completed') then 'The check-out is recorded too. Take that back first.' else 'This stay has no ' || v_words || ' to take back.' end;
    end if;
    v_stop := app.step_stop(k);
    if v_stop is not null then raise exception '%', v_stop; end if;
    if v_step = 'check_in' then
      v_was := k.checked_in_at;
      update app.booking set status = 'confirmed', checked_in_at = null where id = k.id;
    else
      v_was := k.checked_out_at;
      begin
        update app.booking set status = 'checked_in', checked_out_at = null where id = k.id;
      exception when exclusion_violation then raise exception 'Another stay has these nights now, so this check-out stays. Put the time right instead.';
      end;
      update app.todo set done_at = now() where ref = 'deposit:' || k.id and done_at is null;
      update app.alert set read_at = now() where code = 'deposit_due' and ref = 'deposit:' || k.id and read_at is null;
      -- a draft statement is made again without it; one that was sent stopped this above
      for v_draft in select s.* from app.owner_statement s, jsonb_array_elements(s.lines) e where s.status = 'draft' and e ->> 'booking_id' = k.id::text loop perform app.statement_build(v_draft.owner_id, v_draft.period); end loop;
    end if;
    v_said := 'Took back the ' || v_words || ' of ' || k.number || ' recorded ' || coalesce(to_char(v_was at time zone 'America/Toronto', 'Mon FMDD, FMHH12:MI a.m.'), 'before');
  else
    begin v_at := coalesce(p ->> 'at', nullif(p ->> 'day', '') || ' ' || replace(nullif(btrim(p ->> 'time'), ''), '.', ''))::timestamp at time zone 'America/Toronto'; exception when others then v_at := null; end;
    if v_at is null then raise exception 'Choose the day and the time it happened.'; end if;
    if v_at > now() then raise exception 'That time is still to come. Choose when it happened.'; end if;
    if v_step = 'check_in' then
      if k.status not in ('confirmed', 'checked_in', 'checked_out', 'completed') then raise exception 'Only a confirmed stay can be checked in.'; end if;
      if (v_at at time zone 'America/Toronto')::date < k.check_in - 1 or (v_at at time zone 'America/Toronto')::date > k.check_out then raise exception 'That is not a day of this stay.'; end if;
      if v_at >= k.checked_out_at then raise exception 'The check-in must be before the check-out.'; end if;
      v_was := k.checked_in_at;
      if k.status = 'confirmed' then perform app.d_check_in(jsonb_build_object('id', k.id, 'reason', v_why)); end if;
      update app.booking set checked_in_at = v_at where id = k.id;
    else
      if k.status = 'confirmed' then raise exception 'Record the check-in first, then the check-out.'; end if;
      if k.status not in ('checked_in', 'checked_out', 'completed') then raise exception 'Only a stay that is checked in can be checked out.'; end if;
      if v_at <= k.checked_in_at then raise exception 'The check-out must be after the check-in.'; end if;
      v_was := k.checked_out_at;
      if k.status = 'checked_in' then perform app.d_check_out(jsonb_build_object('id', k.id)); end if;
      update app.booking set checked_out_at = v_at where id = k.id;
    end if;
    v_said := k.number || ': the ' || v_words || ' time is ' || to_char(v_at at time zone 'America/Toronto', 'Mon FMDD, FMHH12:MI a.m.') || case when v_was is null then '' else ', it was ' || to_char(v_was at time zone 'America/Toronto', 'Mon FMDD, FMHH12:MI a.m.') end;
  end if;
  -- the check-out time has passed already: no late notice, late fee or check-out reminder goes out because of this
  if (k.check_out + app.stay_time(k, false)::time) at time zone 'America/Toronto' <= now() then
    insert into app.booking_moment (booking_id, moment) select k.id, m from unnest(array['check_out_due', 'late_check_out', 'late_check_out_fee']) m on conflict do nothing;
  end if;
  perform set_config('app.silent', 'off', true);
  insert into app.audit_log (actor, action, subject, detail) values (app.me()::text, 'step_fix', k.id::text, jsonb_build_object('step', v_step, 'op', p ->> 'op', 'was', v_was, 'now', v_at, 'reason', v_why));
  insert into app.booking_note (booking_id, body, author) values (k.id, left(rtrim(v_said, '.') || '. Why: ' || v_why, 2000), app.me());
  perform app.activity_add('changed', 'booking', k.id::text, left(rtrim(v_said, '.') || '. Why: ' || v_why, 500), '/staff/requests/' || k.id, app.me());
  perform app.live_bump(array['requests', 'calendar', 'turnovers']);
  return jsonb_build_object('id', k.id);
end $$;
revoke all on function app.d_buffer_override(jsonb), app.step_stop(app.booking), app.d_step_fix(jsonb) from public, anon, authenticated;
grant execute on function app.d_buffer_override(jsonb), app.step_stop(app.booking), app.d_step_fix(jsonb) to service_role;

select pg_temp.patch_fn('app.stay_ops(uuid)'::regprocedure, $o$    'helped', app.stay_helped(p_booking),$o$, $n$    'helped', app.stay_helped(p_booking),
    'steps', (select jsonb_build_object('in_at', b.checked_in_at, 'out_at', b.checked_out_at, 'stop', app.step_stop(b)) from app.booking b where b.id = p_booking),
    'buffer', (select jsonb_build_object('reason', v.reason, 'at', v.at, 'by', (select name from app.staff where id = v.by_staff)) from app.buffer_override v where v.booking_id = p_booking),$n$);

-- ---------------------------------------------------------------- the cover, picked from the real photos
-- cover_kept: a person chose the cover, so the site leaves it. Every place that has photos today keeps the cover it has.
alter table app.listing add column cover_kept boolean;
update app.listing l set cover_kept = true where exists (select from app.listing_photo f where f.listing_id = l.id);
alter table app.listing_photo add column score numeric check (score between 0 and 100);

/* The best measured photo becomes the cover, once every photo of the place is ready. Shape, size, sharpness and light only. */
create function app.cover_pick(p_listing uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  perform 1 from app.listing where id = p_listing and cover_kept is not true for update;
  if not found or not coalesce((app.setting('photo_standard') ->> 'cover')::boolean, true)
    or exists (select from app.listing_photo where listing_id = p_listing and std_status in ('queued', 'working')) then return; end if;
  select id into v from app.listing_photo where listing_id = p_listing and score is not null order by score desc, sort, created_at limit 1;
  if v is null or exists (select from app.listing_photo where id = v and is_cover) then return; end if;
  update app.listing_photo set is_cover = false where listing_id = p_listing and is_cover;
  update app.listing_photo set is_cover = true where id = v;
  perform app.listing_photos_bump(p_listing);
end $$;
revoke all on function app.cover_pick(uuid) from public, anon, authenticated;
grant execute on function app.cover_pick(uuid) to service_role;
update app.setting set value = '{"cover": true}' || value where key = 'photo_standard';
select pg_temp.patch_fn('app.photo_std_done(jsonb)'::regprocedure, $o$std_at = now() where id = (p ->> 'id')::uuid and std_status = 'working';
$o$, $n$std_at = now(), score = coalesce((p ->> 'score')::numeric, score) where id = (p ->> 'id')::uuid and std_status = 'working';
  perform app.cover_pick((select listing_id from app.listing_photo where id = (p ->> 'id')::uuid));
$n$);
select pg_temp.patch_fn('app.photo_change(uuid, uuid, text)'::regprocedure, $o$  select * into f from app.listing_photo where id = p_photo and listing_id = p_listing;$o$, $n$  if p_action = 'best' then
    -- a photo from before the measuring is made ready once more, and measured with it
    update app.listing set cover_kept = null where id = p_listing;
    update app.listing_photo set std_status = 'queued', std_error = null, std_tries = 0 where listing_id = p_listing and score is null and std_status in ('done', 'failed');
    perform app.cover_pick(p_listing);
    perform app.listing_photos_bump(p_listing);
    return jsonb_build_object('ok', true);
  end if;
  select * into f from app.listing_photo where id = p_photo and listing_id = p_listing;$n$);
select pg_temp.patch_fn('app.photo_change(uuid, uuid, text)'::regprocedure, $o$    update app.listing_photo set is_cover = true where id = f.id;$o$, $n$    update app.listing_photo set is_cover = true where id = f.id;
    update app.listing set cover_kept = true where id = p_listing;$n$);
select pg_temp.patch_fn('app.owner_property(text, jsonb)'::regprocedure, $o$'min_photos', (app.setting('listing_min_photos'))::integer,$o$, $n$'min_photos', (app.setting('listing_min_photos'))::integer, 'cover_auto', l.cover_kept is not true and coalesce((app.setting('photo_standard') ->> 'cover')::boolean, true),$n$);
select pg_temp.patch_fn('app.s_listing_review(jsonb)'::regprocedure, $o$'blockers', app.listing_blockers(l.id),$o$, $n$'blockers', app.listing_blockers(l.id), 'cover_auto', l.cover_kept is not true and coalesce((app.setting('photo_standard') ->> 'cover')::boolean, true),$n$);

-- ---------------------------------------------------------------- the door
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'staff_do:payment_fix' then$o$, $n$    when 'staff_do:buffer_override' then return app.d_buffer_override(p);
    when 'staff_do:step_fix' then return app.d_step_fix(p);
    when 'staff_do:payment_fix' then$n$);

update app.schema_marker set version = 287, applied_at = now();
