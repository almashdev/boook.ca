import { dollars } from './money.ts';

// "Still to pay": one row for each amount a guest owes, on their first page, on the stay and in the phone app (REQ-112).
// The database decides what is open (app.account_owed); this only gives it words. The shape is the kit's OwedRow.
export interface OwedRow { key: string; title: string; note?: string; cents: number; currency?: string; dueOn?: string | null; overdue?: boolean; href?: string | null; how?: string | null }
export interface OwedStay { key: string; kind: 'stay' | 'claim'; number: string; listing: string; cents: number; first: boolean; offer_token: string | null; due_on: string | null; overdue: boolean }

export const owedTotal = (rows: ReadonlyArray<{ cents: number }>): number => rows.reduce((a, r) => a + r.cents, 0);
/** `transfer`: cards are off, so each row says how to pay in place of its button. */
export function owedRows(list: ReadonlyArray<OwedStay>, transfer: { email: string | null; help: string } | null): OwedRow[] {
  return list.map((o) => ({ key: o.key, cents: o.cents, dueOn: o.due_on, overdue: o.overdue,
    title: o.kind === 'claim' ? `Damage claim, ${o.listing}` : o.first ? `Your stay at ${o.listing}` : `The rest of your stay at ${o.listing}`,
    note: o.kind === 'claim' ? `Stay ${o.number}. The reason is under Damage claims on your stay.` : o.first ? `Stay ${o.number}. The payment confirms it.` : `Stay ${o.number}. The price changed or nights were added.`,
    how: !transfer ? null : transfer.email ? `Send ${dollars(o.cents, true)} by Interac e-Transfer to ${transfer.email} with ${o.number} as the message. We email you when it arrives.` : `Write to ${transfer.help} with ${o.number} and we send you a way to pay.` }));
}
