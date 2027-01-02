/* eslint-disable @typescript-eslint/no-explicit-any */
import { stop } from '@almash/kit/time';
import { CLAIM_WORDS, claimActs, claimLine, type ClaimRow } from '@almash/kit/claim';
import { COVER_AUTO, COVER_BEST, PHOTO_OPS } from '../../../lib/photo-edit.ts';
import { depositLine, remindNote } from '../../../lib/invoice.ts';
import { waitingWords } from '../../../lib/pay-plan.ts';
import { payoutAwxCheck, payoutAwxLine } from '../../../lib/payout-awx.ts';
import { acts, badge, card, f, form, kv, list, opts, statusTone, text, warnCard, when, words, wordsCap, type Block, type Item } from './doc.ts';
import { ACTION_WORDS, SOCIAL_EMPTY, SOCIAL_INTRO, STATE_WORDS, channelName, dayName, formatName, monthName, planSummary, postActions, type SocialPlan } from '@almash/kit/social/model';
import { ledgerCsv, ledgerTables as tables, VIEWS } from '@almash/kit/ledger';
import { FEE_PLANS, TIERS_HINT } from '../../../lib/fee-plan.ts';
import { OWNER_FILE_STATUS } from '../../../lib/owner-files.ts';
import { mayDo } from './actions.ts';
import { A, rowsOf, chips, dataChecks, doc, history, link, money, signed, type Page } from './pages.ts';

