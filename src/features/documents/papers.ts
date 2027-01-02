import 'server-only';
import { csvCell } from '@/lib/csv';
import { dayClock, monthName } from '@/lib/clock';
import { day, dayRange, stayTimes } from '@/lib/dates';
import { dollars } from '@/lib/money';
import { waitingWords } from '@/lib/pay-plan';
import { torontoDay } from '@/lib/toronto-day';
import type { Statement } from '@/features/owner/StatementView';
import { makePdf } from './pdf';

// The papers a guest and an owner may download. Each holds only what their own page already shows them.
const money = (c: number) => (c < 0 ? `-${dollars(-c, true)}` : dollars(c, true));
export interface PaperStay { number: string; check_in: string; check_out: string; in_time?: string; out_time?: string; guests: number; listing: { title: string; location: string }; offer: { quote: { lines: Array<{ code: string; label: string; amount_cents: number }> }; total_cents: number } | null;
  payments: Array<{ kind: string; method: string; amount_cents: number; status: string; at: string }>; agreement: { signed_at: string; signer_name: string; document: string; drawn_png?: string | null } | null }
const KIND: Record<string, string> = { stay: 'Payment', extra: 'Extra charge', refund: 'Refund', tip: 'Tip for the team' };
const METHOD: Record<string, string> = { card: 'card', etransfer: 'Interac e-Transfer', cash: 'cash', bank: 'bank transfer' };

export function receiptPdf(s: PaperStay, who: { name: string | null; email: string }, balance: number): Promise<Uint8Array> {
  const paid = s.payments.filter((p) => p.status === 'succeeded' && KIND[p.kind]);
  return makePdf(`BOOOK receipt ${s.number}`, (p) => {
    p.text(`Receipt for stay ${s.number}`, { size: 16, b: true });
    p.text(`${s.listing.title}, ${s.listing.location}`); p.text(`${dayRange(s.check_in, s.check_out)}, ${s.guests} guest${s.guests === 1 ? '' : 's'}`); if (stayTimes(s.in_time, s.out_time)) p.text(stayTimes(s.in_time, s.out_time)); p.text(`For ${who.name ? `${who.name}, ` : ''}${who.email}. Made ${dayClock(new Date().toISOString())}`, { grey: true });
    if (s.offer) { p.h('The price'); for (const l of s.offer.quote.lines) p.pair(l.label, money(l.amount_cents)); p.pair('Total', money(s.offer.total_cents), { b: true }); }
    p.h('Payments'); if (!paid.length) p.text('None yet.');
    for (const y of paid) p.pair(`${KIND[y.kind]}${METHOD[y.method] ? ` by ${METHOD[y.method]}` : ''}, ${dayClock(y.at)}`, money(y.kind === 'refund' ? -y.amount_cents : y.amount_cents));
    if (balance > 0) p.pair('Left to pay', money(balance), { b: true });
    p.gap(10); p.text('All amounts are in Canadian dollars. A damage deposit is a hold on a card, not a payment, so it is not listed.', { grey: true, size: 8 });
  });
}
export function agreementPdf(s: PaperStay): Promise<Uint8Array> {
  const a = s.agreement!;
  return makePdf(`BOOOK stay agreement ${s.number}`, (p, drawn) => {
    p.text(`Stay agreement ${s.number}`, { size: 16, b: true }); p.text(`${s.listing.title}, ${dayRange(s.check_in, s.check_out)}`, { grey: true }); p.gap();
    p.text(a.document); p.gap(12); p.rule(); if (drawn) p.image(drawn, 240, 72, 24); p.text(`Signed by ${a.signer_name} on ${dayClock(a.signed_at)}, Toronto time.`, { b: true });
  }, a.drawn_png);
}
export function statementPdf(s: Statement): Promise<Uint8Array> {
  return makePdf(`BOOOK owner statement ${monthName(s.period)}`, (p) => {
    p.text(`Owner statement: ${monthName(s.period)}`, { size: 16, b: true }); p.text(`${s.owner}${s.company ? `, ${s.company}` : ''}${s.sent_at ? `. Sent ${torontoDay(s.sent_at)}.` : ''}`, { grey: true });
    p.h('Stays on this statement');
    if (!s.lines.length) p.text('None.');
    else p.table(['Stay', 'Place', 'Dates', 'Nights', 'Revenue', 'Fee', 'Damage', 'Your share'], s.lines.map((l) => [`${l.number}${l.status === 'cancelled' ? ' (cancelled)' : ''}`, l.listing, dayRange(l.check_in, l.check_out), String(l.nights), money(l.base_cents), money(-l.fee_cents), money(l.damage_cents), money(l.owner_cents + l.damage_cents)]), [0.12, 0.2, 0.17, 0.08, 0.12, 0.1, 0.09, 0.12]);
    const waiting = waitingWords(s.waiting); if (waiting) p.text(waiting, { grey: true });
    if (s.monthly?.length) { p.h('Flat amount for the month'); for (const m of s.monthly) p.pair(m.listing, money(-m.amount_cents)); p.text('It is part of the management fee below.', { grey: true }); }
    p.h('Expenses charged to you');
    if (!s.expenses.length) p.text('None.');
    for (const e of s.expenses) p.pair(`${day(e.spent_on)}, ${e.listing}: ${e.note}`, money(-e.amount_cents));
    p.h('The amount');
    p.pair('Stay revenue for you', money(s.stays_cents)); p.pair('Management fee', money(-s.fee_cents)); p.pair('Damage paid by guests', money(s.damage_cents)); p.pair('Expenses', money(-s.expense_cents));
    if (s.carried_cents) p.pair('Balance from an earlier statement', money(s.carried_cents));
    p.pair(s.net_cents < 0 ? 'Carried to your next statement' : 'Amount for you', money(s.net_cents), { b: true });
    if (s.payout) { p.gap(); p.text(`Payout: ${s.payout.status === 'sent' ? `sent ${torontoDay(s.payout.sent_at)}` : `due from ${torontoDay(s.payout.eligible_at)}`}.`); }
    if (s.note) { p.gap(); p.text(s.note); }
    p.gap(10); p.text('Taxes guests pay go to the government and are not revenue. The cleaning fee and the damage deposit are handled as your agreement says.', { grey: true, size: 8 });
  });
}
export interface OwnerYear { year: number; owner: string | null; company: string | null; years: number[]; paid_cents: number;
  months: Array<{ id: string; period: string; stays: number; stays_cents: number; fee_cents: number; damage_cents: number; expense_cents: number; net_cents: number }>;
  properties: Array<{ listing: string; nights: number; stays_cents: number; fee_cents: number; damage_cents: number; expense_cents: number }>; expenses: Array<{ category: string; amount_cents: number }> }
