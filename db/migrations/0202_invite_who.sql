-- 0202 platform REQ-105, REQ-119: who an email to a business without an account may go to (our invitation, and the email about a
-- visitor's request), after the check against Canada's anti-spam and privacy law. The same rules as Ajar 0200.
-- The law lets us write first only to an address the business itself published, about its own business, with no note against it,
-- and we must be able to prove that. Two more limits are our own, on the safe side: a shared mailbox only (info@, stay@, the
-- business's own name), never a person's, and nothing to Quebec before there is a full email in French.
-- A business that may not be written to loses nothing: a request for it opens a To do for Sales, as before.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- a mailbox of the business, not of a person: a word for the desk, or the name of its own website
create function app.is_shared_mailbox(p text) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select coalesce(split_part(lower(p), '@', 1) ~ '^(info|information|contact|contactus|hello|hi|office|shop|store|desk|frontdesk|frontoffice|reception|admin|team|support|help|service|services|guestservices|customerservice|sales|order|orders|rent|rental|rentals|hire|booking|bookings|book|reservation|reservations|events|event|party|quotes?|inquiry|inquiries|enquiry|enquiries|general|mail|email|tools?|tents?|bikes?|boats?|boating|canoes?|paddles?|kayaks?|skis?|jetskis?|pontoons?|costumes?|equipment|stays?|guests?|hotel|motel|inn|lodge|resort|cottages?|cabins?|cottagerentals|suites?|camp|camping|bnb|marina|charters?|cruises?|sailing|limos?|limousines?|chauffeurs?|dispatch|transport|transportation)([^a-z]|$)'
    or (split_part(p, '@', 1) <> '' and split_part(lower(p), '@', 1) = split_part(split_part(lower(p), '@', 2), '.', 1)), false) $$;
-- an address at the business's own website, so not a private mailbox somewhere else
create function app.is_own_domain(p_email text, p_website text) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select coalesce(h.dom <> '' and ('.' || h.host like '%.' || h.dom or '.' || h.dom like '%.' || h.host) and not app.biz_claim_shared(h.dom), false)
    from (select app.biz_claim_host(p_website) as host, split_part(lower(p_email), '@', 2) as dom) h $$;

-- why a business may not be written to; null: it may
create function app.supply_mail_block(b app.supply_business) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case
    when b.status is distinct from 'listed' then 'not listed'
    when b.contact_email is null or b.email_url is null then 'its website shows no address'
    when not b.site_first then 'its website changed since we listed it'
    when b.no_solicit then 'it asks for no commercial email'
    when b.email_sure is distinct from lower(b.contact_email) then 'the page may show the address of somebody else'
    when not app.is_own_domain(b.contact_email, b.website) then 'not an address at its own website'
    when not app.is_shared_mailbox(b.contact_email) then 'the address may be one person''s'
    when b.email_seen_at is null or b.email_seen_at < now() - interval '60 days' then 'read more than 60 days ago'
    when b.region = 'QC' then 'Quebec: the emails are not in French yet'
    -- a no from any address we wrote to at this business is the business's no
    when exists (select 1 from (select b.contact_email as a union select l.email from app.supply_link l where l.business_id = b.id) x
      where exists (select 1 from app.email_suppression s where s.address = x.a)
        or exists (select 1 from app.contact_consent c where c.email = x.a and c.brand_id = 'boook' and c.channel = 'email' and c.status = 'withdrawn')) then 'it asked for no email, or its address does not work'
  end $$;
create or replace function app.supply_mailable(b app.supply_business) returns boolean language sql stable security definer set search_path = app, pg_temp as $$ select app.supply_mail_block(b) is null $$;

-- the proof the law asks the sender for: what the page showed, where and when, kept as it was on the day we wrote
-- a table of its own: a link goes when it is used, and the proof must outlive the claim and the page
create table app.supply_mail_proof (
  id bigint generated always as identity primary key,
  business_id uuid not null,
  address text not null,
  page text not null,
  read_at timestamptz not null,
  written_at timestamptz not null default now()
);
create index supply_mail_proof_business on app.supply_mail_proof (business_id);
comment on table app.supply_mail_proof is 'Each email of ours to a business with no account: the address, the page of its own website it stood on for enquiries, and the day it was read with no note against email. Written once, never changed.';
alter table app.supply_mail_proof enable row level security;
create function app.supply_link_first(b app.supply_business) returns text language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.supply_mail_proof (business_id, address, page, read_at) values (b.id, b.contact_email, b.email_url, b.email_seen_at);
  return app.supply_link_new(b.id, b.contact_email, interval '180 days');
end $$;
select pg_temp.patch_fn('app.supply_invites_take(integer)'::regprocedure, 'app.supply_link_new(b.id, b.contact_email, interval ''180 days'')', 'app.supply_link_first(b)');
select pg_temp.patch_fn('app.supply_ask_mail(uuid, boolean)'::regprocedure, 'app.supply_link_new(b.id, v_to, interval ''180 days'')', 'app.supply_link_first(b)');

revoke all on function app.is_shared_mailbox(text), app.is_own_domain(text, text), app.supply_mail_block(app.supply_business), app.supply_link_first(app.supply_business) from public, anon, authenticated;
grant execute on function app.is_shared_mailbox(text), app.is_own_domain(text, text), app.supply_mail_block(app.supply_business), app.supply_link_first(app.supply_business) to service_role;

-- counts only, for the log of the deploy
do $$
declare v_ready integer; v_all integer; v_sent integer; v_why jsonb;
begin
  select count(distinct lower(x.contact_email)) filter (where app.setting('supply_invite_regions') ? x.region and x.invited_at is null and x.source in ('overture', 'registry') and exists (select 1 from app.supply_item i where i.business_id = x.id and i.status = 'live')),
    count(*) into v_ready, v_all from app.supply_business x where x.customer_id is null and app.supply_mailable(x);
  select count(*) into v_sent from app.supply_business where invited_at is not null;
  select jsonb_object_agg(why, n order by n desc) into v_why from (select w.why, count(*) n from app.supply_business b cross join lateral (select app.supply_mail_block(b) as why) w where b.customer_id is null and b.status = 'listed' and w.why is not null group by 1) x;
  raise notice 'invitations: % ready in the chosen provinces, % may be written to in all, % written to so far, sending is %; why the others are held: %', v_ready, v_all, v_sent, case when app.supply_mail_on() then 'on' else 'off' end, v_why;
end $$;

update app.schema_marker set version = 202, applied_at = now();
