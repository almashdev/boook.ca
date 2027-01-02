import type { Act, Block, Doc, Role } from './doc.ts';

// Every write the staff screens can make. Each one maps to ONE door call (staff_do or admin_do) with the same name and
// the same parameters as the site's server action in src/server/actions/staff.ts. The body is cut down to the listed
// keys (nothing else reaches the database), the role is checked here and again by the database door, and a "money"
// action also needs a fresh second step (kit moneyAllowed) before the call is made.
type T = 's' | 'b' | 'n' | 'l' | 'o';
export type Spec = { call: 'staff_do' | 'admin_do'; name: string; roles?: readonly Role[]; money?: boolean; keys: Record<string, T>; fixed?: Record<string, unknown>; after?: string };
const keys = (s: string): Record<string, T> => Object.fromEntries(s.split(',').filter(Boolean).map((x) => x.trim().split(':') as [string, T]));
const ADMIN: readonly Role[] = ['admin'];
const FIN: readonly Role[] = ['admin', 'finance'];
const NOCREW: readonly Role[] = ['admin', 'sales', 'guest_support', 'operations', 'finance'];
/** Who may do what is the database's rule (app.need_role in app.d_<name>); the smoke run fails when a list here differs. */
const SALES: readonly Role[] = ['admin', 'sales', 'guest_support'];
const SUPPORT: readonly Role[] = ['admin', 'guest_support'];
const STAYS: readonly Role[] = ['admin', 'guest_support', 'operations'];
const S = (name: string, k: string, o: Partial<Spec> = {}): Spec => ({ call: 'staff_do', name, keys: keys(k), ...o });
const D = (name: string, k: string, o: Partial<Spec> = {}): Spec => ({ call: 'admin_do', name, roles: ADMIN, keys: keys(k), ...o });
const LEDGER = Array.from({ length: 8 }, (_, i) => `account_${i + 1}:s,debit_${i + 1}:s,credit_${i + 1}:s`).join(',');