type J = any;
/** A photo's address; an edited one carries its edit, so the phone shows the new picture and not the one it kept. */
const photoFile = (p: J): string => (p.edit ? `${p.id}?v=${p.edit}` : p.id);
const month = (q: Record<string, string>, k = 'month') => (q[k] && /^\d{4}-\d{2}(-\d{2})?$/.test(q[k]!) ? `${q[k]!.slice(0, 7)}-01` : '');
const shift = (m: string, n: number) => { const d = new Date(`${m}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
const plain = (html: string) => html.replace(/(<span class="gd-lbl">[^<]*)<\/span>/g, '$1: </span>').replace(/(<(?:span|b)[^>]*gd-n[^>]*>\s*\d+)\s*<\/(span|b)>/g, '$1. </$2>').replace(/<\/(td|th)>\s*(?=<t[dh])/g, ': ').replace(/<\/(li|p|tr|h\d|div)>/g, '\n').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\n{3,}/g, '\n\n').trim();
/** The books' tables with the site's own words (src/features/staff/ledger.ts). */
const ledgerTables = (d: Record<string, unknown>, plainNumbers = false) => tables(d, plainNumbers, { party: 'Owner, partner or staff', payee: 'Owner or partner', money: (c) => signed(c) });
const kpi = (v: number | null, unit: string) => (v === null ? 'No cases yet' : unit === 'pct' ? `${v}%` : unit === 'min' ? `${v} min` : unit === 'nights' ? `${v} nights` : String(v));
const METHODS = opts(['etransfer', 'e-Transfer'], ['bank', 'Bank transfer'], ['wise', 'Wise'], ['cash', 'Cash'], ['other', 'Other']);

export const PAGE_C: Record<string, Page> = {
  '/staff/approvals': {
    reads: () => [{ key: 'a', name: 'approvals' }],
    build: (_c, d) => { const a = d.a;
      return doc('/staff/approvals', 'Approvals', { lead: 'Refunds above the Finance limit and owners asking to take a property offline.' },
        card(`Refunds (${a.refunds.length})`, list('No refunds waiting.', a.refunds.map((r: J): Item => ({ key: r.id, title: `${money(r.amount_cents)} on ${r.number} (received ${money(r.paid_cents)})`, sub: `asked by ${r.asked_by} ${when(r.at)}${r.note ? `. ${r.note}` : ''}${r.mine ? '. You asked for this one or lowered the price, so another Admin decides it.' : ''}`, go: `/staff/requests/${r.booking_id}`,
          acts: r.mine ? undefined : [A('refund_decide', 'Approve and send', { id: r.id, approve: true, amount_cents: r.amount_cents }, { money: true, confirm: `Approve and send ${money(r.amount_cents)}?` }), A('refund_decide', 'Decline', { id: r.id, approve: false }, { tone: 'quiet', money: true, fields: [f('reason', 'Why not', 'text', { required: true, min: 3 })] })] })))),
        card(`Take a property offline (${a.offline.length})`, list('No requests waiting.', a.offline.map((r: J): Item => ({ key: r.id, title: `${r.listing}${r.owner ? ` (${r.owner})` : ''}: ${r.from} to ${r.to ?? 'further notice'}`, sub: `${r.reason}. ${r.stays.length === 0 ? 'No stays on these dates.' : `Stays on these dates, to move or cancel after approval: ${r.stays.map((k: J) => k.number).join(', ')}.`}`, go: `/staff/owners/listing/${r.listing_id}`,
          acts: [A('offline_decide', 'Approve', { id: r.id, approve: true }), A('offline_decide', 'Decline', { id: r.id, approve: false }, { tone: 'quiet', fields: [f('note', 'Why not (the owner reads it)', 'text', { required: true, min: 5 })] })] })))),
        card('Decided in the last 30 days', list('Nothing yet.', a.recent.map((r: J, i: number) => ({ key: String(i), title: `${when(r.at)}: ${r.what}`, sub: r.by ? `by ${r.by}` : undefined, badges: [badge(r.status)] })))));
    }
  },
  '/staff/commissions': {
    reads: (c) => [{ key: 'c', name: 'commissions', p: { month: month(c.q) } }],
    build: (c, d) => { const x = d.c; const m = x.month as string; const approved = (x.rows as J[]).filter((r) => r.status === 'approved');
      return doc('/staff/commissions', 'Commissions', { lead: "Sales earn on the nights of completed stays paid in full, by the month's tier. Support, operations, finance and crews are thanked in Helped instead." },
        chips([{ label: 'Earlier month', go: `/staff/commissions?month=${shift(m, -1)}` }, { label: m.slice(0, 7), go: `/staff/commissions?month=${m}`, on: true }, { label: 'Later month', go: `/staff/commissions?month=${shift(m, 1)}` }]),
        card('By person', list('No commission in this month.', x.people.map((p: J) => ({ key: p.staff_id, title: p.name, sub: `Nights ${p.nights ?? 0}. Counting ${money(p.accrued)}. Approved ${money(p.approved)}. Paid ${money(p.paid)}`,
          acts: c.role === 'admin' && x.ended && (p.accrued ?? 0) !== 0 ? [A('commission_approve', 'Approve', { month: m, staff_id: p.staff_id }, { money: true, confirm: `Approve ${p.name}'s month?` })] : undefined }))),
          c.role === 'admin' ? text(x.ended ? 'The month has ended: its tiers are final.' : 'This month is still open. Approve it once it ends, so its tier is final.', true) : null,
          c.role === 'admin' && x.ended && (x.rows as J[]).some((r) => r.status === 'accrued') ? acts(A('commission_approve', 'Approve the whole month', { month: m }, { money: true, confirm: 'Approve the whole month?' })) : null),
        card('Every line', list('Nothing yet.', x.rows.map((r: J) => ({ key: r.id, title: `${r.staff}: ${r.number}, ${r.listing}${r.kind === 'adjust' ? ' (adjustment)' : ''}`, sub: `${r.nights} nights, counted on ${money(r.base_cents)}, rate ${r.bps / 100}%, amount ${money(r.amount_cents)}${r.paid_ref ? ` ${r.paid_ref}` : ''}`, badges: [badge(words(r.status), r.status === 'paid' ? 'dark' : r.status === 'approved' ? 'gold' : 'plain')] }))),
          approved.length ? form([f('ids', 'Lines to pay', 'checks', { required: true, options: approved.map((r: J) => ({ value: r.id, label: `${r.staff}: ${r.number}, ${money(r.amount_cents)}` })) }), f('method', 'Paid by', 'select', { options: METHODS, value: 'etransfer' }), f('reference', 'Reference', 'text', { required: true, max: 120 })], A('commission_pay', 'Mark the ticked lines paid', {}, { money: true, confirm: 'Mark the ticked lines paid?' })) : null,
          approved.length ? text('Approved lines not paid here go on the next pay run by themselves.', true) : null));
    }
  },
  '/staff/company': {
    reads: (c) => [{ key: 'c', name: 'company', p: { month: month(c.q) } }],
    build: (c, d) => { const x = d.c; const fg = x.figures; const m = x.month as string; const R = (k: string, v: string): [string, string] => [k, v];
      return doc(`/staff/company`, `Company statement, ${m.slice(0, 7)}`, { lead: 'Booked: stays that checked out in the month. Cash: money that moved in the month. Salaries are paid in their own currency and shown apart.', badges: [badge(x.status === 'final' ? `Final${x.final_by ? `, by ${x.final_by}` : ''}` : x.status === 'draft' ? 'Draft' : 'Live figures (not drafted yet)', x.status === 'final' ? 'dark' : 'gold')] },
        chips(x.months.map((k: J) => ({ label: `${k.period.slice(0, 7)}${k.status === 'final' ? ' (final)' : ''}`, go: `/staff/company?month=${k.period}`, on: k.period === m }))),
        card('Booked', kv([R('Stays', String(fg.booked.stays)), R('Nights', String(fg.booked.nights)), R('Nights revenue', money(fg.booked.nights_cents)), R('Cleaning fees', money(fg.booked.cleaning_cents)), R('Taxes collected (to remit)', money(fg.booked.tax_cents)), R("Owners' share", money(fg.booked.owner_share_cents)), R('Management fees', money(fg.booked.fee_cents)), R('Our own places', money(fg.booked.own_places_cents)), R('Damage kept from holds', money(fg.booked.damage_cents)), R('Other invoices paid', money(fg.booked.invoices_cents))])),
        card('Cash', kv([R('Received from guests', money(fg.cash.received_cents)), R('Refunded', money(fg.cash.refunded_cents)), R('Paid out to owners and partners', money(fg.cash.payouts_cents)), R('Owner statements', `${fg.statements.sent} of ${fg.statements.owners} sent`), R('Net to owners on statements', money(fg.statements.net_to_owners_cents))])),
        card('Costs', kv([R('Our expenses', money(fg.costs.expenses_cents)), R('Sales commissions', money(fg.costs.staff_commission_cents)), R('Partner commissions', money(fg.costs.partner_commission_cents)), ...Object.entries(fg.costs.payroll).map(([cur, v]): [string, string] => [`Pay sent (${cur})`, `${money(v as number)} ${cur}`])])),
        card('Result (CAD, before pay)', kv([R('Earned', money(fg.earned_cents)), R('Less expenses and commissions', money(fg.earned_cents - fg.result_cents)), R('Result', money(fg.result_cents))])),
        card(`Stays in the month (${fg.stays.length})`, list('', fg.stays.map((s: J) => ({ key: s.number, title: `${s.number}, ${s.listing}`, sub: `${s.check_in} to ${s.check_out}${s.owned ? ', owner' : ', ours'}${s.sales ? `, credited to ${s.sales}` : ''}` })))),
        x.ended && x.status !== 'final' ? card('Check and close', form([f('note', 'Note for the record (optional)', 'text', { max: 1000, value: x.note ?? '' })], A('company', "Draft it again from today's figures", { step: 'build', month: m }, { tone: 'quiet' })),
          c.role === 'admin' ? form([f('note', 'Note for the record (optional)', 'text', { max: 1000, value: x.note ?? '' })], A('company', 'Make it final', { step: 'final', month: m }, { confirm: 'Make this month final?' })) : null) : null, x.note ? text(`Note: ${x.note}`) : null);
    }
  },
  '/staff/invoices': {
    reads: () => [{ key: 'i', name: 'invoices' }],
    build: (_c, d) => { const x = d.i, rows = x.rows as J[];
      const HOW = opts(['etransfer', 'E-transfer'], ['cash', 'Cash'], ['other', 'Other']), lines = (v?: J) => [1, 2, 3, 4, 5].flatMap((i) => { const l = v?.lines[i - 1]; return [f(`item${i}`, i === 1 ? 'What it is for' : `Line ${i} (optional)`, 'text', { required: i === 1, max: 200, value: l?.label }), f(`amount${i}`, i === 1 ? 'Amount ($)' : `Line ${i}, amount ($)`, 'number', { required: i === 1, min: 0.01, value: l ? (l.amount_cents / 100).toFixed(2) : undefined })]; });
      const stays = (v?: J) => { const o: Array<[string, string]> = [...(x.holds ?? []).map((h: J): [string, string] => [h.id, `${h.number}, ${h.name ?? 'guest'}: ${money(h.cents)} held`]), ...(v?.booking_id && !(x.holds ?? []).some((h: J) => h.id === v.booking_id) ? [[v.booking_id, `${v.stay}: nothing held that is free`] as [string, string]] : [])];
        return o.length ? [f('booking_id', 'A stay with a deposit on hold (optional)', 'select', { options: opts(['', 'No stay'], ...o), value: v?.booking_id ?? '', hint: 'It goes to the guest of the stay. Leave the name and the email empty to use theirs.' }), f('use_deposit', 'Use the held deposit', 'switch', { value: !!v?.use_deposit })] : []; };
      const fields = (v?: J) => [...(!v && x.partners.length ? [f('partner_id', 'A partner (leave it on Somebody else to type a name)', 'select', { options: opts(['', 'Somebody else'], ...x.partners.map((p: J): [string, string] => [p.id, p.name])), value: '' })] : []), ...stays(v), f('to_name', 'Name', 'text', { max: 120, value: v?.to_name }), f('company', 'Company (optional)', 'text', { max: 120, value: v?.company ?? undefined }), f('email', 'Email it goes to', 'email', { max: 200, value: v?.email }),
        ...lines(v), f('tax_pct', 'Tax (%)', 'number', { min: 0, max: 30, value: v ? v.tax_bps / 100 : 13 }), f('due_on', 'Due on (empty: in 14 days)', 'date', { value: v?.due_on }), f('note', 'A word to them (optional)', 'text', { max: 500, value: v?.note ?? undefined })];
      return doc('/staff/invoices', 'Invoices', { lead: 'Bill any person or company, partners too. They get a page that shows how to pay. Gift cards sold on the site are here too.', search: true },
        { t: 'stats', items: [{ k: 'Open on invoices', v: money(x.open_cents) }, { k: 'On gift cards, not used yet', v: money(x.gift_cents) }] }, text(remindNote(x), true),
        acts(A('invoice_save', 'Write an invoice', {}, { fields: fields() })),
        list('No invoices yet.', rows.map((v): Item => ({ key: v.id, title: `${money(v.total_cents)}, ${v.company ?? v.to_name}`, sub: [`${v.number}, ${v.email}`, v.status === 'draft' ? 'Not sent yet' : `Due ${v.due_on}`, v.lines.map((l: J) => `${l.label} ${money(l.amount_cents)}`).join(', '), v.paid_cents > 0 ? `Received ${money(v.paid_cents)}` : '', depositLine(v as Parameters<typeof depositLine>[0]) ?? '',
          v.gift ? `Gift card ending ${v.gift.last4}, ${v.gift.status === 'active' ? `${money(v.gift.balance_cents)} left` : v.gift.status === 'waiting' ? 'starts when the money is recorded' : 'never started'}` : ''].filter(Boolean).join('. '),
          badges: [badge(v.late ? 'late' : v.status === 'sent' ? (v.open_cents > 0 ? 'waits for payment' : 'waits for the deposit') : v.status, v.status === 'paid' ? 'dark' : v.late ? 'warn' : v.status === 'sent' ? 'gold' : 'plain'), ...(v.said_at ? [badge('they say it is sent', 'gold')] : [])],
          acts: [...(v.status === 'draft' || v.status === 'sent' ? [A('invoice_send', v.status === 'draft' ? 'Send it' : 'Send it again', { id: v.id }, { tone: 'quiet', confirm: `Email it to ${v.email}?` })] : []), ...(v.status === 'draft' ? [A('invoice_save', 'Change it', { id: v.id }, { tone: 'quiet', fields: fields(v) })] : []),
            ...(v.deposit === 'held' || v.deposit === 'asked' ? [A('invoice_deposit_take', 'Take it from the deposit', { id: v.id }, { money: true, confirm: `Take ${money(v.deposit_cents)} from the deposit of ${v.stay}?` })] : []),
            ...(v.open_cents > 0 ? [A('invoice_pay', 'Record money received', { id: v.id }, { money: true, fields: [f('amount', `Amount (${money(v.open_cents)} is open)`, 'number', { required: true, min: 0.01 }), f('method', 'How', 'select', { options: HOW, value: 'etransfer' }), f('note', 'Note', 'text', { max: 500 })] })] : []),
            ...(v.paid_cents > 0 ? [A('invoice_refund', 'Write down money you sent back', { id: v.id }, { money: true, tone: 'quiet', fields: [f('amount', 'Amount', 'number', { required: true, min: 0.01, hint: 'This sends no money. Send it from the bank first.' }), f('method', 'How', 'select', { options: HOW, value: 'etransfer' }), f('note', 'Why', 'text', { required: true, min: 5, max: 300 }), f('mistake', 'It was recorded by mistake: no money moved and nobody gets an email', 'switch')] })] : []),
            ...(v.gift?.status === 'active' ? [A('gift_resend', 'Send the code again', { id: v.id }, { tone: 'quiet', confirm: 'Email the code again?' })] : []), ...(v.status === 'draft' || (v.status === 'sent' && v.paid_cents === 0) ? [A('invoice_void', 'Void it', { id: v.id }, { tone: 'quiet', confirm: 'Void this invoice?' })] : [])] }))));
    }
  },
  '/staff/expenses': {
    reads: () => [{ key: 'e', name: 'expenses' }],
    build: (c, d) => { const x = d.e; const fi = c.role === 'finance' || c.role === 'admin';
      // one expense with its receipt: the picture, and the button to add or replace it
      const one = (x.rows as J[]).find((e) => e.id === c.q.receipt);
      return doc('/staff/expenses', 'Expenses', { lead: "Repairs, supplies and other costs for a property. Charged to the owner, they come off the owner's next statement.", search: true },
        one ? card(`Receipt: ${money(one.amount_cents)}, ${one.listing}`, one.receipt?.startsWith('image/') ? { t: 'files', ids: [one.id], alt: 'Receipt', base: 'files' } : text(one.receipt ? 'The receipt is a PDF. Open it on this page of the website.' : 'No receipt yet.', true),
          one.status !== 'void' && (fi || !one.receipt) ? { t: 'form', fields: [], act: { do: 'upload:expense', label: one.receipt ? 'Put another photo in its place' : 'Add a photo of the receipt', p: { id: one.id } } } : null) : null,
        card('Add an expense', form([f('listing_id', 'Property', 'select', { required: true, options: opts(...x.listings.map((l: J): [string, string] => [l.id, `${l.title}${l.owned ? '' : ' (BOOOK)'}`])) }), f('amount', 'Amount ($)', 'number', { required: true, min: 0.01 }), f('spent_on', 'Date', 'date'),
          f('category', 'Kind', 'select', { options: opts('repair', 'supplies', 'cleaning', 'utilities', 'furnishing', 'other') }), f('note', 'What it was for (the owner reads it)', 'text', { required: true, min: 3, max: 500 }),
          f('paid_with', 'Whose money?', 'select', { required: true, options: opts(['own', 'My own money (pay me back)'], ['company', 'Company card or cash']) }), f('charge_owner', 'Charge to the owner', 'switch', { value: true })], A('expense_add', 'Add the expense', {}))),
        fi || x.repeats.length ? card('Monthly expenses', text('A cost that comes back every month. On its day Finance gets a To do. Nothing is recorded until you press Record it.', true),
          list('No monthly expenses yet.', (x.repeats as J[]).map((e): Item => ({ key: e.id, title: `${money(e.amount_cents)}, ${e.listing}`, sub: `${e.category[0].toUpperCase()}${e.category.slice(1)}: ${e.note}. ${e.due ? 'Due' : 'Next on'} ${e.next_on}`, badges: e.due ? [badge('due', 'gold')] : [], acts: !fi ? undefined : [...(e.due ? [
            A('expense_repeat_do', 'Record it', { id: e.id, do: 'record' }, { fields: [f('amount', 'Amount on the bill ($)', 'number', { required: true, min: 0.01, value: (e.amount_cents / 100).toFixed(2) })] }), A('expense_repeat_do', 'Skip this month', { id: e.id, do: 'skip' }, { tone: 'quiet' })] : []), A('expense_repeat_do', 'Stop it', { id: e.id, do: 'stop' }, { tone: 'quiet', confirm: 'Stop this monthly expense?' })] }))),
          fi ? acts(A('expense_repeat_add', 'Add a monthly expense', {}, { tone: 'quiet', fields: [f('listing_id', 'Property', 'select', { required: true, options: opts(...x.listings.map((l: J): [string, string] => [l.id, `${l.title}${l.owned ? '' : ' (BOOOK)'}`])) }), f('amount', 'Amount ($)', 'number', { required: true, min: 0.01 }), f('day', 'Day of the month', 'number', { required: true, min: 1, max: 31, value: 1 }),
            f('category', 'Kind', 'select', { options: opts('repair', 'supplies', 'cleaning', 'utilities', 'furnishing', 'other'), value: 'utilities' }), f('note', 'What it is for', 'text', { required: true, min: 3, max: 500 }), f('charge_owner', 'Charge to the owner', 'switch')] })) : null) : null,
        x.owed.length ? card(fi ? 'Reimbursements owed' : 'Owed to you', list('', x.owed.map((e: J) => ({ key: e.id, title: `${money(e.amount_cents)} to ${e.by ?? 'staff'}, ${e.listing}, ${e.spent_on}`, sub: `${e.note}${fi && e.mine ? '. Someone else in Finance decides your own expense.' : !fi ? '. Finance pays it back or tells you why not.' : ''}`,
          acts: fi && !e.mine ? [A('reimbursement_decide', 'Paid back', { id: e.id, decision: 'paid' }, { money: true, confirm: 'Mark as paid back?' }), A('reimbursement_decide', 'Decline', { id: e.id, decision: 'declined' }, { tone: 'quiet', money: true, fields: [f('reason', 'Why it is declined', 'text', { required: true, min: 3, max: 300 })] })] : undefined })))) : null,
        card(undefined, list('No expenses yet.', x.rows.map((e: J) => ({ key: e.id, title: `${money(e.amount_cents)} ${e.category}: ${e.note}`, sub: `${e.spent_on}, ${e.listing}. ${e.paid_with === 'own' ? `Own money, ${e.reimburse_status === 'paid' ? 'paid back' : e.reimburse_status === 'declined' ? `declined${e.reimburse_note ? `: ${e.reimburse_note}` : ''}` : 'owed'}` : 'Company'}. Charged to ${e.charge_owner ? e.owner ?? 'Owner' : 'BOOOK'}`,
          badges: [badge(e.status.replace('_', ' ')), ...(e.receipt ? [badge('receipt')] : [])], go: `/staff/expenses?receipt=${e.id}`, acts: e.status === 'open' && fi ? [A('expense_void', 'Void', { id: e.id }, { tone: 'quiet', confirm: 'Void this expense?' })] : undefined })))));
    }
  },
  '/staff/maintenance': {
    reads: (c) => [{ key: 'm', name: 'maintenance', p: { listing_id: /^[0-9a-f-]{36}$/.test(c.q.listing ?? '') ? c.q.listing : '' } }],
    build: (c, d) => { const x = d.m; const ops = c.role === 'operations' || c.role === 'admin'; const open = x.rows.filter((r: J) => r.status === 'open' || r.status === 'scheduled'); const closed = x.rows.filter((r: J) => r.status === 'done' || r.status === 'cancelled');
      return doc('/staff/maintenance', 'Maintenance', { lead: "Repairs and regular checks for every property. Crews report repairs from a turnover; guests' problems become repairs from the problem page.", search: true },
        card('Add a job', form([f('listing_id', 'Property', 'select', { required: true, options: opts(...x.listings.map((l: J): [string, string] => [l.id, `${l.title}${l.owned ? '' : ' (BOOOK)'}`])) }), f('title', 'What needs doing', 'text', { required: true, min: 3, max: 160 }), f('kind', 'Kind', 'select', { options: opts(['repair', 'Repair'], ['check', 'Regular check']) }),
          f('priority', 'How urgent', 'select', { options: opts(['urgent', 'Urgent'], ['normal', 'Normal'], ['low', 'Low']), value: 'normal' }), f('due_on', 'Due on', 'date'), f('every_days', 'A regular check comes back every (days)', 'number', { min: 7, max: 730 }), f('detail', 'Details (optional)', 'text', { max: 1000 })], A('maint_add', 'Add the job', {})),
          text("A repair at an owner's property is told to the owner. Urgent jobs give Operations a To do today.", true)),
        card(`To do (${open.length})`, list('Nothing waiting.', open.map((r: J) => ({ key: r.id, title: `${r.title}, ${r.listing}`, sub: [r.kind === 'check' ? `Regular check${r.every_days ? `, every ${r.every_days} days` : ''}` : 'Repair', r.due_on ? `due ${r.due_on}` : '', r.by ? `added by ${r.by}` : '', r.detail].filter(Boolean).join(', '),
          badges: [...(r.priority === 'urgent' ? [badge('urgent', 'warn')] : []), ...(r.overdue ? [badge('overdue', 'warn')] : []), badge(r.status)], go: r.issue_id ? `/staff/issues/${r.issue_id}` : r.turnover_id ? `/staff/turnovers/${r.turnover_id}` : undefined,
          acts: ops ? [A('maint_done', 'Mark done', { id: r.id }, { fields: [f('note', 'What was done', 'text', { required: true, min: 3, max: 1000 }), f('cost', 'Cost ($, optional)', 'number', { min: 0.01 }), f('charge_owner', 'Charge the cost to the owner (when the place has one)', 'switch', { value: true })] }),
            A('maint_update', 'Booked for this date', { id: r.id, status: 'scheduled' }, { tone: 'quiet', fields: [f('due_on', 'Date', 'date', { value: r.due_on ?? '' })] }), A('maint_update', 'Not needed', { id: r.id, status: 'cancelled' }, { tone: 'quiet', confirm: 'Mark as not needed?' })] : undefined })))),
        closed.length ? card('Done in the last 60 days', list('', closed.map((r: J) => ({ key: r.id, title: `${r.title}, ${r.listing}`, sub: r.status === 'cancelled' ? 'not needed' : `${r.done_note ?? 'done'}${r.cost_cents ? `, ${money(r.cost_cents)}` : ''}${r.done_by ? `, ${r.done_by}` : ''}` })))) : null);
    }
  },
  '/staff/owners': {
    reads: () => [{ key: 'o', name: 'owners' }],
    build: (c, d) => { const o = d.o; const sales = c.role === 'sales' || c.role === 'admin';
      return doc('/staff/owners', 'Owners', { lead: 'Applications, properties to review and every property owner.', search: true }, link('Owner onboarding board: every property step by step', '/staff/owners/onboarding'),
        card(`Applications (${o.applications.length})`, list('No open applications. They arrive from the list your property page.', o.applications.map((a: J) => ({ key: a.id, title: a.name ?? 'No name', sub: `${[a.detail.city && `City: ${a.detail.city}`, a.detail.properties && `Properties: ${a.detail.properties}`, a.detail.listed && `Listed now: ${a.detail.listed}`, a.message].filter(Boolean).join('. ')} ${when(a.at)}${a.assignee ? `, ${a.assignee}` : ''}`.trim(),
          badges: [badge(words(a.status))], go: `/staff/leads/${a.id}`, acts: sales ? [A('owner_approve', 'Make the owner account', { lead_id: a.id }, { fields: [f('company', 'Company (optional)', 'text')] })] : undefined }))),
          sales ? form([f('name', 'Name', 'text', { required: true }), f('email', 'Email', 'email', { required: true }), f('phone', 'Phone', 'phone'), f('company', 'Company', 'text')], A('owner_approve', 'Make the owner account', {}, { tone: 'quiet' }), 'Add an owner who did not apply online') : null),
        card(`Properties to review (${o.review.length})`, list('Nothing waiting.', o.review.map((r: J) => ({ key: r.id, title: r.title, sub: `from ${r.owner}, sent ${when(r.submitted_at)}`, go: `/staff/owners/listing/${r.id}` })))),
        card(`Owners (${o.owners.length})`, list('No owners yet.', o.owners.map((w: J) => ({ key: w.id, title: `${w.name}${w.company ? `, ${w.company}` : ''}`, sub: `Live ${w.live}, drafts ${w.drafts}, ${w.signed ? 'Signed' : 'Not signed'}, fee ${w.fee_pct}%, since ${when(w.created_at)}`, badges: [badge(w.status)], go: `/staff/owners/${w.id}` })))));
    }
  },
  '/staff/data-checks': {
    reads: () => [{ key: 'd', name: 'data_checks', p: {} }],
    build: (_c, d) => doc('/staff/data-checks', 'Data checks', { lead: 'Records with something wrong: a missing agreement or payout account, a phone or name to fix, an address outside Ontario. Fix it, put a warning off, or email the person what to fix.' },
      ...((d.d.stays ?? []) as J[]).map((k: J) => dataChecks(k.issues, 'stay', k.id, `Stay ${k.number}, ${k.place}, ${k.check_in} to ${k.check_out}`)),
      (d.d.stays ?? []).length ? null : card('Stays (0)', text('Every stay adds up.')),
      ...(d.d.owners as J[]).map((o: J) => dataChecks(o.issues, 'owner', o.id, `Owner: ${o.name}`)),
      (d.d.owners as J[]).length ? link('Open the owners', '/staff/owners') : card('Owners (0)', text('Every owner record is in order.')),
      ...(d.d.guests as J[]).map((g: J) => dataChecks(g.issues, 'guest', g.id, `Guest: ${g.name}, stay ${g.number} from ${g.check_in}`)),
      (d.d.guests as J[]).length ? null : card('Guests with a stay coming (0)', text('Every guest with a stay coming has a phone and a full name.')))
  },
  '/staff/owners/[id]': {
    reads: (c) => [{ key: 'o', name: 'owner', p: { id: c.id } }],
    build: (c, d) => { const o = d.o; const id = o.id; const last = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
      return doc(`/staff/owners/${id}`, o.name, { lead: `${o.email}${o.phone ? `, ${o.phone}` : ''}${o.company ? `, ${o.company}` : ''}. Owner since ${stop(when(o.created_at))} Fee now ${o.fee_words}.` },
        dataChecks(o.data_checks, 'owner', id),
        card('Properties', list('No properties yet. The owner adds them in their account, starting with the address.', o.listings.map((l: J) => ({ key: l.id, title: l.title, sub: `${l.price ? money(l.price) : 'not set'}.${l.min !== null || l.max !== null ? ` Owner limits ${l.min !== null ? money(l.min) : 'none'} to ${l.max !== null ? money(l.max) : 'none'}.` : ''} ${l.blockers.length ? `Missing: ${l.blockers.join('; ')}` : ''}`.trim(), badges: [badge(l.status === 'live' ? 'live' : words(l.review))], go: `/staff/owners/listing/${l.id}` })))),
        card('Agreements', o.agreements.some((a: J) => a.status === 'sent') ? text("Waiting for the owner's signature. No property of theirs goes live until it is signed.") : null,
          o.agreements.some((a: J) => a.status === 'sent') && ['sales', 'guest_support', 'admin'].includes(c.role) ? acts(A('agreement_remind', 'Send reminder', { owner_id: id }, { tone: 'quiet' })) : null,
          list('', o.agreements.map((a: J) => ({ key: a.id, title: `${a.listing ?? 'All properties'}, ${a.fee_words}`, sub: `sent ${when(a.sent_at)}${a.signed_at ? `, signed ${when(a.signed_at)} by ${a.signer}` : ''} (fingerprint ${a.sha})`, badges: [badge(a.status, a.status === 'signed' ? 'dark' : a.status === 'sent' ? 'gold' : 'plain')] }))),
          c.role === 'sales' || c.role === 'admin' ? form([f('listing_id', 'For', 'select', { options: [{ value: '', label: 'All their properties' }, ...o.listings.map((l: J) => ({ value: l.id, label: l.title }))] }), f('fee_pct', `Fee % (empty: ${o.fee_usual}%; with a flat amount: 0)`, 'number', { min: 0, max: 100 }), f('plan', 'How the fee works', 'select', { options: opts(...FEE_PLANS), value: '' }), f('tiers', 'Steps: places, then percent', 'text', { max: 200, hint: TIERS_HINT }), f('monthly', 'Flat amount a month for each place ($)', 'number', { min: 1 }), f('starts', 'Own terms start with the month of (no date: this month)', 'date'), f('reason', 'Reason (above the table, or own terms)', 'text')], A('agreement_send', 'Send the management agreement', { owner_id: id })) : null),
        fileReview(o.files, c.role),
        card('Stays', list('No stays yet.', o.stays.map((k: J) => ({ key: k.id, title: `${k.number}${k.own ? ' (own)' : ''}, ${k.listing}`, sub: `${k.check_in} to ${k.check_out}. Revenue ${money(k.split.base_cents)}, fee ${money(k.split.fee_cents)}, owner ${money(k.split.owner_cents)}`, badges: [badge(words(k.status))], go: `/staff/requests/${k.id}` }))),
          c.role === 'finance' || c.role === 'admin' ? form([f('period', 'Month', 'date', { value: last })], A('statement_build', 'Build the statement draft', { owner_id: id }, { tone: 'quiet' })) : null),
        card('Payouts', text(o.payout_account?.enabled ? 'Payout account ready.' : o.payout_account ? `Payout account started, ${o.payout_account.due.length} detail(s) still needed.` : 'No payout account yet: Finance pays by bank transfer and records it on Payouts.')),
        c.role === 'admin' ? card('Terms and notes (Admin)', form([f('fee_pct', 'Fee % for this owner (empty: the table)', 'number', { min: 0, max: 100, value: o.fee_pct === null ? '' : String(o.fee_pct) }), f('fee_reason', 'Why it differs', 'text', { value: o.fee_reason ?? '' }), f('status', 'Status', 'select', { options: opts(['active', 'Active'], ['paused', 'Paused'], ['ended', 'Ended']), value: o.status }),
          f('company', 'Company', 'text', { value: o.company ?? '' }), f('notes', 'Staff notes (the owner never sees them)', 'long', { value: o.notes ?? '' })], A('owner_update', 'Save', { id })), text("A fee change applies to stays from now on through new agreements; a signed agreement's fee is kept for its property.", true),
          ...((o.fee_plans ?? []) as J[]).map((x) => acts(A('owner_fee_plan_cancel', `Take back the change to ${x.pct}% on ${x.starts_on}`, { id: x.id }, { tone: 'quiet', confirm: 'Take this change back? The owner hears it if we told them.' }))),
          (o.fee_plans ?? []).length ? null : form([f('pct', 'New fee %', 'number', { required: true, min: 0, max: 100 }), f('from', 'Starts on', 'date', { required: true }), f('reason', 'Why (staff only)', 'text', { required: true, min: 5, max: 300 })], A('owner_fee_plan', 'Plan it and tell the owner', { owner_id: id }, { tone: 'quiet' }), 'Change the fee on a later day')) : null,
        history(c.role, o.customer_id),
        card('What the owner was told', list('Nothing yet.', o.notices.map((n: J, i: number) => ({ key: String(i), title: `${when(n.at)}: ${n.title}${n.urgent ? ' (texted)' : ''}${n.read ? '' : ', unread'}` })))));
    }
  },
  '/staff/owners/listing/[id]': {
    reads: (c) => [{ key: 'l', name: 'listing_review', p: { id: c.id } }, { key: 'i', name: 'drive_imports', p: { listing_id: c.id }, soft: [] }],
    build: (c, d) => { const l = d.l; const id = l.id; const ops = c.role === 'operations' || c.role === 'admin';
      return doc(`/staff/owners/listing/${id}`, l.title, { lead: `${l.address}, ${l.city}. ${l.owner ? `Owner: ${l.owner}.` : 'BOOOK’s own place.'}`, badges: [badge(l.status === 'live' ? 'live' : words(l.review), l.status === 'live' ? 'dark' : 'gold')] },
        l.owner_id ? link('The owner', `/staff/owners/${l.owner_id}`) : null,
        l.similar.length ? warnCard('Same address as another listing', list('', l.similar.map((x: J) => ({ key: x.id, title: x.title, sub: `(${x.status})`, go: `/staff/owners/listing/${x.id}` }))), text('Check it is not the same place listed twice before publishing.')) : null,
        card('Details', kv([['Kind', l.property_type], ['Bedrooms', l.bedrooms], ['Beds', l.beds], ['Bathrooms', l.baths], ['Sleeps', l.max_guests], ['Price', l.price_cents ? money(l.price_cents) : 'not set'], ['Owner lowest', l.owner_min_cents !== null ? money(l.owner_min_cents) : 'none'], ['Owner highest', l.owner_max_cents !== null ? money(l.owner_max_cents) : 'none'], ['Amenities', (l.amenities ?? []).join(', ')]]),
          l.description ? text(l.description) : null, l.house_rules ? text(`House rules: ${l.house_rules}`) : null),
        card(`Photos (${l.photos.length})`, ops ? null : { t: 'files', ids: l.photos.map(photoFile), alt: `${l.title}, photo`, base: 'photos' },
          ops && l.photos.length > 1 ? (l.cover_auto ? text(COVER_AUTO, true) : acts(A('photo_change', COVER_BEST, { listing_id: id, photo_id: l.photos[0].id, action: 'best' }, { tone: 'quiet' }))) : null,
          ...(ops ? l.photos.flatMap((p: J, i: number): Block[] => { const of = { listing_id: id, photo_id: p.id }; const move = (action: string, label: string, o = {}) => A('photo_change', label, { ...of, action }, { tone: 'quiet', ...o }); return [
            { t: 'files', ids: [photoFile(p)], alt: `${l.title}, photo ${i + 1}`, base: 'photos' },
            list('', [{ key: p.id, title: `Photo ${i + 1}${p.cover ? ' (cover)' : ''}`, acts: [A('photo_edit', 'Edit photo', of, { tone: 'quiet', fields: [f('action', 'What to do', 'select', { required: true, options: PHOTO_OPS.map(([value, label]) => ({ value, label })) })] }),
              ...(p.edit ? [move('undo', 'Undo edit')] : []), ...(p.cover ? [] : [move('cover', 'Make cover')]), ...(i > 0 ? [move('up', 'Earlier')] : []), ...(i < l.photos.length - 1 ? [move('down', 'Later')] : []), move('original', 'Use the original'), move('standard', 'Standardise again'), move('remove', 'Remove', { confirm: 'Remove this photo?' })] }])]; }) : []),
          ops ? { t: 'form', fields: [{ name: 'photos', label: 'Add photos', kind: 'checks', options: [] }], act: { do: 'upload:listing', label: 'Upload', p: { id } } } : null,
          ops ? form([f('link', 'Or bring them in from a shared Google Drive folder', 'url', { required: true, hint: 'https://drive.google.com/drive/folders/...' })], A('drive_import', 'Import from Drive', { listing_id: id }, { tone: 'quiet' })) : null,
          d.i.length ? list('', d.i.slice(0, 3).map((x: J) => ({ key: x.id, title: `Drive import ${words(x.status)}${x.status === 'done' ? `: ${x.imported} added${x.skipped ? `, ${x.skipped} skipped` : ''}` : x.error ? `: ${x.error}` : ''}` }))) : null),
        ops && l.owner_id && l.status !== 'live' ? card('Decide', l.blockers.length ? text(`Missing: ${l.blockers.join('; ')}.`) : null, acts(A('listing_review', 'Publish it', { id, decision: 'publish' }, { confirm: 'Publish this property?' })),
          form([f('note', 'What to change (the owner reads it)', 'text', { required: true, min: 5 })], A('listing_review', 'Ask for changes', { id, decision: 'changes' }, { tone: 'quiet' }))) : null);
    }
  },
  '/staff/owners/onboarding': {
    reads: () => [{ key: 'b', name: 'owner_board' }],
    build: (c, d) => { const b = d.b; const open = b.rows.filter((r: J) => r.stage); const nudger = ['admin', 'sales', 'guest_support'].includes(c.role);
      const fill = (s: string, r: J) => String(s ?? '').replace(/\{\{?([a-z_]+)\}?\}/g, (_m, k: string) => ({ first_name: r.first_name, agent: b.agent ?? '', place: r.place } as Record<string, string>)[k] ?? '');
      return doc('/staff/owners/onboarding', 'Owner onboarding', { lead: `Every owner's property, step by step. A step that waits more than ${b.stall_days} days alerts the Admins and Sales.` }, link('Back to Owners', '/staff/owners'),
        ...b.stages.map((st: J): Block => { const rows = open.filter((r: J) => r.stage === st.code);
          return card(`${st.label} (${rows.length})`, text(`Who acts: ${st.actor === 'owner' ? 'the owner' : st.actor === 'ops' ? 'Operations' : st.actor === 'sales' ? 'Sales' : 'an Admin'}. Usually ${String(st.expected).toLowerCase()}.`, true),
            list('Nobody at this step.', rows.map((r: J) => ({ key: r.subject_id, title: `${r.place}, ${r.owner}`, sub: `Next: ${r.next_action}. ${r.nudges > 0 ? `Nudged ${r.nudges}, last ${stop(when(r.last_nudge_at))} ` : ''}Call script: ${fill(st.call_script, r)}`, badges: [badge(`${r.days_in_stage} days`, r.stalled ? 'warn' : 'plain')], go: r.owner_page,
              acts: [...(nudger && st.actor === 'owner' ? [A('owner_nudge', 'Send a nudge', { listing_id: r.subject_id }, { tone: 'quiet' })] : []), ...(c.role === 'admin' ? [A('owner_stage_override', 'Mark this step', { listing_id: r.subject_id, code: st.code }, { tone: 'quiet', fields: [f('status', 'Mark it', 'select', { options: opts(['done', 'Done'], ['not_needed', 'Not needed']), value: 'done' }), f('note', 'Why (kept with the step)', 'text', { required: true, min: 3, max: 300 })] })] : [])] }))));
        }), card(`Live (${b.rows.length - open.length})`, text('Properties with every step done.', true)));
    }
  },
  '/staff/partners': {
    reads: () => [{ key: 'p', name: 'partners' }],
    build: (c, d) => { const x = d.p; const sales = c.role === 'sales' || c.role === 'admin'; const fi = c.role === 'finance' || c.role === 'admin'; const kinds = opts(['agent', 'Agent'], ['cleaner', 'Cleaner'], ['concierge', 'Concierge'], ['host', 'Host'], ['other', 'Other']);
      return doc('/staff/partners', 'Referral partners', { lead: 'Partners share their own link; guests and owners who come through it are theirs. Commissions are checked by Finance.', search: true },
        sales ? card(`Applications (${x.applications.length})`, list('No open applications.', x.applications.map((a: J) => ({ key: a.id, title: a.name ?? '', sub: `${a.email}, ${when(a.at)}${a.form === 'concierge_partner' ? ', concierge form' : ''}. ${[a.detail.business, a.detail.kind, a.detail.audience].filter(Boolean).join('. ')}${a.message ? `. ${a.message}` : ''}`,
          acts: [A('partner_add', 'Make them a partner', { lead_id: a.id }, { fields: [f('kind', 'Kind', 'select', { options: kinds, value: 'agent' })] })] }))),
          form([f('name', 'Name', 'text', { required: true }), f('email', 'Email', 'email', { required: true }), f('phone', 'Phone', 'phone'), f('business', 'Business', 'text'), f('kind', 'Kind', 'select', { options: kinds, value: 'agent' })], A('partner_add', 'Add the partner', {}, { tone: 'quiet' }), 'Add a partner who did not apply online')) : null,
        card('Commissions', list('No commissions yet.', x.commissions.map((m: J) => ({ key: m.id, title: `${m.partner}: ${m.kind === 'stay' ? `Stay ${m.number}` : 'An owner went live'}, ${money(m.amount_cents)}`, sub: `${when(m.at)}${m.payout ? `, payout ${m.payout}` : ''}${!m.signed && m.status === 'earned' ? ' (agreement not signed)' : ''}`, badges: [badge(m.status, m.status === 'earned' ? 'gold' : 'plain')],
          acts: fi && m.status === 'earned' ? [A('commission_decide', 'Approve', { id: m.id, decision: 'approve' }, { money: true, confirm: 'Approve this commission?' }), A('commission_decide', 'Void', { id: m.id, decision: 'void' }, { tone: 'quiet', money: true, fields: [f('reason', 'Why', 'text', { required: true, min: 5 })] })] : undefined })))),
        card('Partners', list('No partners yet.', x.partners.map((p: J) => ({ key: p.id, title: `${p.name}${p.business ? `, ${p.business}` : ''}`, sub: `${p.email}. ${words(p.kind)}. Link /r/${p.code}. ${p.signed ? 'Signed' : 'Not signed'}. Referrals ${p.leads}. Earned ${money(p.earned_cents)}. ${c.role === 'admin' ? '' : `${p.guest_pct}%, ${p.status}`}`.trim(),
          acts: [...(c.role === 'admin' ? [A('partner_update', 'Terms', { id: p.id }, { tone: 'quiet', fields: [f('guest_pct', 'Guest %', 'number', { min: 0, max: 50, value: String(p.guest_pct) }), f('owner_bounty', 'Owner bonus ($, empty: the setting)', 'number', { min: 0 }), f('status', 'Status', 'select', { options: opts(['active', 'Active'], ['paused', 'Paused'], ['ended', 'Ended']), value: p.status })] })] : []), ...(sales ? [A('partner_newkey', 'Email a new page link', { id: p.id }, { tone: 'quiet' })] : [])] })))));
    }
  },
  '/staff/pay': {
    reads: () => [{ key: 'p', name: 'my_pay', p: {} }, { key: 't', name: 'tips', p: { mine: true } }],
    build: (c, d) => { const x = d.p; const ST: Record<string, string> = { accrued: 'Counting (the month is open)', approved: 'Approved, to be paid', paid: 'Paid' };
      return doc('/staff/pay', 'My pay and scorecard', { lead: "Your week against your role's targets, your commissions and your pay statements. Only you and our Finance team see your money." },
        x.card ? card(`This week (from ${x.card.week})`, list('No targets for your role yet.', [...x.card.kpis.map((k: J) => ({ key: k.key, title: k.label, sub: k.target === null ? 'For the record' : `Target ${kpi(k.target, k.unit)}`, meta: kpi(k.value, k.unit),
          badges: k.met === true ? [badge('met', 'dark')] : k.met === false ? [badge('below target', 'warn')] : undefined })), { key: 'helped', title: 'Helped (actions you logged this week)', sub: 'Thank you', meta: String(x.card.helped) }])) : null,
        x.leaderboard ? card('Sales this month', list('No Sales people yet.', x.leaderboard.map((r: J, i: number) => ({ key: String(i), title: `${i + 1}. ${r.name}${r.me ? ' (you)' : ''}`, meta: `${r.nights} nights, ${r.stays} stays` })))) : null,
        c.role === 'sales' || x.commissions.length ? card('My commissions', text("You earn on the nights of each completed stay credited to you, once it is paid in full. The month's tier covers all its stays and is final when the month ends. A refund after approval shows as an adjustment.", true),
          list('No commission yet. Send offers on new requests: the first Sales person to send one is credited.', x.commissions.map((m: J) => ({ key: m.id, title: `${m.number}, ${m.listing}${m.kind === 'adjust' ? ' (adjustment)' : ''}`, sub: `${m.month.slice(0, 7)}, ${m.nights} nights, ${m.bps / 100}%, ${money(m.amount_cents)}. ${ST[m.status] ?? words(m.status)}${m.paid_method ? `, by ${words(m.paid_method)}` : ''}` })))) : null,
        d.t?.shares.length ? card('My tips', list('', d.t.shares.map((t: J) => ({ key: t.id, title: `${money(t.cents)} (${words(t.role)})`, sub: `stay ${t.number}, ${when(t.at)}`,
          badges: [t.paid_at ? badge(`paid ${t.paid_ref ? `(${t.paid_ref})` : ''}`, 'dark') : t.on_run ? badge('on the pay run', 'gold') : badge('to be paid')] })))) : null,
        card('My pay statements', list('Your pay statements show here once a pay run is approved.', x.stubs.map((s: J) => ({ key: s.id, title: `${s.start} to ${s.end}: ${money(s.total_cents)} ${s.currency}`, sub: `Salary ${money(s.salary_cents)}${s.hours > 0 ? `, hours ${s.hours} at ${money(s.hourly_cents)}` : ''}, commission ${money(s.commission_cents)}${s.adjust_cents ? `, adjustment ${money(s.adjust_cents)} (${s.adjust_note})` : ''}${s.tip_cents ? `, tips ${money(s.tip_cents)}` : ''}. ${s.paid_at ? `Paid ${s.paid_at.slice(0, 10)}, ${words(s.paid_method)}` : 'Approved, on its way'}` })))));
    }
  },
  '/staff/payouts': {
    reads: () => [{ key: 'p', name: 'payouts' }],
    build: (c, d) => doc('/staff/payouts', 'Payouts', { lead: 'Owner statements and partner commissions. Each one is sent to its payout account when its hold ends.', search: true },
      list('No payouts yet.', (d.p as J[]).map((y) => ({ key: y.id, title: `${y.party?.name ?? 'Unknown'} ${money(y.amount_cents)}`, sub: [y.party?.kind, y.sent_at ? `Sent ${when(y.sent_at)}` : `Due ${when(y.eligible_at)}`, `Account: ${y.account ? 'Ready' : 'None'}`, y.manual ? 'by bank transfer' : '', y.error, y.hold_reason, payoutAwxLine(y)].filter(Boolean).join('. '),
        badges: [badge(y.status, y.status === 'failed' ? 'warn' : y.status === 'held' ? 'gold' : 'plain')], go: y.party?.url?.startsWith('/staff') ? y.party.url : undefined,
        acts: ['pending', 'held', 'failed'].includes(y.status) || y.stopped ? [...(y.tried || y.waiting || y.stopped ? [] : [A('payout_manual', 'Record as paid', { id: y.id }, { money: true, fields: [f('reference', 'Bank transfer reference', 'text', { required: true, min: 3 })] })]),
          ...(y.stopped ? [] : [y.status === 'pending' ? A('payout_hold', 'Hold', { id: y.id, hold: true }, { tone: 'quiet', fields: [f('reason', 'Why hold it', 'text')] }) : A('payout_hold', 'Send again', { id: y.id, hold: false }, { tone: 'quiet' })]),
          ...(c.role === 'admin' && (y.tried || y.stopped) ? [A('payout_awx_release', 'Take it off Airwallex', { id: y.id }, { tone: 'quiet', money: true, fields: [f('checked', payoutAwxCheck(y), 'switch', { required: true })] })] : [])] : undefined }))))
  },
  '/staff/payroll': {
    reads: () => [{ key: 'p', name: 'payroll', p: {} }],
    build: (c, d) => { const x = d.p; const admin = c.role === 'admin'; const STATE: Record<string, string> = { draft: 'Draft (Finance)', for_approval: 'Waiting for an Admin', approved: 'Approved, to be paid', paid: 'Paid' };
      return doc('/staff/payroll', 'Payroll', { lead: 'Salary by the days of the period, hours times the hourly rate, approved commissions and adjustments with a reason. Pay terms are set by an Admin on Staff.' },
        card('Start a pay run', form([f('start', 'From', 'date', { required: true, value: x.next_start }), f('end', 'To', 'date', { required: true, value: x.next_end })], A('payroll', 'Start the run', { step: 'start' }))),
        x.runs.length === 0 ? text('No pay run yet.', true) : null,
        ...x.runs.map((r: J): Block => ({ ...card(`${r.start} to ${r.end}`, text(`${STATE[r.status] ?? words(r.status)}. ${r.by ? `Started by ${r.by}.` : ''} ${r.sent_by ? `Sent by ${r.sent_by}.` : ''}`.trim()),
          list('', r.lines.map((l: J) => ({ key: l.id, title: `${l.name} (${words(l.role)}): ${money(l.total_cents)} ${l.currency}`, sub: `Salary ${money(l.salary_cents)}${l.hourly_cents ? `, ${l.hours} h at ${money(l.hourly_cents)}` : ''}, commission ${money(l.commission_cents)}${l.adjust_cents ? `, adjustment ${money(l.adjust_cents)}: ${l.adjust_note}` : ''}. ${l.paid_at ? `Paid ${l.paid_at.slice(0, 10)}, ${words(l.paid_method)} ${l.paid_ref ?? ''}` : 'Not yet'}`,
            acts: r.status === 'draft' ? [A('payroll', 'Change', { step: 'line', id: r.id, line_id: l.id }, { tone: 'quiet', fields: [f('hours', 'Hours', 'number', { min: 0, max: 400, value: String(l.hours) }), f('adjust', 'Adjustment $ (minus for a deduction)', 'number', { min: -100000, value: l.adjust_cents ? String(l.adjust_cents / 100) : '' }), f('adjust_note', 'Reason', 'text', { max: 300, value: l.adjust_note ?? '' })] })]
              : !l.paid_at && admin && r.status === 'approved' ? [A('payroll', 'Paid', { step: 'paid', id: r.id, line_id: l.id }, { money: true, fields: [f('method', 'Paid by', 'select', { options: METHODS, value: 'bank' }), f('reference', 'Reference', 'text', { required: true, max: 120 })] })] : undefined }))),
          r.status === 'draft' ? acts(A('payroll', 'Work it out again', { step: 'refresh', id: r.id }, { tone: 'quiet' }), A('payroll', 'Send for approval', { step: 'send', id: r.id }, { money: true, confirm: 'Send this run for approval?' })) : null,
          r.status === 'for_approval' ? acts(A('payroll', 'Back to draft', { step: 'back', id: r.id }, { tone: 'quiet' }), ...(admin ? [A('payroll', 'Approve the run', { step: 'approve', id: r.id }, { money: true, confirm: 'Approve this pay run?' })] : [])) : null,
          r.status === 'approved' && admin ? form([f('method', 'Paid by', 'select', { options: METHODS, value: 'bank' }), f('reference', 'Reference', 'text', { required: true, max: 120 })], A('payroll', 'Everyone left is paid', { step: 'paid', id: r.id }, { money: true, confirm: 'Mark everyone left as paid?' })) : null), warn: r.status === 'for_approval' && admin } as Block)));
    }
  },
  '/staff/referrals': {
    reads: () => [{ key: 'r', name: 'referrals' }],
    build: (_c, d) => doc('/staff/referrals', 'QR referrals', { lead: 'Which property sent guests to cars, boats and chauffeurs, in the last 30 days.', search: true },
      card(`Properties (${d.r.length})`, list('No scans yet. They appear once a guest scans a property code.', (d.r as J[]).map((r) => ({ key: r.slug, title: r.title, sub: `Scans ${r.scans}, clicks ${r.clicks}, cars ${r.cars}, boats ${r.boats}, chauffeur ${r.chauffeur}` })))))
  },
  '/staff/supply': {
    reads: (c) => [{ key: 's', name: 'supply', p: { q: c.q.q ?? '' } }],
    build: (c, d) => { const x = d.s; const can = c.role !== 'guest_support'; const where = (r: J) => [r.town, r.region].filter(Boolean).join(', ');
      return doc('/staff/supply', 'Local businesses', { lead: `Stays, boats, jet skis and chauffeurs from other businesses. ${x.counts.listed} on the site, ${x.counts.claimed} claimed. Invitations are ${x.invites_on ? 'on' : 'off'}.`, search: true },
        { ...card(`To review (${x.review.length})`, list('Nothing waits. A listing someone posts shows here first.', x.review.map((r: J): Item => ({ key: r.id, title: `${r.title} (${words(r.kind)})`, sub: [`${r.business}, ${where(r)}, ${when(r.at)}`, r.price_cents ? `${money(r.price_cents)} a ${r.price_unit}` : 'No price', r.description, `${r.photos.length} photos`].filter(Boolean).join('\n'),
          acts: can ? [A('supply_item', r.kind === 'car' ? 'Sent to the car partner' : 'Publish', { id: r.id, do: 'publish' }), A('supply_item', 'Ask for a change', { id: r.id, do: 'decline' }, { tone: 'quiet', fields: [f('note', 'What to change (the owner reads it)', 'text', { required: true, max: 500 })] })] : undefined })))), warn: x.review.length > 0 } as Block,
        { ...card(`Claims (${x.claims.length})`, text('To check a claim, find the phone number on the website of the business, call it, and ask. Never use a number the person gives you.', true), list('No claim yet. "Claim this business" on a business page starts one.', (x.claims as ClaimRow[]).map((k): Item => ({ key: k.id, title: k.business, sub: `${k.place ? `${k.place}. ` : ''}${when(k.created_at)}\n${claimLine(k)}${k.website ? `\n${k.website}` : ''}`, badges: [badge(CLAIM_WORDS[k.status], k.status === 'check' ? 'warn' : k.status === 'done' ? 'dark' : 'plain')],
          acts: can ? claimActs(k, c.role === 'admin').map((a) => A('supply_claim_do', a.label, { id: k.id, do: a.do }, { ...(a.quiet ? { tone: 'quiet' as const } : {}), ...(a.confirm ? { confirm: a.confirm } : {}), fields: [f('note', a.note, 'text', { required: true, min: 5, max: 500 })] })) : undefined }))),
          ...(can ? (x.claims as ClaimRow[]).filter((k) => k.docs.length).map((k): Block => ({ t: 'files', ids: k.docs.map((x) => x.id), alt: `Document of ${k.email} for ${k.business}`, base: 'files' })) : [])), warn: x.claims.some((k: ClaimRow) => k.status === 'check') } as Block,
        card('Latest requests', list('No requests yet.', x.requests.map((r: J): Item => ({ key: r.id, title: `${r.number}: ${words(r.kind)}, ${r.from_date} to ${r.to_date}`, sub: `Asked now: ${r.business ?? '-'}. Asked so far: ${r.asked}`, badges: [badge(r.status === 'none' ? 'nobody could' : r.status, r.status === 'none' ? 'warn' : statusTone(r.status))] })))),
        card('Businesses', list('No business has claimed its page yet. Search by name on the site to see any of them.', x.found.map((b: J): Item => ({ key: b.id, title: b.name, sub: `${where(b)}. ${words(b.status)}, ${b.claimed ? 'claimed' : b.invited_at ? 'invited' : 'not invited'}${b.photos_off ? ', website photos off' : b.site_photos ? `, ${b.site_photos} website photos` : ''}`,
          acts: can && b.source !== 'ajar' ? [...(!b.claimed && b.status !== 'removed' ? [A('supply_business', 'Send the page link', { id: b.id, do: 'link' }, { fields: [f('email', 'Email they gave you on the phone', 'text', { required: true }), f('note', 'Who answered, at which number from its own website?', 'text', { required: true, min: 5, max: 500 })] })] : []), A('supply_business', b.status === 'listed' ? 'Hide' : 'Show', { id: b.id, do: b.status === 'listed' ? 'hide' : 'show' }, { tone: 'quiet' }), ...(!b.photos_off && b.status !== 'removed' ? [A('supply_business', 'Website photos off', { id: b.id, do: 'photos_off' }, { tone: 'quiet', confirm: 'The photos of its own website go off its page at once and do not come back.' })] : [])] : undefined })))));
    }
  },
  '/staff/reviews': {
    reads: () => [{ key: 'r', name: 'reviews', p: {} }],
    build: (c, d) => { const x = d.r; const can = c.role === 'guest_support' || c.role === 'admin'; const SRC: Record<string, string> = { boook: 'BOOOK', google: 'Google', airbnb: 'Airbnb', vrbo: 'VRBO', other: 'Other site' };
      return doc('/staff/reviews', 'Reviews', { lead: `${x.summary.count} published${x.summary.average ? `, ${x.summary.average} of 5 on average` : ''}. ${x.summary.unanswered_low} low review${x.summary.unanswered_low === 1 ? '' : 's'} without a reply.`, search: true },
        list('No reviews yet. Guests are asked the day after they check out.', x.rows.map((r: J) => ({ key: r.id, title: `${r.rating} of 5 for ${r.listing}, by ${r.author} (${SRC[r.source] ?? r.source}${r.number ? `, ${r.number}` : ''})`,
          sub: [when(r.at), r.cleanliness || r.accuracy || r.communication || r.location ? `Cleanliness ${r.cleanliness ?? '-'}, as described ${r.accuracy ?? '-'}, our team ${r.communication ?? '-'}, location ${r.location ?? '-'}` : '', r.body, r.hidden_reason ? `Hidden: ${r.hidden_reason}` : '', r.reply ? `Our reply${r.replied_by ? ` (${r.replied_by})` : ''}: ${r.reply}` : ''].filter(Boolean).join('\n'),
          badges: [...(r.status === 'hidden' ? [badge('hidden', 'warn')] : []), ...(r.rating <= 3 && !r.reply ? [badge('needs a reply', 'gold')] : [])],
          acts: [...(can ? [A('review_reply', r.reply ? 'Change the public reply' : 'Reply', { id: r.id }, { fields: [f('reply', 'Public reply (everyone reads it on the place page)', 'long', { required: true, min: 10, max: 1000, value: r.reply ?? '' })] })] : []),
            ...(c.role === 'admin' ? [r.status === 'published' ? A('review_hide', 'Hide it', { id: r.id }, { tone: 'quiet', fields: [f('reason', 'Rule it breaks', 'text', { required: true, min: 5, max: 300 })] }) : A('review_hide', 'Publish it again', { id: r.id, hide: false }, { tone: 'quiet' })] : [])] }))),
        can ? card('Add a review from another site', form([f('listing_id', 'Property', 'select', { required: true, options: opts(...x.listings.map((l: J): [string, string] => [l.id, l.title])) }), f('source', 'Where it was left', 'select', { options: opts(['google', 'Google'], ['airbnb', 'Airbnb'], ['vrbo', 'VRBO'], ['other', 'Other site']) }), f('rating', 'Stars', 'select', { options: opts('5', '4', '3', '2', '1') }),
          f('author', 'Name shown on it', 'text', { required: true, max: 60 }), f('url', 'Link to the review', 'url', { required: true, hint: 'https://' }), f('stayed_on', 'Stay month', 'date'), f('body', 'The words, as written', 'long', { max: 2000 })], A('review_add', 'Add the review', {})),
          text('Copy reviews word for word and keep the link. The place page shows where each one came from.', true)) : null);
    }
  },
  '/staff/social': {
    // the kit's words and rules (almash REQ-008, REQ-078: @almash/kit/social/model), as the site's page
    reads: (c) => [{ key: 's', name: 'social', p: { month: /^\d{4}-\d{2}-\d{2}$/.test(c.q.month ?? '') ? c.q.month : '' } }],
    build: (_c, d) => { const x = d.s as SocialPlan; const next = shift(x.month, 1); const drafts = x.rows.filter((r) => r.status === 'draft');
      return doc('/staff/social', 'Social plan', { lead: `${monthName(x.month)}: ${planSummary(x)}`, pull: [{ id: 'gen', label: "Write next month's plan", act: A('social', "Write next month's plan", { do: 'generate', month: next }) }] },
        text(SOCIAL_INTRO, true),
        x.months.length > 1 ? chips(x.months.map((m: string) => ({ label: monthName(m), go: `/staff/social?month=${m}`, on: m === x.month }))) : null,
        x.rows.length === 0 ? text(SOCIAL_EMPTY, true) : null,
        drafts.length > 1 ? acts(A('social', `Approve all ${drafts.length} drafts`, { do: 'approve_all', id: drafts[0]!.id })) : null,
        ...x.rows.map((r): Block => { const can = postActions(r.status);
          return card(`${dayName(r.day)} at ${r.time}, ${channelName(r.channel)}: ${r.pillar}`, text(`${STATE_WORDS[r.status] ?? r.status}, ${formatName(r.format).toLowerCase()}${r.by ? ` by ${r.by}` : ''}${r.path ? `. Links to ${r.path}` : ''}`, true),
            can.includes('save') ? form([f('caption', 'Caption', 'long', { max: 2200, value: r.caption })], A('social', ACTION_WORDS.save, { do: 'save', id: r.id }, { tone: 'quiet' })) : text(r.caption),
            can.some((a) => a === 'approve' || a === 'regenerate' || a === 'reject') ? acts(...can.filter((a) => a === 'approve' || a === 'regenerate' || a === 'reject').map((a) => A('social', ACTION_WORDS[a], { do: a, id: r.id }, a === 'approve' ? {} : { tone: 'quiet' }))) : null,
            can.includes('posted') ? form([f('url', 'Link to the post (optional)', 'url')], A('social', ACTION_WORDS.posted, { do: 'posted', id: r.id }, { tone: 'quiet' })) : null, r.posted_url ? text(`Posted: ${r.posted_url}`, true) : null); }));
    }
  },
  '/staff/statements': {
    reads: (c) => [{ key: 's', name: 'statements', p: /^\d{4}-\d{2}-01$/.test(c.q.period ?? '') ? { period: c.q.period } : {} }],
    build: (_c, d) => { const x = d.s; const label = new Date(`${x.period}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
      return doc('/staff/statements', `Owner statements: ${label}`, { lead: 'Drafts are checked here before they go to the owner. Sending one queues its payout.', search: true },
        chips([{ label: 'Earlier month', go: `/staff/statements?period=${shift(x.period, -1)}` }, { label: 'Later month', go: `/staff/statements?period=${shift(x.period, 1)}` }]),
        list('No statements for this month.', x.rows.map((r: J) => ({ key: r.id, title: `${r.owner}: ${signed(r.net_cents)}`, sub: `${r.stays} stays. Built ${when(r.built_at)}${r.sent_at ? `, sent ${when(r.sent_at)}` : ''}${r.payout ? `. Payout ${r.payout}` : ''}`, badges: [badge(r.status, r.status === 'draft' ? 'gold' : 'dark')], go: `/staff/statements/${r.id}` }))),
        card('Build a draft for one owner', form([f('owner_id', 'Owner', 'select', { required: true, options: opts(...x.owners.map((o: J): [string, string] => [o.id, o.name])) })], A('statement_build', 'Build the draft', { period: x.period }, { tone: 'quiet' }))));
    }
  },
  '/staff/statements/[id]': {
    reads: (c) => [{ key: 's', name: 'statement', p: { id: c.id } }],
    build: (_c, d) => { const s = d.s; const id = s.id;
      return doc(`/staff/statements/${id}`, 'Owner statement', { badges: s.status ? [badge(s.status, s.status === 'draft' ? 'gold' : 'dark')] : undefined },
        s.status === 'draft' ? card('Check and send', text('Check each stay, the fee, the expenses and the total. Sending emails the owner, keeps it in their account and queues the payout for the amount.'), form([f('note', 'Note to the owner (optional)', 'long', { max: 1000 })], A('statement_send', 'Send to the owner', { id }, { money: true, confirm: 'Send this statement to the owner?' }))) : null,
        card(`Statement for ${monthName(s.period.slice(0, 7))}`, kv([['Owner', `${s.owner}${s.company ? `, ${s.company}` : ''}`], ['Email', s.email ?? ''], ['Built', when(s.built_at)], ...(s.sent_at ? [['Sent', `${when(s.sent_at)}${s.approved_by ? ` by ${s.approved_by}` : ''}`] as [string, string]] : []), ...(s.note ? [['Note', s.note] as [string, string]] : [])])),
        card('Stays', list('No stays on this statement.', s.lines.map((l: J) => ({ key: l.booking_id, title: `${l.listing}, ${l.number}`, sub: `${l.check_in} to ${l.check_out}, ${l.nights} nights${l.status === 'cancelled' ? ', cancelled' : ''}. Nights ${money(l.base_cents)}, fee ${l.fee_pct}% ${money(l.fee_cents)}${l.damage_cents ? `, damage ${money(l.damage_cents)}` : ''}`, meta: signed(l.owner_cents + l.damage_cents) })))),
        waitingWords(s.waiting) ? text(waitingWords(s.waiting)!, true) : null,
        s.monthly?.length ? card('Flat amount for the month', list('', s.monthly.map((m: J) => ({ key: m.listing_id, title: m.listing, meta: `-${money(m.amount_cents)}` }))), text('It is part of the management fee in the total.', true)) : null,
        s.expenses.length ? card('Expenses', list('', s.expenses.map((e: J) => ({ key: e.id, title: `${wordsCap(e.category)}: ${e.note}`, sub: `${e.listing}, ${e.spent_on}`, meta: `-${money(e.amount_cents)}` })))) : null,
        card('Total', kv([['Stay revenue', money(s.stays_cents)], ['Management fee', s.fee_cents ? `-${money(s.fee_cents)}` : money(0)], ...(s.damage_cents ? [['Damage charges passed on', money(s.damage_cents)] as [string, string]] : []), ['Expenses', s.expense_cents ? `-${money(s.expense_cents)}` : money(0)], ...(s.carried_cents ? [['Carried from earlier', signed(s.carried_cents)] as [string, string]] : []), ['For the owner', signed(s.net_cents)]]), s.payout ? text(`Payout ${words(s.payout.status)}, ${money(s.payout.amount_cents)}.`, true) : null),
        s.status !== 'void' ? card('Void', form([f('reason', 'Reason', 'text', { required: true, min: 5 })], A('statement_void', 'Void this statement', { id }, { tone: 'quiet', confirm: 'Void this statement?' })), text("A statement whose payout was sent cannot be voided; put the difference on next month's statement.", true)) : null);
    }
  },
  '/staff/tips': {
    reads: () => [{ key: 't', name: 'tips' }],
    build: (c, d) => { const fi = c.role === 'finance' || c.role === 'admin';
      return doc('/staff/tips', 'Tips', { lead: 'Tips from guests after their stay, split between the salesperson and the cleaner.' },
        list('No tips in the last six months yet.', d.t.shares.map((t: J) => ({ key: t.id, title: `${money(t.cents)} to ${t.staff} (${words(t.role)})`, sub: `stay ${t.number}, ${when(t.at)}`,
          badges: [t.paid_at ? badge(`paid ${t.paid_ref ? `(${t.paid_ref})` : ''}`, 'dark') : t.on_run ? badge('on the pay run', 'gold') : badge('to be paid')],
          acts: !t.paid_at && !t.on_run && fi ? [A('tip_share_paid', 'Record paid', { id: t.id }, { money: true, fields: [f('ref', 'How it was paid', 'text', { required: true, min: 3, max: 120 })] })] : undefined }))));
    }
  },
  '/staff/accounting': {
    reads: (c) => [{ key: 'a', name: 'accounting', p: { view: c.q.view ?? 'tb', ...(/^\d{4}-\d{2}-\d{2}$/.test(c.q.from ?? '') ? { from: c.q.from } : {}), ...(/^\d{4}-\d{2}-\d{2}$/.test(c.q.to ?? '') ? { to: c.q.to } : {}), ...(/^\d{4}$/.test(c.q.account ?? '') ? { account: c.q.account } : {}) } }],
    build: (c, d) => { const x = d.a; const view = c.q.view ?? 'tb'; const accounts = (x.accounts ?? []) as Array<{ code: string; name: string }>; const LINES = [1, 2, 3, 4];
      return doc('/staff/accounting', 'Accounting', { lead: `BOOOK keeps its own books. Every stay payment, charge, refund, tip, commission and payout is posted as a balanced entry within a minute, once. Amounts are in ${String(x.currency ?? 'CAD')}.` },
        chips((Object.entries(VIEWS) as Array<[string, string]>).map(([k, label]) => ({ label: label!, go: `/staff/accounting?view=${k}&from=${x.from ?? ''}&to=${x.to ?? ''}`, on: k === view }))),
        form([...(view === 'tb' || view === 'bs' ? [] : [f('from', 'From', 'date', { value: String(x.from ?? '') })]), f('to', view === 'tb' || view === 'bs' ? 'As of' : 'To', 'date', { value: String(x.to ?? '') }), ...(view === 'gl' ? [f('account', 'Account (blank: all)', 'text', { max: 4, value: c.q.account ?? '' })] : [])], { do: 'go:/staff/accounting', label: 'Show', p: { view } }),
        ...ledgerTables(x).map((t) => card(t.title, list('Nothing in this period.', rowsOf(t)))),
        { t: 'file' as const, label: 'Send this view as CSV', name: `boook-${view}-${String(x.from)}-to-${String(x.to)}.csv`, text: ledgerCsv(ledgerTables(x, true)) },
        view === 'journal' ? card('Write a manual entry', text('For what the site does not post itself: bank fees, GST/HST paid on bills (account 1300), a remittance to the CRA, an opening balance. Debits must equal credits. Entries are never changed; reverse one instead.', true),
          form([f('posted_on', 'Date', 'date'), f('memo', 'What it is for', 'text', { required: true, min: 2, max: 300 }), f('ref', 'Reference (optional)', 'text', { max: 80 }), ...LINES.flatMap((i) => [f(`account_${i}`, `Account ${i}`, 'select', { options: [{ value: '', label: 'None' }, ...accounts.map((a) => ({ value: a.code, label: `${a.code} ${a.name}` }))] }), f(`debit_${i}`, `Debit ${i}`, 'number'), f(`credit_${i}`, `Credit ${i}`, 'number')])], A('ledger_entry', 'Post the entry', {}, { money: true, confirm: 'Post this entry?' }))) : null,
        view === 'journal' ? card('Reverse a manual entry', form([f('id', 'Entry number', 'number', { required: true })], A('ledger_entry', 'Reverse it', { action: 'reverse' }, { money: true, tone: 'quiet', confirm: 'Reverse this entry?' }))) : null,
        view === 'journal' ? card('Close a month', text('A closed month takes no manual entries; anything posted for it lands on the first open day after. Close a month once the bank and card statements match.', true), form([f('month', 'Month (any day in it)', 'date', { required: true })], A('ledger_period', 'Close the month', {}, { tone: 'quiet', confirm: 'Close this month?' })),
          list('', (x.periods ?? []).map((p: J) => ({ key: p.month, title: `${String(p.month).slice(0, 7)} closed ${String(p.closed_at).slice(0, 10)}${p.by ? ` by ${p.by}` : ''}` }))),
          c.role === 'admin' && x.periods?.length ? form([f('month', 'Reopen', 'select', { options: opts(...x.periods.map((p: J): [string, string] => [p.month, String(p.month).slice(0, 7)])) })], A('ledger_period', 'Reopen', { action: 'reopen' }, { tone: 'quiet', confirm: 'Reopen this month?' })) : null) : null);
    }
  }
};
export { plain };
void opts; void statusTone;

/** The files of an owner and the two answers, the words of features/staff/OwnerFileReview. The roles that check them open them. */
function fileReview(files: J[] | null | undefined, role: string): Block {
  const may = mayDo(role, 'owner_document_review'), rows = files ?? [];
  return { ...card('Files from the owner', rows.length ? null : text('No files yet. The owner sends them on their Documents page.', true), ...rows.flatMap((d): Block[] => [
    list('', [{ key: d.id, title: `${d.label}${d.listing ? `, ${d.listing}` : ''}`, sub: [`Sent ${when(d.at)}`, d.expires_on ? `ends ${d.expires_on}` : '', d.by ? `checked by ${d.by}` : '', d.reason ?? ''].filter(Boolean).join('. '), badges: [badge(OWNER_FILE_STATUS[d.status] ?? d.status, d.status === 'approved' ? 'dark' : d.status === 'waiting' ? 'gold' : 'warn')],
      acts: may ? [...(d.status === 'approved' ? [] : [A('owner_document_review', 'Approve', { id: d.id, decision: 'approve' }, { fields: [f('expires_on', 'Day it ends (needed for insurance)', 'date', { value: d.expires_on ?? '' })] })]),
        ...(d.status === 'returned' ? [] : [A('owner_document_review', 'Send back', { id: d.id, decision: 'return' }, { tone: 'quiet', fields: [f('reason', 'What is missing (the owner reads it)', 'text', { required: true, min: 5, max: 500 })] })])] : undefined }]),
    ...(may ? [{ t: 'files' as const, ids: [d.id], alt: d.label, base: 'files' as const, ...(d.pdf ? { pdf: true } : {}) }] : [])])), warn: rows.some((d) => d.status === 'waiting') } as Block;
}
