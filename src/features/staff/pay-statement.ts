import type { LedgerTable } from '@almash/kit/ledger';
import { day } from '../../lib/dates.ts';
import { dollars } from '../../lib/money.ts';

// One pay statement as tables for the kit's report PDF: what was earned, then how it was paid. The figures are the
// person's own statement from app.s_my_pay; the total is the database's, never added up again here.
export interface Stub {
  id: string; start: string; end: string; salary_cents: number; hours: number; hourly_cents: number; commission_cents: number; tip_cents: number
  adjust_cents: number; adjust_note: string | null; total_cents: number; currency: string; paid_at: string | null; paid_method: string | null; paid_ref: string | null
}
const METHOD: Record<string, string> = { bank: 'Bank transfer', etransfer: 'e-Transfer', wise: 'Wise', cash: 'Cash', other: 'Another way' };

export function statementTables(s: Stub): LedgerTable[] {
  const money = (c: number) => dollars(c, true);
  const rows = [['Salary', '', money(s.salary_cents)]];
  if (s.hours > 0) rows.push(['Hours', `${s.hours} at ${money(s.hourly_cents)}`, money(Math.round(s.hours * s.hourly_cents))]);
  rows.push(['Commission', '', money(s.commission_cents)]);
  if (s.tip_cents) rows.push(['Tips', '', money(s.tip_cents)]);
  if (s.adjust_cents) rows.push(['Adjustment', s.adjust_note ?? '', money(s.adjust_cents)]);
  rows.push(['Total', s.currency, money(s.total_cents)]);
  const paid = s.paid_at ? [['Paid on', day(s.paid_at)], ['How', METHOD[s.paid_method ?? ''] ?? ''], ['Reference', s.paid_ref ?? '']] : [['Status', 'Approved, to be paid']];
  return [{ title: 'Pay', head: ['Item', 'Detail', 'Amount'], rows }, { title: 'Payment', head: ['', ''], rows: paid }];
}
