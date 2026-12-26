-- 0185 (platform REQ-112): a business takes over its page by itself: who may, what a stranger never gets, the account that opens,
-- and the undo. The rules of every brand are tested in the kit (sql/tests/47_claim.sql); here Boook's side of them.
select test.suite('claim a business');
create function pg_temp.id(p text) returns uuid language sql as $$ select id from app.supply_business where source_id = 'claim-' || p $$;
create function pg_temp.start(p_shop text, p_mail text) returns jsonb language sql as $$ select app.biz_claim_start(jsonb_build_object('slug', 'claim-' || p_shop, 'email', p_mail, 'name', 'Pat Sample', 'rate_key', 't' || random())) $$;
create function pg_temp.enter(p_token text) returns text language sql as $$ select app.biz_claim_enter(jsonb_build_object('token', p_token)) ->> 'session' $$;
create function pg_temp.finish(p_session text, p jsonb default '{}') returns jsonb language plpgsql as $$
begin
  perform app.supply_claim_save('{"step": "details", "name": "Pat Sample", "business": "Pine Boats and Docks", "phone": "555-555-0142", "about": "Boats since 1990"}' || p || jsonb_build_object('session', p_session));
  return app.supply_claim_save(jsonb_build_object('session', p_session, 'step', 'terms', 'agree', true, 'signed', 'Pat Sample', 'sha256', app.biz_claim_steps(p_session) #>> '{terms,sha256}'));
end $$;
-- one business as the import and the website reader leave it
create function pg_temp.shop(p text, p_site text, p_shown text) returns void language plpgsql as $$
declare b uuid;
begin
  insert into app.supply_business (source, source_id, slug, name, kinds, region, town, town_slug, website, contact_phone, contact_email, email_sure, email_url, email_seen_at, site_state, site_checked_at, site_photos, site_photos_url)
    values ('overture', 'claim-' || p, 'claim-' || p, 'Pine Boats', '{boat}', 'NU', 'Claimville', 'claimville', p_site, '+15555550100', p_shown, p_shown, case when p_shown is not null then p_site || 'contact' end, now(), 'ok', now(), array[p_site || '1.jpg'], p_site) returning id into b;
  insert into app.supply_item (business_id, kind, title, price_cents, price_unit, single) values (b, 'boat', 'Pontoon', 9900, 'hour', true);
end $$;
select pg_temp.shop('pine', 'https://pine-claim.example.test/', 'pine.boats@gmail.com'), pg_temp.shop('oak', 'https://oak-claim.example.test/', null), pg_temp.shop('elm', 'https://elm-claim.example.test/', null), pg_temp.shop('fir', 'https://fir-claim.example.test/', null), pg_temp.shop('ash', 'https://ash-claim.example.test/', 'hello@ash-claim.example.test');
create function pg_temp.req(p text, p_day integer) returns uuid language sql as $$
  select (app.supply_request_new(jsonb_build_object('item_id', (select id from app.supply_item where business_id = pg_temp.id(p) and status = 'live'), 'from', current_date + p_day, 'to', current_date + p_day, 'guests', 4, 'phone', '+15555550177', 'details', jsonb_build_object('start_time', '3 pm', 'driver_age', '30', 'pickup_time', '3 pm', 'pickup_area', 'Downtown'), 'name', 'Vera Visitor', 'email', 'vera@example.test', 'message', 'For a birthday'), 'k' || random()) ->> 'ask_id')::uuid $$;
select pg_temp.req('pine', 20) as ask \gset

-- who gets a link
select test.ok('the address its own website shows gets one, also at a mail provider', pg_temp.start('pine', 'Pine.Boats@gmail.com') #>> '{send,email}' = 'pine.boats@gmail.com');
select test.ok('an address at the domain of the website gets one', pg_temp.start('pine', 'pat@pine-claim.example.test') #>> '{send,email}' = 'pat@pine-claim.example.test');
select test.eq('nobody else: a look-alike, a part of the domain, a longer name, another inbox at a mail provider', (select count(*) from unnest(array['pat@p1ne-claim.example.test', 'pat@mail.pine-claim.example.test', 'pat@pine-claim.example.test.evil.example.test', 'other@gmail.com']) m where pg_temp.start('pine', m) -> 'send' <> 'null'), 0::bigint);
select test.eq('the answer is the same for a business that does not exist', (select string_agg(k, ',' order by k) from jsonb_object_keys(pg_temp.start('nowhere', 'pat@pine-claim.example.test')) k), 'key,send');
select test.eq('each of them is a To do for Sales', (select count(*) from app.todo where ref like 'supply-claim-id:%' and role = 'sales' and done_at is null), 4::bigint);
insert into app.supply_business (source, source_id, slug, name, kinds, region, town, website) values ('overture', 'claim-oak2', 'claim-oak2', 'Oak North', '{boat}', 'NU', 'Claimville', 'https://www.oak-claim.example.test/north');
select test.ok('a website of two businesses proves neither', pg_temp.start('oak', 'pat@oak-claim.example.test') -> 'send' = 'null');
update app.supply_business set website = 'https://new-elm.example.test/', contact_email = 'pat@new-elm.example.test', email_url = 'https://new-elm.example.test/' where id = pg_temp.id('elm');
select test.ok('a website that changed after the first listing proves nothing, whenever that was, on the old form neither, and gets no invitation', pg_temp.start('elm', 'pat@new-elm.example.test') -> 'send' = 'null' and app.supply_claim_ask('claim-elm', 'pat@new-elm.example.test', 'remove', 'kc') is null
  and (select not app.supply_mailable(b) and not site_first from app.supply_business b where id = pg_temp.id('elm')));
-- an address that hides another host behind an @: one reader of hosts for the change, the sharing and the proof
select pg_temp.shop('bay', 'https://bay-claim.example.test/', null);
update app.supply_business set website = 'https://bay-claim.example.test:x@evil.example.test/' where id = pg_temp.id('bay');
select test.ok('a website with a name before an @ proves nothing, for either of its two hosts', pg_temp.start('bay', 'thief@evil.example.test') -> 'send' = 'null' and pg_temp.start('bay', 'pat@bay-claim.example.test') -> 'send' = 'null' and (select not site_first from app.supply_business where id = pg_temp.id('bay')));
select app.supply_import(jsonb_build_object('release', '2026-12-16.0 2026-12-25T10:00', 'rows', (select jsonb_agg(jsonb_build_object('id', 'claim-' || x, 'name', 'Sample ' || x, 'kinds', '["boat"]'::jsonb, 'style', 'motel', 'region', 'NU', 'town', 'Claimville', 'lat', 62, 'lng', -92, 'listed', true, 'website', u)) from (values ('bad', 'https://dock.example.test:x@evil.example.test/'), ('good', 'https://hill.example.test/')) v (x, u))));
select test.eq('and the import does not take it in', (select string_agg(coalesce(website, 'none'), ' ' order by source_id) from app.supply_business where source_id in ('claim-bad', 'claim-good')), 'none https://hill.example.test/');
select app.supply_registry_import(jsonb_build_object('release', 'claim-1', 'rows', jsonb_build_array(jsonb_build_object('id', 'claim-reg', 'name', 'Sample Registry Inn', 'kind', 'stay', 'style', 'motel', 'region', 'NU', 'town', 'Claimville', 'lat', 64, 'lng', -94, 'listed', true, 'website', 'https://cove.example.test/'))));
select app.supply_registry_import(jsonb_build_object('release', 'claim-2', 'rows', jsonb_build_array(jsonb_build_object('id', 'claim-reg', 'name', 'Sample Registry Inn', 'kind', 'stay', 'style', 'motel', 'region', 'NU', 'town', 'Claimville', 'lat', 64, 'lng', -94, 'listed', true, 'website', 'https://cove.example.test:x@evil.example.test/'))));
select test.ok('the import of the registry neither, and there too another website is one that changed', (select website is null and not site_first from app.supply_business where registry_id = 'claim-reg'));
-- a visitor's comment on the website of the business, and a page on somebody else's website
select pg_temp.shop('sap', 'https://sap-claim.example.test/', null), pg_temp.shop('port', 'https://portal-claim.example.test/pine', 'port.boats@gmail.com');
create function pg_temp.read(p_sure text) returns text language plpgsql as $$ begin
  perform app.supply_site_result(jsonb_build_array(jsonb_build_object('id', pg_temp.id('sap'), 'state', 'ok', 'email', 'sap.boats@gmail.com', 'emailUrl', 'https://sap-claim.example.test/', 'offers', '[]'::jsonb, 'reader', 4) || coalesce(p_sure::jsonb, '{}')));
  return coalesce(app.biz_claim_auto(pg_temp.id('sap'), 'sap.boats@gmail.com'), 'a person'); end $$;
select test.eq('an address at a mail provider proves it only when the reader is sure that no visitor wrote it', pg_temp.read('{"email_sure": false}') || ', ' || pg_temp.read('{"email_sure": true}') || ', ' || pg_temp.read(null), 'a person, site_email, a person');
select test.ok('a page on somebody else''s website proves what stands on it', app.biz_claim_auto(pg_temp.id('port'), 'port.boats@gmail.com') is null);
update app.supply_business set email_url = 'https://portal-claim.example.test/pine' where id = pg_temp.id('port');
select test.eq('only that page', app.biz_claim_auto(pg_temp.id('port'), 'port.boats@gmail.com'), 'site_email');
-- a website that an import cut to its front page before: the next one brings the whole address, and a person looks
select app.supply_import(jsonb_build_object('release', '2026-12-16.0 2026-12-25T10:00', 'rows', jsonb_build_array(jsonb_build_object('id', 'claim-cut', 'name', 'Sample cut', 'kinds', '["boat"]'::jsonb, 'style', 'motel', 'region', 'NU', 'town', 'Claimville', 'lat', 62.2, 'lng', -92.2, 'listed', true, 'website', u)))) from unnest(array['https://cut.example.test/', 'https://cut.example.test/?shop=5']) u;
select test.ok('the whole address of a page is another website than its front page', (select website = 'https://cut.example.test/?shop=5' and not site_first from app.supply_business where source_id = 'claim-cut'));
update app.supply_business set site_state = 'down' where id = pg_temp.id('fir');
select test.ok('nor does a website we could not read', pg_temp.start('fir', 'pat@fir-claim.example.test') -> 'send' = 'null');
update app.supply_business set site_state = 'ok' where id = pg_temp.id('fir');

-- the claim, with the request of before
select pg_temp.start('pine', 'pine.boats@gmail.com') #>> '{send,token}' as t1 \gset
select test.ok('the page of the link says nothing about requests', (app.biz_claim_view(:'t1')::text || app.supply_claim_view(:'t1')::text) !~* 'birthday|vera|request|pine\.boats');
select pg_temp.enter(:'t1') as s1 \gset
select test.throws('the link works once', format($$select app.biz_claim_enter('{"token": "%s"}')$$, :'t1'), 'already used');
select test.throws('and it is no link of the old kind', format($$select app.supply_claim_use(%L)$$, app.biz_claim_token()), 'has ended');
select test.ok('an open link is no account yet', not exists (select 1 from app.customer where email = 'pine.boats@gmail.com') and (select customer_id is null from app.supply_business where id = pg_temp.id('pine')));
select test.ok('what we know is filled in, nothing about requests, and no password is asked', app.biz_claim_steps(:'s1') @> '{"asks_password": false, "details": {"phone": "+15555550100"}}' and app.biz_claim_steps(:'s1')::text !~* 'birthday|vera');
select pg_temp.finish(:'s1', '{"email": "thief@example.test"}') as d1 \gset
select :'d1'::jsonb ->> 'account_id' as owner, :'d1'::jsonb ->> 'session' as acc \gset
select test.ok('the account is for the address that was proven', (select email = 'pine.boats@gmail.com' and email_verified and name = 'Pat Sample' from app.customer where id = :'owner'));
select test.ok('signed in, with its page, its item and the request of before', app.supply_mine(:'acc') #>> '{businesses,0,name}' = 'Pine Boats and Docks' and app.supply_mine(:'acc') #>> '{businesses,0,items,0,title}' = 'Pontoon' and app.supply_mine(:'acc') #>> '{requests,0,ask_id}' = :'ask' and app.supply_mine(:'acc') #>> '{requests,0,open}' = 'true');
select test.ok('nobody else gets a link now, and the open claims ended with their To dos', pg_temp.start('pine', 'boss@pine-claim.example.test') -> 'send' = 'null' and (select count(*) from app.biz_claim where business_id = pg_temp.id('pine') and status in ('sent', 'check', 'proven')) = 0
  and not exists (select 1 from app.todo t join app.biz_claim c on t.ref = 'supply-claim-id:' || c.id where c.business_id = pg_temp.id('pine') and t.done_at is null));

-- it was the wrong person
select app.supply_item_save(:'acc', jsonb_build_object('business_id', pg_temp.id('pine'), 'kind', 'jet_ski', 'title', 'A wrong jet ski'));
select app.supply_item_save(:'acc', '{"business": "Another shop", "town": "Claimville", "region": "NU", "kind": "boat", "title": "A wrong boat"}');
select (app.supply_mine(:'acc') #>> '{businesses,0,id}') is not null as x \gset
select id as pontoon from app.supply_item where business_id = pg_temp.id('pine') and title = 'Pontoon' \gset
select app.supply_item_save(:'acc', jsonb_build_object('id', :'pontoon', 'title', 'Pay me first', 'price_cents', 100, 'price_unit', 'hour'));
select app.supply_photo_add(:'acc', jsonb_build_object('item_id', :'pontoon', 'key', 'supply/claim-wrong.jpg', 'content_type', 'image/jpeg', 'bytes', 10));
select app.supply_hold_add(:'acc', :'pontoon', current_date + 40, current_date + 41);
select app.supply_business_save(:'acc', jsonb_build_object('id', pg_temp.id('pine'), 'name', 'Not Pine', 'about', 'x', 'website', 'https://thief.example.test/'));
select app.supply_answer(:'acc', :'ask', true, 'Pay me first');
select test.mk_staff('Clea', 'sales') as sal \gset
select test.mk_staff('Cato', 'guest_support') as sup \gset
select test.mk_staff('Cara', 'admin') as adm \gset
select id as c1 from app.biz_claim where business_id = pg_temp.id('pine') and status = 'done' \gset
select test.ok('staff see the claim with its proof', exists (select 1 from jsonb_array_elements(app.door(:'sal', 'aal2', 'staff_read', 'supply', '{}') -> 'claims') c where c ->> 'id' = :'c1' and c ->> 'proof' = 'site_email' and c ->> 'terms_name' = 'Pat Sample'));
select test.throws('Sales cannot undo it', format($$select app.door(%L, 'aal2', 'staff_do', 'supply_claim_do', '{"id": "%s", "do": "undo", "note": "Not the owner"}')$$, :'sal', :'c1'), 'does not allow');
select app.door(:'adm', 'aal2', 'staff_do', 'supply_claim_do', jsonb_build_object('id', :'c1', 'do', 'undo', 'note', 'The owner phoned us')) as u1 \gset
select test.ok('the page is free again, as it was', (select customer_id is null and name = 'Pine Boats' and contact_phone = '+15555550100' and website = 'https://pine-claim.example.test/' and about is null and site_first and kinds = '{boat}' and cardinality(site_photos) = 1 from app.supply_business where id = pg_temp.id('pine')));
select test.ok('its item too, and what the wrong person entered is off', (select title = 'Pontoon' and price_cents = 9900 and status = 'live' from app.supply_item where id = :'pontoon') and not exists (select 1 from app.supply_item i join app.supply_business b on b.id = i.business_id where i.status <> 'removed' and b.status <> 'removed' and i.title like '%wrong%')
  and not exists (select 1 from app.supply_photo where item_id = :'pontoon') and not exists (select 1 from app.supply_hold where item_id = :'pontoon'));
select test.ok('the file of the photo is deleted by the job', app.supply_files_gone() ? 'supply/claim-wrong.jpg');
select test.throws('that person is signed out', format($$select app.supply_mine(%L)$$, :'acc'), 'Sign in');
select test.ok('and staff tell the visitor who got the wrong yes', exists (select 1 from app.todo where ref = 'supply-claim-undone:' || :'c1' and priority = 1));
select test.ok('the undo is in the log', exists (select 1 from app.audit_log where action = 'staff_do' and subject = 'supply_claim_do' and detail ->> 'id' = :'c1'));
select test.ok('the same address needs a person now', pg_temp.start('pine', 'pine.boats@gmail.com') -> 'send' = 'null');
select pg_temp.req('pine', 60) as ask2 \gset
select test.ok('and so does every other one of that business', pg_temp.start('pine', 'pat@pine-claim.example.test') -> 'send' = 'null' and app.supply_claim_ask('claim-pine', 'pat@pine-claim.example.test', 'remove', 'kd') is null);
select app.door(:'sal', 'aal2', 'staff_do', 'supply_claim_do', jsonb_build_object('id', (select id from app.biz_claim where business_id = pg_temp.id('pine') and email = 'pat@pine-claim.example.test' and status = 'check'), 'do', 'call', 'note', 'Pat answered at the number in the registry')) #>> '{send,token}' as t5 \gset
select pg_temp.finish(pg_temp.enter(:'t5')) ->> 'session' as real \gset
select test.ok('the real owner claims it, and the new request is there to answer', exists (select 1 from jsonb_array_elements(app.supply_mine(:'real') -> 'requests') r where r ->> 'ask_id' = :'ask2' and (r ->> 'open')::boolean));

-- a document: only for the roles that decide, and each look is written down
select pg_temp.start('fir', 'kim@gmail.com') ->> 'key' as k1 \gset
select test.eq('a key that is not ours stores nothing', app.biz_claim_doc('{"key": "nope", "doc": {"key": "claim/x.pdf"}}') ->> 'ok', 'false');
select app.biz_claim_doc(jsonb_build_object('key', :'k1', 'doc', '{"key": "claim/x.pdf", "type": "application/pdf", "bytes": 10}'::jsonb));
select id as c2 from app.biz_claim where business_id = pg_temp.id('fir') and email = 'kim@gmail.com' \gset
create function pg_temp.docs() returns jsonb language sql as $$ select x -> 'docs' from jsonb_array_elements(app.biz_claim_list(200)) x where x ->> 'email' = 'kim@gmail.com' $$;
select pg_temp.docs() #>> '{0,id}' as f1 \gset
select test.throws('Guest support cannot open it', format($$select app.door(%L, 'aal2', 'staff_read', 'file', '{"id": "%s"}')$$, :'sup', :'f1'), 'does not allow');
select test.eq('Sales can', app.door(:'sal', 'aal2', 'staff_read', 'file', jsonb_build_object('id', :'f1')) ->> 'key', 'claim/x.pdf');
select test.ok('and it is written down', exists (select 1 from app.audit_log where action = 'supply_claim.view_document' and subject = :'f1'));
-- anybody who types the address gets a key: another person's document never replaces this one
select app.biz_claim_doc(jsonb_build_object('key', pg_temp.start('fir', 'kim@gmail.com') ->> 'key', 'doc', '{"key": "claim/other.pdf", "type": "application/pdf"}'::jsonb)) as o1 \gset
select test.eq('two people with one address: both documents stay', (:'o1'::jsonb ->> 'drop') is null and jsonb_array_length(pg_temp.docs()) = 2 and app.biz_claim_doc_of(:'f1') ->> 'key' = 'claim/x.pdf', true);
select app.door(:'sal', 'aal2', 'staff_do', 'supply_claim_do', jsonb_build_object('id', :'c2', 'do', 'document', 'note', 'Business licence with the same name and street')) #>> '{send,token}' as t2 \gset
select test.ok('checked: the link goes out, with that proof', length(:'t2') = 64 and (select proof = 'document' and proof_by = :'sal' from app.biz_claim where id = :'c2'));
-- the choices of the email work with this link too
select app.supply_site_photos_off(:'t2');
select test.ok('remove my photos', (select photos_off from app.supply_business where id = pg_temp.id('fir')));
select app.supply_remove_use(:'t2');
select test.ok('remove my business: off the site, the claim ended, and no more email', (select status = 'removed' from app.supply_business where id = pg_temp.id('fir')) and (select status = 'ended' from app.biz_claim where id = :'c2') and app.biz_claim_quiet('kim@gmail.com'));
select test.eq('and its link says so', app.supply_claim_view(:'t2'), null::jsonb);

-- staff on the phone with the business
select app.door(:'sal', 'aal2', 'staff_do', 'supply_business', jsonb_build_object('id', pg_temp.id('elm'), 'do', 'link', 'email', 'lee@gmail.com', 'note', 'Lee answered at the number on the website')) as l1 \gset
select test.ok('the staff screen has no link in the answer, only the email has', not :'l1'::jsonb ? 'token');
select test.ok('the link they send is a claim with that call as its proof', :'l1'::jsonb #>> '{send,email}' = 'lee@gmail.com' and (select proof = 'call' and via = 'team' and proof_note like 'Lee%' from app.biz_claim where business_id = pg_temp.id('elm') and email = 'lee@gmail.com'));
select test.throws('the site of before this release does not call that link ended', format($$select app.supply_claim_use(%L)$$, :'l1'::jsonb #>> '{send,token}'), 'it still works');
select test.ok('and it opens the account', length(pg_temp.finish(pg_temp.enter(:'l1'::jsonb #>> '{send,token}')) ->> 'session') = 64);

-- our own emails are a proof for the inbox they went to; a member of before stays one after the undo
insert into app.customer (kind, name, email, email_verified) values ('guest', 'Kim Guest', 'hello@ash-claim.example.test', true) returning id as kim \gset
select app.supply_link_new(pg_temp.id('ash'), 'hello@ash-claim.example.test', interval '30 days') as inv \gset
select test.eq('its page opens', app.biz_claim_view(:'inv') ->> 'state', 'open');
select pg_temp.finish(pg_temp.enter(:'inv')) ->> 'account_id' as kim2 \gset
select test.throws('the invitation works once', format($$select app.biz_claim_enter('{"token": "%s"}')$$, :'inv'), 'already used');
select test.ok('it ends in the account of that inbox, which keeps its own name', :'kim' = :'kim2' and (select name = 'Kim Guest' from app.customer where id = :'kim') and (select proof = 'invite' from app.biz_claim where business_id = pg_temp.id('ash') and status = 'done'));
select app.door(:'adm', 'aal2', 'staff_do', 'supply_claim_do', jsonb_build_object('id', (select id from app.biz_claim where business_id = pg_temp.id('ash') and status = 'done'), 'do', 'undo', 'note', 'Wrong branch'));
select test.ok('after the undo the person is a guest as before', (select name = 'Kim Guest' and deleted_at is null from app.customer where id = :'kim') and (select customer_id is null from app.supply_business where id = pg_temp.id('ash')));
-- links of before this release: one a person of the team sent is a proof, an email of ours only while its address is one
select pg_temp.shop('ivy', 'https://ivy-claim.example.test/', 'hello@ivy-claim.example.test');
begin;
select app.supply_link_new(pg_temp.id('ivy'), 'lee@gmail.com', interval '7 days') as told \gset
insert into app.audit_log (actor, action, subject, detail) values (:'sal', 'staff_do', 'supply_business', jsonb_build_object('keys', '["do", "email", "id"]'::jsonb, 'id', pg_temp.id('ivy')));
commit;
select app.supply_link_new(pg_temp.id('ivy'), 'hello@ivy-claim.example.test', interval '30 days') as inv2 \gset
update app.supply_business set website = 'https://ivy-evil.example.test/' where id = pg_temp.id('ivy');
select test.throws('the site of before this release asks the same', format($$select app.supply_claim_use(%L)$$, :'inv2'), 'checks this page first');
select test.eq('an invitation of before the website changed opens nothing by itself', app.biz_claim_enter(jsonb_build_object('token', :'inv2')) ->> 'check', 'true');
select test.eq('the link a person sent does', app.biz_claim_enter(jsonb_build_object('token', :'told')) ->> 'ok', 'true');
-- the account is deleted
select id as c9 from app.biz_claim where business_id = pg_temp.id('pine') and status = 'done' \gset
select app.account_delete(:'real');
select test.ok('deleted: no name and no address stay on the claim, and the page is free again, as it was', not exists (select 1 from app.biz_claim where email = 'pat@pine-claim.example.test' or (id = :'c9' and (terms_name is not null or before ? 'member')))
  and (select status = 'listed' and customer_id is null and name = 'Pine Boats' and contact_phone = '+15555550100' from app.supply_business where id = pg_temp.id('pine')));
select app.door(:'adm', 'aal2', 'staff_do', 'supply_claim_do', jsonb_build_object('id', :'c9', 'do', 'undo', 'note', 'It was wrong after all'));
select test.ok('and the claim can still be marked as wrong', (select status = 'undone' from app.biz_claim where id = :'c9'));
select test.ok('the server role reads the tables of it only through the functions, and a browser neither', not has_table_privilege('service_role', 'app.biz_claim', 'select') and not has_table_privilege('service_role', 'app.biz_claim_link', 'select') and not has_table_privilege('service_role', 'app.biz_claim_file', 'select') and not has_function_privilege('authenticated', 'app.biz_claim_attach(uuid)', 'execute') and not has_function_privilege('anon', 'app.supply_claim_save(jsonb)', 'execute'));
