import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MailSender, Senders } from '@almash/kit/email';
import { calendarAnswer, inviteFile, inviteMode, inviteText, type InviteRow } from './invites.ts';
import { withFiles } from './mail-files.ts';

type MailMessage = Parameters<MailSender['send']>[0];
const o = { origin: 'https://boook.example.test', desk: 'desk@example.test' };
const row: InviteRow = { token: 'a'.repeat(64), sequence: 0, method: 'REQUEST', kind: 'stay', uid: 'stay-BK-1@boook.ca', to_address: 'gina@example.test', to_name: 'Gina', is_staff: false, starts_at: '2026-12-01T21:00:00Z', ends_at: '2026-12-04T16:00:00Z', summary: 'BOOOK stay: Test Loft', place: 'King West', note: 'Stay BK-1.', path: '/account/stays/BK-1' };
const text = (r: InviteRow) => Buffer.from(inviteFile(r, o).content, 'base64').toString('utf8').replace(/\r\n /g, '');

test('an invite, its change and its cancellation are one event', () => {
  const a = text(row), b = text({ ...row, sequence: 1, ends_at: '2026-12-05T16:00:00Z' }), c = text({ ...row, sequence: 2, method: 'CANCEL' });
  for (const x of [a, b, c]) assert.match(x, /UID:stay-BK-1@boook\.ca/);
  assert.match(a, /METHOD:REQUEST[\s\S]*SEQUENCE:0/); assert.match(b, /METHOD:REQUEST[\s\S]*SEQUENCE:1/); assert.match(c, /METHOD:CANCEL[\s\S]*SEQUENCE:2/);
  assert.deepEqual([row, { ...row, sequence: 1 }, { ...row, method: 'CANCEL' as const }].map(inviteMode), ['new', 'changed', 'cancelled']);
  assert.match(inviteText(row, o), /METHOD:PUBLISH/); assert.match(inviteText({ ...row, method: 'CANCEL' }, o), /METHOD:CANCEL/);
});
test('the file goes on the email', async () => {
  let got: MailMessage | undefined;
  const senders = { ses: { send: async (m: MailMessage) => { got = m; return { id: '1' }; } } } as unknown as Senders;
  await withFiles(senders, [inviteFile(row, o)]).ses!.send({ to: 'gina@example.test', from: o.desk, subject: 'x', html: 'x', text: 'x' } as MailMessage);
  assert.equal(got?.attachments?.length, 1);
  assert.deepEqual(withFiles({} as Senders, []), {});
});
test('a calendar that says yes is set aside; a no, and a person, wait for an answer', () => {
  const aside = (subject: string) => calendarAnswer({ subject }).automated === true;
  assert.ok(aside('Accepted: BOOOK stay: Test Loft') && aside('Tentatively accepted: Invite: Stay: Test Loft'));
  assert.ok(!aside('Declined: BOOOK stay: Test Loft') && !aside('Accepted: your offer, when can I pay?') && !aside('Question'));
});
