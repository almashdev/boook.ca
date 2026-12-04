-- 0061: drawn e-signatures (REQ-186, REQ-671; ported from carmacars 5420_req186_drawn_signatures.sql and the signing fix
-- f7ceb063). docs/changes/0061_req186_drawn_signatures.md.
-- A guest signs the stay agreement and an owner signs the management agreement by drawing their signature, with their
-- full name typed beside it; a typed name alone is refused. The drawing (a PNG, at most about 100 KB) is kept with the
-- signature row, which stays unchangeable, and shown on the signed copy. Paper signatures recorded by staff are kept.
-- The name and the drawing travel in one form post, so nothing waits for a field to be left (REQ-671).

alter table app.signature drop constraint signature_method_check;
alter table app.signature add constraint signature_method_check check (method in ('typed', 'drawn', 'paper'));
alter table app.signature add column drawn_png text check (drawn_png is null or (drawn_png like 'data:image/png;base64,%' and length(drawn_png) <= 140000));
alter table app.party_agreement add column drawn_png text check (drawn_png is null or (drawn_png like 'data:image/png;base64,%' and length(drawn_png) <= 140000));

-- the drawing a browser sends: a PNG data address of a sensible size, or null
create function app.drawn_ok(p_drawn text) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select p_drawn is not null and p_drawn ~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' and length(p_drawn) between 200 and 140000 $$;

drop function app.offer_sign(text, text, boolean, text);
create function app.offer_sign(p_token text, p_name text, p_agree boolean, p_ip_key text default null, p_drawn text default null) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.offer; k app.booking; v_doc text; v_name text := trim(coalesce(p_name, ''));
begin
  select * into o from app.offer where token = p_token and length(p_token) >= 32 for update;
  if not found then raise exception 'That offer was not found.'; end if;
  select * into k from app.booking where id = o.booking_id for update;
  if k.signed_at is not null and o.status = 'accepted' then return app.booking_mail(k) || jsonb_build_object('already', true, 'offer_token', o.token); end if;
  if o.status <> 'sent' then raise exception 'This offer is no longer open. Write to us and we will send a new one.'; end if;
  if o.expires_at < now() then raise exception 'This offer has ended. Write to us and we will send a new one.'; end if;
  if not coalesce(p_agree, false) then raise exception 'Tick the box to agree to the stay agreement and the house rules.'; end if;
  if length(v_name) < 2 or length(v_name) > 120 then raise exception 'Type your full name to sign.'; end if;
  if not app.drawn_ok(p_drawn) then raise exception 'Draw your signature in the box to sign.'; end if;
  v_doc := app.agreement_text(k, o.total_cents, o.deposit_cents);
  insert into app.signature (booking_id, offer_id, template_version, document, document_sha256, signer_name, method, drawn_png, ip_key)
  values (k.id, o.id, app.setting_text('agreement_version'), v_doc, app.token_hash(v_doc), v_name, 'drawn', p_drawn, left(p_ip_key, 64));
  update app.offer set status = 'accepted', accepted_at = now() where id = o.id;
  update app.booking set status = 'accepted', signed_at = now() where id = k.id returning * into k;
  perform app.alert_raise('offer_accepted', 'Offer accepted on ' || k.number, 'The guest signed the agreement. Payment is next.', '/staff/requests/' || k.id, 'accepted:' || k.id);
  perform app.activity_add('signed', 'booking', k.id::text, 'Agreement signed for ' || k.number, '/staff/requests/' || k.id);
  perform app.live_bump(array['requests']);
  return app.booking_mail(k) || jsonb_build_object('already', false, 'offer_token', o.token);
end $$;

drop function app.owner_agreement_sign(text, text, text, boolean, text, text);
create function app.owner_agreement_sign(p_session text, p_token text, p_name text, p_agree boolean, p_sha text, p_ip_key text, p_drawn text default null) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.owner := app.owner_need(p_session); a app.party_agreement;
begin
  select * into a from app.party_agreement where token = p_token and owner_id = o.id for update;
  if not found then raise exception 'That agreement is not in your account.' using errcode = '42501'; end if;
  if a.status = 'signed' then return jsonb_build_object('already', true); end if;
  if a.status <> 'sent' then raise exception 'This agreement was replaced. Open the newest one in your account.'; end if;
  if not coalesce(p_agree, false) then raise exception 'Tick that you have read and agree to the agreement.'; end if;
  if length(coalesce(trim(p_name), '')) < 2 then raise exception 'Type your full name to sign.'; end if;
  if p_sha is distinct from a.document_sha256 then raise exception 'The agreement changed while it was open. Reload the page and read it again.'; end if;
  if not app.drawn_ok(p_drawn) then raise exception 'Draw your signature in the box to sign.'; end if;
  update app.party_agreement set status = 'superseded', ended_at = now(), end_reason = 'A newer agreement was signed' where owner_id = o.id and listing_id is not distinct from a.listing_id and status = 'signed';
  update app.party_agreement set status = 'signed', signer_name = left(trim(p_name), 120), signed_at = now(), ip_key = p_ip_key, drawn_png = p_drawn where id = a.id;
  perform app.notice_add(o.customer_id, null, 'owner_agreement_signed', 'You signed the management agreement', 'Thank you. Your signed copy is kept in your owner account under Documents.',
    '/owner/agreements/' || a.token, false, jsonb_build_object('facts', jsonb_build_array(jsonb_build_array('Signed by', left(trim(p_name), 120)), jsonb_build_array('Document fingerprint', left(a.document_sha256, 16)))), 'agreement_signed:' || a.id);
  perform app.activity_add('signed', 'owner', o.id::text, 'Owner signed the management agreement', '/staff/owners/' || o.id);
  perform app.live_bump(array['owners']);
  return jsonb_build_object('already', false);
end $$;

-- the owner's signed copy shows the drawing
create or replace function app.owner_agreement(p_session text, p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('token', a.token, 'title', t.title, 'status', a.status, 'document', a.document, 'sha256', a.document_sha256, 'fee_pct', a.fee_pct, 'listing', (select title from app.listing where id = a.listing_id),
    'signer_name', a.signer_name, 'signed_at', a.signed_at, 'sent_at', a.sent_at, 'reviewed', t.reviewed, 'drawn_png', a.drawn_png)
  from app.party_agreement a join app.agreement_template t on t.version = a.template_version
  where a.token = p_token and a.owner_id = (select id from app.owner_need(p_session)) $$;

do $$
declare f text;
begin
  foreach f in array array['app.offer_sign(text, text, boolean, text, text)', 'app.owner_agreement_sign(text, text, text, boolean, text, text, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
  revoke all on function app.drawn_ok(text) from public, anon, authenticated;
end $$;

update app.schema_marker set version = 61, applied_at = now();
