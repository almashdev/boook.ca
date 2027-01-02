import test from 'node:test';
import assert from 'node:assert/strict';
import { giftUsed, invoiceLead, invoiceRows, invoiceTitle, type InvoiceView } from './invoice.ts';

const v: InvoiceView = { number: 'BKI-1001', kind: 'invoice', to_name: 'Olga Example', company: 'Example Homes', lines: [{ label: 'Photo day', amount_cents: 20000 }], tax_bps: 1300, tax_cents: 2600, total_cents: 22600, paid_cents: 0, open_cents: 22600, due_on: '2027-02-01', note: null, status: 'sent', said_at: null, sent_on: '2027-01-02', gift_for: null, gift_send_on: null };
test('an invoice says what is open, and a part payment shows what is left', () => {
  assert.equal(invoiceTitle(v), '$226.00 to pay'); assert.match(invoiceLead(v), /^Invoice BKI-1001 for Olga Example, Example Homes\. Please pay by Feb 1, 2027\.$/);
  assert.deepEqual(invoiceRows(v), [['Photo day', '$200.00'], ['Tax (13%)', '$26.00'], ['Total', '$226.00']]);
  assert.deepEqual(invoiceRows({ ...v, paid_cents: 10000, open_cents: 12600 }).slice(-2), [['Received', '$100.00'], ['Left to pay', '$126.00']]);
  assert.equal(invoiceTitle({ ...v, status: 'void', open_cents: 0 }), 'There is nothing to pay'); assert.equal(invoiceTitle({ ...v, status: 'paid', open_cents: 0, paid_cents: 22600 }), 'Paid. Thank you.');
});
test('a paid gift card order says where the code goes', () => {
  assert.match(invoiceLead({ ...v, kind: 'gift_card', status: 'paid', open_cents: 0, gift_for: 'Sam', gift_send_on: '2027-02-14' }), /The code goes out on Feb 14, 2027 to Sam\.$/);
  assert.equal(giftUsed({ amount: '$50.00', left: '$0.00' }), '$50.00 was paid with your gift card. The card is used up.');
});
