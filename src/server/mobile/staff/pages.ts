/* eslint-disable @typescript-eslint/no-explicit-any */
import { stop } from '@almash/kit/time';
import { datesInWords, untilCheckIn } from '../../../lib/clock.ts';
import { acts, badge, card, dollars, f, form, inWords, kv, list, opts, statusTone, text, warnCard, when, words, type Act, type Block, type Doc, type Item, type Role } from './doc.ts';
import { CALL_FIRST } from '../../../features/leads/words.ts';
import { torontoTomorrow } from '../../../lib/toronto-day.ts';
import { askWords, STEP_NOTE, stepRows } from '../../../lib/stay-steps.ts';
import { changeable } from '../../../lib/price-lines.ts';
import { canPutRight } from '../../../lib/pay-fix.ts';
import { nightsBetween } from '../../../lib/money.ts';
import { planLines, type PlanPart } from '../../../lib/pay-plan.ts';
import { mayDo, priceRole } from './actions.ts';
import { readyState, type ReadyLine } from '@almash/kit/ready/model';

// One builder per staff page. Each takes what the page's own door reads return and makes the screen document. Every
// heading, line of help text, empty message, column, badge and button is the site's own wording (read from
// src/app/staff/**/page.tsx). The reads and the role checks are in staff.ts and access.ts.
export type Ctx = { role: Role; id: string | null; q: Record<string, string>; me: string };
type J = any;
/** `soft`: what to use when this read is refused (the page still opens, as on the site). */
export type Read = { key: string; name: string; p?: Record<string, unknown>; write?: boolean; /** a read only an Admin's door gives */ admin?: boolean; soft?: unknown };
export type Page = { reads: (c: Ctx) => Read[]; build: (c: Ctx, d: Record<string, J>) => Doc };
export const UUID = /^[0-9a-f-]{36}$/;
export const day = /^\d{4}-\d{2}-\d{2}$/;
export const fin = (r: Role) => r === 'finance' || r === 'admin';
export const A = (d: string, label: string, p: Record<string, any>, o: Partial<Act> = {}): Act => ({ do: d, label, p, ...o });
export const nv = (s: unknown) => (s === null || s === undefined ? '' : String(s));
export const chips = (items: Array<{ label: string; go: string; on?: boolean }>): Block => ({ t: 'chips', items });
export const link = (label: string, go: string): Block => ({ t: 'link', label, go });
export const doc = (path: string, title: string, o: Partial<Doc>, ...blocks: Array<Block | null | false | undefined>): Doc => ({ path, title: datesInWords(title), ...o, ...(o.lead ? { lead: datesInWords(o.lead) } : {}), blocks: (blocks.filter(Boolean) as Block[]).map(inWords) });
/** Every message of a guest or an owner with their stays and updates (0277), for the roles that answer people. */
export const history = (role: Role, customer: string): Block | null => (['admin', 'sales', 'guest_support', 'operations'].includes(role) ? link('Conversation and history', `/staff/inbox?c=customer:${customer}&history=`) : null);
/** "Only a person writes" (0233), the words of features/portal/PersonOnly. */
export const personOnly = (id: string, on: boolean): Block[] => [text(on ? 'Only a person writes to them. Emails about a booking or a payment still go.' : 'Our automatic follow-ups may write to them.', true),
  acts(A('person_only', on ? 'Allow automatic messages again' : 'Only a person writes to them', { id, on: !on }, { tone: 'quiet' }))];
