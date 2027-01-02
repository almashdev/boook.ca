-- 0301_signing_chased: a document or a management agreement that waits for a signature is chased by itself, and a holiday greeting
-- never comes within two days of another marketing email; partners who agreed to emails get the greeting too (almash REQ-150).
-- See docs/changes/0301-signing-chased.md.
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

alter table app.sign_doc_notice drop constraint sign_doc_notice_code_check, add constraint sign_doc_notice_code_check check (code in ('document_signed', 'document_withdrawn', 'staff_document_signed', 'document_reminder'));
insert into app.todo_rule (src, role, admin_only, url) values ('agreement_late', 'sales', null, '/staff/owners/') on conflict (src) do nothing;
insert into app.setting (key, value, label, is_public) values
  ('sign_reminders', '{"on": true, "every_days": 3, "times": 2}', 'Documents and management agreements that wait for a signature: remind the person by email, and after the last reminder open a To do. Off: nobody is reminded by itself', false)
on conflict (key) do nothing;

/** Every quarter of an hour, in the daytime: who was asked to sign and did not. The days count from the last email, whoever sent it. What was sent more than 60 days ago is left alone. */
create function app.sign_rounds(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare c jsonb := coalesce(app.setting('sign_reminders'), '{}'::jsonb); v_gap interval := make_interval(days => greatest(coalesce((c ->> 'every_days')::integer, 3), 1)); v_times integer := greatest(coalesce((c ->> 'times')::integer, 2), 0);
  v_days integer := greatest(1, least(coalesce(app.sign_doc_setting('link_days'), 14), 90)); r record; n integer := 0; v_last timestamptz; v_said integer;
begin
  update app.todo t set done_at = now(), closed_note = 'It no longer waits' where t.done_at is null and t.ref like 'signlate:%'
    and not exists (select from app.sign_doc_signer s join app.sign_doc d on d.id = s.doc_id where t.ref like 'signlate:' || s.id || ':%' and d.status = 'sent' and s.signed_at is null)
    and not exists (select from app.party_agreement a where t.ref like 'signlate:' || a.id || ':%' and a.status = 'sent');
  if not coalesce((c ->> 'on')::boolean, false) or extract(hour from p_now at time zone 'America/Toronto') not between 9 and 19 then return 0; end if;
  for r in select s.id, s.name, s.told_count, s.doc_id, d.sent_at, d.number, d.desk from app.sign_doc_signer s join app.sign_doc d on d.id = s.doc_id
            where d.status = 'sent' and d.sent_at > p_now - interval '60 days' and s.signed_at is null and s.email <> 'deleted@example.test' and coalesce(s.told_at, d.sent_at) <= p_now - v_gap order by s.doc_id, s.place for update of d, s skip locked loop
    if r.told_count > v_times then
      perform app.todo_open('sign_doc', left(r.number || ' is not signed yet: call ' || r.name, 240), 'They got ' || r.told_count || ' emails about it. Help them sign, or withdraw it.', r.desk, '/staff/documents/' || r.doc_id, 'signlate:' || r.id || ':' || extract(epoch from r.sent_at)::bigint);
      continue;
    end if;
    -- a link that ended does not come back to life: the email carries a new one
    update app.sign_doc_signer set link_hashes = case when link_until <= p_now then '{}' else link_hashes end, link_until = case when link_until > p_now then link_until else p_now + make_interval(days => v_days) end,
      told_at = p_now, told_count = told_count + 1 where id = r.id;
    insert into app.sign_doc_notice (doc_id, signer_id, code) values (r.doc_id, r.id, 'document_reminder');
    n := n + 1;
  end loop;
  for r in select a.id, a.token, a.sent_at, o.id as owner_id, o.customer_id, w.name, coalesce(l.title, 'all your properties') as place
             from app.party_agreement a join app.owner o on o.id = a.owner_id join app.customer w on w.id = o.customer_id left join app.listing l on l.id = a.listing_id
            where a.party_kind = 'owner' and a.status = 'sent' and a.sent_at between p_now - interval '60 days' and p_now - v_gap and o.status <> 'ended' and w.deleted_at is null order by a.sent_at loop
    select count(*), max(x.created_at) into v_said, v_last from app.notice x where x.once_key like 'agreement\_remind:' || r.id || ':%';
    continue when v_last > p_now - v_gap;
    if v_said >= v_times then
      perform app.todo_open('agreement_late', left('The management agreement of ' || r.name || ' is not signed yet', 240), 'They were reminded ' || v_said || case when v_said = 1 then ' time' else ' times' end || '. Call them: the property goes live only once it is signed.', 'sales', '/staff/owners/' || r.owner_id, 'signlate:' || r.id || ':' || extract(epoch from r.sent_at)::bigint);
    elsif app.notice_add(r.customer_id, null, 'owner_agreement_ready', 'Your management agreement is waiting for your signature', 'Sign it in your owner account for ' || r.place || '. Your property goes live only once it is signed. It takes two minutes.',
        '/owner/agreements/' || r.token, false, jsonb_build_object('place', r.place), 'agreement_remind:' || r.id || ':' || to_char(p_now at time zone 'America/Toronto', 'YYYY-MM-DD')) is not null then n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function app.sign_rounds(timestamptz) from public, anon, authenticated;
grant execute on function app.sign_rounds(timestamptz) to service_role;

-- the reminder of a document leaves with the other emails about documents; signed or withdrawn in the meantime: it does not
select pg_temp.patch_fn('app.sign_notices_take(integer)'::regprocedure, $o$      m := case when n.code = 'document_signed' then$o$,
  $n$      if n.code = 'document_reminder' and (s.signed_at is not null or d.status <> 'sent') then update app.sign_doc_notice set sent_at = now() where id = n.id; continue; end if;
      m := case when n.code in ('document_signed', 'document_reminder') then$n$);

-- two marketing emails to one person have at least two days between them: a greeting waits for nobody, so it stays away
select pg_temp.patch_fn('app.greeting_next(integer, timestamptz)'::regprocedure, $o$    if w.points is null then$o$,
  $n$    if exists (select from app.notification_outbox o where lower(btrim(o.to_address)) = lower(btrim(w.email)) and o.category = 'marketing' and o.template <> 'holiday_greeting' and o.status in ('queued', 'sent') and o.created_at > p_now - interval '2 days') then
      update app.greeting_send set status = 'skipped', reason = 'another email of ours in the last two days', at = p_now where run_id = w.run_id and email = w.email;
      continue;
    end if;
    if w.points is null then$n$);
-- the other way round too: the email "stay again" waits while another one is recent
select pg_temp.patch_fn('app.carry_rounds(timestamptz, boolean)'::regprocedure, $o$and app.email_may_send(c.email, 'marketing') and c.email in$o$, $n$and app.email_may_send(c.email, 'marketing') and not app.marketing_lately(c.email, p_now) and c.email in$n$);
-- a partner who agreed to our emails is greeted too (app.greeting_may asks for that yes)
create or replace function app.greeting_people() returns table (email text, name text)
language sql stable security definer set search_path = app, pg_temp as $$
  select c.email, c.name from app.customer c
   where c.deleted_at is null and c.email is not null
     and not exists (select from app.staff s where lower(s.email) = c.email)
     and coalesce((app.notify_plan('c:' || c.id, 'reward') ->> 'email')::boolean, true)
     and not exists (select from app.booking k where k.customer_id = c.id and (app.booking_balance_cents(k.id) > 0
       or exists (select from app.stay_charge x where x.booking_id = k.id and x.status = 'proposed')
       or exists (select from app.stay_claim x where x.booking_id = k.id and x.status in ('sent', 'disputed', 'written_off'))
       or exists (select from app.stay_issue x where x.booking_id = k.id and x.status <> 'resolved')))
  union all
  -- an address that is a guest too is judged as the guest, above
  select p.email, p.name from app.partner p
   where p.status = 'active' and not exists (select from app.customer c where lower(btrim(c.email)) = lower(btrim(p.email)) and c.deleted_at is null)
     and not exists (select from app.staff s where lower(s.email) = lower(btrim(p.email)))
     and coalesce((app.notify_plan('p:' || p.id, 'reward') ->> 'email')::boolean, true) $$;

update app.schema_marker set version = 301, applied_at = now();
