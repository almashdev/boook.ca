// The email check (CI step): every code in the catalogue has a template and the reverse; every template renders in
// BOOOK's own theme with no other brand's name and no owner's name (kit seo privateName, REQ-181); escaping holds;
// no long dashes; no personal data in staff mail.
import { readFileSync } from 'node:fs';
import { joinDue } from '@almash/kit/email';
import { privateName } from '@almash/kit/src/seo/private-names.ts';
import { SIGN_MAIL_SAMPLE, SIGN_MAILS } from '@almash/kit/sign-docs';
import { GO_ALONE, NOTICE_CODES, render, TEMPLATES, type Code } from './src/templates.ts';
import { THEME } from './src/theme.ts';

const catalogue = JSON.parse(readFileSync(new URL('./catalogue.json', import.meta.url), 'utf8')) as Array<{ code: string; category: string }>;
const ctx = { origin: 'https://boook.ca', contactEmail: 'hello@boook.ca', replyPromise: 'We reply as soon as we can, every day', unsubscribeUrl: null };
const stay = { name: 'Gina <b>Guest</b>', number: 'BK-10001', listing: 'Test Loft & Co', checkIn: '2026-12-01', checkOut: '2026-12-04', guests: 2, estimate: '$600', token: 't'.repeat(40), reply: 'Line one\nLine <two>' };
const callMail = { name: 'Olga', at: '2027-01-04T15:30:00Z', minutes: 20, phone: '0142', url: '/call/abc' };
const mail = { name: 'Gina <b>Guest</b>', number: 'BK-10001', listing: 'Test Loft & Co', checkIn: '2026-12-01', checkOut: '2026-12-04', guests: 2, total: '$804.40', amount: '$804.40', url: '/offer/abc', lines: [['3 nights at $200.00', '$600.00']] as Array<[string, string]>,
  expires: '2026-11-20T15:00:00Z', message: 'Line one\nLine <two>', deposit: '$300.00', address: '1 Example Road', accessCode: '1234#', accessNotes: 'Lockbox', time: '16:00', reason: 'Line <two>' };
