/* eslint-disable @typescript-eslint/no-explicit-any */
import { stop } from '@almash/kit/time';
import { AGAIN, gateTotals, heldLine, HOWS, LOST, lostWord, nextLine, RESULTS } from '@almash/kit/leads';
import { LEAD_FORM_NAMES, leadDetail, leadFrom } from '../../../features/leads/words.ts';
import { torontoToday } from '../../../lib/toronto-day.ts';
import { timesInWords } from '../../../lib/clock.ts';
import { answerGoes } from '../../../lib/chat-answer.ts';
import { clock12 } from '../../../lib/dates.ts';
import { acts, badge, card, dollars, f, form, kv, list, opts, statusTone, text, warnCard, when, words, type Block } from './doc.ts';
import { A, personOnly, chips, day, doc, fin, link, money, nv, UUID, type Page } from './pages.ts';

type J = any;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (s: string, n: number) => iso(new Date(Date.parse(`${s}T00:00:00Z`) + n * 86_400_000));
const LEADERS = ['admin', 'sales', 'guest_support'];
const LEAD_FILTERS = ['new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam'];
const WHY: Record<string, string> = { stay: 'A stay', block: 'Blocked on the calendar', feed: 'Booked on a listing site' };
const imgFor = (ids: string[], alt: string, base: 'files' | 'photos' | 'evidence' = 'files'): Block | null => (ids.length ? { t: 'files', ids, alt, base } : null);

