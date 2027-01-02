-- 0273_alert_rows: every alert, To do and notice opens the exact row it is about (platform REQ-156). See docs/changes.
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

select pg_temp.patch_fn('app.owner_notice_stay(uuid,text,text)'::regprocedure, $o$'/owner/stays'$o$, $n$'/owner/stays?on=' || k.number$n$);
select pg_temp.patch_fn('app.owner_offline_ask(text,jsonb)'::regprocedure, $o$'/staff/approvals'$o$, $n$'/staff/approvals?on=' || v$n$);
select pg_temp.patch_fn('app.d_refund(jsonb)'::regprocedure, $o$', 'admin', '/staff/approvals', 'refundask$o$, $n$', 'admin', '/staff/approvals?on=' || v, 'refundask$n$);
select pg_temp.patch_fn('app.d_refund(jsonb)'::regprocedure, $o$'no note'), '/staff/approvals', 'refundask$o$, $n$'no note'), '/staff/approvals?on=' || v, 'refundask$n$);
select pg_temp.patch_fn('app.d_expense_add(jsonb)'::regprocedure, $o$'/staff/expenses?owed=1'$o$, $n$'/staff/expenses?owed=1&on=' || v$n$);
select pg_temp.patch_fn('app.d_expense_add(jsonb)'::regprocedure, $o$'/owner/statements'$o$, $n$'/owner/properties/' || l.id$n$);
select pg_temp.patch_fn('app.booking_commission()'::regprocedure, $o$'/staff/partners'$o$, $n$'/staff/partners' || coalesce('?on=' || (select id from app.partner_commission where booking_id = new.id limit 1), '')$n$);
select pg_temp.patch_fn('app.listing_owner_bounty()'::regprocedure, $o$'/staff/partners'$o$, $n$'/staff/partners' || coalesce('?on=' || (select id from app.partner_commission where owner_id = o.id limit 1), '')$n$);
select pg_temp.patch_fn('app.payout_notice()'::regprocedure, $o$'/staff/payouts'$o$, $n$'/staff/payouts?on=' || new.id$n$);
select pg_temp.patch_fn('app.payouts_waiting()'::regprocedure, $o$'/staff/payouts'$o$, $n$'/staff/payouts?on=' || y.id$n$);
select pg_temp.patch_fn('app.d_maint_add(jsonb)'::regprocedure, $o$'/owner'$o$, $n$'/owner/properties/' || l.id$n$);
select pg_temp.patch_fn('app.d_maint_done(jsonb)'::regprocedure, $o$'/owner/statements'$o$, $n$'/owner/properties/' || l.id$n$);
select pg_temp.patch_fn('app.account_review_submit(text,text,jsonb)'::regprocedure, $o$s.'), 300), '/staff/reviews', 'review:' $o$, $n$s.'), 300), '/staff/reviews?on=' || v, 'review:' $n$);
select pg_temp.patch_fn('app.account_review_submit(text,text,jsonb)'::regprocedure, $o$t_support', '/staff/reviews', 'review:' $o$, $n$t_support', '/staff/reviews?on=' || v, 'review:' $n$);
select pg_temp.patch_fn('app.account_review_submit(text,text,jsonb)'::regprocedure, $o$'/owner'$o$, $n$'/owner/properties/' || l.id$n$);
select pg_temp.patch_fn('app.d_payroll(jsonb)'::regprocedure, $o$'/staff/payroll'$o$, $n$'/staff/payroll?on=' || r.id$n$);
select pg_temp.patch_fn('app.supply_claim_use(text,text)'::regprocedure, $o$'/staff/supply'$o$, $n$'/staff/supply?on=' || b.id$n$);
select pg_temp.patch_fn('app.supply_review(uuid)'::regprocedure, $o$'/staff/supply'$o$, $n$'/staff/supply?on=' || i.id$n$);
select pg_temp.patch_fn('app.supply_answer(text,uuid,boolean,text)'::regprocedure, $o$'/staff/supply'$o$, $n$'/staff/supply?on=' || r.id$n$);
select pg_temp.patch_fn('app.supply_chase(boolean)'::regprocedure, $o$'/staff/supply'$o$, $n$'/staff/supply?on=' || r.id$n$);
select pg_temp.patch_fn('app._agent_handback(app.agent_item)'::regprocedure, $o$'/staff/agents'$o$, $n$'/staff/agents?on=' || p_item.id$n$);
select pg_temp.patch_fn('app.stock_todo(uuid)'::regprocedure, $o$'/staff/supplies'$o$, $n$'/staff/supplies?on=' || i.id$n$);
select pg_temp.patch_fn('app.biz_claim_todo(uuid,text,text)'::regprocedure, $o$'/staff/supply#claims'$o$, $n$'/staff/supply?on=' || p_claim || '#claims'$n$);
select pg_temp.patch_fn('app.biz_claim_attach(uuid)'::regprocedure, $o$'/staff/supply#claims'$o$, $n$'/staff/supply?on=' || c.id || '#claims'$n$);
select pg_temp.patch_fn('app.biz_claim_detach(uuid,boolean)'::regprocedure, $o$'/staff/supply#claims'$o$, $n$'/staff/supply?on=' || c.id || '#claims'$n$);
select pg_temp.patch_fn('app.d_price_change(jsonb)'::regprocedure, $o$'/staff/statements'$o$, $n$'/staff/statements/' || (select s.id from app.owner_statement s, jsonb_array_elements(s.lines) e where s.status = 'sent' and e ->> 'booking_id' = k.id::text order by s.id limit 1)$n$);
select pg_temp.patch_fn('app.claim_settle(uuid,text,integer,text,text,uuid)'::regprocedure, $o$'/staff/statements'$o$, $n$'/staff/statements/' || (select s.id from app.owner_statement s, jsonb_array_elements(s.lines) e where s.status = 'sent' and e ->> 'booking_id' = k.id::text order by s.id limit 1)$n$);
select pg_temp.patch_fn('app._bank_todo(text,text,text)'::regprocedure, $o$'/staff/money'$o$, $n$'/staff/money' || case when p_ref = 'unproven' then '' else '?on=' || p_ref end$n$);
select pg_temp.patch_fn('app.payout_notice()'::regprocedure, $o$then '/owner/statements' end$o$, $n$then '/owner/statements' || coalesce('/' || (select s.id from app.owner_statement s where s.payout_id = new.id order by s.period desc limit 1), '') end$n$);

