-- 0300_whole_messages: automatic texts end with a whole sentence, check-in details never go out without the address, and late follow-ups are told without the agents (almash REQ-150).
-- See docs/changes/0300_whole_messages.md.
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

-- the To do "follow-ups to leads are late" comes from the site's own minute tick too: only the round of the agents counted them, so
-- with the agents' server down nobody heard that leads wait. Nothing changes while that round runs. One To do, never two.
create function app._agent_follow_tick(p_now timestamptz default now()) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if extract(minute from p_now)::int % 10 <> 0 or (select swept_at from app.agent_setting) > p_now - interval '15 minutes' then return false; end if;
  if not pg_try_advisory_xact_lock(hashtext('app.agent_sweep')) then return false; end if;
  perform app._agent_follow_watch(p_now);
  return true;
end $$;
revoke all on function app._agent_follow_tick(timestamptz) from public, anon, authenticated;
select pg_temp.patch_fn('app.reply_watch(timestamptz)'::regprocedure, 'begin perform app._agent_handbacks_tick(p_now);',
  $n$begin perform app._agent_follow_tick(p_now); exception when others then raise warning 'late follow-ups: %', sqlerrm; end;
    begin perform app._agent_handbacks_tick(p_now);$n$);

-- a text nobody typed: at most 300 letters, whole sentences, with its link. Null: nothing that fits, so no text goes (the email still does)
create function app.text_fit(p_text text, p_max integer default 300) returns text
language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare t text := btrim(p_text, E' \t\r\n'); parts text[]; keep boolean[]; l text; n integer := 0; v_lines text[] := '{}'; v text; i integer;
begin
  if t is null or t = '' then return null; end if;
  if length(t) <= p_max then return t; end if;
  foreach l in array string_to_array(t, E'\n') loop
    if l ~ '^\s*([-*•]|\d{1,2}[.)])\s+' then n := n + 1; if n > 1 then continue; end if; end if;
    v_lines := v_lines || l;
  end loop;
  t := regexp_replace(array_to_string(v_lines, E'\n'), '([.!?])(?<!\m(?:St|Mr|Mrs|Ms|Dr|No|Ave|Rd|Blvd|vs|approx)\.)[ \t]+(?=[[:upper:]\d]|https?:)', E'\\1 \x01', 'g');
  select array_agg(x order by o) into parts from unnest(string_to_array(regexp_replace(t, '\n+', E'\n\x01', 'g'), E'\x01')) with ordinality u(x, o) where btrim(x, E' \t\r\n') <> '';
  select array_agg(o = 1 or x ~* 'https?://|\mwww\.' or x ~* '\mreply stop\M' order by o) into keep from unnest(parts) with ordinality u(x, o);
  for i in 1 .. cardinality(parts) loop
    if i > 1 and keep[i] then continue; end if;
    keep[i] := true;
    select btrim(string_agg(x, '' order by o), E' \t\r\n') into v from unnest(parts) with ordinality u(x, o) where keep[o];
    if length(v) > p_max then if i = 1 then return null; end if; keep[i] := false; exit; end if;   -- nothing after a gap: a later sentence could mean something else without it
  end loop;
  select btrim(string_agg(x, '' order by o), E' \t\r\n') into v from unnest(parts) with ordinality u(x, o) where keep[o];
  return v;
end $$;
revoke all on function app.text_fit(text, integer) from public, anon, authenticated;

-- an urgent text: whole sentences, its link whole
select pg_temp.patch_fn('app.notice_add(uuid, uuid, text, text, text, text, boolean, jsonb, text, boolean)'::regprocedure,
  $o$insert into app.text_outbox (notice_id, to_e164, body) values (v, v_phone, left(p_title || '. ' || coalesce(p_body, '') || case when p_url is not null then ' ' || app.site_origin() || p_url else '' end, 320));$o$,
  $n$insert into app.text_outbox (notice_id, to_e164, body) select v, v_phone, x.words from (select app.text_fit(p_title || '. ' || regexp_replace(btrim(coalesce(p_body, '')), '([^.!?])$', '\1.') || case when p_url is not null then ' ' || app.site_origin() || p_url else '' end) as words) x where x.words is not null;$n$);

insert into app.todo_rule (src, role, admin_only) values ('address_missing', 'admin', 'Only an Admin changes the address of a property.') on conflict (src) do nothing;
-- the check-in details say how to get there: with no address on the property they wait, and one To do asks an Admin for it. The next
-- minute after it is saved the email goes and the To do closes
select pg_temp.patch_fn('app.tick_stays()'::regprocedure, $o$  for k in select b.* from app.booking b where b.status = 'confirmed' and app.checkin_details(b.id) is not null loop
$o$, $n$  for k in select b.* from app.booking b where (b.status = 'confirmed' or b.status = 'checked_in' and exists (select from app.todo t where t.ref = 'address:' || b.id)) and app.checkin_details(b.id) is not null loop
    if not exists (select from app.listing l where l.id = k.listing_id and btrim(l.exact_address) <> '') then
      if not exists (select from app.booking_moment m where m.booking_id = k.id and m.moment = 'check_in_details') then
        perform app.todo_open('address_missing', 'Add the address for stay ' || k.number, 'The property has no street address, so the guest cannot get the check-in details. Add it on the property. The details then go out by themselves.', 'admin', '/admin/listings/' || k.listing_id, 'address:' || k.id, 1, (now() at time zone 'America/Toronto')::date);
        -- ticked off without an address: it is asked again
        update app.todo set done_at = null, closed_note = null where ref = 'address:' || k.id and done_at is not null;
      end if;
      continue;
    end if;
    update app.todo set done_at = now(), closed_note = 'The address is saved' where ref = 'address:' || k.id and done_at is null;
$n$);
-- a stay that is over or cancelled needs no address any more
select pg_temp.patch_fn('app.tick_stays()'::regprocedure, $o$  return jsonb_build_object('mails', v_mails);$o$, $n$  update app.todo t set done_at = now(), closed_note = 'The stay no longer needs it' where t.kind = 'address_missing' and t.done_at is null
     and not exists (select from app.booking b where t.ref = 'address:' || b.id and b.status in ('confirmed', 'checked_in') and b.check_out >= (now() at time zone 'America/Toronto')::date);
  return jsonb_build_object('mails', v_mails);$n$);

update app.schema_marker set version = 300, applied_at = now();
