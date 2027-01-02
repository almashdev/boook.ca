#!/usr/bin/env node
// The shared staff tools, each used for real by every role that has it (platform REQ-046), and refused to a role that does not:
// the inbox, leads by heat, the call scripts, a prize code, a document to sign, and a tip from the guest to the person's own page.
// Calls themselves, the staff meeting and interviews are in the staff hub. Proved elsewhere and not done again: a prize is drawn and
// claimed (tests/smoke/run.ts, prize game), the tip split (db/tests/18_stay_set.sql), which role opens which page (run.ts, all pages).
//   BASE_URL=http://localhost:3106 PGDATABASE=boook_smoke STAFF_COOKIES='{"sales":"name=value", ...}' [SHOTS=/tmp/dir] node scripts/check-staff-tools.mjs
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium, expect } from '@playwright/test';
import { samplePdf } from '@almash/kit/sign-docs/sample';

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync('/opt/pw-browsers')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/opt/pw-browsers';
const BASE = (process.env.BASE_URL ?? 'http://localhost:3106').replace(/\/$/, ''), cookies = JSON.parse(process.env.STAFF_COOKIES ?? '{}'), tag = Date.now().toString(36);
const sql = (q) => execFileSync('psql', ['-Atq', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const staffId = (role) => sql(`select id from app.staff where email = '${role}.widgets@example.test'`);
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const DESK = ['admin', 'sales', 'guest_support', 'operations', 'finance'], CHAT = ['sales', 'guest_support', 'operations', 'admin'];
const pages = {}, same = (a, b, what) => { if (a !== b) throw new Error(`${what}: got ${a}, not ${b}`); };
let step = 'signing in';
const fresh = async (cookie) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  if (cookie) { const at = cookie.indexOf('='); await ctx.addCookies([{ name: cookie.slice(0, at), value: cookie.slice(at + 1), domain: new URL(BASE).hostname, path: '/', secure: true, httpOnly: true }]); }
  return ctx.newPage();
};
const as = async (role, path) => { const p = (pages[role] ??= await fresh(cookies[role])); await p.goto(BASE + path, { waitUntil: 'load' }); return p; };
const shot = async (p, name) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }); };
const refused = async (role, path) => { const p = await as(role, path); if (!new URL(p.url()).pathname.startsWith('/staff/no-access')) throw new Error(`${role} opened ${path}`); };
const stay = (name, mail, from, to) => sql(`select app.capture(jsonb_build_object('form', 'stay_request', 'listing', 'smoke-loft-three', 'check_in', current_date + ${from}, 'check_out', current_date + ${to}, 'guests', 1, 'name', '${name}', 'email', '${mail}'), 'visitor-${mail}', 'rk-${mail}') ->> 'booking_id'`);
try {
  // What's new has been read, so its window does not stand over the page
  const notes = [...fs.readFileSync(new URL('../src/features/whats-new/notes.ts', import.meta.url), 'utf8').matchAll(/release: '([^']+)'/g)].map((m) => `('${m[1]}')`);
  sql(`insert into app.staff_release_seen (staff_id, release) select s.id, r.n from app.staff s, (values ${notes.join()}) r(n) where s.email like '%.widgets@example.test' on conflict do nothing`);
  step = 'inbox: a visitor asks for a person';
  const ask = `I want to talk to a person about parking ${tag}`, visitor = await fresh();
  await visitor.goto(`${BASE}/faq`, { waitUntil: 'networkidle' });
  await visitor.getByRole('button', { name: 'Questions? Chat with us' }).click();
  const box = visitor.getByRole('dialog', { name: 'Chat with BOOOK' });
  await box.getByLabel('Your name (optional)').fill(`Vera ${tag}`);
  await box.getByLabel('Your message').fill(ask); await box.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(box.getByText(ask)).toBeVisible();
  const chat = sql(`select thread_id from app.chat_message where body = '${ask}'`);
  for (const role of CHAT) {
    step = `inbox: ${role} answers`;
    // the first finds the visitor in the list of who waits, the others come from the address in an alert or a To do
    const p = await as(role, role === CHAT[0] ? '/staff/inbox' : `/staff/inbox/${chat}`), said = `Yes, there is parking. ${role} ${tag}`;
    if (role === CHAT[0]) await p.getByRole('region', { name: 'Conversations' }).getByRole('button', { name: new RegExp(`Vera ${tag}`) }).click();
    const talk = p.getByRole('region', { name: 'Conversation', exact: true });
    await talk.locator('textarea').fill(said); await talk.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(talk.getByRole('log').getByText(said)).toBeVisible();
    await expect(box.getByText(said)).toBeVisible({ timeout: 40_000 });
  }
  same(sql(`select string_agg(s.role, ',' order by m.id) from app.chat_message m join app.staff s on s.id = m.staff_id where m.thread_id = '${chat}'`), CHAT.join(), 'who answered');
  await refused('finance', `/staff/inbox/${chat}`); await refused('crew', '/staff/inbox');

  for (const role of DESK) {
    step = `leads: ${role} sees the hottest first, with the reason`;
    const p = await as(role, '/staff/leads'), heat = p.locator('tbody tr td:nth-child(2)').filter({ hasText: /\d/ });
    const cells = await heat.allInnerTexts(), points = cells.map((t) => parseInt(t, 10));
    if (points.length < 2 || points[0] === points.at(-1) || points.some((n, i) => i > 0 && n > points[i - 1]) || !/[a-z]{3}/.test(cells[0])) throw new Error(`the order is ${points.join(' ')}, first ${cells[0]}`);
    if (role === 'sales') await shot(p, 'leads');
  }
  step = 'leads: Sales takes the next free one, the hottest';
  const sales = await as('sales', '/staff/leads'), mine = () => Number(sql(`select count(*) from app.lead where owner_id = '${staffId('sales')}'`)), had = mine();
  const scores = await sales.locator('tbody tr').filter({ hasText: 'Available' }).locator('td:nth-child(2)').allInnerTexts();
  await sales.getByRole('button', { name: 'Take the next available lead' }).click(); await sales.waitForURL(/\/staff\/leads\/[0-9a-f-]{36}/);
  same(sql(`select app.lead_heat(l) ->> 'score' from app.lead l where id = '${new URL(sales.url()).pathname.split('/').pop()}'`), String(parseInt(scores[0], 10)), 'the heat of the lead taken');
  same(mine(), had + 1, 'leads of Sales'); await refused('crew', '/staff/leads');

  for (const role of DESK) {
    step = `call scripts: ${role} opens one and an answer`;
    const p = await as(role, '/staff/phone');
    await p.getByText('Stay request follow-up', { exact: true }).click(); await p.getByText('Is there a damage deposit?', { exact: true }).click();
    const open = p.locator('details[open]'); await expect(open).toHaveCount(2); await expect(open.first().getByRole('listitem').first()).toBeVisible();
    if (/\{\{/.test((await open.allInnerTexts()).join(' '))) throw new Error('a script has an empty place');
    if (role === 'sales') await shot(p, 'scripts');
  }
  await refused('crew', '/staff/phone');

  step = 'prize: Sales puts the code of a winner on an offer';
  const code = sql(`select code from app.game_play where code is not null and used_booking_id is null order by drawn_at desc limit 1`), won = stay('Wynn Winner', `wynn.${tag}@example.test`, 120, 124);
  await as('sales', `/staff/requests/${won}`);
  await sales.getByLabel('Prize or rewards code').fill(code); await sales.getByRole('button', { name: 'Send the offer' }).click();
  await expect.poll(() => sql(`select count(*) from app.game_play where code = '${code}' and used_booking_id = '${won}'`)).toBe('1');
  const offer = await fresh(); await offer.goto(`${BASE}/offer/${sql(`select token from app.offer where booking_id = '${won}'`)}`);
  await expect(offer.getByText(/^Prize: /).first()).toBeVisible(); await shot(offer, 'prize-offer');

  for (const role of DESK) {
    step = `document: ${role} fills one in and sends it`;
    const to = `${role}.${tag}@example.test`.replace('_', '-'), p = await as(role, '/staff/documents');
    await p.waitForLoadState('networkidle');
    await p.getByLabel(/^PDF, up to/).setInputFiles({ name: 'form.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await samplePdf()) });
    await p.getByLabel(/^Title/).fill(`Form ${role} ${tag}`); await p.getByLabel('Full name').fill('Cleo Client'); await p.getByLabel('Email').fill(to);
    await p.getByRole('button', { name: 'Upload and find the places' }).click(); await expect(p.getByText(/^Found \d+ places/)).toBeVisible({ timeout: 20_000 });
    await p.getByRole('button', { name: 'Send to be signed' }).click(); await expect(p.getByTestId('doc-next')).toContainText('Waiting for their signature');
    step = `document: the guest signs the one from ${role}`;
    const link = /\/sign\/[0-9a-f]{64}/.exec(sql(`select body_text from app.notification_outbox where to_address = '${to}' and template = 'document_to_sign'`))[0];
    await visitor.goto(BASE + link, { waitUntil: 'networkidle' });
    for (const f of await visitor.locator('#sg-fill ~ label input:not([type=checkbox])').all()) if (!(await f.inputValue())) await f.fill('12 Sample Street');
    await visitor.getByLabel(/^Your full name/).fill('Cleo Client'); await visitor.getByRole('checkbox').last().check();
    await visitor.getByRole('button', { name: 'Sign and finish' }).click(); await expect(visitor.getByTestId('sign-done')).toBeVisible();
    await expect(async () => { await p.reload(); await expect(p.getByRole('link', { name: 'Download the signed PDF' })).toBeVisible({ timeout: 2000 }); }).toPass({ timeout: 30_000 });
  }
  await refused('crew', '/staff/documents');

  step = 'tip: the guest leaves one on the stay';
  const mail = `tia.${tag}@example.test`, left = stay('Tia Tips', mail, 130, 133), number = sql(`select number from app.booking where id = '${left}'`);
  sql(`update app.booking set check_in = current_date - 3, check_out = current_date, signed_at = now(), paid_at = now(), total_cents = 50000, sales_staff_id = '${staffId('sales')}' where id = '${left}'`);
  sql(`update app.booking set status = 'checked_out', checked_out_at = now() where id = '${left}'`);
  sql(`insert into app.turnover (booking_id, listing_id, status, due_at, done_at, done_by) select id, listing_id, 'done', now(), now(), '${staffId('crew')}' from app.booking where id = '${left}' on conflict (booking_id) do update set status = 'done', done_at = now(), done_by = excluded.done_by`);
  const guest = await fresh(); await guest.goto(`${BASE}/account-link/${sql(`select app.account_link_start('${mail}') ->> 'token'`)}`); await guest.goto(`${BASE}/account/stays/${number}`, { waitUntil: 'load' });
  await guest.getByText('15% ($75.00)').click(); await guest.getByRole('button', { name: 'Leave the tip' }).click();
  await guest.getByRole('button', { name: 'Pay (test)' }).click(); await expect(guest.getByText('$75.00 goes in full to our team.')).toBeVisible();
  const shares = () => sql(`select string_agg(s.role || ':' || s.cents || ':' || (s.paid_at is not null), ',' order by s.role) from app.tip_share s join app.tip t on t.id = s.tip_id where t.booking_id = '${left}'`);
  same(shares(), 'cleaner:3750:false,sales:3750:false', 'the split');
  for (const role of ['sales', 'crew']) {
    step = `tip: ${role} sees their own share at once`;
    const row = (await as(role, '/staff/pay')).getByRole('listitem').filter({ hasText: number });
    await expect(row).toHaveCount(1); await expect(row).toContainText('$37.50'); await expect(row).toContainText('to be paid'); await refused(role, '/staff/tips');
  }
  for (const role of ['admin', 'finance']) {
    step = `tip: ${role} sees their own share on My pay, and nobody else's`;
    const row = async () => (await as(role, '/staff/pay')).getByRole('listitem').filter({ hasText: number });
    await expect(await row()).toHaveCount(0);
    sql(`update app.tip_share set staff_id = '${staffId(role)}' where role = 'sales' and tip_id = (select id from app.tip where booking_id = '${left}')`);
    await expect(await row()).toHaveCount(1); await expect(await row()).toContainText('$37.50');
    sql(`update app.tip_share set staff_id = '${staffId('sales')}' where role = 'sales' and tip_id = (select id from app.tip where booking_id = '${left}')`);
  }
  step = 'tip: Finance records both as paid';
  for (const person of ['Widget crew', 'Widget sales']) {
    const row = (await as('finance', '/staff/tips')).getByRole('listitem').filter({ hasText: number }).filter({ hasText: person });
    await row.getByLabel('How it was paid').fill(`ET-${tag}`); await row.getByRole('button', { name: 'Record paid' }).click(); await expect(row).toContainText(`paid (ET-${tag})`);
  }
  same(shares(), 'cleaner:3750:true,sales:3750:true', 'the shares paid');
  const crew = await as('crew', '/staff/pay'); await expect(crew.getByRole('listitem').filter({ hasText: number })).toContainText(`paid (ET-${tag})`); await shot(crew, 'crew-tips');
  await expect((await as('admin', '/staff/tips')).getByRole('listitem').filter({ hasText: number })).toHaveCount(2);
  console.log('staff tools: inbox, leads, scripts, prize, documents and tips work for every role that has them');
} catch (e) { console.log(`staff tools: failed at ${step}: ${e instanceof Error ? e.message.slice(0, 900) : e}`); process.exitCode = 1; }
await browser.close();
