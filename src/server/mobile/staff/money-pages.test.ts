import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS, pressable, roleOk } from './actions.ts';
import { REGISTRY } from './pages4.ts';
import type { Act, Block, Doc } from './doc.ts';

const inv = (o: object) => ({ id: '11111111-1111-1111-1111-111111111111', number: 'BKI-1001', kind: 'invoice', to_name: 'Olga Example', company: null, email: 'olga@example.test', lines: [{ label: 'Photo day', amount_cents: 20000 }], tax_bps: 1300, tax_cents: 2600, total_cents: 22600, due_on: '2027-02-01', note: null, status: 'draft', token: 'a', said_at: null, paid_cents: 0, open_cents: 0, late: false, gift: null, ...o });
const acts = (d: Doc): Act[] => { const walk = (b: Block): Act[] => (b.t === 'card' ? b.body.flatMap(walk) : b.t === 'acts' ? b.items : b.t === 'form' ? [b.act] : b.t === 'list' ? b.items.flatMap((i) => i.acts ?? []) : []); return d.blocks.flatMap(walk); };
const c = (role: 'finance' | 'operations', q: Record<string, string> = {}) => ({ role, id: null, q, me: 'me' });

test('invoices: a draft can be changed and sent, a sent one paid, a working gift card sent again, and every button has its write', () => {
  const build = (v: object) => acts(REGISTRY['/staff/invoices']!.build(c('finance'), { i: { rows: [inv(v)], open_cents: 0, gift_cents: 0, gift_on: false, reminders_on: false, would_remind: 0, partners: [] } })).map((a) => a.do);
  assert.deepEqual(build({}), ['invoice_save', 'invoice_send', 'invoice_save', 'invoice_void']);
  assert.deepEqual(build({ status: 'sent', open_cents: 22600 }), ['invoice_save', 'invoice_send', 'invoice_pay', 'invoice_void']);
  for (const deposit of ['held', 'asked']) assert.deepEqual(build({ status: 'sent', deposit, deposit_cents: 22600, stay: 'BK-10001', booking_id: 'b' }), ['invoice_save', 'invoice_send', 'invoice_deposit_take', 'invoice_void']);
  assert.deepEqual(build({ status: 'paid', deposit: 'taken', deposit_cents: 22600, stay: 'BK-10001', paid_cents: 22600 }), ['invoice_save', 'invoice_refund']);
  assert.deepEqual(build({ status: 'paid', paid_cents: 22600, gift: { last4: 'ABCD', status: 'active', balance_cents: 100, amount_cents: 22600 } }), ['invoice_save', 'invoice_refund', 'gift_resend']);
  for (const k of ['invoice_save', 'invoice_send', 'invoice_pay', 'invoice_refund', 'invoice_void', 'invoice_deposit_take', 'gift_resend']) { assert.ok(roleOk(ACTIONS[k]!, 'finance'), k); assert.equal(roleOk(ACTIONS[k]!, 'sales'), false, k); }
});
test('expenses: a receipt is added once by Operations and replaced by Finance; a monthly expense is recorded only on its day', () => {
  const e = { id: 'e1', listing: 'Loft', owner: null, spent_on: '2027-01-02', amount_cents: 1000, category: 'repair', note: 'Lamp', charge_owner: false, status: 'open', by: null, paid_with: 'company', reimburse_status: null, receipt: 'image/jpeg', mine: false };
  const d = { e: { rows: [e], owed: [], listings: [], repeats: [{ id: 'r1', listing: 'Loft', amount_cents: 9000, category: 'utilities', note: 'Internet', charge_owner: false, next_on: '2027-01-01', due: true }, { id: 'r2', listing: 'Loft', amount_cents: 9000, category: 'utilities', note: 'Gas', charge_owner: false, next_on: '2027-02-01', due: false }] } };
  const names = (role: 'finance' | 'operations') => acts(pressable(REGISTRY['/staff/expenses']!.build(c(role, { receipt: 'e1' }), d), role)).map((a) => `${a.do}${a.p?.do ? `:${String(a.p.do)}` : ''}`);
  assert.ok(names('finance').includes('upload:expense')); assert.equal(names('operations').includes('upload:expense'), false);
  assert.deepEqual(names('finance').filter((x) => x.startsWith('expense_repeat_do')), ['expense_repeat_do:record', 'expense_repeat_do:skip', 'expense_repeat_do:stop', 'expense_repeat_do:stop']);
  assert.equal(names('operations').some((x) => x.startsWith('expense_repeat')), false);
});
