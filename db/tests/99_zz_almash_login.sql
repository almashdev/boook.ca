-- REQ-114: the account a proven address opens (0295).
select test.suite('almash login');
insert into app.customer (name, email) values ('Alma Guest', 'alma-login@example.test'), ('Bea Guest', 'bea-login@example.test');
create temp table al as select app.account_almash('Alma-Login@example.test') as j;
select test.eq('the proven address opens its own account', app.account_me((select j ->> 'session' from al)) ->> 'email', 'alma-login@example.test');
select test.ok('and the address is confirmed', (select email_verified from app.customer where email = 'alma-login@example.test'));
select test.ok('nobody else is', not (select email_verified from app.customer where email = 'bea-login@example.test'));
select test.ok('the token is stored as a hash, for 30 days', exists (select from app.customer_session where token_hash = app.token_hash((select j ->> 'session' from al)) and expires_at = created_at + interval '30 days'));
select test.eq('an unknown address opens nothing', app.account_almash('nobody-login@example.test') ->> 'reason', 'no_account');
select test.eq('and makes no account', (select count(*) from app.customer where email = 'nobody-login@example.test'), 0::bigint);
select test.eq('an empty address opens nothing', app.account_almash(null) ->> 'reason', 'no_account');
select app.account_delete((select j ->> 'session' from al));
select test.eq('a closed account opens nothing', app.account_almash('alma-login@example.test') ->> 'reason', 'no_account');
select test.eq('and its old session has ended', app.account_me((select j ->> 'session' from al)), null::jsonb);
update app.customer set deleted_at = now() where email = 'bea-login@example.test';
select test.eq('also one that still holds its address', app.account_almash('bea-login@example.test') ->> 'reason', 'no_account');
select test.eq('visitors cannot call it', has_function_privilege('anon', 'app.account_almash(text)', 'execute') or has_function_privilege('authenticated', 'app.account_almash(text)', 'execute'), false);
-- an owner: with no payout details yet the login opens the account; with a bank account or Stripe payouts on file it does not
insert into app.customer (name, email) values ('Ola Owner', 'ola-login@example.test'), ('Sid Owner', 'sid-login@example.test');
insert into app.owner (customer_id) select id from app.customer where email in ('ola-login@example.test', 'sid-login@example.test');
select test.eq('an owner without payout details is let in', app.account_almash('ola-login@example.test') ->> 'ok', 'true');
create temp table ola as select o.id, c.id as customer_id from app.owner o join app.customer c on c.id = o.customer_id where c.email = 'ola-login@example.test';
create temp table ola_sessions as select count(*) n from app.customer_session s join ola on ola.customer_id = s.customer_id;
select app.payout_bank_submit((select id from ola), '{"account_holder": "Ola Owner", "institution_no": "001", "transit_no": "00011", "account_no": "enc:made-up", "account_last4": "0000"}');
select test.eq('with a bank account on file the owner uses the emailed link', app.account_almash('OLA-login@example.test') ->> 'reason', 'own_way_in');
select test.eq('and no session is made', (select count(*) from app.customer_session s join ola on ola.customer_id = s.customer_id), (select n from ola_sessions));
insert into app.connect_account (party_id, account_id) select o.id, 'acct_made_up_login' from app.owner o join app.customer c on c.id = o.customer_id where c.email = 'sid-login@example.test';
select test.eq('Stripe payouts count too', app.account_almash('sid-login@example.test') ->> 'reason', 'own_way_in');
select test.ok('a refused owner is not marked as confirmed by it', not (select email_verified from app.customer where email = 'sid-login@example.test'));