-- what is still open from before: the same rule, where the To do says which row it was made for
update app.todo t set url = split_part(t.url, '#', 1) || case when t.url like '%?%' then '&' else '?' end || 'on=' || split_part(t.ref, ':', 2) || coalesce('#' || nullif(split_part(t.url, '#', 2), ''), '')
  from (values ('offline', '/staff/approvals'), ('refundask', '/staff/approvals'), ('reimbursement', '/staff/expenses?owed=1'), ('payout_failed', '/staff/payouts'), ('payout_manual', '/staff/payouts'), ('review', '/staff/reviews'), ('payroll', '/staff/payroll'), ('supply-item', '/staff/supply'), ('supply-finish', '/staff/supply'), ('supply-none', '/staff/supply'), ('supply-claim-undone', '/staff/supply#claims'), ('bank_receipt', '/staff/money')) v(made_for, page)
 where t.done_at is null and t.url = v.page and split_part(t.ref, ':', 1) = v.made_for and split_part(t.ref, ':', 2) not in ('', 'unproven');
update app.alert t set url = split_part(t.url, '#', 1) || case when t.url like '%?%' then '&' else '?' end || 'on=' || split_part(t.ref, ':', 2) || coalesce('#' || nullif(split_part(t.url, '#', 2), ''), '')
  from (values ('offline', '/staff/approvals'), ('refundask', '/staff/approvals'), ('reimbursement', '/staff/expenses?owed=1'), ('payout_failed', '/staff/payouts'), ('payout_manual', '/staff/payouts'), ('review', '/staff/reviews'), ('payroll', '/staff/payroll'), ('supply-item', '/staff/supply'), ('supply-finish', '/staff/supply'), ('supply-none', '/staff/supply'), ('supply-claim-undone', '/staff/supply#claims'), ('bank_receipt', '/staff/money')) v(made_for, page)
 where t.read_at is null and t.url = v.page and split_part(t.ref, ':', 1) = v.made_for and split_part(t.ref, ':', 2) not in ('', 'unproven');

update app.schema_marker set version = 273, applied_at = now();