export const ACTIONS: Record<string, Spec> = {
  booking_status: S('booking_status', 'id:s,status:s,reply:s', { roles: SALES, after: 'booking_status' }),
  booking_note: S('booking_note', 'id:s,text:s', { roles: NOCREW }),
  booking_create: S('booking_create', 'listing_id:s,name:s,email:s,phone:s,check_in:s,check_out:s,guests:s,message:s,lead_id:s', { roles: SALES, after: 'booking_create' }),
  block_add: S('block_add', 'listing_id:s,from:s,to:s,reason:s', { roles: STAYS }),
  block_remove: S('block_remove', 'id:s', { roles: STAYS }),
  lead_assign: S('lead_assign', 'id:s,staff_id:s', { roles: SALES }),
  lead_take: S('lead_take', 'id:s', { roles: ['admin', 'sales', 'guest_support'] }),
  lead_meeting: S('lead_meeting', 'id:s,act:s,note:s', { roles: SALES, after: 'lead_meeting' }),
  lead_give_back: S('lead_give_back', 'id:s', { roles: ['admin', 'sales', 'guest_support'] }),
  lead_outcome: S('lead_outcome', 'id:s,how:s,result:s,again:s,lost_why:s,note:s', { roles: ['admin', 'sales', 'guest_support'] }),
  lead_email_add: S('lead_email_add', 'id:s,email:s', { roles: ['admin', 'sales', 'guest_support'] }),
  lead_note: S('lead_note', 'id:s,text:s', { roles: SALES }),
  person_only: S('person_only', 'id:s,on:b', { roles: ['admin', 'guest_support', 'sales', 'operations'] }),
  lead_status: S('lead_status', 'id:s,status:s,next_step:s', { roles: SALES }),
  lead_merge: S('lead_merge', 'keep:s,other:s', { roles: SALES }),
  todo_close: S('todo_close', 'id:s,note:s', { roles: NOCREW }),
  todo_snooze: S('todo_snooze', 'id:s', { roles: NOCREW }),
  stay_ask: S('stay_ask', 'ask_id:s,action:s,amount:s,note:s', { roles: ['admin', 'guest_support', 'operations'] }),
  house_guide: S('house_guide', 'listing_id:s,wifi_name:s,wifi_password:s,parking:s,heating:s,garbage:s,appliances:s,shutoffs:s,nearby:s', { roles: ['admin', 'guest_support', 'operations'] }),
  alerts_read: S('alerts_read', 'id:s'),
  bug_report: S('bug_report', 'page:s,body:s'),
  bug_close: D('bug_close', 'id:s,status:s'),
  offer_preview: S('offer_preview', 'id:s,discount:s,discount_label:s,code:s,message:s,hours:s', { roles: SALES }),
  offer_send: S('offer_send', 'id:s,discount:s,discount_label:s,code:s,message:s,hours:s', { roles: SALES, after: 'offer_send' }),
  sign_doc_remind: S('sign_doc_act', 'id:s,signer:s', { roles: NOCREW, fixed: { what: 'remind' } }),
  sign_doc_withdraw: S('sign_doc_act', 'id:s,note:s', { roles: NOCREW, fixed: { what: 'withdraw' } }),
  // on a signed stay the database lets Guest support only: the page asks priceRole
  price_change: S('price_change', 'id:s,op:s,line:s,amount:s,label:s,less:s,check_in:s,check_out:s,message:s,tell:b', { roles: SALES, after: 'price' }),
  price_tell: S('price_tell', 'id:s', { roles: SALES, after: 'price' }),
  offer_withdraw: S('offer_withdraw', 'id:s,note:s', { roles: SALES }),
  sign_paper: S('sign_paper', 'id:s,name:s', { roles: SUPPORT, after: 'sign_paper' }),
  payment_manual: S('payment_manual', 'id:s,amount:s,method:s,note:s,kind:s,anyway:b', { roles: FIN, money: true, after: 'payment_manual' }),
  payment_fix: S('payment_fix', 'id:s,payment_id:s,reason:s,to:s', { roles: FIN, money: true, after: 'payment_fix' }),
  etransfer_declined: S('etransfer_declined', 'id:s,reason:s', { roles: FIN }),
  pay_plan_set: S('pay_plan_set', 'id:s,parts:s', { roles: ['admin', 'guest_support', 'sales', 'finance'], after: 'plan' }),
  pay_plan_move: S('pay_plan_move', 'id:s,n:s,due_on:s', { roles: ['admin', 'guest_support', 'sales', 'finance'], after: 'plan' }),
  pay_plan_remove: S('pay_plan_remove', 'id:s', { roles: ['admin', 'guest_support', 'sales', 'finance'], after: 'plan' }),
  invoice_save: S('invoice_save', 'id:s,partner_id:s,to_name:s,company:s,email:s,item1:s,amount1:s,item2:s,amount2:s,item3:s,amount3:s,item4:s,amount4:s,item5:s,amount5:s,tax_pct:s,due_on:s,note:s,booking_id:s,use_deposit:b', { roles: FIN }),
  invoice_send: S('invoice_send', 'id:s', { roles: FIN, after: 'money_mail' }),
  invoice_pay: S('invoice_pay', 'id:s,amount:s,method:s,note:s', { roles: FIN, money: true, after: 'money_mail' }),
  invoice_refund: S('invoice_refund', 'id:s,amount:s,method:s,note:s,mistake:b', { roles: FIN, money: true, after: 'money_mail' }),
  invoice_deposit_take: S('invoice_deposit_take', 'id:s', { roles: FIN, money: true, after: 'invoice_deposit_take' }),
  invoice_void: S('invoice_void', 'id:s', { roles: FIN }),
  gift_resend: S('gift_resend', 'id:s', { roles: FIN, after: 'money_mail' }),
  pay_link: S('pay_link', 'id:s,note:s', { roles: ['admin', 'guest_support', 'sales', 'finance'] }),
  lead_followup_send: S('lead_followup_send', 'ids:s', { roles: SALES, after: 'lead_followup_send' }),
  owner_fee_plan: D('owner_fee_plan', 'owner_id:s,pct:s,from:s,reason:s'),
  owner_fee_plan_cancel: D('owner_fee_plan_cancel', 'id:s'),
  bank_receipt_record: S('bank_receipt_settle', 'id:s,item:s', { roles: FIN, money: true, fixed: { do: 'record' }, after: 'etransfer' }),
  bank_receipt_close: S('bank_receipt_settle', 'id:s,note:s', { roles: FIN, money: true, fixed: { do: 'ignore' } }),
  refund: S('refund', 'id:s,amount:s,note:s', { roles: FIN, money: true, after: 'refund' }),
  stay_cancel: S('stay_cancel', 'id:s,reason:s,by_us:b', { roles: SUPPORT, after: 'stay_cancel' }),
  stay_move: S('stay_move', 'id:s,listing_id:s,reason:s', { roles: ['admin', 'operations', 'guest_support'], after: 'stay_move' }),
  deposit_release: S('deposit_release', 'payment_id:s,reason:s', { roles: FIN, money: true, after: 'deposit_release' }),
  deposit_clear: S('deposit_clear', 'id:s,source:s,reason:s', { roles: ['admin', 'finance', 'operations'] }),
  check_in: S('check_in', 'id:s,reason:s', { roles: STAYS }),
  check_out: S('check_out', 'id:s', { roles: STAYS }),
  step_fix: S('step_fix', 'id:s,step:s,op:s,day:s,time:s,reason:s', { roles: STAYS }),
  buffer_override: S('buffer_override', 'id:s,reason:s', { roles: ADMIN }),
  id_review: S('id_review', 'id:s,approve:b,code:s,reason:s', { roles: ['admin', 'guest_support', 'operations'], after: 'id_review' }),
  turnover_assign: S('turnover_assign', 'id:s,staff_id:s', { roles: ['admin', 'operations'], after: 'turnover_assign' }),
  crew_first: D('crew_first', 'staff_id:s'),
  turnover_start: S('turnover_start', 'id:s', { roles: ['admin', 'operations', 'crew'] }),
  turnover_check: S('turnover_check', 'id:s,i:n,done:b,problem:b,note:s', { roles: ['admin', 'operations', 'crew'] }),
  turnover_done: S('turnover_done', 'id:s,damage:b,notes:s', { roles: ['admin', 'operations', 'crew'] }),
  checkin_book: S('checkin', 'id:s,at:s', { roles: ['admin', 'operations', 'guest_support', 'crew'], fixed: { op: 'book' } }),
  checkin_skip: S('checkin', 'id:s,reason:s', { roles: ['admin', 'operations', 'guest_support', 'crew'], fixed: { op: 'skip' } }),
  checkin_complete: S('checkin', 'id:s,checklist:o,damage_found:b,notes:s', { roles: ['admin', 'operations', 'guest_support', 'crew'], fixed: { op: 'complete' } }),
  checkin_settings: D('checkin_settings', 'enabled:b,min_nights:n,interval_days:n,lead_days:n,day_start:n,day_end:n,photo_min:n,checklist:l'),
  charge_add: S('charge_add', 'id:s,kind:s,units:s,amount:s,reason:s', { roles: ['admin', 'guest_support', 'operations', 'finance'] }),
  charge_evidence: S('charge_evidence', 'charge_id:s,label:s', { roles: ['admin', 'guest_support', 'operations', 'finance'], fixed: { kind: 'note' } }),
  charge_decide: S('charge_decide', 'charge_id:s,decision:s,amount:s,note:s', { roles: FIN, money: true, after: 'charge_decide' }),
  tip_share_paid: S('tip_share_paid', 'id:s,ref:s', { roles: FIN, money: true }),
  claim_add: S('claim_add', 'booking_id:s,amount:s,reason:s,outside_ref:s', { roles: ['admin', 'finance', 'operations', 'guest_support'] }),
  claim_send: S('claim_send', 'id:s', { roles: FIN }),
  claim_settle: S('claim_settle', 'id:s,outcome:s,amount:s,reference:s,note:s', { roles: FIN, money: true }),
  my_day_email: S('my_day_email', 'on:b,which:s'),
  campaign_save: S('campaign_save', 'id:s,kind:s,audience:s,subject:s,heading:s,body:s,button_label:s,button_path:s', { roles: ['admin', 'sales'], after: 'campaign' }),
  campaign_remove: S('campaign_remove', 'id:s', { roles: ['admin', 'sales'], after: 'campaigns' }),
  campaign_approve: D('campaign_approve', 'id:s,version:n,people:n', { after: 'campaigns' }),
  campaign_stop: D('campaign_stop', 'id:s'),
  send_switch: D('send_switch', 'key:s,on:b'),
  meeting_save: S('meeting_save', 'id:s,title:s,day:s,time:s,minutes:s,place:s,note:s,people:l', { roles: NOCREW }),
  meeting_cancel: S('meeting_cancel', 'id:s', { roles: NOCREW }),
  stock_save: S('stock_save', 'id:s,listing_id:s,name:s,unit:s,count:s,low_at:s,buy_note:s', { roles: ['admin', 'operations'] }),
  stock_count: S('stock_count', 'id:s,count:s', { roles: ['admin', 'operations', 'guest_support', 'crew'] }),
  stock_remove: S('stock_remove', 'id:s', { roles: ['admin', 'operations'] }),
  pricing_rule_save: D('pricing_rule_save', 'id:s,listing_id:s,kind:s,name:s,active:b,yearly:b,start_date:s,end_date:s,pct:s,price:s,min_nights:s,nights_from:s,days:s,gap_nights:s,floor:s,ceiling:s'),
  pricing_rule_remove: D('pricing_rule_remove', 'id:s'),
  pricing_switch: D('pricing_switch', 'on:b'),
  pricing_apply: D('pricing_apply', 'listing_id:s,key:s'),
  data_check_answer: S('data_check_answer', 'key:s,subject_id:s,answer:s,reason:s', { roles: NOCREW }),
  data_check_remind: S('data_check_remind', 'subject:s,subject_id:s', { roles: NOCREW }),
  issue_update: S('issue_update', 'id:s,status:s,reply:s', { roles: ['admin', 'guest_support', 'operations'] }),
  maint_add: S('maint_add', 'listing_id:s,turnover_id:s,issue_id:s,title:s,detail:s,kind:s,priority:s,due_on:s,every_days:s', { roles: ['admin', 'operations', 'guest_support', 'crew'] }),
  maint_update: S('maint_update', 'id:s,status:s,due_on:s,priority:s', { roles: ['admin', 'operations'] }),
  maint_done: S('maint_done', 'id:s,note:s,cost:s,charge_owner:b', { roles: ['admin', 'operations'] }),
  supply_item: S('supply_item', 'id:s,do:s,note:s', { roles: ['admin', 'sales', 'operations'], after: 'supply_item' }),
  supply_claim_do: S('supply_claim_do', 'id:s,do:s,note:s', { roles: ['admin', 'sales', 'operations'], after: 'supply_business' }),
  supply_business: S('supply_business', 'id:s,do:s,email:s,note:s', { roles: ['admin', 'sales', 'operations'], after: 'supply_business' }),
  review_reply: S('review_reply', 'id:s,reply:s', { roles: ['admin', 'guest_support'] }),
  review_add: S('review_add', 'listing_id:s,source:s,rating:s,author:s,body:s,url:s,stayed_on:s', { roles: ['admin', 'guest_support'] }),
  review_hide: D('review_hide', 'id:s,hide:b,reason:s'),
  chat_reply: S('chat_reply', 'id:s,body:s', { roles: ['admin', 'guest_support', 'sales', 'operations'], after: 'chat_reply' }),
  chat_close: S('chat_close', 'id:s', { roles: ['admin', 'guest_support', 'sales', 'operations'], after: 'chat_close' }),
  owner_approve: S('owner_approve', 'lead_id:s,name:s,email:s,phone:s,company:s', { roles: ['admin', 'sales'], after: 'owner_approve' }),
  owner_update: D('owner_update', 'id:s,fee_pct:s,fee_reason:s,status:s,company:s,notes:s'),
  owner_nudge: S('owner_nudge', 'listing_id:s', { roles: ['admin', 'sales', 'guest_support'] }),
  owner_stage_override: D('owner_stage_override', 'listing_id:s,code:s,status:s,note:s'),
  agreement_remind: S('agreement_remind', 'owner_id:s', { roles: ['admin', 'sales', 'guest_support'] }),
  agreement_send: S('agreement_send', 'owner_id:s,listing_id:s,fee_pct:s,reason:s,plan:s,tiers:s,monthly:s,starts:s', { roles: ['admin', 'sales'] }),
  owner_document_review: S('owner_document_review', 'id:s,decision:s,reason:s,expires_on:s', { roles: ['admin', 'operations'] }),
  listing_review: S('listing_review', 'id:s,decision:s,note:s', { roles: ['admin', 'operations'] }),
  photo_change: S('photo_change', 'listing_id:s,photo_id:s,action:s', { roles: ['admin', 'operations'], after: 'photo_change' }),
  drive_import: S('drive_import', 'listing_id:s,link:s', { roles: ['admin', 'operations'] }),
  statement_build: S('statement_build', 'owner_id:s,period:s', { roles: FIN }),
  statement_send: S('statement_send', 'id:s,note:s', { roles: FIN, money: true }),
  statement_void: S('statement_void', 'id:s,reason:s', { roles: FIN }),
  expense_add: S('expense_add', 'listing_id:s,amount:s,category:s,note:s,spent_on:s,charge_owner:b,paid_with:s', { roles: ['admin', 'finance', 'operations'] }),
  expense_repeat_add: S('expense_repeat_add', 'listing_id:s,amount:s,category:s,note:s,day:s,charge_owner:b', { roles: FIN }),
  expense_repeat_do: S('expense_repeat_do', 'id:s,do:s,amount:s', { roles: FIN }),
  expense_void: S('expense_void', 'id:s', { roles: FIN }),
  reimbursement_decide: S('reimbursement_decide', 'id:s,decision:s,reason:s', { roles: FIN, money: true }),
  payout_hold: S('payout_hold', 'id:s,hold:b,reason:s', { roles: FIN }),
  payout_awx_release: D('payout_awx_release', 'id:s,checked:b', { money: true }),
  payout_manual: S('payout_manual', 'id:s,reference:s', { roles: FIN, money: true }),
  partner_add: S('partner_add', 'lead_id:s,name:s,email:s,phone:s,kind:s,business:s', { roles: ['admin', 'sales'], after: 'partner' }),
  partner_newkey: S('partner_newkey', 'id:s', { roles: ['admin', 'sales'], after: 'partner' }),
  partner_update: D('partner_update', 'id:s,status:s,guest_pct:s,owner_bounty:s'),
  commission_decide: S('commission_decide', 'id:s,decision:s,reason:s', { roles: FIN, money: true }),
  commission_approve: D('commission_approve', 'month:s,staff_id:s', { money: true }),
  commission_pay: S('commission_pay', 'ids:l,method:s,reference:s', { roles: FIN, money: true }),
  offline_decide: D('offline_decide', 'id:s,approve:b,note:s'),
  refund_decide: D('refund_decide', 'id:s,approve:b,amount_cents:s,reason:s', { money: true, after: 'refund_decide' }),
  credit_set: D('credit_set', 'id:s,staff_id:s,reason:s'),
  payroll: S('payroll', 'step:s,id:s,start:s,end:s,line_id:s,hours:s,adjust:s,adjust_note:s,method:s,reference:s', { roles: FIN, money: true }),
  company: S('company', 'step:s,month:s,note:s', { roles: FIN }),
  ledger_entry: S('ledger_entry', `action:s,id:s,posted_on:s,memo:s,ref:s,${LEDGER}`, { roles: FIN, money: true }),
  ledger_period: S('ledger_period', 'action:s,month:s', { roles: FIN }),
  social: S('social', 'do:s,id:s,month:s,caption:s,url:s', { roles: ['admin', 'sales'] }),
  customer_merge: D('customer_merge', 'keep:s,drop:s'),
  terms_ack: S('terms_ack', 'id:n')
};