const SAMPLE = {
  stay_offer_sent: mail, stay_offer_reminder: mail, stay_agreement_signed: mail, stay_confirmed: mail, payment_receipt: mail, payment_failed: mail, payment_reminder: mail, balance_overdue: mail, check_in_details: mail, check_in_soon: mail, check_out_due: mail, stay_cancelled_by_us: mail, stay_cancelled_paid: mail,
  refund_issued: mail, deposit_declined: mail, deposit_released: mail, deposit_charge: mail, late_check_out_notice: mail, late_check_out_fee: mail, guest_id_needed: mail, guest_id_refused: mail, account_sign_in: { name: 'Gina', url: '/account/link/abc' }, account_email_old: { name: 'Gina', url: '/account-email/abc' }, account_email_new: { name: 'Gina', url: '/account-email/abc' }, staff_note: { title: 'Calendar feed failing', line: 'The Airbnb calendar for Test Loft could not be read three times.', url: '/admin/listings/x' },
  stay_request_received: stay, stay_request_needs_info: stay, stay_request_confirmed: stay, stay_request_declined: stay, stay_request_cancelled: stay,
  enquiry_received: { name: 'Gina', about: 'a sample listing' }, prize_code: { name: 'Pat', prize: '10% off your first stay', code: 'BOOOK-ABC123', expires: '2026-12-01' },
  staff_stay_request_new: { number: 'BK-10001', listing: 'Test Loft', checkIn: '2026-12-01', checkOut: '2026-12-04', guests: 2, url: '/staff/requests/x' },
  staff_calendar_conflict: { number: 'BK-10001', listing: 'Test Loft', url: '/staff/requests/x', clashes: ['Deep clean, Dec 3 to Dec 5'] },
  staff_enquiry_new: { source: 'contact form', url: '/staff/leads/x' },
  staff_daily: { name: 'Ada <b>Guest</b>', day: '2026-12-01', parts: [{ title: 'Arriving today', url: '/staff/now', count: 6, items: [['BK-1001, Loft <two>', '/staff/requests/x']] }] },
  ...Object.fromEntries(['staff_evening', 'staff_weekly'].map((k) => [k, { name: 'Ada <b>Guest</b>', day: '2026-12-01', parts: [{ title: 'Checked in today', url: '/staff/now', count: 6, items: [['BK-1001, Loft <two>', '/staff/requests/x']] }] }])),
  ...Object.fromEntries(['campaign_email', 'new_places'].map((k) => [k, { name: 'Gina <b>Guest</b>', subject: 'New places by the lake', heading: 'New by the lake', body: 'Line one\n\nLine <two>', button_label: 'See them', button_path: '/book', address: '100 Example Street, Toronto ON', places: [{ title: 'Test <two> Loft', location: 'King West', path: '/book/test-loft', price: '$200 a night' }] }])),
  ...Object.fromEntries(['calendar_invite', 'staff_calendar_invite'].map((k) => [k, { name: 'Gina <b>Guest</b>', mode: 'new', summary: 'BOOOK stay: Test <two> Loft', starts: '2026-12-01T21:00:00Z', ends: '2026-12-04T16:00:00Z', place: 'King West', note: 'Line <two>', url: '/account/stays/BK-10001', file: '/api/invite/abc' }])),
  admin_digest: { name: 'Ada <b>Guest</b>', items: [{ line: 'Line <two>', more: 2 }], count: 3, url: '/admin' },
  stay_moved: mail, stay_price_changed: mail, owner_application_received: { name: 'Olga' }, partner_application_received: { name: 'Paula', callUrl: '/call/abc' },
  call_link: { name: 'Olga', url: '/call/abc' }, call_booked: callMail, call_reminder: callMail, call_cancelled: { ...callMail, byUs: true, note: 'We are closed that day.' }, owner_welcome: { name: 'Olga', url: '/account-link/abc?next=/owner' },
  partner_welcome: { name: 'Paula <b>Guest</b>', portal: '/partners/portal/x/y', link: '/r/paula1234' },
  notice_digest: { name: 'Gina <b>Guest</b>', weekly: true, items: [['Line <two>', 'https://boook.ca/account']] },
  chat_reply_visitor: { name: 'Pat <b>Guest</b>', body: 'Line <two>', page: '/book' }, lead_reply: { name: 'Pat <b>Guest</b>', body: 'Line <two>' }, chat_transcript: { name: 'Pat', lines: [['Pat', 'Do you allow dogs?'], ['Gwen', 'Line <two>']] },
  stay_again: { place: 'Test <two> Loft', url: '/book/test-loft', address: '100 Example Street, Toronto ON' }, lead_follow_up: { form: 'Stay request', address: '100 Example Street, Toronto ON' },
  finish_request: { form: 'Stay request', url: '/book/test-loft' },
  dates_open: { listing: 'Test <two> Loft', location: 'King West', checkIn: '2026-12-01', checkOut: '2026-12-04', url: '/book/test-loft?from=2026-12-01&to=2026-12-04', stopUrl: '/api/date-watch/stop?t=abc' },
  ...Object.fromEntries(['supply_ask_open', 'supply_ask', 'supply_booked', 'supply_request_received', 'supply_request_by_team', 'supply_request_accepted', 'supply_request_none', 'supply_interest'].map((k) => [k, { name: 'Gina <b>Guest</b>', number: 'BR-10001', item: 'Lake pontoon <two>', business: 'Pine Lake Boats', from: '2026-12-01', to: '2026-12-02', guests: 4, message: 'Line <two>', note: 'Line <two>', url: '/claim/abc', seenUrl: 'https://pine.example.test/contact', address: '100 Example Street, Toronto ON', kind: 'boat', n: 2, items: ['Lake pontoon <two>'] }])),
  holiday_greeting: { subject: 'Happy Thanksgiving', hello: 'Hi <b>Guest</b>,', message: 'Line <two>', points: '100 points', code: { code: 'THANKSGIVINGGIFT30', saves: '5% off, up to $50', until: 'Mon, Oct 28, 2030' }, address: '100 Example Street, Toronto ON' },
  supply_invite: { name: 'Pine Lake <b>Guest</b>', page: '/find/b/pine', url: '/claim/abc', photosUrl: '/claim/abc?do=photos', seenUrl: 'https://pine.example.test/contact', address: '100 Example Street, Toronto ON' }, ...Object.fromEntries(['supply_claim_reminder', 'supply_claim_refused', 'supply_claim_told'].map((k) => [k, { name: 'Pat <b>Guest</b>', business: 'Pine Lake <two>', place: 'Huntsville, ON', url: '/claim/abc', proven: true, last: true, by: 'p***@pine.example.test' }])), supply_claim_link: { name: 'Pine Lake', url: '/claim/abc', photosUrl: '/claim/abc?do=photos' },
  ...Object.fromEntries((NOTICE_CODES ).map((k) => [k, { name: 'Olga <b>Guest</b>', title: 'Your statement for October 2026 is ready', body: 'Line <two>', url: '/owner/statements/x', facts: [['Amount for you', '$404.50']], note: 'Line <two>' }]))
} as Record<Code, unknown>;
for (const k of Object.keys(SIGN_MAILS) as Code[]) SAMPLE[k] = { ...SIGN_MAIL_SAMPLE, name: 'Gina', title: 'Waiver <two>', note: 'Line <two>', url: 'https://boook.ca/sign/abc' };
const OTHER_BRANDS = /carmacars|almash|zillions|cleanguys|adrunners|tokenrocket|piggybank|buyback|ajar/i;
const problems: string[] = [];
const codes = Object.keys(TEMPLATES) as Code[];
for (const c of catalogue) if (!codes.includes(c.code as Code)) problems.push(`${c.code}: in the catalogue, no template`);
for (const code of codes) {
  const row = catalogue.find((c) => c.code === code);
  if (!row) { problems.push(`${code}: template is not in the catalogue`); continue; }
  const m = render(code, SAMPLE[code] as never, ctx);
  if (m.category !== row.category) problems.push(`${code}: category ${m.category}, catalogue says ${row.category}`);
  if (!m.html.includes(THEME.gold) || !m.html.includes(THEME.black) || !/BOO<span[^>]*>O<\/span>K/.test(m.html)) problems.push(`${code}: not in the BOOOK theme`);
  if (!m.html.includes(THEME.legal) || !m.text.includes(THEME.legal)) problems.push(`${code}: no legal line`);
  if (OTHER_BRANDS.test(m.html + m.subject + m.text)) problems.push(`${code}: names another brand`);
  if (/\b20\d\d-\d\d-\d\d\b|\b\d\d:00\b(?! [ap]\.m)/.test(m.text.replace(/https?:\S+/g, ''))) problems.push(`${code}: a date or time is written the way a computer keeps it`);
  if (/[ap]\.m\.\./.test(m.html + m.subject + m.text)) problems.push(`${code}: two full stops after a time`);
  if (/[\u2014\u2013]/.test(m.html + m.subject + m.text)) problems.push(`${code}: has a long dash`);
  if ((code === 'supply_invite' || code === 'supply_claim_link') && ![m.html, m.text].every((x) => x.includes('come from your own website') && x.includes('https://boook.ca/claim/abc?do=photos'))) problems.push(`${code}: no way to remove the photos`);
  const pn = privateName(m.html + ' ' + m.subject + ' ' + m.text); if (pn) problems.push(`${code}: names an owner: "${pn}"`);
  if (/<b>Guest<\/b>|<two>/.test(m.html)) problems.push(`${code}: input is not escaped`);
  if (!m.subject.trim() || m.subject.length > 90) problems.push(`${code}: subject missing or too long`);
  if (row.category === 'staff' && /@example\.test|\+1555/.test(m.html)) problems.push(`${code}: staff mail carries contact details`);
}
// emails that are due together arrive as one, in BOOOK's look; sign-in, money, papers and how to get in never do (REQ-136)
const due = (code: Code) => ({ to: 'gina@example.test', attempts: 0, ...render(code, SAMPLE[code] as never, ctx) });
const joined = joinDue((['stay_request_received', 'stay_request_confirmed', 'account_sign_in', 'payment_receipt', ...GO_ALONE] as Code[]).map(due));
if (joined[0]!.of.length !== 2 || joined.length !== 4 - 1 + GO_ALONE.length || joined[0]!.row.html.split('</h1>').length !== 3 || joined[0]!.row.html.split(THEME.legal).length !== 2) problems.push('two emails that are due together are not one email');
if (problems.length) { console.log(problems.join('\n')); console.log(`EMAIL CHECK FAILED: ${problems.length}`); process.exit(1); }
console.log(`emails ok: ${codes.length} templates in the BOOOK theme`);