export const note = (id: string, label = 'Add a note', key = 'text'): Block => form([f(key, label, 'long', { required: true, max: 2000 })], A('booking_note', 'Save note', { id }, { tone: 'quiet' }));
export const money = (c: number | null | undefined) => dollars(c ?? 0, true);
export const signed = (c: number) => (c < 0 ? `-${money(-c)}` : money(c));
export const flat = (o: Record<string, any>) => Object.entries(o).filter(([, v]) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean').map(([k, v]) => [words(k), String(v)] as [string, string]);

/** Data checks (REQ-029): the pop-up of a record as a warning card, with Remind me later, It is correct (with the reason) and the email to the person. */
export function dataChecks(issues: J, subject: 'owner' | 'guest' | 'stay', id: string, title?: string): Block | null {
  const list_ = Array.isArray(issues) ? (issues as J[]) : [];
  if (!list_.length) return null;
  const blocking = list_.some((i) => i.severity === 'blocking');
  return warnCard(title ?? (blocking ? 'Fix before going on' : 'Please check'),
    list('', list_.map((i: J): Item => ({ key: i.key, title: `${i.severity === 'blocking' ? 'Must fix: ' : ''}${i.message}`, sub: i.fix, badges: [badge(i.severity === 'blocking' ? 'must fix' : 'check', i.severity === 'blocking' ? 'warn' : 'gold')],
      acts: i.severity === 'blocking' ? undefined : [A('data_check_answer', 'Remind me later', { key: i.key, subject_id: id, answer: 'later' }, { tone: 'quiet' }),
        A('data_check_answer', 'It is correct', { key: i.key, subject_id: id, answer: 'correct' }, { tone: 'quiet', fields: [f('reason', 'Why it is correct', 'text', { required: true, min: 5, max: 300 })] })] }))),
    subject === 'stay' ? null : acts(A('data_check_remind', `Email the ${subject} what to fix`, { subject, subject_id: id }, { tone: 'quiet' })));
}

/** A report table on a phone: each row is a line with its name, its other words under it, and its amounts on the right. */
export function rowsOf(t: { head: string[]; rows: string[][] }): Item[] {
  const amount = (x: string) => /^(-?\$|\$-)[\d,.]+$/.test(x); const sides = t.head.includes('Debit');
  return t.rows.map((r, i) => {
    const wordsAt = r.map((x, j) => [t.head[j] ?? '', x] as const).filter(([, x]) => x && !amount(x)), money = r.map((x, j) => [t.head[j] ?? '', x] as const).filter(([, x]) => amount(x));
    const name = wordsAt.find(([, x]) => /[A-Za-z]{2}/.test(x)) ?? wordsAt[0] ?? ['', 'Total'];
    return { key: String(i), title: name[1], sub: wordsAt.filter((x) => x !== name).map(([h, x]) => (h ? `${h} ${x}` : x)).join(', ') || undefined, meta: money.map(([h, x]) => (sides || money.length > 1 ? `${h} ${x.replace('$-', '-$')}` : x.replace('$-', '-$'))).join('\n') || (sides ? '$0.00' : undefined) };
  });
}

const STATUS_FILTERS = ['requested', 'needs_info', 'offered', 'accepted', 'confirmed', 'checked_in', 'checked_out', 'completed', 'declined', 'cancelled'];
const KIND: Record<string, string> = { stay: 'Payment', extra: 'Extra charge', refund: 'Refund', deposit_hold: 'Deposit hold' };
const NEXT: Record<string, Array<[string, string]>> = { requested: [['confirmed', 'Confirm the dates'], ['needs_info', 'Ask the guest a question'], ['declined', 'Decline'], ['cancelled', 'Cancel']],
  needs_info: [['confirmed', 'Confirm the dates'], ['requested', 'Back to new'], ['declined', 'Decline'], ['cancelled', 'Cancel']], offered: [['needs_info', 'Ask the guest a question'], ['declined', 'Decline']], checked_out: [['completed', 'Close the stay']] };

const stayRows = (rows: J[], empty: string, owed = false): Block => list(empty, rows.map((r) => ({ key: r.id, title: `${r.number}, ${r.listing}`, sub: `${r.customer ?? ''} ${r.check_in} to ${r.check_out}${r.missing ? `. Still open: ${r.missing}` : ''}`.trim(), ...(r.missing === undefined ? {} : { badges: [r.missing ? badge('Not yet', 'warn') : badge('Good to go', 'dark')] }), meta: owed ? `Owed ${money(r.balance_cents)}` : `${r.guests} guests`, go: `/staff/requests/${r.id}` })));

const ASK: Record<string, string> = { asked: 'Waiting for you', approved: 'Waiting for the guest', accepted: 'On the stay', declined: 'Declined', withdrawn: 'Taken back by the guest', undone: 'Taken back, not paid' };
/** Change one line, add one or change the dates (site: PriceChange); each says if the guest is emailed. */
function priceCards(r: J, role: Role): Block[] {
  const now = (r.offers as J[]).find((o) => o.status === (r.signed_at ? 'accepted' : 'sent')), changes = (r.price_changes ?? []) as J[], id = r.id;
  if (r.source === 'owner' || (!now && !['requested', 'needs_info'].includes(r.status))) return [];
  const may = priceRole(role, !!r.signed_at) && ['requested', 'needs_info', 'offered', 'accepted', 'confirmed', 'checked_in', 'checked_out'].includes(r.status);
  if (!may && !changes.length) return [];
  const tell = [f('message', 'Message to the guest (optional, goes in the email)', 'long', { max: 1000 }), f('tell', 'Tell the guest by email', 'switch', { value: true })];
  const save = (label: string, p: J) => A('price_change', label, { id, ...p }, { tone: 'quiet' });
  return [card(now ? 'Change the price or the dates' : 'Dates',
    changes.length ? list('', changes.map((x) => ({ key: x.id, title: `${x.what}: ${money(x.old_total_cents)} to ${money(x.new_total_cents)}`, sub: `${when(x.at)}${x.by ? `, ${x.by}` : ''}`, badges: [badge(x.told ? 'Emailed' : 'Not emailed', x.told ? 'plain' : 'warn')] }))) : null,
    may && changes.some((x) => !x.told) ? acts(A('price_tell', 'Email the guest the new price', { id }, { tone: 'quiet' })) : null,
    may && now ? form([f('line', 'Line', 'select', { required: true, options: opts(...changeable(now.lines)) }), f('op', 'Do this', 'select', { required: true, value: 'amount', options: opts(['amount', 'Give it the new amount'], ['remove', 'Take it off']) }), f('amount', 'New amount ($, before taxes)', 'number', { min: 0 }), ...tell], save('Save the line', {}), 'Change one line') : null,
    may && now ? form([f('label', 'What it is for (the guest reads it)', 'text', { required: true, max: 80 }), f('amount', 'Amount ($, before taxes)', 'number', { required: true, min: 0.01 }), f('less', 'It is', 'select', { value: 'false', options: opts(['false', 'A charge, on top'], ['true', 'A discount, off the price']) }), ...tell], save('Add it', { op: 'add' }), 'Add a charge or a discount') : null,
    may && r.status !== 'checked_out' ? form([...(r.signed_at ? [] : [f('check_in', 'Check-in', 'date', { required: true, value: r.check_in })]), f('check_out', 'Check-out', 'date', { required: true, value: r.check_out }), ...(now ? tell : [])], save('Save the dates', { op: 'dates' }), 'Change the dates') : null,
    text(r.signed_at ? 'Dearer: the guest gets a balance with a Pay button. Cheaper: the difference waits as one refund for Finance. No other line changes its price.' : 'The open offer is replaced by its next version, so the guest always sees one amount. No other line changes its price.', true))];
}
const asksMay = (role: Role) => ['admin', 'guest_support', 'operations'].includes(role);
/** What the guest asked to change (site: StayAsks): approve with a price, decline with a reason, or take an unpaid change back. */
export function askCards(v: J, may: boolean): Block[] {
  if (!v) return [];
  return [...(v.balance_cents > 0 ? [text(`${money(v.balance_cents)} is open on this stay. The guest gets reminders; you get a To do after them.`)] : []), ...(v.asks as J[]).map((a) => {
    const by = [f('amount', a.kind === 'extend' ? 'Take off the nights ($, optional)' : 'Price ($, taxes in; empty: free)', 'number', { min: 0 }), f('note', 'Message to the guest (optional)', 'long', { max: 500 })];
    return card(askWords(a), kv([['Now', ASK[a.status] ?? a.status], ['Asked', when(a.asked_at)], ['Answered', a.by ?? (a.auto && ['approved', 'accepted'].includes(a.status) ? 'By itself: the nights were available' : '')], ['Guest can accept until', a.ends_at ? when(a.ends_at) : ''], ['Not paid: off after', a.pay_by ? when(a.pay_by) : ''], ['Guest', a.note], ['We said', a.staff_note], ...((a.lines ?? []) as J[]).map((l): [string, string] => [l.label, signed(l.amount_cents)]), ['Total', a.lines ? money(a.amount_cents) : '']]),
      a.free === false ? text('Some of these nights were taken since the guest asked.') : null,
      may && a.status === 'asked' ? acts(A('stay_ask', 'Approve', { ask_id: a.id, action: 'approve' }, { fields: by }), A('stay_ask', 'Decline', { ask_id: a.id, action: 'decline' }, { tone: 'quiet', fields: [f('note', 'Message to the guest', 'long', { required: true, max: 500 })] })) : null,
      may && a.can_undo ? acts(A('stay_ask', 'Not paid: take the change back', { ask_id: a.id, action: 'undo' }, { tone: 'quiet', confirm: 'Take this change off the stay?' })) : null);
  })];
}
const GUIDE: Array<[string, string]> = [['parking', 'Parking'], ['heating', 'Heating and cooling'], ['garbage', 'Garbage day'], ['appliances', 'Appliances'], ['shutoffs', 'Emergency shut-offs'], ['nearby', 'Nearby']];

export const PAGE: Record<string, Page> = {
  '/staff/house/[id]': {
    reads: (c) => [{ key: 'g', name: 'house_guide', p: { listing_id: c.id } }],
    build: (c, d) => doc(`/staff/house/${c.id}`, 'House guide', { lead: `${d.g.listing}. The guest sees it only while their check-in details are open.` },
      card('What guests need to know', form([f('wifi_name', 'Wifi name', 'text', { max: 100, value: nv(d.g.guide?.wifi_name) }), f('wifi_password', 'Wifi password', 'text', { max: 100, value: nv(d.g.guide?.wifi_password) }), ...GUIDE.map(([k, label]) => f(k, label, 'long', { max: 2000, value: nv(d.g.guide?.[k]) }))], A('house_guide', 'Save the house guide', { listing_id: nv(c.id) }))))
  },
  '/staff': {
    reads: () => [{ key: 't', name: 'today', soft: null }],
    build: (_c, d) => {
      const t = d.t ?? { counts: {}, todos: [], alerts: [] }; const n = t.counts ?? {};
      return doc('/staff', 'Today', { lead: d.t ? 'What needs an answer now, newest first.' : 'Today did not load this time. The page tries again in a moment.', refresh_s: 60 },
        { t: 'stats', items: [['New requests', n.new_requests, '/staff/requests?status=requested'], ['Waiting on guest', n.waiting_requests, '/staff/requests?status=needs_info'], ['Open leads', n.open_leads, '/staff/leads'], ['Leads with no owner', n.unassigned_leads, '/staff/leads?status=new'], ['Unread alerts', n.unread_alerts, '/staff/alerts']].map(([k, v, go]) => ({ k: String(k), v: String(v ?? 0), go: String(go) })) },
        card('To-dos', list('All clear. New requests and enquiries land here.', (t.todos as J[]).map((x) => ({ key: x.id, title: x.title, sub: [x.detail, x.waits_for && `Closes by itself when ${x.waits_for}`, when(x.created_at)].filter(Boolean).join(' · '), badges: x.priority === 1 ? [badge('First', 'gold')] : undefined, go: x.url ?? undefined,
          acts: [A('todo_snooze', 'Snooze a day', { id: x.id }, { tone: 'quiet' }), ...(x.waits_for ? [] : [A('todo_close', 'Done', { id: x.id })])] })))),
        card('Alerts', list('No unread alerts.', (t.alerts as J[]).map((a) => ({ key: a.id, title: a.title, sub: a.body ?? undefined, badges: [badge(a.tier === 'urgent' ? 'Urgent' : 'Alert', a.tier === 'urgent' ? 'warn' : 'plain')], go: a.url }))),
          t.alerts.length ? acts(A('alerts_read', 'Mark all read', {}, { tone: 'quiet' })) : null));
    }
  },
  '/staff/search': {
    reads: (c) => ((c.q.q ?? '').trim().length >= 2 ? [{ key: 's', name: 'search', p: { q: c.q.q!.trim().slice(0, 80) } }] : []),
    build: (c, d) => {
      const x = d.s as J | undefined; const say = (...v: unknown[]) => v.filter(Boolean).join(', ');
      const part = (title: string, rows: Item[]) => (rows.length ? card(`${title} (${rows.length === 20 ? 'first 20' : rows.length})`, list('', rows)) : null);
      return doc('/staff/search', 'Search', { lead: 'Stays, guests, places, owners and leads: by name, stay number, email, a whole phone number or its last 4 digits.' },
        form([f('q', 'Search', 'text', { required: true, min: 2, max: 80, value: c.q.q ?? '', hint: 'Name, BK-10001, email or phone' })], { do: 'go:/staff/search', label: 'Search' }),
        ...(x ? [part('Stays', x.stays.map((r: J) => ({ key: r.id, title: r.number, sub: say(r.guest, r.place, `${r.check_in} to ${r.check_out}`), badges: [badge(words(r.status), statusTone(r.status))], go: `/staff/requests/${r.id}` }))),
          part('Guests', x.guests.map((r: J) => ({ key: r.id, title: r.name ?? 'Guest', sub: say(`${r.stays} ${r.stays === 1 ? 'stay' : 'stays'}`, `latest check-in ${r.last_in}`, r.phone), go: `/staff/requests/${r.stay_id}` }))),
          part('Places', x.places.map((r: J) => ({ key: r.id, title: r.title, sub: nv(r.area), badges: [badge(words(r.status))], go: String(r.url).startsWith('/staff') ? r.url : undefined }))),
          part('Owners', x.owners.map((r: J) => ({ key: r.id, title: r.name ?? r.company ?? 'Owner', sub: say(r.company, `${r.places} ${r.places === 1 ? 'property' : 'properties'}`, r.phone), badges: [badge(words(r.status))], go: `/staff/owners/${r.id}` }))),
          part('Leads', x.leads.map((r: J) => ({ key: r.id, title: r.name ?? 'Caller', sub: say(words(r.source), String(r.created_at).slice(0, 10), r.phone), badges: [badge(words(r.status), statusTone(r.status))], go: `/staff/leads/${r.id}` }))),
          [x.stays, x.guests, x.places, x.owners, x.leads].every((l: J[]) => !l.length) ? text(`Nothing matches "${x.q}". Try part of the name, the stay number or the last 4 digits of the phone.`, true) : null] : []));
    }
  },
  '/staff/now': {
    reads: () => [{ key: 'n', name: 'now' }],
    build: (_c, d) => doc('/staff/now', 'Now', { lead: 'Arrivals and departures for today and tomorrow, guests in the house, money owed and holds to release.', refresh_s: 60 },
      card(`Arriving (${d.n.arrivals.length})`, stayRows(d.n.arrivals, 'Nobody arrives today or tomorrow.')), card(`In the house (${d.n.in_house.length})`, stayRows(d.n.in_house, 'No guest is checked in.')),
      card(`Leaving (${d.n.departures.length})`, stayRows(d.n.departures, 'Nobody leaves today or tomorrow.')), d.n.owed.length ? warnCard(`Owed (${d.n.owed.length})`, stayRows(d.n.owed, 'Every accepted stay is paid.', true)) : card('Owed (0)', text('Every accepted stay is paid.', true)),
      card(`Deposit holds to release (${d.n.holds.length})`, stayRows(d.n.holds, 'No hold is waiting.')))
  },
  '/staff/requests': {
    reads: (c) => [{ key: 'r', name: 'requests', p: STATUS_FILTERS.includes(c.q.status ?? '') ? { status: c.q.status } : {} }],
    build: (c, d) => doc('/staff/requests', 'Stay requests', { lead: 'Newest first. A request that clashes with a block or another stay says so.', search: true, pull: [{ id: 'new', label: 'New request by phone', go: '/staff/requests/new' }] },
      chips([{ label: 'All', go: '/staff/requests', on: !c.q.status }, ...STATUS_FILTERS.map((s) => ({ label: words(s), go: `/staff/requests?status=${s}`, on: c.q.status === s }))]),
      list('No requests here yet. They arrive from the listing pages.', (d.r as J[]).map((r) => ({ key: r.id, title: `${r.number}, ${r.listing}`, sub: `${r.customer ?? ''} ${r.check_in} to ${r.check_out}, ${r.guests} guests, ${dollars(r.estimate_cents, false)}, asked ${when(r.placed_at)}`.trim(),
        badges: [badge(words(r.status), statusTone(r.status)), ...(r.conflicts > 0 ? [badge('Dates clash', 'warn')] : [])], go: `/staff/requests/${r.id}` }))))
  },
  '/staff/requests/new': {
    reads: (c) => [{ key: 'l', name: 'listings' }, ...(UUID.test(c.q.lead ?? '') ? [{ key: 'w', name: 'lead', p: { id: c.q.lead }, soft: null }] : [])],
    build: (_c, d) => doc('/staff/requests/new', 'New request by phone', { lead: d.w ? 'The lead fills in what we know. The request stays tied to it.' : "Take the guest's details on the call. You send the offer on the next page." },
      card(undefined, form([f('listing_id', 'Place', 'select', { required: true, options: opts(...(d.l as J[]).filter((l) => !l.is_sample && l.status === 'live').map((l): [string, string] => [l.id, l.title])) }), f('check_in', 'Check-in', 'date', { required: true }), f('check_out', 'Check-out', 'date', { required: true }),
        f('guests', 'Guests', 'number', { required: true, value: '1', min: 1 }), f('name', 'Guest name', 'text', { required: true, max: 120, value: d.w?.name ?? undefined }), f('email', 'Email', 'email', { required: true, value: d.w?.email ?? undefined }), f('phone', 'Phone', 'phone', { value: d.w?.phone ?? undefined }), f('message', 'Note from the call', 'long', { max: 4000 })], A('booking_create', 'Make the request', d.w ? { lead_id: d.w.id } : {}))))
  },
  '/staff/requests/[id]': {
    reads: (c) => [{ key: 'r', name: 'stay', p: { id: c.id } }, { key: 'ch', name: 'charges', p: { id: c.id }, soft: null }, ...(['admin', 'operations', 'guest_support'].includes(c.role) ? [{ key: 'l', name: 'listings', soft: [] }] : []), { key: 'as', name: 'stay_asks', p: { id: c.id }, soft: null }],
    build: (c, d) => {
      const r = d.r; const fi = c.role === 'finance' || c.role === 'admin'; const id = r.id;
      const movable = ['offered', 'accepted', 'confirmed'].includes(r.status) && r.source !== 'owner' && ['admin', 'operations', 'guest_support'].includes(r.role);
      const places = movable ? ((d.l ?? []) as J[]).filter((l) => l.category === 'property' && l.status === 'live' && !l.is_sample && l.id !== r.listing.id) : [];
      const ops = r.ops;
      const onlyKept = r.conflicts.length > 0 && r.conflicts.every((x: J) => x.kind === 'buffer');
      // an open problem comes first; a solved one is history, near the end
      const troubled = ops.issues.some((i: J) => i.status !== 'resolved');
      const problems = ops.issues.length ? (troubled ? warnCard : card)('Problems the guest reported', list('', ops.issues.map((i: J) => ({ key: i.id, title: i.label, sub: when(i.at), badges: [...(i.urgent ? [badge('urgent', 'warn')] : []), badge(i.status)], go: `/staff/issues/${i.id}` })))) : null;
      return doc(`/staff/requests/${id}`, `Stay request ${r.number}`, { lead: `${r.listing.title}, asked ${when(r.placed_at)}`, badges: [badge(words(r.status), statusTone(r.status)), ...(r.book_choice_note ? [badge('Asked to book instantly', 'gold')] : r.book_choice === 'request' ? [badge('Chose Request to book')] : [])] },
        r.book_choice_note ? text(r.book_choice_note) : null,
        dataChecks(r.data_checks, 'guest', r.customer.id),
        troubled ? problems : null,
        ops.buffer ? text(stop(`${ops.buffer.by ?? 'An Admin'} let this stay use nights kept for cleaning, ${when(ops.buffer.at)}: ${ops.buffer.reason}`)) : null,
        onlyKept ? warnCard('These nights are kept for cleaning', list('', r.conflicts.map((x: J) => ({ key: x.id, title: `Beside ${x.label}`, sub: `${x.from} to ${x.to}` }))), text('Change the dates with the guest, or ask an Admin to let this stay use them. No other guest has these nights.'),
          c.role === 'admin' ? form([f('reason', 'Why it can be done (kept on the stay)', 'text', { required: true, min: 5, max: 300 })], A('buffer_override', 'Let this stay use them', { id }, { tone: 'quiet' })) : null)
        : r.conflicts.length ? warnCard('These dates clash', list('', r.conflicts.map((x: J) => ({ key: x.id, title: `${x.kind === 'block' ? 'Calendar block' : x.kind === 'buffer' ? 'Kept for cleaning beside' : 'Stay'} ${x.label}${x.status ? ` (${words(x.status)})` : ''}`, sub: `${x.from} to ${x.to}` }))),
          text('Change the dates below with the guest, remove the block on the calendar, or decline. A clashing stay cannot be confirmed.'), link('Open the calendar for this place', `/staff/calendar?listing=${r.listing.id}`)) : null,
        card('The request', kv([['Place', r.listing.title], ['Check-in', r.check_in], ['Check-out', r.check_out], ['Guests', `${r.guests} (sleeps ${r.listing.max_guests})`], ['Estimate', dollars(r.estimate_cents, true)], ['Taken by', r.source === 'phone' ? 'Phone' : r.source === 'instant' ? 'Instant book' : 'The site'],
          ['Second contact', r.secondary_contact ? `${r.secondary_contact.name}${r.secondary_contact.phone ? `, ${r.secondary_contact.phone}` : ''}` : ''], ['Purpose', r.purpose], ['Message', r.message]]), link('Open the calendar for this place', `/staff/calendar?listing=${r.listing.id}`)),
        card('The guest', kv([['Name', r.customer.name], ['Email', r.customer.email], ['Phone', r.customer.phone]]), r.lead_id ? link('Open the lead', `/staff/leads/${r.lead_id}`) : null, r.source === 'owner' ? null : history(c.role, r.customer.id), ...(r.source === 'owner' ? [] : personOnly(id, !!ops.person_only))),
        ...askCards(d.as, asksMay(c.role)), asksMay(c.role) ? link('House guide for this place', `/staff/house/${r.listing.id}`) : null,
        ['requested', 'needs_info', 'offered'].includes(r.status) ? card(r.status === 'offered' ? 'Send a new offer (replaces the open one)' : 'Send the offer',
          r.call_first ? text(CALL_FIRST) : null, r.call_first && r.lead_id ? link('Open the lead', `/staff/leads/${r.lead_id}`) : null,
          r.quote ? kv([...r.quote.lines.map((l: J): [string, string] => [l.label, signed(l.amount_cents)]), ['Total today', money(r.quote.total_cents)], ['Damage deposit hold', money(r.quote.deposit_cents)]]) : null,
          form([f('discount', 'Discount (dollars)', 'number', { min: 0 }), f('discount_label', 'Discount reason', 'text', { max: 60 }), f('code', 'Prize or rewards code', 'text', { hint: 'BOOOK-XXXXXX, RW-XXXXXX or a holiday code' }), f('hours', 'Open for (hours)', 'number', { min: 1, max: 720, hint: '48' }), f('message', 'Message to the guest (optional)', 'long', { max: 4000 })], A('offer_send', 'Send the offer', { id }), undefined, A('offer_preview', 'Preview', { id }, { tone: 'quiet' })),
          text('The guest gets one link to read the price, sign the agreement and pay. To change one line of an open offer, use Change the price or the dates below: the other lines keep their price.', true)) : null,
        r.offers.length ? card('Offers', list('', r.offers.map((o: J) => ({ key: o.id, title: `${money(o.total_cents)}, hold ${money(o.deposit_cents)}`, sub: `Sent ${when(o.sent_at)}${o.by ? ` by ${o.by}` : ' (instant book)'}${o.status === 'sent' ? `, open until ${when(o.expires_at)}` : ''}`,
          badges: [badge(words(o.status), o.status === 'accepted' ? 'dark' : o.status === 'sent' ? 'gold' : 'plain')], acts: o.status === 'sent' ? [A('offer_withdraw', 'Withdraw', { id }, { tone: 'quiet', confirm: 'Withdraw this offer? The guest gets an email.', fields: [f('note', 'A word to the guest (optional)', 'text', { max: 500 })] })] : undefined }))),
          r.status === 'offered' ? form([f('name', 'Signed on paper by', 'text', { required: true, min: 2 })], A('sign_paper', 'Record a paper signature', { id }, { tone: 'quiet' })) : null) : null,
        ...priceCards(r, c.role),
        (r.signature || r.payments.length || ['accepted', 'confirmed', 'checked_in', 'checked_out'].includes(r.status)) ? card('Agreement and money',
          kv([['Agreement', r.signature ? `Signed by ${r.signature.signer_name}, ${when(r.signature.signed_at)}${r.signature.method === 'paper' ? ', on paper' : ''} (version ${r.signature.version})` : 'Not signed'], ['Total', money(r.total_cents ?? r.estimate_cents)],
            ['Received', `${money(r.paid_cents)} ${r.balance_cents > 0 ? `Owed ${money(r.balance_cents)}` : r.paid_at ? 'Paid' : ''}`], ['To give back', r.price_credit_cents > 0 ? `${money(r.price_credit_cents)}, the price went down` : ''], ['Check-in details', r.checkin_open ? 'Open to the guest now' : 'Closed to the guest (opens before check-in for a signed, paid stay)']]),
          list('', r.payments.map((p: J) => ({ key: p.id, title: `${p.kind === 'refund' ? '-' : ''}${money(p.status === 'captured' ? p.captured_cents : p.amount_cents)} ${KIND[p.kind] ?? p.kind}, ${words(p.method)}`, sub: `${when(p.at)}${p.by ? `, ${p.by}` : ''}${p.note ? `: ${p.note}` : ''}`, badges: [badge(words(p.status), p.status === 'failed' || p.status === 'expired' ? 'warn' : p.status === 'held' ? 'gold' : 'plain')],
            acts: p.kind === 'deposit_hold' && p.status === 'held' && fi && !ops.hold_waits?.length ? [A('deposit_release', 'Release the hold', { payment_id: p.id }, { money: true, tone: 'quiet', confirm: `Release the ${money(p.amount_cents)} hold on ${r.number}?` })]
              : canPutRight(p, r.status) && fi ? [A('payment_fix', 'Put it right', { id, payment_id: p.id }, { money: true, tone: 'quiet', confirm: 'Take this payment off the stay? No money moves.', fields: [f('to', 'The stay it belongs to (empty: type it again after)', 'text', { max: 12, hint: 'BK-10001' }), f('reason', 'Why', 'text', { required: true, min: 5, max: 300 })] })] : undefined }))),
          ...((r.deposit_invoices ?? []) as J[]).map((x) => text(`Invoice ${x.number} ${x.taken ? 'took' : 'uses'} ${money(x.cents)} of the deposit${x.taken ? '' : '. Finance has not taken it yet'}.`)),
          r.etransfer_said ? text(`The guest says an e-Transfer of ${money(r.etransfer_said.amount_cents)} was sent ${stop(when(r.etransfer_said.at))}`) : null,
          r.plan ? list('', (r.plan as PlanPart[]).map((x) => { const [k, v] = planLines([x])[0]!; return { key: `part-${x.n}`, title: `Part ${x.n}: ${v}`, sub: k, acts: mayDo(c.role, 'pay_plan_move') && x.n > 1 && x.open_cents > 0 ? [A('pay_plan_move', 'Another day', { id, n: x.n }, { tone: 'quiet', fields: [f('due_on', 'Due on', 'date', { required: true, value: x.due_on })] })] : undefined }; })) : null,
          r.balance_cents > 0 && mayDo(c.role, 'pay_plan_set') && nightsBetween(r.check_in, r.check_out) >= r.plan_min_nights && ['offered', 'accepted', 'confirmed', 'checked_in'].includes(r.status) ? acts(
            A('pay_plan_set', r.plan ? 'Split it again' : 'Let the guest pay in parts', { id }, { tone: 'quiet', fields: [f('parts', 'How many equal parts', 'number', { required: true, min: 2, max: 12, value: r.plan?.length ?? 3, hint: 'The first part confirms the stay. The next ones are due one a month.' })] }),
            r.plan ? A('pay_plan_remove', 'One amount again', { id }, { tone: 'quiet', confirm: 'Ask for the whole amount at once again?' }) : null) : null,
          r.balance_cents > 0 && mayDo(c.role, 'pay_link') ? acts(A('pay_link', 'Email the link to pay', { id }, { tone: 'quiet', fields: [f('note', 'A word to the guest (optional)', 'text', { max: 500 })] }), fi ? A('etransfer_declined', 'The e-Transfer did not work', { id }, { tone: 'quiet', fields: [f('reason', 'What went wrong (the guest reads it)', 'text', { required: true, min: 5, max: 300 })] }) : null) : null,
          fi ? form([f('amount', 'Amount', 'number', { required: true, min: 0.01 }), f('method', 'How', 'select', { options: opts(['etransfer', 'E-transfer'], ['cash', 'Cash'], ['card', 'Card terminal'], ['other', 'Other']), value: 'etransfer' }), f('note', 'Note', 'text', { max: 500 }), f('anyway', 'Record it anyway (a second one, or more than is open)', 'switch')], A('payment_manual', 'Record payment', { id }, { money: true, tone: 'quiet' }), 'Record money received another way') : text('Recording money, refunds and releasing a hold are Finance actions.', true),
          fi ? form([f('amount', `Amount (up to ${money(r.paid_cents)}${r.status === 'cancelled' ? `; the guest gets back ${money(r.cancel.refund_cents)}` : ''})`, 'number', { required: true, min: 0.01, value: r.price_credit_cents > 0 ? (r.price_credit_cents / 100).toFixed(2) : undefined }), f('note', 'Reason for the guest', 'text', { max: 500, value: r.price_credit_cents > 0 ? 'The price of your stay went down.' : undefined })], A('refund', 'Send refund', { id }, { money: true, tone: 'quiet', confirm: 'Send this refund to the guest?' }), 'Refund') : null,
          fi ? text('Above the Finance limit a refund waits on Approvals for an Admin other than you.', true) : null) : null,
        holdWaits(ops.hold_waits, r.payments.find((p: J) => p.kind === 'deposit_hold' && p.status === 'held'), id, r.role, ['checked_out', 'completed'].includes(r.status)),
        ...goodToGo(ops.ready),
        (r.status === 'confirmed' && r.check_in <= torontoTomorrow()) || r.status === 'checked_in' ? card(r.status === 'confirmed' ? 'Arrival' : 'Departure', acts(A(r.status === 'confirmed' ? 'check_in' : 'check_out', r.status === 'confirmed' ? 'Guest has checked in' : 'Guest has checked out', { id },
          r.status === 'confirmed' && (ops.ready as J[] | null)?.some((l) => !l.done && !l.optional) ? { fields: [f('reason', 'Not everything is ready. Why does the guest go in anyway?', 'text', { required: true, min: 5, max: 300 })] } : {}))) : null,
        r.source === 'owner' ? null : stepTimes(ops.steps, r),
        ['requested', 'needs_info', 'offered', 'accepted', 'confirmed'].includes(r.status) ? card('Cancel', r.paid_cents > 0 ? text(`${untilCheckIn(r.cancel.days_before)}: the cancellation rule refunds ${r.cancel.refund_pct}%${r.cancel.credit_cents > 0 ? `, and ${money(r.cancel.credit_cents)} goes back because the price went down` : ''}: ${money(r.cancel.refund_cents)} of ${money(r.cancel.paid_cents)}. Finance sends the refund after you cancel.`) : null,
          form([f('reason', 'Reason (the guest reads it)', 'text', { required: true, max: 500 }), f('by_us', 'We are cancelling (refund everything)', 'switch')], A('stay_cancel', 'Cancel the stay', { id }, { tone: 'quiet', confirm: 'Cancel this stay?' }))) : null,
        movable ? card('Move to another place', text('Same dates and price; the guest and both owners are told. Use it when a place goes offline or has a problem.'),
          form([f('listing_id', 'Move to', 'select', { required: true, options: opts(...places.map((l): [string, string] => [l.id, `${l.title}${l.city ? `, ${l.city}` : ''}`])) }), f('reason', 'Why (the guest reads it)', 'text', { required: true, min: 5, max: 500 })], A('stay_move', 'Move the stay', { id }, { tone: 'quiet', confirm: 'Move this stay?' }))) : null,
        r.source === 'owner' ? card("Owner's own stay", text('The owner blocked these nights for themselves at $0. It is not on their statement.')) : null,
        r.cancel_reason ? card('Cancelled', text(r.cancel_reason)) : null,
        NEXT[r.status] ? card('Answer', form([f('reply', 'Message to the guest (goes in the email; needed when you ask a question)', 'long')], { do: 'booking_status', label: NEXT[r.status]![0]![1], p: { id, status: NEXT[r.status]![0]![0] }, ...(NEXT[r.status]![0]![0] === 'confirmed' ? { tone: 'quiet' as const } : {}) }),
          { t: 'acts', items: NEXT[r.status]!.slice(1).filter(([s]) => s !== 'cancelled' || !mayDo(c.role, 'stay_cancel')).map(([s, l]) => ({ do: 'booking_status', label: l, p: { id, status: s }, tone: 'quiet' as const, fields: [f('reply', 'Message to the guest', 'long')] })) },
          text('The guest gets a BOOOK email for confirm, question, decline and cancel. Confirm the dates here only when the stay is paid another way; otherwise send an offer above.', true)) : null,
        r.staff_reply ? card('Last message to the guest', text(r.staff_reply)) : null,
        (ops.id_required && ['accepted', 'confirmed', 'checked_in'].includes(r.status)) || ops.guest_id ? { ...card('Guest ID', !ops.guest_id ? text('The guest has not sent their ID yet. The check-in details open once it is approved.') : text(`${ops.guest_id.status === 'submitted' ? 'waiting for a check' : words(ops.guest_id.status)}. Sent ${when(ops.guest_id.submitted_at)}${ops.guest_id.reviewed_at ? `, checked by ${ops.guest_id.by ?? 'staff'} ${when(ops.guest_id.reviewed_at)}` : ''}${ops.guest_id.reason ? `: ${ops.guest_id.reason}` : ''}`),
          ops.guest_id && ops.guest_id.files.length ? { t: 'files', ids: ops.guest_id.files, alt: 'Guest ID', base: 'files' } : ops.guest_id ? text(ops.guest_id.from ? `We checked this ID on stay ${ops.guest_id.from}. The guest does not send it again.` : 'The photos were deleted after the stay.', true) : null,
          ops.guest_id?.status === 'submitted' && ['guest_support', 'operations', 'admin'].includes(r.role) ? acts(A('id_review', 'The ID matches: approve', { id, approve: true })) : null,
          (ops.guest_id?.status === 'submitted' || ops.guest_id?.from) && ['guest_support', 'operations', 'admin'].includes(r.role) ? form([f('code', 'What is wrong', 'select', { required: true, options: opts(...((ops.id_fixes ?? []) as J[]).map((x): [string, string] => [x.code, x.label]), ['other', 'Something else']) }), f('reason', 'In your own words (the guest reads it; needed for something else)', 'text', { max: 150 })], A('id_review', 'Ask for it again', { id, approve: false }, { tone: 'quiet' })) : null), warn: ops.guest_id?.status === 'submitted' } as Block : null,
        ops.turnover ? card('Turnover', text(`${ops.turnover.damage_found ? 'done, damage found' : words(ops.turnover.status)}. Ready by ${when(ops.turnover.due_at)}, ${ops.turnover.assignee ?? 'nobody assigned'}, ${ops.turnover.photos.length} photo${ops.turnover.photos.length === 1 ? '' : 's'}.`),
          ops.turnover.notes ? text(ops.turnover.notes) : null, link('Open the turnover', `/staff/turnovers/${ops.turnover.id}`),
          ops.turnover.photos.some((p: J) => p.kind === 'damage_photo') ? { t: 'files', ids: ops.turnover.photos.filter((p: J) => p.kind === 'damage_photo').map((p: J) => p.id), alt: 'Damage photo', base: 'files' } : null,
          ops.turnover.status !== 'done' && r.payments.some((p: J) => p.kind === 'deposit_hold' && p.status === 'held') ? text("The deposit hold is released after the crew's check-out photos are in.", true) : null) : null,
        charges(c, d.ch, r, id),
        r.source !== 'owner' ? card('Credit and thanks', text(`Credited to ${ops.sales?.name ?? 'nobody yet'}. ${ops.sales ? '' : 'The first Sales person to send an offer is credited.'}`),
          ops.rewards ? text(`Rewards: ${ops.rewards.tier}, ${ops.rewards.balance} points${ops.rewards.codes.length ? `, open codes ${ops.rewards.codes.join(', ')}` : ''}.${ops.rewards.occasion ? ` This stay includes the guest's ${ops.rewards.occasion.why}: ${ops.rewards.occasion.pct}% off the nights is added to the offer by itself.` : ''}${ops.rewards.perks.length ? ` Perks: ${ops.rewards.perks.join('; ')}.` : ''}`) : null,
          ops.helped.length ? text(`Helped by ${ops.helped.join(', ')}.`) : null,
          r.role === 'admin' ? form([f('staff_id', 'Credit to', 'select', { options: [{ value: '', label: 'Nobody' }, ...ops.sales_people.map((p: J) => ({ value: p.id, label: p.name }))], value: ops.sales?.id ?? '' }), f('reason', 'Reason (kept on the stay)', 'text', { required: true, min: 5, max: 300 })], A('credit_set', 'Change the credit', { id }, { tone: 'quiet' })) : null) : null,
        troubled ? null : problems,
        (ops.claims.length || ['checked_in', 'checked_out', 'completed'].includes(r.status)) && r.role !== 'sales' ? card('Damage claims',
          list('', ops.claims.map((cl: J) => ({ key: cl.id, title: `${money(cl.amount_cents)} ${words(cl.status)}`, sub: [cl.by ? `Drafted by ${cl.by}` : '', cl.sent_at ? `Sent ${when(cl.sent_at)}` : '', cl.outside_ref ? `listing site claim ${cl.outside_ref}` : '', cl.reason, cl.reply ? `Guest: ${cl.reply}` : '', cl.paid_cents ? `Paid ${money(cl.paid_cents)}, reference ${cl.paid_ref}` : ''].filter(Boolean).join('. '),
            badges: [badge(words(cl.status), cl.status === 'disputed' ? 'warn' : cl.status === 'paid' ? 'dark' : 'gold')],
            acts: [...(fi && cl.status === 'draft' && !(cl.mine && r.role !== 'admin') ? [A('claim_send', 'Send the claim to the guest', { id: cl.id })] : []),
              ...(fi && ['draft', 'sent', 'disputed'].includes(cl.status) ? [A('claim_settle', 'Settle', { id: cl.id }, { tone: 'quiet', money: true, fields: [f('outcome', 'Outcome', 'select', { options: opts('paid', 'withdrawn', ...(r.role === 'admin' ? ['written_off'] : [])) }), f('amount', 'Amount paid ($)', 'number', { value: (cl.amount_cents / 100).toFixed(2) }), f('reference', 'Payment reference', 'text', { max: 120 }), f('note', 'Note', 'text', { max: 500 })] })] : [])] }))),
          ['checked_in', 'checked_out', 'completed'].includes(r.status) ? form([f('amount', 'Amount ($)', 'number', { required: true, min: 0.01 }), f('outside_ref', 'Listing site claim number (optional)', 'text', { max: 120 }), f('reason', 'What was damaged and how the amount was worked out (the guest reads it)', 'long', { required: true, min: 10, max: 1000 })], A('claim_add', 'Draft a claim', { booking_id: id }, { tone: 'quiet' })) : null,
          text('For damage the hold does not cover. Another person in Finance sends it; the guest answers on their stay page; Finance settles it with the payment reference.', true)) : null,
        card('Notes (staff only)', list('', r.notes.map((n: J, i: number) => ({ key: String(i), title: n.body, sub: `${n.author ?? 'Staff'}, ${when(n.at)}${n.via === 'hub' ? ', from the hub' : ''}` }))), note(id)));
    }
  }
} as Record<string, Page>;

/** What the deposit hold waits for, as on the site: each line, the words to read, and Not damage to charge with the reason. */
function holdWaits(rows: J[] | null | undefined, hold: J | undefined, id: string, role: string, warn: boolean): Block | null {
  if (!rows?.length || !hold) return null;
  const may = ['finance', 'operations', 'admin'].includes(role);
  return { ...card(`The ${money(hold.amount_cents)} deposit hold waits`, text('This hold does not go back while one of these is open.'),
    list('', rows.map((b, i) => ({ key: b.source ?? String(i), title: b.label, sub: [b.text, b.at && b.kind !== 'turnover' ? when(b.at) : ''].filter(Boolean).join('. '),
      acts: b.source && may ? [A('deposit_clear', 'Not damage to charge', { id, source: b.source }, { tone: 'quiet', fields: [f('reason', 'Why it is not damage to charge', 'text', { required: true, min: 5, max: 500 })] })] : undefined }))),
    role === 'admin' ? acts(A('deposit_release', 'Release the hold anyway', { payment_id: hold.id }, { money: true, tone: 'quiet', fields: [f('reason', 'Why it goes back (kept in the activity)', 'text', { required: true, min: 10, max: 300 })] })) : null), warn } as Block;
}
/** The recorded check-in and check-out with the two ways to put them right, the words of features/staff/StepTimes. */
function stepTimes(s: J, r: J): Block | null {
  const rows = s ? stepRows(r.status, s, r.check_in, r.check_out) : [];
  return rows.length ? card('Check-in and check-out times', text(STEP_NOTE, true), list('', rows.map((x) => ({ key: x.step, title: `${x.name}: ${x.at ? when(x.at) : 'not recorded'}`, acts: [
    A('step_fix', x.at ? `Change the ${x.word} time` : `Record the ${x.word} time`, { id: r.id, step: x.step, op: 'set' }, { tone: 'quiet', fields: [f('day', 'Day it happened', 'date', { required: true, value: x.day }), f('time', 'Time it happened', 'text', { required: true, max: 10, value: x.time, hint: '5:30 p.m.' }), f('reason', 'Why (kept on the stay)', 'text', { required: true, min: 5, max: 300 })] }),
    ...(x.undo ? [A('step_fix', `Take back the ${x.word}`, { id: r.id, step: x.step, op: 'undo' }, { tone: 'quiet', fields: [f('reason', 'Why (kept on the stay)', 'text', { required: true, min: 5, max: 300 })] })] : [])] }))),
    ...rows.filter((x) => x.stop).map((x) => text(x.stop!, true))) : null;
}
/** Good to go, or Not yet with what is missing (kit ready), before a check-in. */
function goodToGo(lines: J[] | null | undefined): Block[] {
  if (!lines?.length) return [];
  const s = readyState(lines as ReadyLine[], 'check-in'), row = (l: ReadyLine) => ({ key: l.key, title: l.label, sub: [l.hint, l.who ? `Waiting for ${l.who}.` : ''].filter(Boolean).join(' '), ...(l.href?.startsWith('/') ? { go: l.href } : {}) });
  return [{ ...card(s.title, text(s.line), s.missing.length ? list('', s.missing.map(row)) : null, s.extra.length ? list('', s.extra.map(row)) : null, s.done.length ? text(`Done: ${s.done.map((l) => l.label).join(', ')}.`, true) : null), warn: !s.good } as Block];
}

function charges(c: Ctx, ch: J, r: J, id: string): Block | null {
  const open = ['checked_in', 'checked_out', 'completed'].includes(r.status);
  if (!ch || (!ch.charges.length && !open)) return null;
  const fi = fin(c.role); const held = ch.hold?.status === 'held' ? ch.hold.amount_cents : 0;
  return { ...card('Charges after the stay',
    ch.charges.length === 0 ? text('No charges on this stay.', true) : list('', ch.charges.map((x: J) => ({ key: x.id, title: `${x.number} ${x.kind_label}: ${x.reason}`,
      sub: [x.amount_cents ? money(x.amount_cents) : 'amount to set', x.status === 'proposed' ? (x.answered_at ? `The guest answered ${when(x.answered_at)}: ${x.guest_agrees ? 'they agree' : 'they do not agree'}.` : `The guest can answer until ${stop(when(x.answer_by))}`) : `Decided ${when(x.decided_at)}`, x.guest_answer, x.missing?.length ? `Missing: ${x.missing.join(', ')}` : `Evidence ${x.evidence.length}`].filter(Boolean).join('. '),
      badges: [badge(x.status === 'captured' ? 'charged' : words(x.status), x.status === 'proposed' ? 'gold' : x.status === 'captured' ? 'dark' : 'plain')],
      acts: x.status === 'proposed' && c.role !== 'sales' ? [A('charge_evidence', 'Add a note', { charge_id: x.id }, { tone: 'quiet', fields: [f('label', 'Or a note', 'text', { required: true, min: 10, max: 200 })] }),
        ...(fi ? [A('charge_decide', 'Take the charge', { charge_id: x.id, decision: 'capture' }, { money: true, confirm: `Take this charge${held ? ` (the hold of ${money(held)} pays first, the rest becomes a claim)` : ' (no open hold: all of it becomes a claim)'}?`, fields: [f('amount', 'Amount', 'number', { required: true, min: 0.01, value: x.amount_cents ? (x.amount_cents / 100).toFixed(2) : '' })] }),
          A('charge_decide', 'Drop it', { charge_id: x.id, decision: 'waive' }, { tone: 'quiet', fields: [f('note', 'Note', 'text', { max: 500 })] })] : [])] : undefined }))),
    open && c.role !== 'sales' ? form([f('kind', 'For', 'select', { options: opts(...ch.types.map((t: J): [string, string] => [t.code, `${t.label}${t.cents ? `, ${money(t.cents)}` : ''}`])) }), f('units', 'Hours or extra guest nights', 'number', { min: 1, max: 500 }), f('amount', 'Amount (empty: the standard one)', 'number', { min: 0.01 }), f('reason', 'Reason (the guest reads it)', 'text', { required: true, min: 3, max: 500 })], A('charge_add', 'Propose a charge', { id }, { tone: 'quiet' })) : null,
    text('The guest is told at once, with the evidence, and can answer. Finance decides after the answer or the answer days. Evidence the type needs must be in first. The deposit hold is let go by itself once nothing is open.', true)), warn: ch.charges.some((x: J) => x.status === 'proposed') } as Block;
}
