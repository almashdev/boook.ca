/* eslint-disable @typescript-eslint/no-explicit-any */
import { stop } from '@almash/kit/time';
import { STATE_WORD, stateLine, type DocRow, type DocView } from '@almash/kit/sign-docs';
import { bestText, priceText, termLabel, totalText, type QuoteBoard } from '@almash/kit/supplier-quotes';
import { timesInWords } from '../../../lib/clock.ts';
import { clock12 } from '../../../lib/dates.ts';
import { basisWords, dayName, firstWords, hours, type CrewPlan } from '../../../lib/crew-plan.ts';
import { KINDS, ruleValue, whyNight, type Pricing, type RuleKind } from '../../../lib/pricing-rules.ts';
import { kindsFor, type Records } from '../../../lib/records.ts';
import { alsoLine, contactAfter, KIND, MERGE_WHAT, movesIn, nameOf, type Accounts, type Merge } from '../../../lib/accounts.ts';
import { agreementLine, type Agreements } from '../../../lib/agreements.ts';
import { phoneWords } from '../../../lib/phone.ts';
import { AUDIENCES, countWords, doneWords, KIND_WORD, LEAD, START, STATUS_WORD, SWITCHES, type Campaign, type Campaigns, type Count, type Switch } from '../../../lib/campaigns.ts';
import { invitesWords, MEETINGS_LEAD, withWords, type Meeting, type Meetings } from '../../../lib/meetings.ts';
import { DAY_MAIL_TITLE, dayMailButton, dayMailWords, type DayMail } from '../../../lib/my-day.ts';
import { acts, badge, card, dollars, f, form, kv, list, opts, text, warnCard, when, words, type Act, type Block, type Field } from './doc.ts';
import { doc, type Page } from './pages.ts';

type J = any;
const A = (d: string, label: string, p: Act['p'] = {}, o: Partial<Act> = {}): Act => ({ do: d, label, p, ...o });
const chips = (items: Array<{ label: string; go: string; on?: boolean }>): Block => ({ t: 'chips', items });
const minus = (c: number) => `${c < 0 ? '-' : ''}${dollars(Math.abs(c))}`;
const ruleFields = (kind: RuleKind, listing: { id: string; title: string } | null, r?: Pricing['rules'][number]): Field[] => [f('name', 'Name (guests read it beside the price)', 'text', { required: true, max: 60, value: r?.name ?? KINDS[kind].name }),
  ...(r ? [] : [f('listing_id', 'For', 'select', { options: opts(['', 'Every place'], ...(listing ? [[listing.id, listing.title] as [string, string]] : [])), value: listing?.id ?? '' })]),
  ...KINDS[kind].fields.map((x) => f(x.name, x.label, x.kind, { required: x.required, min: x.min, max: x.max, value: x.kind === 'switch' ? r?.yearly ?? false : r ? ruleValue(r, x.name) : '' })), f('active', 'On', 'switch', { value: r?.active ?? false })];
const UUID = /^[0-9a-f-]{36}$/;
const itemFields = (i?: J): Field[] => [f('name', 'Item', 'text', { required: true, max: 80, value: i?.name ?? '' }), f('unit', 'Counted in', 'text', { max: 30, value: i?.unit ?? 'pieces' }), ...(i ? [] : [f('count', 'Count now', 'number', { required: true, min: 0 })]),
  f('low_at', 'Low level', 'number', { required: true, min: 0, value: i?.low_at ?? '' }), f('buy_note', 'Where to buy (optional)', 'text', { max: 300, value: i?.buy_note ?? '' })];

