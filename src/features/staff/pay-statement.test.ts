import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ledgerPdf } from '@almash/kit/ledger/pdf';
import { statementTables, type Stub } from './pay-statement.ts';

const stub: Stub = { id: 's', start: '2026-12-01', end: '2026-12-14', salary_cents: 56000, hours: 10, hourly_cents: 2000, commission_cents: 6000, tip_cents: 500,
  adjust_cents: -1000, adjust_note: 'Advance', total_cents: 81500, currency: 'USD', paid_at: '2026-12-16T10:00:00Z', paid_method: 'etransfer', paid_ref: 'ET-1' };

test('a pay statement lists every part of the total and how it was paid, and makes a PDF (REQ-112)', async () => {
  const [pay, payment] = statementTables(stub);
  assert.deepEqual(pay!.rows, [['Salary', '', '$560.00'], ['Hours', '10 at $20.00', '$200.00'], ['Commission', '', '$60.00'], ['Tips', '', '$5.00'], ['Adjustment', 'Advance', '-$10.00'], ['Total', 'USD', '$815.00']]);
  assert.deepEqual(payment!.rows, [['Paid on', 'Dec 16, 2026'], ['How', 'e-Transfer'], ['Reference', 'ET-1']]);
  assert.deepEqual(statementTables({ ...stub, paid_at: null, hours: 0, tip_cents: 0, adjust_cents: 0 })[0]!.rows.map((r) => r[0]), ['Salary', 'Commission', 'Total']);
  assert.equal(Buffer.from(await ledgerPdf('BOOOK: Pay statement', 'Sam Example', [pay!, payment!])).subarray(0, 5).toString(), '%PDF-');
});
