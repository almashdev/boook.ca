import test from 'node:test';
import assert from 'node:assert/strict';
import { giftDoc, invoiceDoc } from './invoice-doc.ts';
import type { InvoiceView } from '../../lib/invoice.ts';

const v: InvoiceView & { steps: string[] | null; help: string } = { number: 'BKI-1001', kind: 'invoice', to_name: 'Olga Example', company: null, lines: [{ label: 'Photo day', amount_cents: 20000 }], tax_bps: 0, tax_cents: 0, total_cents: 20000, paid_cents: 0, open_cents: 20000, due_on: '2027-02-01', note: null, status: 'sent', said_at: null, sent_on: '2027-01-02', gift_for: null, gift_send_on: null, steps: ['Open your bank app'], help: 'desk@example.test' };
test('the app shows how to pay an invoice, "I sent it" until it was said, and nothing to pay once it is paid', () => {
  const s = (x: typeof v) => JSON.stringify(invoiceDoc('a'.repeat(64), x));
  assert.match(s(v), /1\. Open your bank app/); assert.match(s(v), /"do":"money:said"/);
  assert.doesNotMatch(s({ ...v, said_at: '2027-01-03T10:00:00Z' }), /money:said/); assert.match(s({ ...v, said_at: '2027-01-03T10:00:00Z' }), /We look for your e-Transfer/);
  assert.doesNotMatch(s({ ...v, status: 'paid', open_cents: 0, paid_cents: 20000, steps: null }), /e-Transfer/);
});
test('the gift card form sends its own fields the way every app form does', () => {
  const s = JSON.stringify(giftDoc({ on: true, min_cents: 2500, max_cents: 100000 }));
  for (const k of ['need_amount', 'name', 'email', 'need_to_name', 'need_to_email', 'message', 'need_send_on']) assert.match(s, new RegExp(`"name":"${k}"`));
  assert.match(s, /"do":"form:gift_order"/); assert.match(s, /Amount \(\$25 to \$1,000\)/);
});
