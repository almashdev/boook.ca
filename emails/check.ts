// The email check (CI step): every code in the catalogue has a template and the reverse; every template renders in
// BOOOK's own theme with no other brand's name; escaping holds; no long dashes; no personal data in staff mail.
import { readFileSync } from 'node:fs';
import { render, TEMPLATES, type Code } from './src/templates.ts';
import { THEME } from './src/theme.ts';

const catalogue = JSON.parse(readFileSync(new URL('./catalogue.json', import.meta.url), 'utf8')) as Array<{ code: string; category: string }>;
const ctx = { origin: 'https://boook.ca', contactEmail: 'hello@boook.ca', replyPromise: 'We reply within 2 hours', unsubscribeUrl: null };
const stay = { name: 'Gina <b>Guest</b>', number: 'BK-10001', listing: 'Test Loft & Co', checkIn: '2026-12-01', checkOut: '2026-12-04', guests: 2, estimate: '$600', token: 't'.repeat(40), reply: 'Line one\nLine <two>' };
const SAMPLE: Record<Code, unknown> = {
  stay_request_received: stay, stay_request_needs_info: stay, stay_request_confirmed: stay, stay_request_declined: stay, stay_request_cancelled: stay,
  enquiry_received: { name: 'Gina', about: 'a sample listing' }, prize_code: { name: 'Pat', prize: '10% off your first stay', code: 'BOOOK-ABC123', expires: '2026-12-01' },
  staff_stay_request_new: { number: 'BK-10001', listing: 'Test Loft', checkIn: '2026-12-01', checkOut: '2026-12-04', guests: 2, url: '/staff/requests/x' },
  staff_calendar_conflict: { number: 'BK-10001', listing: 'Test Loft', url: '/staff/requests/x', clashes: ['Deep clean, Dec 3 to Dec 5'] },
  staff_enquiry_new: { source: 'contact form', url: '/staff/leads/x' }
};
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
  if (/[\u2014\u2013]/.test(m.html + m.subject + m.text)) problems.push(`${code}: has a long dash`);
  if (/<b>Guest<\/b>|<two>/.test(m.html)) problems.push(`${code}: input is not escaped`);
  if (!m.subject.trim() || m.subject.length > 90) problems.push(`${code}: subject missing or too long`);
  if (row.category === 'staff' && /@example\.test|\+1555/.test(m.html)) problems.push(`${code}: staff mail carries contact details`);
}
if (problems.length) { console.log(problems.join('\n')); console.log(`EMAIL CHECK FAILED: ${problems.length}`); process.exit(1); }
console.log(`emails ok: ${codes.length} templates in the BOOOK theme`);