export const yearTotals = (y: OwnerYear) => y.months.reduce((a, m) => ({ stays_cents: a.stays_cents + m.stays_cents, fee_cents: a.fee_cents + m.fee_cents, damage_cents: a.damage_cents + m.damage_cents, expense_cents: a.expense_cents + m.expense_cents, net_cents: a.net_cents + m.net_cents }), { stays_cents: 0, fee_cents: 0, damage_cents: 0, expense_cents: 0, net_cents: 0 });
export function yearPdf(y: OwnerYear): Promise<Uint8Array> {
  const t = yearTotals(y), row = (a: string, v: { stays_cents: number; fee_cents: number; damage_cents: number; expense_cents: number }, net: number) => [a, money(v.stays_cents), money(-v.fee_cents), money(v.damage_cents), money(-v.expense_cents), money(net)];
  return makePdf(`BOOOK year summary ${y.year}`, (p) => {
    p.text(`Year summary ${y.year}`, { size: 16, b: true }); p.text(`${y.owner ?? ''}${y.company ? `, ${y.company}` : ''}. Made ${dayClock(new Date().toISOString())} from the statements sent for the year.`, { grey: true });
    p.h('By month'); if (!y.months.length) p.text('No statement was sent for this year.');
    else { p.table(['Month', 'Revenue', 'Fee', 'Damage', 'Expenses', 'For you'], [...y.months.map((m) => row(monthName(m.period), m, m.net_cents)), row('Total', t, t.net_cents)], [0.25, 0.15, 0.15, 0.15, 0.15, 0.15]);
      p.h('By property'); p.table(['Property', 'Nights', 'Revenue', 'Fee', 'Expenses'], y.properties.map((q) => [q.listing, String(q.nights), money(q.stays_cents), money(-q.fee_cents), money(-q.expense_cents)]), [0.4, 0.12, 0.16, 0.16, 0.16]);
      if (y.expenses.length) { p.h('Expenses by kind'); for (const e of y.expenses) p.pair(e.category, money(-e.amount_cents)); }
      p.h('Paid out'); p.pair(`Payouts sent to you in ${y.year}`, money(y.paid_cents)); }
    p.gap(10); p.text('Months are the months of the statements. A payout can arrive in the month after its statement. This is a summary of our records, not tax advice: give it to your accountant with your statements.', { grey: true, size: 8 });
  });
}
export function yearCsv(y: OwnerYear): string {
  const c = (n: number) => (n / 100).toFixed(2), t = yearTotals(y);
  return [['Month', 'Stays', 'Stay revenue', 'Management fee', 'Damage paid', 'Expenses', 'Amount for you'], ...y.months.map((m) => [m.period.slice(0, 7), m.stays, c(m.stays_cents), c(-m.fee_cents), c(m.damage_cents), c(-m.expense_cents), c(m.net_cents)]),
    ['Total', y.months.reduce((a, m) => a + m.stays, 0), c(t.stays_cents), c(-t.fee_cents), c(t.damage_cents), c(-t.expense_cents), c(t.net_cents)], [],
    ['Property', 'Nights', 'Stay revenue', 'Management fee', 'Damage paid', 'Expenses'], ...y.properties.map((p) => [p.listing, p.nights, c(p.stays_cents), c(-p.fee_cents), c(p.damage_cents), c(-p.expense_cents)]), [],
    ['Expense', 'Amount'], ...y.expenses.map((e) => [e.category, c(-e.amount_cents)]), [], [`Payouts sent in ${y.year}`, c(y.paid_cents)]].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