export const PAGE_B: Record<string, Page> = {
  '/staff/calendar': {
    reads: (c) => {
      const from = day.test(c.q.from ?? '') ? c.q.from! : torontoToday(); const listing = UUID.test(c.q.listing ?? '') ? c.q.listing! : undefined;
      return [{ key: 'c', name: 'calendar', p: { from, to: addDays(from, 42), ...(listing ? { listing } : {}) } }, { key: 'o', name: 'occupancy', soft: null }, ...(day.test(c.q.in ?? '') && day.test(c.q.out ?? '') ? [{ key: 'a', name: 'availability', p: { from: c.q.in, to: c.q.out }, soft: null }] : [])];
    },
    build: (c, d) => {
      const from = d.c.from as string; const listing = UUID.test(c.q.listing ?? '') ? c.q.listing! : null; const q = listing ? `&listing=${listing}` : '';
      const days = Array.from({ length: 42 }, (_, i) => addDays(from, i));
      return doc('/staff/calendar', 'Calendar', { lead: `${from} to ${d.c.to}. Gold: open request. Black: stay. Grey: block. Red outline: clash.` },
        chips([{ label: 'Earlier', go: `/staff/calendar?from=${addDays(from, -28)}${q}` }, { label: 'Later', go: `/staff/calendar?from=${addDays(from, 28)}${q}` }, ...(listing ? [{ label: 'All places', go: `/staff/calendar?from=${from}` }] : [])]),
        d.o ? card(`Today, ${d.o.day}`, { t: 'stats', items: [{ k: 'Check-ins', v: String(d.o.arrivals.length), go: '/staff/now' }, { k: 'Check-outs', v: String(d.o.departures.length), go: '/staff/now' }, { k: 'In house', v: String(d.o.in_house.length), go: '/staff/now' }, { k: 'Free tonight', v: `${d.o.free.length} of ${d.o.places}` }] },
          d.o.free.length ? text(`Free tonight: ${(d.o.free as J[]).map((x) => x.place).join(', ')}.`, true) : null) : null,
        card('Which places are free', form([f('in', 'Check-in', 'date', { required: true, value: c.q.in ?? '' }), f('out', 'Check-out', 'date', { required: true, value: c.q.out ?? '' })], { do: 'go:/staff/calendar', label: 'Show', p: { from } }),
          d.a ? list('', (d.a as J[]).map((x) => ({ key: x.id, title: x.title, sub: x.free ? 'Free' : `Not free: ${WHY[x.reason ?? ''] ?? x.reason}${x.next_free ? `, free next from ${x.next_free}` : ', not in the next 120 days'}`, badges: x.free ? [badge('Free', 'dark')] : [] }))) : null),
        d.c.listings.length === 0 ? text('The calendar shows real listings. Add the first one in Admin, Listings.', true) : null,
        ...(d.c.listings as J[]).map((l): Block => card(l.title, { t: 'nights', days, rows: [{ key: l.id, title: `Nights for ${l.title}: ${l.stays.length} stays, ${l.blocks.length} blocks`, cells: days.map((x) => {
          const stays = l.stays.filter((s: J) => s.from <= x && x < s.to); const stay = stays[0]; const block = l.blocks.find((b: J) => b.from <= x && x < b.to);
          return ((stay && block) || stay?.clash || stays.length > 1 ? 'clash' : stay ? (['confirmed', 'checked_in', 'checked_out', 'completed'].includes(stay.status) ? 'confirmed' : 'stay') : block ? 'block' : '') as '' | 'stay' | 'confirmed' | 'block' | 'clash'; }) }] },
          ...((l.late ?? []) as J[]).map((x) => text(`The ${x.name} calendar does not update. ${x.last_ok ? `Last read ${x.last_ok}.` : 'It was never read.'} ${x.error ? `Reason: ${x.error}. ` : ''}Nights booked there may look free here.`)),
          list('', [...l.stays.map((s: J) => ({ key: s.id, title: `${s.number} ${words(s.status)}, ${s.from} to ${s.to}${s.clash ? ' (clash)' : ''}`, go: `/staff/requests/${s.id}` })),
            ...l.blocks.map((b: J) => ({ key: b.id, title: `Block: ${b.reason}, ${b.from} to ${b.to}`, acts: [A('block_remove', 'Remove block', { id: b.id }, { tone: 'quiet', confirm: 'Remove this block?' })] }))]),
          acts(A('block_add', 'Block nights', { listing_id: l.id }, { tone: 'quiet', fields: [f('from', 'First night', 'date', { required: true }), f('to', 'Free again on', 'date', { required: true }), f('reason', 'Reason', 'text', { max: 200, hint: 'Owner stay, deep clean, held for a guest' })] })))));
    }
  },
  '/staff/leads': {
    reads: (c) => [{ key: 'l', name: 'leads', p: LEAD_FILTERS.includes(c.q.status ?? '') ? { status: c.q.status } : {} }, ...(LEADERS.includes(c.role) ? [{ key: 'b', name: 'lead_box', p: {} }, { key: 'q', name: 'lead_followups', p: {}, soft: null }] : [])],
    build: (c, d) => { const t = gateTotals(d.b ?? []); return doc('/staff/leads', 'Leads', { lead: 'Every form, also one started and not sent, phone numbers left on the photos, prize claims and missed calls. The hottest come first with the reason. Phone numbers are masked in lists.', search: true },
      LEADERS.includes(c.role) ? acts({ do: 'lead_take', label: 'Take the next free lead' }) : null,
      t.shown > 0 ? text(`Phone box on the photos, last 30 days: asked ${t.shown}, gave a number ${t.given}, skipped ${t.skipped}, closed ${t.closed}.`, true) : null,
      chips([{ label: 'All', go: '/staff/leads', on: !c.q.status }, ...LEAD_FILTERS.map((s) => ({ label: s, go: `/staff/leads?status=${s}`, on: c.q.status === s }))]),
      d.q?.people?.length && !c.q.status ? card('Went quiet', text(d.q.ready ? 'We were in touch and they did not come back. One email asks if they still need help.' : 'The email needs our mailing address in Settings first.', true), list('', (d.q.people as J[]).map((r) => ({ key: r.id, title: r.name ?? 'No name yet', sub: `Last contact ${when(r.last_contact_at)}`, go: `/staff/leads/${r.id}`, acts: d.q.ready ? [A('lead_followup_send', 'Ask if they need help', { ids: r.id }, { tone: 'quiet' })] : undefined })))) : null,
      list('No leads here yet. They arrive from the site forms, the phone box on the photos, the prize wheel and missed calls.', (d.l as J[]).map((r) => ({ key: r.id, title: r.name ?? 'No name yet', sub: `${[leadFrom(r), r.owner ? '' : nextLine(r) ?? '', [words(r.role_hint), r.market].filter(Boolean).join(', '), [r.has_email ? 'Email' : '', r.phone_masked ?? ''].filter(Boolean).join(', ')].filter(Boolean).join('. ')}. Arrived ${when(r.created_at)}${r.heat?.why?.length ? `. Heat ${r.heat.score}: ${r.heat.why.slice(0, 3).join(', ')}` : ''}`,
        badges: [badge(r.status, statusTone(r.status)), ...(r.owner ? [] : [badge('Free to take', 'warn')]), ...(r.held_by ? [badge(`Open with ${r.held_by}`)] : [])], meta: r.owner ? heldLine(r) : undefined, go: `/staff/leads/${r.id}` })))); }
  },
  '/staff/leads/[id]': {
    reads: (c) => [{ key: 'l', name: 'lead', p: { id: c.id } }, { key: 'h', name: 'lead_hold', p: { id: c.id }, write: true, soft: { held: true } }],
    build: (c, d) => {
      const l = d.l; const id = l.id; const hold = d.h ?? { held: true }, next = nextLine(l), works = LEADERS.includes(c.role) && !['spam', 'merged'].includes(l.status);
      return doc(`/staff/leads/${id}`, l.name ?? 'No name yet', { lead: `${leadFrom(l)}, ${when(l.created_at)}`, badges: [badge(l.status, statusTone(l.status))] },
        !hold.held ? warnCard(undefined, text(`${hold.held_by ?? 'A colleague'} has this lead open now. Check with them before you call or write.`)) : null,
        l.heat?.why?.length ? text(`Heat ${l.heat.score}: ${l.heat.why.join(', ')}.`) : null,
        card('The person', kv([['Email', l.email], ['Phone', l.phone], ['They are', words(l.role_hint)], ['City or market', l.market], [l.source === 'unfinished_form' ? 'They were on' : 'Sent from', l.path], ['Message', l.message], ...leadDetail(l.detail, words, when)]),
          l.booking_id ? link(`Open stay request ${l.booking_number}`, `/staff/requests/${l.booking_id}`) : works ? link('Make a stay request from this lead', `/staff/requests/new?lead=${id}`) : null, l.phone ? acts({ do: 'lead_call', label: 'Call on the shared line', p: { id } }) : null, ...(works && !l.email ? [form([f('email', 'Their email address', 'email', { required: true, max: 254 })], A('lead_email_add', 'Save email address', { id }, { tone: 'quiet' }))] : []), ...(works ? personOnly(id, l.person_only) : [])),
        l.typed?.length ? card('What they did on the site', list('', l.typed.map((t: J, i: number) => ({ key: String(i), title: t.form === 'photo_box' ? 'Left a number to see the photos' : `${LEAD_FORM_NAMES[t.form] ?? t.form}: ${t.sent ? 'typed and sent' : 'typed, not sent'}`, sub: `${t.about ? `On ${t.about}, ` : ''}${when(t.at)}${t.asked_at ? `; we emailed them once to finish it, ${when(t.asked_at)}` : ''}` })))) : null,
        l.merged_into ? link('Open the lead this one was joined to', `/staff/leads/${l.merged_into}`) : null,
        card('Who has it', text([heldLine(l), next, l.status === 'lost' && l.lost_why ? `Lost: ${lostWord(l.lost_why).toLowerCase()}` : ''].filter(Boolean).join('. ')), !works ? null : !l.owner_id ? acts(A('lead_take', 'Take this lead', { id })) : l.owner_id === l.me ? acts(A('lead_give_back', 'Give it back', { id }, { tone: 'quiet' })) : null),
        works ? card('What happened', form([f('how', 'How you contacted them', 'select', { required: true, options: opts(...HOWS) }), f('result', 'What came of it', 'select', { required: true, options: opts(...RESULTS) }), f('again', 'Try again', 'select', { options: opts(...AGAIN), value: '' }), f('lost_why', 'If lost, why', 'select', { options: opts(['', 'Not lost'], ...LOST), value: '' }), f('note', 'Note (optional)', 'text', { max: 1500 })], A('lead_outcome', 'Save what happened', { id }))) : null,
        card('Work it', form([f('staff_id', 'Owner', 'select', { options: opts(...(l.owner_id && !l.staff.some((s: J) => s.id === l.owner_id) ? [[l.owner_id, l.held_by_name ?? 'Not active any more'] as [string, string]] : []), ...l.staff.map((s: J): [string, string] => [s.id, `${s.name} (${words(s.role)})`])), value: l.owner_id ?? c.me })], A('lead_assign', l.owner_id ? 'Change owner' : 'Assign', { id })),
          form([f('status', 'Status', 'select', { options: opts(...LEAD_FILTERS), value: l.status }), f('next_step', 'Next step', 'text', { max: 200, value: l.next_step ?? '' })], A('lead_status', 'Save', { id }, { tone: 'quiet' }))),
        card('Notes', list('', l.notes.map((n: J, i: number) => ({ key: String(i), title: n.body, sub: `${n.author ?? (n.via === 'system' ? 'By itself' : 'Staff')}, ${when(n.at)}${n.via === 'hub' ? ', from the hub' : ''}` }))), form([f('text', 'Add a note (calls, what was agreed)', 'long', { required: true, max: 2000 })], A('lead_note', 'Save note', { id }, { tone: 'quiet' }))));
    }
  },
  '/staff/inbox': {
    reads: () => [{ key: 'i', name: 'inbox', p: {} }],
    build: (_c, d) => doc('/staff/inbox', 'Inbox', { lead: "The site chat and guests' messages about their stays. Answer waiting ones first: visitors watch the chat box for a few minutes.", search: true, refresh_s: 15 },
      list('No conversations right now.', (d.i as J[]).map((r) => ({ key: r.id, title: `${r.name}${r.number ? `, stay ${r.number}` : ' (site chat)'}`, sub: `${r.last ?? ''} ${when(r.last_at)}${r.assignee ? `, ${r.assignee}` : ''}${r.page ? `, from ${r.page}` : ''}`.trim(),
        badges: [r.status === 'waiting' ? badge(`waiting${r.unread ? ', new' : ''}`, 'gold') : badge(r.status, r.status === 'closed' ? 'plain' : 'dark')], go: `/staff/inbox/${r.id}` }))))
  },
  '/staff/inbox/[id]': {
    reads: (c) => [{ key: 't', name: 'thread', p: { id: c.id } }],
    build: (_c, d) => {
      const t = d.t; const id = t.id;
      return doc(`/staff/inbox/${id}`, t.name, { lead: t.booking ? `Stay ${t.booking.number} at ${t.booking.listing}, ${t.booking.check_in} to ${t.booking.check_out}.` : `Site chat${t.page ? ` from ${t.page}` : ''}, started ${stop(when(t.created_at))}${t.email ? ` Email: ${t.email}.` : ' No email left.'}`, badges: [badge(t.status)], refresh_s: 10 },
        t.booking ? link('Open the stay', `/staff/requests/${t.booking.id}`) : null,
        card(undefined, { t: 'chat', items: t.messages.map((m: J) => ({ key: String(m.id), mine: m.author !== 'guest', who: m.author === 'staff' ? m.by ?? 'Staff' : m.author === 'system' ? 'Automatic answer' : t.name, body: m.body, at: when(m.at) })) }),
        card('Reply', text(answerGoes(t), true), form([f('body', 'Your reply (sign with your own name only)', 'long', { required: true, max: 2000 })], A('chat_reply', 'Send', { id })),
          t.status !== 'closed' ? acts(A('chat_close', 'Close the chat', { id }, { tone: 'quiet', confirm: 'Close the chat?' })) : null,
          t.status !== 'closed' ? text('A visitor who left an email gets a copy of the chat. An answered chat with no message for a day closes by itself.', true) : null));
    }
  },
  '/staff/issues': {
    reads: () => [{ key: 'i', name: 'issues', p: {} }],
    build: (_c, d) => doc('/staff/issues', 'Problems', { lead: 'What guests report during a stay. Answer each one: the guest reads it on their stay page and by email. Fixed ones stay here for 14 days.', search: true },
      list('No problems reported. Good.', (d.i as J[]).map((r) => ({ key: r.id, title: `${r.label}${r.on_arrival ? ' (on arrival)' : ''}`, sub: `${r.listing}, stay ${r.number}. ${r.body} ${when(r.at)}${r.by ? `, ${r.by}` : ''}`,
        badges: [...(r.urgent ? [badge('urgent', 'warn')] : []), badge({ open: 'new', working: 'on it', resolved: 'fixed' }[r.status as string] ?? r.status, r.status === 'resolved' ? 'dark' : r.status === 'open' ? 'gold' : 'plain')], go: `/staff/issues/${r.id}` }))))
  },
  '/staff/issues/[id]': {
    reads: (c) => [{ key: 'i', name: 'issue', p: { id: c.id } }],
    build: (_c, d) => {
      const i = d.i; const id = i.id;
      return doc(`/staff/issues/${id}`, i.label, { lead: `${i.listing}, stay ${i.number} (${i.check_in} to ${i.check_out}). Reported ${when(i.at)}${i.on_arrival ? ', found on arrival' : ''}.`, badges: [...(i.urgent ? [badge('urgent', 'warn')] : []), badge(i.status)] },
        card('What the guest wrote', text(i.body), imgFor(i.photos, 'Photo from the guest'), text(`${i.guest ?? 'Guest'}${i.phone ? `, ${i.phone}` : ''}${i.email ? `, ${i.email}` : ''}.`), link('Open the stay', `/staff/requests/${i.booking_id}`)),
        i.reply ? card('Last answer', text(i.reply), text(`${i.by ?? ''}${i.resolved_at ? `, fixed ${when(i.resolved_at)}` : ''}`, true)) : null,
        i.status !== 'resolved' ? card('Answer the guest', form([f('reply', 'Your answer (the guest reads it on their stay page and by email)', 'long', { required: true, min: 5, max: 1000 })], A('issue_update', 'Send: we are on it', { id, status: 'working' }, { tone: 'quiet' })),
          form([f('reply', 'Your answer', 'long', { required: true, min: 5, max: 1000 })], A('issue_update', 'Send: it is fixed', { id, status: 'resolved' })),
          i.urgent && !i.reply ? text('The first answer to an urgent problem is also texted to the guest from the shared line. Call them too if you can.', true) : null) : null,
        card('Repair', i.repair ? text(`A repair job is ${i.repair.status}.`) : form([f('title', 'What needs doing', 'text', { required: true, min: 3, max: 160, value: i.label }), f('priority', 'How urgent', 'select', { options: opts(['urgent', 'Urgent'], ['normal', 'Normal'], ['low', 'Low']), value: 'urgent' })], A('maint_add', 'Make a repair job', { issue_id: id, listing_id: i.listing_id }, { tone: 'quiet' })), i.repair ? link('Open Maintenance', `/staff/maintenance?id=${i.repair.id}`) : null));
    }
  },
  '/staff/turnovers': {
    reads: () => [{ key: 't', name: 'turnovers' }],
    build: (_c, d) => {
      const row = (r: J) => ({ key: r.id, title: r.listing, sub: `${r.location}, after ${r.number}. Ready by ${stop(when(r.due_at))} Checklist ${r.ticked} of ${r.items}, ${r.photos} photos. ${r.assignee ?? 'Nobody yet'}${r.mine ? ' (you)' : ''}`, badges: [badge(r.damage_found ? 'done, damage found' : words(r.status), r.status === 'started' ? 'gold' : r.status === 'done' ? (r.damage_found ? 'warn' : 'dark') : 'plain')], go: `/staff/turnovers/${r.id}` });
      const open = (d.t as J[]).filter((r) => r.status !== 'done'); const done = (d.t as J[]).filter((r) => r.status === 'done');
      return doc('/staff/turnovers', 'Turnovers', { lead: 'Clean, check and photograph the place after every stay, before the next guests arrive.', search: true, refresh_s: 60 },
        card(`To do (${open.length})`, list('No turnover is waiting.', open.map(row))), card(`Done in the last 7 days (${done.length})`, list('Nothing done this week yet.', done.map(row))));
    }
  },
  '/staff/turnovers/[id]': {
    reads: (c) => [{ key: 't', name: 'turnover', p: { id: c.id } }],
    build: (_c, d) => {
      const t = d.t; const id = t.id; const ticked = t.checklist.filter((x: J) => x.done).length; const checkouts = t.photos.filter((p: J) => p.kind === 'checkout_photo').length;
      return doc(`/staff/turnovers/${id}`, t.listing, { lead: `${t.location}. Ready by ${stop(when(t.due_at))} Guests of ${t.number} leave on ${t.check_out} by ${clock12(t.check_out_time)}.`, badges: [badge(words(t.status), t.status === 'started' ? 'gold' : t.status === 'done' ? 'dark' : 'plain')] },
        card('Getting in', kv([['Address', t.address], ['Access code', t.access_code], ['How to get in', t.access_notes], ['Crew', t.assignee ?? 'Nobody yet']]), t.role !== 'crew' ? link(`Open the stay ${t.number}`, `/staff/requests/${t.booking_id}`) : null),
        t.crew && t.status !== 'done' ? card('Give the job', form([f('staff_id', 'Crew', 'select', { options: [{ value: '', label: 'Nobody' }, ...t.crew.map((x: J) => ({ value: x.id, label: x.name }))], value: t.assignee_staff_id ?? '' })], A('turnover_assign', 'Save', { id }, { tone: 'quiet' })), text('The crew member gets an email with the place and the time.', true)) : null,
        t.status === 'open' ? card('Start', acts(A('turnover_start', 'Start the turnover', { id })), text('Start once the guests have left. It checks the stay out if nobody has yet.', true)) : null,
        t.status !== 'open' ? card(`Checklist (${ticked} of ${t.checklist.length})`, list('', t.checklist.map((x: J, i: number) => ({ key: String(i), title: x.item, sub: x.problem ? `Problem: ${x.note ?? ''}` : undefined, badges: x.problem ? [badge('problem', 'warn')] : x.done ? [badge('done', 'dark')] : [],
          acts: t.status === 'started' ? [A('turnover_check', x.done ? 'Undo' : 'Done', { id, i, done: !x.done }, { tone: x.done ? 'quiet' : 'primary' }),
            // the site offers this only on lines that can end in a charge
            ...(x.charge && !x.problem ? [A('turnover_check', 'Problem', { id, i, done: false, problem: true }, { tone: 'quiet', fields: [f('note', 'What you found (the guest reads it)', 'text', { required: true, min: 5, max: 300 })] })] : [])] : undefined })))) : null,
        t.status !== 'open' ? card(`Photos (${t.photos.length}; at least ${t.min_photos} at check-out)`, imgFor(t.photos.map((p: J) => p.id), 'Turnover photo'),
          t.status === 'started' ? { t: 'form', fields: [{ name: 'photos', label: 'Photos of every room as you leave it', kind: 'checks', options: [] }], act: { do: 'upload:turnover', label: 'Add photos', p: { id } } } : null,
          t.status === 'started' && checkouts < t.min_photos ? text(`${t.min_photos - checkouts} more photo${t.min_photos - checkouts === 1 ? '' : 's'} needed.`, true) : null) : null,
        t.status === 'started' ? card('Finish', form([f('damage', 'I found damage or something missing', 'switch'), f('notes', 'What and where (needed with damage; add a damage photo above)', 'long', { max: 2000 })], A('turnover_done', 'The place is ready', { id, _short: Math.max(0, t.min_photos - checkouts), ...(ticked < t.checklist.length ? { _open: true } : {}) }))) : null,
        t.status !== 'open' ? card('Report a repair', form([f('title', 'What needs fixing (a dripping tap, a broken blind, a light out)', 'text', { required: true, min: 3, max: 160 }), f('priority', 'How urgent', 'select', { options: opts(['urgent', 'Urgent: the next guests cannot use it'], ['normal', 'Normal'], ['low', 'Low']), value: 'normal' })], A('maint_add', 'Send to Operations', { turnover_id: id }, { tone: 'quiet' }))) : null,
        t.status === 'done' ? { ...card('Done', text(`Finished ${stop(when(t.done_at))}${t.damage_found ? ' Damage reported; Finance decides the charge.' : ' No damage reported.'}`), t.notes ? text(t.notes) : null), warn: !!t.damage_found } as Block : null);
    }
  },
  '/staff/checkins': {
    reads: () => [{ key: 'q', name: 'checkin_queue' }],
    build: (c, d) => {
      const q = d.q; const TITLE: Record<string, string> = { booked: 'Booked', due: 'Waiting for a time', overdue: 'Overdue', done: 'Done in the last 30 days' };
      const groups = (['booked', 'overdue', 'due', 'done'] as const).map((b) => [b, q.visits.filter((v: J) => v.bucket === b)] as const).filter(([, l]) => l.length);
      return doc('/staff/checkins', 'Check-ins', { lead: `Long stays get a short visit every ${q.settings.interval_days} days: the condition, damage and anything to fix. Guests are asked, never charged.`, search: true },
        !q.settings.enabled ? warnCard(undefined, text('Check-in visits are switched off. An Admin turns them on below.')) : null,
        q.visits.length === 0 ? text('No check-in visit in the next week. They appear five days before each is due.', true) : null,
        ...groups.map(([b, l]) => card(`${TITLE[b]} (${l.length})`, list('', l.map((v: J) => ({ key: v.id, title: v.listing, sub: `${v.location}, stay ${v.number}${v.guest ? `, ${v.guest}` : ''}, visit ${v.seq}`,
          badges: [badge(b === 'booked' ? when(v.slot_at) : b === 'done' ? when(v.done_at) : `due ${v.due_on}`, b === 'booked' ? 'gold' : b === 'overdue' ? 'warn' : b === 'done' ? 'dark' : 'plain'), ...(v.damage_found ? [badge('damage', 'warn')] : [])], go: `/staff/checkins/${v.id}` }))))),
        c.role === 'admin' ? card('Settings (Admin)', form([f('enabled', 'Check-in visits are on', 'switch', { value: q.settings.enabled }), f('min_nights', 'Nights a stay needs', 'number', { min: 7, max: 365, value: String(q.settings.min_nights) }), f('interval_days', 'Days between visits', 'number', { min: 7, max: 120, value: String(q.settings.interval_days) }),
          f('lead_days', 'Reminder days ahead', 'number', { min: 1, max: 30, value: String(q.settings.lead_days) }), f('day_start', 'First visit hour', 'number', { min: 6, max: 20, value: String(q.settings.day_start) }), f('day_end', 'Last visit hour', 'number', { min: 8, max: 22, value: String(q.settings.day_end) }),
          f('photo_min', 'Photos needed', 'number', { min: 0, max: 12, value: String(q.settings.photo_min) }), f('checklist', 'Checklist, one line each', 'long', { value: q.settings.checklist.join('\n') })], A('checkin_settings', 'Save the settings', {}, { tone: 'quiet' }))) : null);
    }
  },
  '/staff/checkins/[id]': {
    reads: (c) => [{ key: 'v', name: 'checkin_visit', p: { id: c.id } }],
    build: (c, d) => {
      const v = d.v; const id = v.id; const open = v.status === 'due' || v.status === 'booked'; const short = Math.max(0, v.settings.photo_min - v.files.length);
      return doc(`/staff/checkins/${id}`, v.listing, { lead: `${v.location}. Check-in ${v.seq} of stay ${v.number} (${v.check_in} to ${v.check_out}), due ${v.due_on}.`, badges: [badge(v.status, v.status === 'booked' ? 'gold' : v.status === 'done' ? 'dark' : 'plain')] },
        card('When', text(v.slot_at ? `Booked for ${when(v.slot_at)}${v.picked_by === 'guest' ? ', picked by the guest' : ''}.` : 'No time yet. The guest was asked to pick one; you can set it after a call.'), v.address ? text(`Address: ${v.address}`) : null,
          c.role !== 'crew' ? link(`Open the stay ${v.number}`, `/staff/requests/${v.booking_id}`) : null,
          open && v.slots.length ? form([f('at', 'Set the time', 'select', { options: v.slots.map((s: string) => ({ value: s, label: when(s) })), value: v.slot_at ?? v.slots[0] })], A('checkin_book', 'Save the time', { id }, { tone: 'quiet' })) : null),
        open ? card(`Photos (${v.files.length}; at least ${v.settings.photo_min})`, imgFor(v.files.map((x: J) => x.id), 'Check-in photo'), { t: 'form', fields: [{ name: 'photos', label: 'Photos of each room and anything you found', kind: 'checks', options: [] }], act: { do: 'upload:checkin', label: 'Add photos', p: { id } } }) : null,
        open ? card('Checklist', form([...v.settings.checklist.map((item: string, i: number) => f(`ok_${i}`, item, 'select', { required: true, options: opts(['yes', 'Yes'], ['no', 'No']) })), f('damage_found', 'I found damage', 'switch'), f('notes', 'What you found and where (a No or damage opens a repair for Operations)', 'long', { max: 2000 })],
          { do: 'checkin_complete', label: 'The visit is done', p: { id, _items: v.settings.checklist.join('\n'), _short: short }, ...(short > 0 ? { confirm: `Add ${short} more photo${short === 1 ? '' : 's'} first.` } : {}) }), short > 0 ? text(`Add ${short} more photo${short === 1 ? '' : 's'} first.`, true) : null) : null,
        open ? card('Not needed this month', form([f('reason', 'Why (kept with the stay)', 'text', { required: true, min: 3, max: 200 })], A('checkin_skip', 'Skip this visit', { id }, { tone: 'quiet' }))) : null,
        v.status === 'done' ? { ...card('Done', text(`Finished ${stop(when(v.done_at))}${v.damage_found ? ' Damage reported.' : ''}`), v.checklist ? list('', Object.entries(v.checklist).map(([k, ok]) => ({ key: k, title: `${ok ? 'Yes' : 'No'}: ${k}` }))) : null, v.notes ? text(v.notes) : null), warn: !!v.damage_found } as Block : null,
        v.status === 'skipped' || v.status === 'cancelled' ? card(v.status === 'skipped' ? 'Skipped' : 'Cancelled', text(v.closed_reason ?? '')) : null);
    }
  },
  '/staff/verify': {
    reads: () => [{ key: 'v', name: 'id_queue' }],
    build: (_c, d) => doc('/staff/verify', 'Guest ID', { lead: 'Check each ID against the name on the stay. Approve it, or say what is wrong so the guest can send it again.' },
      card(undefined, list('No ID is waiting.', (d.v as J[]).map((r) => ({ key: r.booking_id, title: `${r.number}, ${r.listing}`, sub: `${r.guest ?? ''} Check-in ${r.check_in}. Sent ${when(r.submitted_at)}`.trim(), go: `/staff/requests/${r.booking_id}` }))))) },
  '/staff/unanswered': {
    reads: () => [{ key: 'u', name: 'unanswered' }],
    build: (_c, d) => doc('/staff/unanswered', 'Unanswered', { lead: 'Everyone who is waiting on us, longest wait first: stay requests with no answer and new leads nobody has contacted.', search: true },
      list('Nobody is waiting. Good work.', (d.u as J[]).map((u) => ({ key: u.kind + u.id, title: u.label, sub: `Waiting since ${stop(when(u.since))} ${u.owner ?? 'Nobody yet'}`, badges: [badge(u.kind === 'request' ? 'Stay request' : 'Lead', u.kind === 'request' ? 'gold' : 'plain')], go: u.url }))))
  },
  '/staff/tasks': {
    reads: () => [{ key: 't', name: 'tasks' }],
    build: (c, d) => {
      const ROLE: Record<string, string> = { admin: 'Admin', sales: 'Sales', guest_support: 'Guest support', operations: 'Operations', finance: 'Finance' }; const PRI = ['', 'Urgent', 'Normal', 'Low'];
      const mine = c.q.role === 'all' ? null : c.q.role && ROLE[c.q.role] ? c.q.role : c.role;
      const open = (d.t.open as J[]).filter((x) => !mine || x.role === mine || x.role === null); const groups = [...new Set(open.map((x) => x.role ?? 'any'))];
      return doc('/staff/tasks', 'Tasks', { lead: 'Everything the team has to do, urgent first. Close a task when it is done; snooze hides it for a day.', search: true },
        chips([{ label: 'Everyone', go: '/staff/tasks?role=all', on: c.q.role === 'all' }, { label: 'My role', go: '/staff/tasks', on: c.q.role !== 'all' }]),
        open.length === 0 ? text(`No open tasks${mine ? ` for ${ROLE[mine] ?? mine}` : ''}. Good work.`, true) : null,
        ...groups.map((g) => card(`${g === 'any' ? 'Anyone' : ROLE[g] ?? g} (${open.filter((x) => (x.role ?? 'any') === g).length})`, list('', open.filter((x) => (x.role ?? 'any') === g).map((x) => ({ key: x.id, title: x.title, sub: [x.detail, x.waits_for && `Closes by itself when ${x.waits_for}`, x.snoozed_until && new Date(x.snoozed_until) > new Date() ? `Snoozed until ${when(x.snoozed_until)}` : '', `Added ${when(x.created_at)}`, x.due ? `Due ${x.due}` : '', x.assignee ?? 'Nobody yet'].filter(Boolean).join('. '),
          badges: [badge(PRI[x.priority] ?? 'Normal', x.priority === 1 ? 'warn' : 'plain')], go: x.url ?? undefined, acts: [A('todo_snooze', 'Snooze a day', { id: x.id }, { tone: 'quiet' }), ...(x.waits_for ? [] : [A('todo_close', 'Done', { id: x.id })])] }))))),
        card('Done in the last 7 days', list('Nothing closed yet this week.', (d.t.done as J[]).map((x) => ({ key: x.id, title: x.title, sub: `closed ${when(x.done_at)}${x.closed_note ? `: ${x.closed_note}` : ''}` })))));
    }
  },
  '/staff/alerts': {
    reads: () => [{ key: 'a', name: 'alerts' }],
    build: (_c, d) => doc('/staff/alerts', 'Alerts', { lead: 'Yours, newest first.', pull: [{ id: 'read', label: 'Mark all read', act: A('alerts_read', 'Mark all read', {}) }] },
      list('No alerts yet.', (d.a as J[]).map((a) => ({ key: a.id, title: a.title, sub: `${a.body ?? ''} Raised ${when(a.created_at)}`.trim(), badges: [a.read_at ? badge('Read') : badge(a.tier === 'urgent' ? 'Urgent, unread' : 'Unread', a.tier === 'urgent' ? 'warn' : 'gold')], go: a.url }))))
  },
  '/staff/activity': {
    reads: () => [{ key: 'a', name: 'activity' }],
    build: (_c, d) => doc('/staff/activity', 'Activity', { lead: 'What happened, newest first. Lines carry ids, never contact details.', search: true },
      list('Nothing has happened yet.', (d.a as J[]).map((a) => ({ key: String(a.id), title: a.summary, sub: `${when(a.at)}, ${a.actor ?? 'Website'}`, go: a.url ?? undefined }))))
  },
  '/staff/visitors': {
    reads: () => [{ key: 'v', name: 'visitors' }],
    build: (_c, d) => doc('/staff/visitors', 'Visitors', { lead: "The last 24 hours, from the site's own beacon. A visitor is a daily anonymous key: no cookies, no names.", search: true },
      list('No visits recorded in the last 24 hours.', (d.v as J[]).map((v) => ({ key: v.visitor + v.first_at, title: v.last_path, sub: `Visitor ${v.visitor}, ${v.views} ${v.views === 1 ? 'page' : 'pages'}, ${v.forms} ${v.forms === 1 ? 'form' : 'forms'}. Came from ${v.referrer ?? 'Direct'}${v.place ? `. ${v.place}` : ''}. First seen ${when(v.first_at)}, last seen ${when(v.last_at)}` }))))
  },
  '/staff/phone': {
    reads: () => [{ key: 's', name: 'scripts' }],
    build: (_c, d) => {
      const fill = (s: string) => timesInWords(s.replace(/\{\{([a-z_]+)\}\}/g, (_m, k: string) => (typeof d.s.tokens[k] === 'string' && d.s.tokens[k] ? String(d.s.tokens[k]) : 'ask the team lead (not set yet in Settings)')));
      return doc('/staff/phone', 'Phone', { lead: 'The shared line rings everyone. Greet with your own name, never a business name. Texts are signed with your name.' },
        card('Who takes what', text('Operations: calls and texts about stays in progress and the next 24 hours (check-in, access, cleaning, issues).'), text('Guest support: requests, offers, changes and cancellations.'), text('The record of the caller opens in the hub pop-up when their number is in a Boook request or lead. A missed call becomes a lead here.')),
        card('Situations', list('', (d.s.scripts as J[]).filter((x) => x.kind === 'situation').map((x) => ({ key: x.code, title: x.title, sub: (x.body.steps ?? []).map((s: string, i: number) => `${i + 1}. ${fill(s)}`).join('\n') })))),
        card('Quick answers', list('', (d.s.scripts as J[]).filter((x) => x.kind === 'faq').map((x) => ({ key: x.code, title: x.title, sub: fill(x.body.a ?? '') })))));
    }
  },
  // for app builds before Dec 25, 2026: a newer one has its own form with pictures (REQ-112)
  '/staff/bug': {
    reads: () => [],
    build: (c) => doc('/staff/bug', 'Report a problem', { lead: 'Say what you did, what you expected and what happened. An Admin gets a to-do with your report.' },
      card(undefined, form([f('page', 'Page', 'text', { max: 300, value: c.q.page?.startsWith('/') ? c.q.page.slice(0, 300) : '/staff' }), f('body', 'What went wrong', 'long', { required: true, min: 5, max: 4000, value: c.q.popup ? `\n\nOpen when it happened: ${c.q.popup.slice(0, 400)}` : '' })], A('bug_report', 'Send the report', {}))))
  },
  '/staff/bug-reports': {
    reads: (c) => [{ key: 'r', name: 'bug_reports', p: UUID.test(c.q.id ?? '') ? { id: c.q.id } : {}, ...(UUID.test(c.q.id ?? '') ? { soft: null } : {}) }],
    build: (c, d) => {
      if (!d.r) return doc('/staff/bug-reports', 'Bug report', {}, text('Only the person who sent this report and an Admin can open it.'), chips([{ label: 'My bug reports', go: '/staff/bug-reports' }]));
      const SEV: Record<string, string> = { blocks_work: 'Blocks my work', annoying: 'Annoying', cosmetic: 'Cosmetic' };
      const ST: Record<string, string> = { new: 'New', triaged: 'Triaged', fixed: 'Fixed', wont_fix: "Won't fix" };
      if (UUID.test(c.q.id ?? '')) {
        const b = d.r as J;
        return doc('/staff/bug-reports', b.number, { lead: `${SEV[b.severity] ?? b.severity}, from ${b.reporter?.name ?? 'staff'}, ${when(b.created_at)}, on ${b.page_path}` },
          card('What happened', text(b.happened), ...(b.expected ? [kv([['Expected', b.expected]])] : []), ...(b.steps ? [kv([['Steps', b.steps]])] : []), kv([['Status', ST[b.status] ?? b.status], ['Fixed in', b.fixed_in], ['Notes', b.admin_notes]])),
          chips([{ label: 'All bug reports', go: '/staff/bug-reports' }]));
      }
      return doc('/staff/bug-reports', 'Bug reports', { lead: c.role === 'admin' ? 'Everything staff sent with Report a bug, newest first. Set the status on the website.' : 'The bugs you reported, newest first, and where each one stands.' },
        list('No bug reports yet.', (d.r.reports as J[]).map((b) => ({ key: b.id, title: `${b.number}: ${b.happened}`, sub: `${SEV[b.severity] ?? b.severity}, ${when(b.created_at)}`, badges: [badge(ST[b.status] ?? b.status, b.status === 'new' ? 'gold' : b.status === 'triaged' ? 'dark' : 'plain')], go: `/staff/bug-reports?id=${b.id}` }))));
    }
  },
  '/staff/deposits': {
    reads: () => [{ key: 'd', name: 'deposits' }],
    build: (_c, d) => doc('/staff/deposits', 'Deposits', { lead: "Holds still on a guest's card. A hold is not money received. Open a stay to read what its hold waits for, or to release it.", search: true },
      list('No deposit holds are open.', (d.d as J[]).map((r) => { const ready = r.past_check_out && r.turnover === 'done' && r.blockers.length === 0;
        return { key: r.payment_id, title: `${r.number}, ${r.listing}`, sub: `Check-out ${r.check_out}. Hold ${money(r.amount_cents)} since ${stop(when(r.held_at))} Crew: ${r.turnover === 'none' ? 'No turnover' : r.turnover}. Waits for: ${r.blockers.length ? (r.blockers as J[]).map((b) => b.label).join(', ') : 'nothing'}`,
          badges: [...(r.damage_found ? [badge('damage found', 'warn')] : []), ready ? badge('Ready to release', 'gold') : badge(r.past_check_out ? 'Waiting' : 'Stay not over')], go: `/staff/requests/${r.booking_id}` }; })))
  },
  '/staff/money': {
    reads: () => [{ key: 'm', name: 'money' }, { key: 'e', name: 'bank_receipts' }],
    build: (_c, d) => {
      const KIND: Record<string, string> = { stay: 'Payment', extra: 'Extra charge', refund: 'Refund', deposit_hold: 'Deposit hold' };
      return doc('/staff/money', 'Money', { lead: 'Payments, refunds and deposit holds, newest first. A hold is not money received.', search: true },
        { t: 'stats', items: [{ k: 'Received this month', v: money(d.m.month.received_cents) }, { k: 'Refunded this month', v: money(d.m.month.refunded_cents) }, { k: 'On hold now (not revenue)', v: money(d.m.held_cents) }] },
        d.e.waiting.length ? card('e-Transfers that wait for you', list('', (d.e.waiting as J[]).map((r) => ({ key: r.id, title: `${money(r.amount_cents)}${r.sender ? ` from ${r.sender}` : ''}`,
          sub: [when(r.at), r.memo ? `Message: ${r.memo}` : 'No message', r.why, r.verified ? '' : 'Check the bank account first.'].filter(Boolean).join('. '), badges: r.verified ? [] : [badge('not proven', 'warn')],
          acts: [A('bank_receipt_record', `Record ${money(r.amount_cents)}`, { id: r.id }, { money: true, fields: [f('item', 'For', 'select', { required: true, value: r.item ?? undefined, options: opts(...(d.e.open as J[]).map((o): [string, string] => [o.item, [o.number, o.name, `${money(o.owed_cents)} owed`].filter(Boolean).join(', ')])) })] }),
            A('bank_receipt_close', 'Close without recording', { id: r.id }, { tone: 'quiet', money: true, fields: [f('note', 'Why', 'text', { required: true, min: 3, max: 500 })] })] })))) : null,
        list('No payments yet.', (d.m.payments as J[]).map((p) => ({ key: p.id, title: `${p.kind === 'refund' ? '-' : ''}${money(p.amount_cents)} ${KIND[p.kind] ?? p.kind}`, sub: `${p.number}, ${words(p.method)}${p.provider === 'manual' ? ', recorded by hand' : p.provider === 'fake' ? ', test' : ''}, ${when(p.at)}`,
          badges: [badge(words(p.status), p.status === 'failed' || p.status === 'expired' ? 'warn' : p.status === 'held' ? 'gold' : 'plain')], go: `/staff/requests/${p.booking_id}` }))));
    }
  }
};
void dollars; void nv; void fin; void warnCard;
