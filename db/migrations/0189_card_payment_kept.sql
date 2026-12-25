-- 0189 A card payment the guest was sent to is kept until it is answered (REQ-1309).
-- 0144 stopped deleting a stay's pending payment that has its processor's number. Three gaps were left:
--   A guest who pressed Pay more than an hour later got a second payment beside the first. One the bank had already taken,
--   with its message still on the way, could then be paid twice. The pending payment is now used again at any age: the
--   processor's form is renewed under the same payment, and one already paid is found as paid.
--   A new tip deleted a tip payment older than an hour, also one at the processor, so a late "paid" matched nothing.
--   A second paid tip on one stay broke the "one tip" rule and the whole message was refused, so the money was never
--   recorded. It is now recorded, and Finance gets a To do to refund it.
-- Test: db/tests/18_stay_set.sql, db/tests/59_card_money.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.payment_start(text)'::regprocedure, $o$and amount_cents = v_due and created_at > now() - interval '1 hour' order by created_at desc limit 1;$o$,
  $n$and amount_cents = v_due order by created_at desc limit 1;$n$);

select pg_temp.patch_fn('app.account_tip_start(text,jsonb)'::regprocedure, $o$x.status = 'pending' and x.created_at < now() - interval '1 hour';$o$,
  $n$x.status = 'pending' and x.created_at < now() - interval '1 hour'
    and not exists (select from app.payment z where z.id = x.payment_id and z.provider_ref is not null);$n$);

select pg_temp.patch_fn('app.tip_paid(uuid)'::regprocedure, $o$  select * into k from app.booking where id = x.booking_id;
$o$, $n$  select * into k from app.booking where id = x.booking_id for update;
  if exists (select from app.tip z where z.booking_id = x.booking_id and z.status = 'paid') then
    update app.tip set status = 'failed' where id = x.id;
    perform app.todo_open('refund', 'A second tip on ' || k.number, app.money(x.amount_cents) || ' arrived after the tip of this stay was paid. Refund it at the card processor.', 'finance', '/staff/requests/' || k.id, 'tiptwice:' || x.id, 1, current_date);
    return null;
  end if;
$n$);

update app.schema_marker set version = 189, applied_at = now();