const UUID = /^[0-9a-f-]{36}$/;
/** Cuts a client body down to the listed keys and types. Returns the parameters, or the words to show when one is wrong. */
export function readParams(spec: Spec, body: unknown): { ok: true; p: Record<string, unknown> } | { ok: false; error: string } {
  const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
  const p: Record<string, unknown> = {};
  for (const [k, t] of Object.entries(spec.keys)) {
    const v = b[k];
    if (t === 's') p[k] = typeof v === 'string' ? v.trim().slice(0, 4000) : typeof v === 'number' ? String(v) : '';
    else if (t === 'b') p[k] = v === true || v === 'true' || v === 'on';
    else if (t === 'n') { const n = typeof v === 'number' ? v : Number(typeof v === 'string' ? v : ''); p[k] = Number.isFinite(n) ? n : 0; }
    else if (t === 'l') {
      const arr = Array.isArray(v) ? v : typeof v === 'string' ? v.split('\n') : [];
      p[k] = arr.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter(Boolean).slice(0, 200);
      if (k === 'ids' && (p[k] as string[]).some((x) => !UUID.test(x))) return { ok: false, error: 'Pick the lines to pay and try again.' };
    } else {
      const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
      p[k] = Object.fromEntries(Object.entries(o).slice(0, 60).filter(([x, y]) => typeof y === 'boolean' && x.length <= 300));
    }
  }
  return { ok: true, p: { ...p, ...(spec.fixed ?? {}) } };
}
export const roleOk = (spec: Spec, role: Role): boolean => !spec.roles || spec.roles.includes(role);
export const MONEY_ACTIONS = Object.entries(ACTIONS).filter(([, s]) => s.money).map(([k]) => k);
/** For the site's staff pages: a button shows only to a role the database lets press it. */
/** Who may change the price of this stay: Sales until it is signed (app.d_price_change). */
export const priceRole = (role: string, signed: boolean): boolean => mayDo(role, 'price_change') && !(signed && role === 'sales');
export const mayDo = (role: string, name: keyof typeof ACTIONS): boolean => roleOk(ACTIONS[name]!, role as Role);
/** The app's page without the buttons and forms this role may not use. A card that held nothing else goes too. */
export function pressable(d: Doc, role: Role): Doc {
  const may = (a: Act): boolean => { const s = ACTIONS[a.do === 'upload:turnover' ? 'turnover_check' : a.do]; return !s || roleOk(s, role); };
  const keep = (b: Block): Block | null => {
    if (b.t === 'form') return may(b.act) ? b : null;
    if (b.t === 'acts') { const items = b.items.filter(may); return items.length ? { ...b, items } : null; }
    if (b.t === 'list') return { ...b, items: b.items.map((i) => (i.acts ? { ...i, acts: i.acts.filter(may) } : i)) };
    if (b.t !== 'card') return b;
    const body = b.body.map(keep).filter((x): x is Block => x !== null);
    return body.length < b.body.length && body.every((x) => x.t === 'text') ? null : { ...b, body };
  };
  return { ...d, blocks: d.blocks.map(keep).filter((x): x is Block => x !== null), ...(d.pull ? { pull: d.pull.filter((p) => !p.act || may(p.act)) } : {}) };
}
