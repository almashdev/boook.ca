-- 0271_alerts_clear: every alert opens the page it is about and reads clearly (platform REQ-156). See docs/changes/2027-01-01-0271_alerts_clear.md.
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

-- the owner's steps: the agreement opens the agreement itself, and staff open the property (both led to pages that do not exist)
select pg_temp.patch_fn('app.step_facts(text, uuid)'::regprocedure, $o$'href', '/owner/agreements')$o$,
  $n$'href', coalesce((select '/owner/agreements/' || a.token from app.party_agreement a where a.owner_id = o.id and a.status in ('sent', 'signed') and (a.listing_id = l.id or a.listing_id is null) order by a.sent_at desc limit 1), '/owner/documents'))$n$);
select pg_temp.patch_fn('app.step_facts(text, uuid)'::regprocedure, $o$'href', '/staff/listings')$o$, $n$'href', '/staff/owners/listing/' || l.id)$n$);

-- a calendar that does not update: Operations and Guest support cannot open the Admin page of a listing, the calendar they can
select pg_temp.patch_fn('app.feed_result(jsonb)'::regprocedure, $o$'/admin/listings/' || f.listing_id$o$, $n$'/staff/calendar?listing=' || f.listing_id$n$);
-- and that page says which calendar does not update, and why
select pg_temp.patch_fn('app.s_calendar(jsonb)'::regprocedure, $o$'id', l.id, 'title', l.title, 'slug', l.slug,$o$,
  $n$'id', l.id, 'title', l.title, 'slug', l.slug,
    'late', (select coalesce(jsonb_agg(jsonb_build_object('name', f.name, 'error', f.last_error, 'last_ok', to_char(f.last_ok_at at time zone 'America/Toronto', 'FMMonth FMDD, FMHH12:MI am')) order by f.name), '[]'::jsonb)
              from app.calendar_feed f where f.listing_id = l.id and f.active and f.fails_in_row >= 3),$n$);

-- a second agreement that takes the place of one not signed yet says so: two equal notices read as a fault
select pg_temp.patch_fn('app.d_agreement_send(jsonb)'::regprocedure, $o$'Your management agreement is ready to sign', 'Read it and sign it in your owner account' || coalesce(' for ' || l.title, '') || '. It takes two minutes.'$o$,
  $n$case when v_again then 'Your updated management agreement is ready to sign' else 'Your management agreement is ready to sign' end,
    case when v_again then 'It takes the place of the one we sent before. ' else '' end || 'Read it and sign it in your owner account' || coalesce(' for ' || l.title, '') || '. It takes two minutes.'$n$);
select pg_temp.patch_fn('app.d_agreement_send(jsonb)'::regprocedure, $o$a app.party_agreement; v_template text;$o$, $n$a app.party_agreement; v_template text; v_again boolean;$n$);
select pg_temp.patch_fn('app.d_agreement_send(jsonb)'::regprocedure, $o$  update app.party_agreement set status = 'void', ended_at = now(), end_reason = 'A new agreement was sent'$o$,
  $n$  v_again := exists (select 1 from app.party_agreement where owner_id = o.id and listing_id is not distinct from l.id and status = 'sent');
  update app.party_agreement set status = 'void', ended_at = now(), end_reason = 'A new agreement was sent'$n$);

-- every date and time a person reads: "January 2, 2:05 pm", never "Jan 02 14:05"
select pg_temp.patch_fn('app.d_payroll(jsonb)'::regprocedure, $o$'FMMon DD'$o$, $n$'FMMon FMDD'$n$);
select pg_temp.patch_fn('app.d_payroll(jsonb)'::regprocedure, $o$'FMMon DD, YYYY'$o$, $n$'FMMon FMDD, YYYY'$n$);
select pg_temp.patch_fn('app.heal_signals(timestamp with time zone)'::regprocedure, $o$'Mon DD HH24:MI'$o$, $n$'FMMonth FMDD, FMHH12:MI am'$n$);
select pg_temp.patch_fn('app.heal_escalate(uuid,text,timestamp with time zone)'::regprocedure, $o$'Mon DD HH24:MI'$o$, $n$'FMMonth FMDD, FMHH12:MI am'$n$);
select pg_temp.patch_fn('app._agent_own(uuid,text,jsonb)'::regprocedure, $o$'Mon DD: '$o$, $n$'FMMonth FMDD: '$n$);
select pg_temp.patch_fn('app.staff_day(uuid)'::regprocedure, $o$'FMMon FMDD, HH24:MI'$o$, $n$'FMMon FMDD, FMHH12:MI am'$n$);
select pg_temp.patch_fn('app.bank_receipt_ai_due()'::regprocedure, $o$'Mon FMDD HH24:MI'$o$, $n$'Mon FMDD, FMHH12:MI am'$n$);
select pg_temp.patch_fn('app.staff_day(uuid)'::regprocedure, $o$'HH24:MI'$o$, $n$'FMHH12:MI am'$n$);
-- a bug report's To do says it once: the second line is there only when the title had to be cut
select pg_temp.patch_fn('app.bug_report_create(uuid,jsonb)'::regprocedure, $o$200), left(b.happened, 400), 'admin'$o$, $n$200), case when length(b.happened) > 150 then left(b.happened, 400) end, 'admin'$n$);

update app.schema_marker set version = 271, applied_at = now();
