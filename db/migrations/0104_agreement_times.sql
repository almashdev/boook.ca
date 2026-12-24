-- 0104 The agreement and the notices say a time the way people read it: "4:00 p.m.", not "16:00". Signed agreements keep
-- the words they were signed with. Test: db/tests/64_agreement_times.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

/* "16:00" as "4:00 p.m."; words that are not a time come back as they are. The same as clock12 in src/lib/dates.ts. */
create function app.clock_words(p_time text) returns text language sql immutable set search_path = app, pg_temp as $$
  select case when p_time ~ '^([01]?\d|2[0-3]):[0-5]\d' then to_char(substring(p_time from '^\d{1,2}:\d{2}')::time, 'FMHH12:MI') || case when substring(p_time from '^\d{1,2}')::integer < 12 then ' a.m.' else ' p.m.' end else p_time end $$;
revoke all on function app.clock_words(text) from public, anon, authenticated;
grant execute on function app.clock_words(text) to service_role;

create or replace function app.agreement_text(k app.booking, p_total integer, p_deposit integer) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(t.body,
    '{{guest_name}}', coalesce(c.name, 'the guest')), '{{listing_title}}', l.title), '{{check_in}}', to_char(k.check_in, 'FMDay, FMMonth FMDD, YYYY')), '{{check_out}}', to_char(k.check_out, 'FMDay, FMMonth FMDD, YYYY')),
    '{{check_in_time}}', app.clock_words(app.stay_time(k, true))), '{{check_out_time}}', app.clock_words(app.stay_time(k, false))), '.m..', '.m.'),
    '{{guests}}', k.guests::text), '{{total}}', app.money(p_total)), '{{deposit}}', app.money(p_deposit)), '{{cancellation_terms}}', app.cancellation_words()),
    '{{house_rules}}', coalesce(nullif(trim(l.house_rules), ''), 'No extra rules for this place.')), ' 1 guests', ' 1 guest')
  from app.agreement_template t, app.customer c, app.listing l
  where t.version = app.setting_text('agreement_version') and c.id = k.customer_id and l.id = k.listing_id $$;
select pg_temp.patch_fn('app.account_self_check(text,text,text,text)'::regprocedure, $o$coalesce(l.check_out_time, app.setting_text('check_out_time')) || '.', '/account/stays/'$o$, $n$app.clock_words(app.stay_time(k, false)), '/account/stays/'$n$);
select pg_temp.patch_fn('app.d_charge_decide(jsonb)'::regprocedure, $o$'FMMonth FMDD HH24:MI'$o$, $n$'FMMonth FMDD, FMHH12:MI am'$n$);

-- a day in a notice is "Jan 3", never "Jan 03"
do $$ declare r record; begin
  for r in select p.oid, pg_get_functiondef(p.oid) d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname in ('account_issue_add', 'account_self_check', 'd_claim_send', 'd_offline_decide', 'tick_guest_ops', 'tick_rewards') loop
    execute replace(replace(replace(r.d, $o$'Dy Mon DD, YYYY'$o$, $n$'Dy, Mon FMDD, YYYY'$n$), $o$'Mon DD'$o$, $n$'Mon FMDD'$n$), $o$'FMMonth DD, YYYY'$o$, $n$'FMMonth FMDD, YYYY'$n$);
  end loop;
end $$;

-- an owner agreement without price limits said "never set below $0.00 or above $0.00" (app.money of nothing is $0.00)
select pg_temp.patch_fn('app.d_agreement_send(jsonb)'::regprocedure, $o$coalesce(app.money(l.owner_min_cents), 'no lowest price given')$o$, $n$case when l.owner_min_cents is null then 'the lowest price the owner sets in the owner account' else app.money(l.owner_min_cents) end$n$);
select pg_temp.patch_fn('app.d_agreement_send(jsonb)'::regprocedure, $o$coalesce(app.money(l.owner_max_cents), 'no highest price given')$o$, $n$case when l.owner_max_cents is null then 'the highest price the owner sets there' else app.money(l.owner_max_cents) end$n$);
select pg_temp.patch_fn('app.d_agreement_send(jsonb)'::regprocedure, $o$  update app.party_agreement set status = 'void'$o$, $n$  v_doc := replace(v_doc, 'for the property at every property', 'for every property');
  update app.party_agreement set status = 'void'$n$);

update app.schema_marker set version = 104, applied_at = now();
