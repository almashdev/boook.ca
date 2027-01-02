import type { MailSender, Senders } from '@almash/kit/email';

/** A file of an email: its content in base64. */
export type MailFile = { filename: string; content: string; content_type: string };
/** The same senders, with these files on every email they send. */
export const withFiles = (s: Senders, files: readonly MailFile[]): Senders => {
  const ses: MailSender | undefined = s.ses;
  return ses ? { ses: { send: (m) => ses.send({ ...m, attachments: [...files] }) } } : {};
};
