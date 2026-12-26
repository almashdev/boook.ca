-- Every email a customer sends is answered like a form, and new leads are taken in a minute (REQ-142). The kit's own test covers the rules;
-- here: this business's own tables.
select test.suite('emails answered');
insert into app.customer (id, name, email) values (test.id('em:guest'), 'Gail Guest', 'gail@em-guest.ca');
insert into app.owner (id, customer_id) values (test.id('em:owner'), test.id('em:guest'));
insert into app.listing (id, slug, category, status, is_sample, title, location_label, market, price_cents, price_unit, max_guests, property_type, owner_id)
values (test.id('em:place'), 'em-test-loft', 'property', 'live', false, 'EM Test Loft', 'Liberty Village', 'Toronto', 20000, 'night', 4, (select id from app.property_type limit 1), test.id('em:owner'));
insert into app.booking (id, number, listing_id, customer_id, status, check_in, check_out, guests, placed_at, is_placeholder, total_cents)
values (test.id('em:stay'), 'BK-770011', test.id('em:place'), test.id('em:guest'), 'confirmed', current_date + 12, current_date + 15, 2, now() - interval '2 days', false, 60000);
create function pg_temp.mail(p_id text, p_from text, p_subject text, p_words text, p_more jsonb default '{}') returns text language sql as $$
  select app.inbound_mail_take(jsonb_build_object('message_id', p_id, 'from', p_from, 'name', 'Mia Mail', 'to', 'hello@site.example', 'subject', p_subject, 'body', p_words, 'words', p_words, 'received_at', now()) || p_more) $$;
create function pg_temp.lead(p_id text) returns uuid language sql as $$ select lead_id from app.inbound_mail where message_id = p_id $$;
create function pg_temp.note(p_id text) returns text language sql as $$ select string_agg(n.body, ' ') from app.lead_note n where n.lead_id = pg_temp.lead(p_id) $$;
-- the work of the agent of this kind, for one lead. A lead is taken after one minute
create function pg_temp.taken(p_id text) returns boolean language sql as $$ select exists (select 1 from app._agent_work('sales') w where w.source = 'inbox' and split_part(w.ref, '@', 1) = 'lead:' || pg_temp.lead(p_id)) $$;

select test.eq('a stranger''s email is a new lead', pg_temp.mail('<em1>', 'new@em-mail.ca', 'A question', 'Do you work on Sundays?'), 'filed');
select test.eq('with their name, address and words', (select concat_ws('|', name, email, message, status, source) from app.lead where id = pg_temp.lead('<em1>')), 'Mia Mail|new@em-mail.ca|A question' || E'\n\n' || 'Do you work on Sundays?|new|email');
select test.ok('not taken in the first minute', not pg_temp.taken('<em1>'));
update app.lead set created_at = now() - interval '61 seconds' where id = pg_temp.lead('<em1>');
select test.ok('taken after it', pg_temp.taken('<em1>'));
select test.eq('the same email again changes nothing', pg_temp.mail('<em1>', 'new@em-mail.ca', 'A question', 'Do you work on Sundays?'), 'repeat');
update app.lead set status = 'contacted', last_contact_at = now() where id = pg_temp.lead('<em1>');
select pg_temp.mail('<em2>', 'new@em-mail.ca', 'Re: A question', 'And on Mondays?');
update app.lead set created_at = now() - interval '2 minutes' where id = pg_temp.lead('<em2>');
select test.ok('they write again after our answer: it is taken too', pg_temp.lead('<em2>') <> pg_temp.lead('<em1>') and pg_temp.taken('<em2>'));
select test.eq('a pitch gets no answer', pg_temp.mail('<em3>', 'sam@em-pitch.ca', 'SEO', 'First page of Google', '{"why": "pitch"}') || coalesce(pg_temp.lead('<em3>')::text, ''), 'set aside');
select test.eq('an email gives no consent to marketing', (select count(*) from app.contact_consent where email = 'new@em-mail.ca')::int, 0);
select pg_temp.mail('<em4>', 'gail@em-guest.ca', 'Re: BK-770011', 'Can I change the time?');
select test.ok('a customer who names their own: the desk opens it', pg_temp.note('<em4>') like '%They name BK-770011. Open it first.');
select pg_temp.mail('<em5>', 'new@em-mail.ca', 'BK-770011', 'What was agreed?');
select test.ok('somebody else who names it is told nothing', pg_temp.note('<em5>') like '%tell them nothing about it%' and pg_temp.note('<em5>') not like '%Open it%');
select pg_temp.mail('<em6>', 'gail@em-guest.ca', 'Hello', 'It is me');
select test.ok('without a number the desk sees which are theirs', pg_temp.note('<em6>') like '%Theirs: %BK-770011%');
