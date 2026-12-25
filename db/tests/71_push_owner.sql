-- 0172: alerts that wait for one person never reach the next person who signs in on that phone.
select test.suite('a phone that changes hands');
select test.mk_staff('po_one', 'admin'); select test.mk_staff('po_two', 'sales');
create function pg_temp.waits() returns text language sql as $$
  select coalesce(string_agg(o.title, ',' order by o.title), 'none') from app.push_outbox o join app.push_device d on d.id = o.device_id where d.token = 'tok-po-aaaaaaaaaaaaaaaaaaaa' and o.status = 'queued' $$;
create function pg_temp.queue(p_title text) returns void language sql as $$
  insert into app.push_outbox (device_id, title, body, url, tag) select id, p_title, 'x', '/', p_title from app.push_device where token = 'tok-po-aaaaaaaaaaaaaaaaaaaa' $$;

select app.push_register('tok-po-aaaaaaaaaaaaaaaaaaaa', 'ios', null, test.id('staff:po_one'));
select pg_temp.queue('first');
select app.push_register('tok-po-aaaaaaaaaaaaaaaaaaaa', 'ios', null, test.id('staff:po_one'));
select test.eq('the same person opens the app again: the alert still waits', pg_temp.waits(), 'first');
select app.push_register('tok-po-aaaaaaaaaaaaaaaaaaaa', 'ios', null, test.id('staff:po_two'));
select test.eq('another person signs in: the alert is gone', pg_temp.waits(), 'none');
select pg_temp.queue('second');
select test.eq('the new person gets their own alerts', pg_temp.waits(), 'second');

-- from staff to a guest on the same phone
insert into app.customer (id, name, email) values (test.id('cust:po'), 'Po', 'po71@example.test');
update app.push_device set customer_id = test.id('cust:po'), staff_id = null where token = 'tok-po-aaaaaaaaaaaaaaaaaaaa';
select app.push_register('tok-po-aaaaaaaaaaaaaaaaaaaa', 'ios', null, test.id('staff:po_one'));
select test.eq('a guest and then staff: the alert of the guest is gone', pg_temp.waits(), 'none');
