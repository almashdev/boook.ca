-- 0050: the Helcim store is the server's only, its functions keep one row per payment, and helcim is a payment provider
-- (ported from EJAR's 99_r50_port.sql and the kit's sql/tests/08_helcim.sql).
select test.suite('helcim store');
select test.eq('no browser role can read the Helcim store', has_table_privilege('anon', 'app.helcim_intent', 'select') or has_table_privilege('authenticated', 'app.helcim_intent', 'select'), false);
select test.eq('the server writes it only through its functions', has_table_privilege('service_role', 'app.helcim_intent', 'insert'), false);
select test.eq('helcim functions are the server role''s', has_function_privilege('anon', 'app.helcim_intent_put(jsonb)', 'execute') or not has_function_privilege('service_role', 'app.helcim_intent_put(jsonb)', 'execute'), false);
select app.helcim_intent_put(jsonb_build_object('id', 'hc_zzzzzzzzzzzzzzzzzzzzzzzz', 'key', 'order:test', 'status', 'requires_payment_method', 'amountCents', 5000,
  'customerCode', '', 'checkoutToken', 'ct_test', 'secretToken', 'st_secret', 'createdAt', 1000));
select test.eq('found by checkout token', app.helcim_intent_find('checkout', 'ct_test') ->> 'id', 'hc_zzzzzzzzzzzzzzzzzzzzzzzz');
select app.helcim_intent_put(jsonb_build_object('id', 'hc_zzzzzzzzzzzzzzzzzzzzzzzz', 'key', 'order:test', 'status', 'succeeded', 'amountCents', 5000, 'transactionId', 25000009, 'createdAt', 1000, 'secretToken', 'st_secret'));
select test.eq('the session secret is dropped once paid', app.helcim_intent_find('transaction', '25000009') -> 'secretToken', 'null'::jsonb);
select test.throws('a bad id is refused', $$select app.helcim_intent_put('{"id": "pi_1", "status": "succeeded"}')$$, 'hc_ id');
select test.ok('helcim is a payment provider', pg_get_constraintdef((select oid from pg_constraint where conname = 'payment_provider_check' and conrelid = 'app.payment'::regclass)) like '%helcim%');