// The pricing, my day, crew plan, supplies and search screens (0147 to 0149), with the same words and rules as the site's pages.
export const PAGE_E: Record<string, Page> = {
  '/staff/daily': {
    reads: () => [{ key: 'd', name: 'my_day' }],
    build: (_c, { d }: J) => doc('/staff/daily', 'My day', { lead: 'What needs you today, for your role. The same list goes out as a morning email.', refresh_s: 60 },
      d.parts.length === 0 ? text('Nothing is waiting for you today.', true) : null,
      ...d.parts.map((p: J): Block => card(`${p.title} (${p.count})`, list('', p.items.map(([t, u]: [string, string], i: number) => ({ key: String(i), title: timesInWords(t), go: u }))), p.count > p.items.length ? { t: 'link', label: `See all ${p.count}`, go: p.url } : null)),
      card('Morning email', text(!d.all_on ? 'The morning email is off for everyone. An Admin can switch it on in Settings.' : d.email_on ? `You get this list by email once a day, from ${clock12(`${d.hour}:00`)} A day with nothing in it sends nothing.` : 'You do not get the morning email.'),
        d.all_on ? acts(A('my_day_email', d.email_on ? 'Stop the email' : 'Send me the email', { on: !d.email_on }, { tone: 'quiet' })) : null),
      ...((d.emails ?? []) as DayMail[]).map((m): Block => card(DAY_MAIL_TITLE[m.which], text(dayMailWords(m)), m.all_on ? acts(A('my_day_email', dayMailButton(m), { on: !m.mine, which: m.which }, { tone: 'quiet' })) : null)))
  },
  // a campaign is written, looked at (?show=) and approved as on the website (0285)
  '/staff/campaigns': {
    reads: (c) => [{ key: 'd', name: 'campaigns' }, ...(UUID.test(c.q.show ?? '') ? [{ key: 'one', name: 'campaign', p: { id: c.q.show }, soft: null }] : []), ...(c.role === 'admin' ? [{ key: 's', name: 'send_switches' }] : [])],
    build: (c, x: J) => {
      const d = x.d as Campaigns, one = (x.one ?? null) as (Campaign & Count) | null, admin = c.role === 'admin', kinds = ['campaign', 'newsletter', 'win_back'] as const;
      const fields = (k: (typeof kinds)[number], v: { subject: string; heading: string; body: string; button_label: string | null; button_path: string | null; audience: string }): Field[] => [
        ...(k === 'win_back' ? [] : [f('audience', 'Who gets it', 'select', { options: opts(...AUDIENCES.map(([a, w]): [string, string] => [a, `${w} (${d.counts[a]?.people ?? 0})`])), value: v.audience })]),
        f('subject', 'Subject', 'text', { required: true, max: 90, value: v.subject }), f('heading', 'Heading', 'text', { required: true, max: 90, value: v.heading }), f('body', 'Text (an empty line starts a new paragraph)', 'long', { required: true, max: 4000, value: v.body }),
        f('button_label', 'Button (optional)', 'text', { max: 40, value: v.button_label ?? '' }), f('button_path', 'Page it opens', 'text', { max: 290, value: v.button_path ?? '' })];
      return doc('/staff/campaigns', 'Email campaigns', { lead: LEAD },
        d.block ? warnCard('Nothing can go out yet', text(d.block)) : null,
        c.q.show && !one ? text('That email is no longer here.', true) : null,
        one ? card(`${KIND_WORD[one.kind]}: ${one.subject}`, text(one.status === 'draft' ? countWords(one, d.gap_days) : 'This is what was approved.'), text(`${one.heading}\n\n${one.body}`),
          one.places.length ? list('', one.places.map((p) => ({ key: p.path, title: p.title, sub: `${p.location}, ${p.price}` }))) : null, one.button_label ? kv([['Button', `${one.button_label}, ${one.button_path}`]]) : null,
          one.status === 'draft' ? acts(admin && d.on && !d.block && one.people > 0 && A('campaign_approve', `Approve and send to ${one.people} ${one.people === 1 ? 'person' : 'people'}`, { id: one.id, version: one.version, people: one.people }, { confirm: `${countWords(one, d.gap_days)} Send it?` }),
            one.kind !== 'new_places' && A('campaign_save', 'Change the words', { id: one.id, kind: one.kind }, { tone: 'quiet', fields: fields(one.kind, one) }), A('campaign_remove', 'Remove the draft', { id: one.id }, { tone: 'quiet', confirm: 'Remove this draft?' })) : null,
          one.status !== 'draft' ? null : !admin ? text('An Admin approves it on this page.', true) : !d.on ? text('Email campaigns are off. Switch them on below, then approve this one.', true) : null) : null,
        card('Write one', acts(...kinds.map((k) => A('campaign_save', KIND_WORD[k], { kind: k }, { tone: 'quiet', fields: fields(k, START[k]) }))), text(`At most ${d.daily} emails a day, and ${d.gap_days} days between two to one person. Every email has a link to unsubscribe.`, true)),
        card('Written and sent', list('No email yet.', d.rows.map((r) => ({ key: r.id, title: r.subject, sub: `${KIND_WORD[r.kind]}${r.by ? `, by ${r.by}` : ''}, ${when(r.created_at)}${r.approved_by ? `. Approved by ${r.approved_by}` : ''}${r.status === 'draft' ? '' : `\n${doneWords(r)}`}`, badges: [badge(STATUS_WORD[r.status], r.status === 'draft' ? 'gold' : r.status === 'stopped' ? 'warn' : 'dark')], go: `/staff/campaigns?show=${r.id}`,
          acts: admin && r.status === 'sending' ? [A('campaign_stop', 'Stop it', { id: r.id }, { tone: 'quiet', confirm: 'Stop what has not left yet?' })] : undefined })))),
        admin ? card('Emails that go out by themselves', list('', ((x.s ?? []) as Switch[]).filter((s) => SWITCHES[s.key]).map((s) => { const w = SWITCHES[s.key]!; return { key: s.key, title: w.title, sub: `${w.what}\n${w.who(s)}`, badges: [badge(s.on ? 'on' : 'off', s.on ? 'dark' : 'plain')], acts: [A('send_switch', s.on ? 'Switch it off' : 'Switch it on', { key: s.key, on: !s.on }, { tone: 'quiet', confirm: s.on ? `${w.title}: off?` : w.who(s) })] }; }))) : null);
    }
  },
  '/staff/meetings': {
    reads: () => [{ key: 'd', name: 'meetings' }],
    build: (_c, x: J) => {
      const d = x.d as Meetings, half = Array.from({ length: 28 }, (_, i) => `${String(7 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
      const fields = (m?: Meeting): Field[] => [f('title', 'What it is about', 'text', { required: true, max: 100, value: m?.title ?? '' }), f('day', 'Day', 'date', { required: true, value: m?.day ?? '' }),
        f('time', 'Time', 'select', { options: opts(...[...new Set([...half, ...(m ? [m.time] : [])])].sort().map((t): [string, string] => [t, clock12(t)])), value: m?.time ?? '10:00' }), f('minutes', 'Minutes', 'number', { required: true, min: 5, max: 600, value: m?.minutes ?? 30 }),
        f('people', 'Who comes', 'checks', { options: opts(...d.people.map((p): [string, string] => [p.id, p.name])), value: m ? m.people.map((p) => p.id) : [d.me] }), f('place', 'Place or link (optional)', 'text', { max: 300, value: m?.place ?? '' }), f('note', 'Note (optional)', 'long', { max: 1000, value: m?.note ?? '' })];
      return doc('/staff/meetings', 'Meetings', { lead: MEETINGS_LEAD }, text(invitesWords(d.invites_on)),
        list('No meeting is planned.', d.rows.map((m) => ({ key: m.id, title: m.title, sub: [`${when(m.starts_at)}, ${withWords(m)}`, m.place, m.note].filter(Boolean).join('\n'),
          acts: m.mine && d.may_add ? [A('meeting_save', 'Change', { id: m.id }, { tone: 'quiet', fields: fields(m) }), A('meeting_cancel', 'Cancel the meeting', { id: m.id }, { tone: 'quiet', confirm: `Cancel ${m.title}?` })] : undefined }))),
        d.may_add ? card('Plan a meeting', form(fields(), A('meeting_save', 'Add the meeting'))) : null);
    }
  },
  // seeing an account as its owner sees it needs the website itself; here an Admin finds the person and joins two records
  '/staff/accounts': {
    reads: (c) => [{ key: 'd', name: 'accounts', p: { id: UUID.test(c.q.id ?? '') ? c.q.id : '', partner: UUID.test(c.q.partner ?? '') ? c.q.partner : '' }, admin: true },
      ...(UUID.test(c.q.id ?? '') && UUID.test(c.q.with ?? '') ? [{ key: 'm', name: 'customer_merge', p: { keep: c.q.id, drop: c.q.with }, admin: true }] : [])],
    build: (c, x: J) => {
      const d = x.d as Accounts, m = x.m as Merge | undefined, one = UUID.test(c.q.id ?? ''), a = one ? d.people[0] : undefined;
      const line = (p: Accounts['people'][number]) => [KIND[p.kind], p.email, p.phone && phoneWords(p.phone), alsoLine(p, phoneWords), `${p.stays} ${p.stays === 1 ? 'stay' : 'stays'}`].filter(Boolean).join(', ');
      return doc('/staff/accounts', 'Accounts', { lead: 'Find a person and join two records of one person. To see an account or the portal as somebody else, open this page on the website.', search: !one },
        one && !a ? text('That account was not found. It may be deleted.', true) : null,
        a ? card(nameOf(a), text(line(a)), a.owner_id ? { t: 'link', label: 'Owner record', go: `/staff/owners/${a.owner_id}` } : null, a.last_id ? { t: 'link', label: 'Last stay', go: `/staff/requests/${a.last_id}` } : null) : null,
        m ? card('Join these two records?', ...([['Kept', m.keep], ['Moves into it, then closes', m.drop]] as const).map(([w, s]) => (s ? kv([[w, nameOf(s)], ['Contact', line(s)], ['Holds', movesIn(s)]]) : null)),
          ...(m.contact ? contactAfter(m.contact, phoneWords).map((t) => text(t)) : []), text(m.stop ? `They cannot be joined. ${m.stop}` : MERGE_WHAT), m.stop || !m.keep || !m.drop ? null : acts(A('customer_merge', 'Join the two records', { keep: m.keep.id, drop: m.drop.id }, { confirm: MERGE_WHAT })), m.stop ? null : { t: 'link', label: 'Keep the other one', go: `/staff/accounts?id=${c.q.with}&with=${c.q.id}` }) : null,
        a && !m ? text('To join this record with another one, find the other one on the website and compare the two.', true) : null,
        one || c.q.partner ? null : card('The newest accounts', list('Nobody yet.', d.people.map((p) => ({ key: p.id, title: nameOf(p), sub: line(p), go: `/staff/accounts?id=${p.id}` })))),
        one ? null : card('Who looked lately', list('Nobody yet.', d.looks.map((l, i) => ({ key: String(i), title: l.what.charAt(0).toUpperCase() + l.what.slice(1), sub: `${l.by ?? 'An Admin'}, ${when(l.at)}` })))));
    }
  },
  '/staff/agreements': {
    reads: () => [{ key: 'd', name: 'agreements', admin: true }],
    build: (_c, x: J) => {
      const d = x.d as Agreements;
      return doc('/staff/agreements', 'Agreement wording', { lead: 'The agreement a guest signs with an offer. Change the wording on the website. Signed agreements and open offers keep their words.' },
        ...d.versions.map((v): Block => card(`Version ${v.version}`, text(agreementLine(v, when(v.at)), true), v.version === d.now ? text(v.body) : null)));
    }
  },
  // a PDF is prepared and downloaded on the website; the app follows it, reminds and withdraws
  '/staff/documents': {
    reads: (c) => [{ key: 'd', name: 'sign_docs', p: { q: (c.q.q ?? '').slice(0, 60) } }],
    build: (_c, { d }: J) => doc('/staff/documents', 'Documents to sign', { lead: 'Upload a PDF and mark its places on the website. Here you follow it until everyone has signed.', search: true },
      list('No documents yet.', (d as DocRow[]).map((x) => ({ key: x.id, title: x.title, sub: `${x.number}, ${x.signers.map((s) => s.name).join(', ')}. ${stateLine(x, 'America/Toronto')}`, badges: [badge(STATE_WORD[x.state], x.state === 'signed' ? 'dark' : x.state === 'expired' ? 'warn' : 'gold')], go: `/staff/documents/${x.id}` }))))
  },
  '/staff/documents/[id]': {
    reads: (c) => [{ key: 'd', name: 'sign_doc', p: { id: c.id } }],
    build: (_c, data) => {
      const d = data.d as DocView, live = ['sent', 'opened', 'part', 'expired'].includes(d.state);
      return doc(`/staff/documents/${d.id}`, d.title, { badges: [badge(STATE_WORD[d.state], d.state === 'signed' ? 'dark' : 'gold')] },
        card(undefined, kv([['Number', d.number], ['Last step', stateLine(d, 'America/Toronto')], ['Made by', d.by], ['Why withdrawn', d.withdrawn_why]]),
          d.state === 'draft' ? text('Mark the places and send it on the website.', true) : d.state === 'signed' ? text('The signed PDF is on this page of the website.', true) : null),
        card('Who signs', list('Nobody yet.', d.signers.map((s) => ({ key: s.id, title: s.name, sub: `${s.email}\n${s.signed_at ? `Signed ${when(s.signed_at)}` : s.ended ? 'The link has ended' : s.opened_at ? `Opened ${when(s.opened_at)}` : d.sent_at ? 'Not opened yet' : 'Not sent yet'}`,
          acts: live && s.can_remind ? [A('sign_doc_remind', 'Send a reminder', { id: d.id, signer: s.id }, { tone: 'quiet' })] : undefined })))),
        live ? card('Withdraw it', form([f('note', d.any_signed ? 'Why (those who signed read it)' : 'Why (optional)', 'text', { max: 300, required: d.any_signed })], A('sign_doc_withdraw', 'Withdraw', { id: d.id }, { tone: 'quiet', confirm: 'Withdraw this document? Its links stop working.' }))) : null);
    }
  },
  '/staff/crew-plan': {
    reads: (c) => [{ key: 'd', name: 'crew_plan', p: { days: c.q.days === '14' ? 14 : 7 } }],
    build: (c, x: J) => {
      const d = x.d as CrewPlan, n = c.q.days === '14' ? 14 : 7, busy = d.days.filter((y) => y.jobs.length > 0);
      return doc('/staff/crew-plan', 'Crew plan', { lead: 'Turnovers by day, how long each one takes and who has them.' }, chips([7, 14].map((k) => ({ label: `${k} days`, go: `/staff/crew-plan${k === 14 ? '?days=14' : ''}`, on: k === n }))),
        c.role === 'crew' ? null : card('First choice', text(firstWords(d.first)), c.role === 'admin' ? form([f('staff_id', 'Who gets new turnovers first', 'select', { options: opts(['', 'Nobody'], ...d.crew.map((p): [string, string] => [p.id, p.name])), value: d.first?.ok ? d.first.id : '' })], A('crew_first', 'Save the first choice', {}, { tone: 'quiet' })) : null),
        busy.length === 0 ? text(`No turnover in the next ${n} days.`, true) : null,
        ...busy.map((y): Block => card(dayName(y.day, d.today), c.role === 'crew' ? null : text(y.load.map((l) => `${l.name}: ${l.jobs} ${l.jobs === 1 ? 'place' : 'places'}, ${hours(l.minutes)}${l.over ? `, over ${hours(d.cap)}` : ''}`).join('\n')),
          list('', y.jobs.map((j) => ({ key: j.id, title: j.listing, sub: `${j.location}, after ${j.number}. Check-out ${when(j.out_at)}, ready by ${stop(when(j.due_at))} About ${hours(j.minutes)} (${basisWords(j)}).`, meta: j.assignee ?? 'Nobody yet', go: `/staff/turnovers/${j.id}`,
            badges: [...(j.same_day ? [badge('Next guests the same day', 'gold')] : []), ...(j.late ? [badge('Late', 'warn')] : []), ...(j.tight ? [badge('Little time', 'warn')] : []), ...(j.status === 'started' ? [badge('Started', 'dark')] : [])],
            acts: d.may_assign ? [A('turnover_assign', 'Give', { id: j.id }, { tone: 'quiet', fields: [f('staff_id', 'Crew', 'select', { options: opts(['', 'Nobody yet'], ...d.crew.map((p): [string, string] => [p.id, p.name])), value: j.assignee_id ?? '' })] })] : undefined }))))));
    }
  },
  // a quote is read from a PDF or an email, checked and confirmed on the website; here staff compare
  '/staff/supplier-prices': {
    reads: () => [{ key: 'd', name: 'sourcing' }],
    build: (_c, { d }: J) => {
      const open = (d as QuoteBoard).items.filter((i) => !i.closed);
      return doc('/staff/supplier-prices', 'Supplier prices', { lead: 'Compare the prices of suppliers here. Add and confirm a price on the website.', search: true }, open.length === 0 ? text('Nothing to compare yet.', true) : null,
        ...open.map((i): Block => card(i.title, i.spec || i.quantity !== null ? text([!i.work && i.quantity !== null && `${i.quantity.toLocaleString('en-CA')} wanted`, i.spec].filter(Boolean).join('. '), true) : null,
          list('No quote yet.', i.quotes.map((q) => ({ key: q.id, title: q.supplier, sub: [!i.work && q.price_terms && termLabel(q.price_terms), !i.work && totalText(q, i.quantity), q.lead_time].filter(Boolean).join('. ') || 'Nothing more is known.', meta: priceText(q) ?? 'No price',
            badges: q.best ? [badge(bestText(q, i), 'dark')] : q.ended ? [badge('Price ended', 'warn')] : !q.verified && q.unit_price !== null ? [badge('To confirm', 'gold')] : undefined }))),
          i.about ? { t: 'link', label: i.about.label, go: i.about.href } : null)));
    }
  },
  '/staff/supplies': {
    reads: () => [{ key: 'd', name: 'supplies' }],
    build: (_c, { d }: J) => {
      const places = [...new Set((d.items as J[]).map((i) => i.place as string))].sort();
      return doc('/staff/supplies', 'Supplies', { lead: 'Count what is left. When an item reaches its low level, Operations get a To do to reorder it.' }, places.length === 0 ? text('No supplies are listed yet.', true) : null,
        ...places.map((p): Block => card(p, list('', (d.items as J[]).filter((i) => i.place === p).map((i) => ({ key: i.id, title: i.name, sub: `${i.count} ${i.unit}, low at ${i.low_at}${i.buy_note ? `. ${i.buy_note}` : ''}${i.counted_at ? `. Counted ${when(i.counted_at)}${i.counted_by ? ` by ${i.counted_by}` : ''}` : ''}`, badges: i.low ? [badge('Reorder', 'warn')] : undefined,
          acts: [A('stock_count', 'Count', { id: i.id }, { fields: [f('count', `How many ${i.unit} are left`, 'number', { required: true, min: 0, value: i.count })] }),
            ...(d.may_edit ? [A('stock_save', 'Change', { id: i.id }, { tone: 'quiet', fields: itemFields(i) }), A('stock_remove', 'Remove', { id: i.id }, { tone: 'quiet', confirm: `Remove ${i.name} from the list?` })] : [])] }))))),
        d.may_edit ? card('Add an item', form([f('listing_id', 'Kept at', 'select', { options: opts(['', 'Store room'], ...d.places.map((p: J): [string, string] => [p.id, p.title])), value: '' }), ...itemFields()], A('stock_save', 'Add'))) : null);
    }
  },
  '/staff/pricing': {
    reads: (c) => [{ key: 'd', name: 'pricing', p: { listing_id: UUID.test(c.q.listing ?? '') ? c.q.listing : '', drafts: String(c.q.drafts === '1'), days: '30' } }],
    build: (c, x: J) => {
      const d = x.d as Pricing, here = d.listing, drafts = c.q.drafts === '1', at = here ? `/staff/pricing?listing=${here.id}` : '/staff/pricing';
      return doc('/staff/pricing', 'Pricing', { lead: 'Seasons, weekends, longer stays and short gaps. The rules start switched off, and an offer already sent keeps its price.' },
        card(d.on ? 'Pricing rules are on' : 'Pricing rules are off', text(d.on ? 'New quotes on the site, in the app and in offers use the rules that are on.' : 'Every price comes from the listing alone. The preview below shows what the rules would do.'),
          d.may_edit ? acts(A('pricing_switch', d.on ? 'Switch the rules off' : 'Switch the rules on', { on: !d.on }, { confirm: d.on ? 'Every price goes back to the listing price.' : 'New quotes use the rules that are on.' })) : text('An Admin switches the rules and changes them.', true)),
        chips(d.listings.map((l) => ({ label: l.title, go: `/staff/pricing?listing=${l.id}`, on: here?.id === l.id }))),
        here ? card(`Suggestions for ${here.title}`, list('Nothing to suggest: the prices fit the bookings of the next weeks.', d.suggestions.map((s) => ({ key: s.key, title: s.title, sub: `${s.why} ${s.will}`, acts: d.may_edit ? [A('pricing_apply', 'Apply', { listing_id: here.id, key: s.key }, { confirm: s.will })] : undefined }))), text("Worked out from this place's own bookings. Nothing changes until somebody presses Apply.", true)) : null,
        card(here ? `Rules for ${here.title} and for every place` : 'Rules', list('No rules yet.', d.rules.map((r) => ({ key: r.id, title: r.name, sub: `${r.words}.`, meta: r.listing ?? 'Every place', badges: [badge(r.active ? 'on' : 'off', r.active ? 'dark' : 'plain')],
          acts: d.may_edit ? [A('pricing_rule_save', 'Change', { id: r.id, kind: r.kind }, { tone: 'quiet', fields: ruleFields(r.kind, here, r) }), A('pricing_rule_remove', 'Remove', { id: r.id }, { tone: 'quiet', confirm: `Remove ${r.name}?` })] : undefined }))),
          d.may_edit ? acts(...(Object.keys(KINDS) as RuleKind[]).map((k) => A('pricing_rule_save', `Add: ${KINDS[k].label}`, { kind: k }, { tone: 'quiet', fields: ruleFields(k, here) }))) : null),
        here ? card('The next 30 nights', chips([{ label: 'Rules that are on', go: at, on: !drafts }, { label: 'All rules, the ones that are off too', go: `${at}&drafts=1`, on: drafts }]),
          list('This place is not priced by the night.', d.days.map((n) => ({ key: n.night, title: `${dayName(n.night, '')}: ${dollars(n.cents)}`, sub: `${whyNight(n)}. At least ${n.min_nights} ${n.min_nights === 1 ? 'night' : 'nights'}.`, badges: n.state === 'free' ? undefined : [badge(n.state === 'stay' ? 'booked' : 'blocked')] })))) : null);
    }
  },
  '/staff/records': {
    // the words are looked for on the phone, in the newest rows, so a guest's name or number never stands in an address
    reads: (c) => { const k = kindsFor(c.role); return [{ key: 'd', name: 'records', p: { kind: k.includes(c.q.kind as never) ? c.q.kind : k[0] } }]; },
    build: (c, x: J) => {
      const d = x.d as Records, ks = kindsFor(c.role), k = ks.includes(c.q.kind as never) ? c.q.kind! : ks[0]!;
      return doc('/staff/records', 'Search and files', { lead: 'The newest stays, payments and guests. Search the whole list and take files on the website.', search: true }, chips(ks.map((y) => ({ label: y, go: `/staff/records?kind=${y}`, on: y === k }))),
        list('Nothing found.', (d.rows as J[]).map((r) => (k === 'stays' ? { key: r.id, title: `${r.number}, ${r.place}`, sub: `${r.guest ?? ''} ${r.check_in} to ${r.check_out}, ${dollars(r.total_cents)}, received ${dollars(r.received_cents)}`.trim(), badges: [badge(words(r.status))], go: `/staff/requests/${r.id}` }
          : k === 'payments' ? { key: r.payment_id, title: `${minus(r.amount_cents)}, ${r.number}`, sub: `${words(r.kind)}, ${words(r.method)}, ${r.guest ?? ''}, ${when(r.at)}`, badges: [badge(words(r.status))], go: `/staff/requests/${r.id}` }
            : { key: r.id, title: r.name ?? 'Guest', sub: `${[r.email, r.phone].filter(Boolean).join(', ')}. ${r.stays} ${r.stays === 1 ? 'stay' : 'stays'}, paid ${minus(r.spent_cents)}`, go: r.latest_id ? `/staff/requests/${r.latest_id}` : undefined }))));
    }
  }
};
