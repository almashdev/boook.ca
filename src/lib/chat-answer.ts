/** Where a reply in the inbox goes, said above the box on the site and in the app, so nobody counts on an email that cannot arrive. */
export function answerGoes(t: { booking: unknown; email: string | null; mail_ok: boolean }): string {
  if (!t.booking && !t.email) return 'They left no email. They read your answer only in the chat on the site.';
  if (!t.mail_ok) return 'Email to their address bounced or was stopped. They read your answer only on the site: call or text them if you have a number.';
  return t.booking ? 'They read your answer on their stay page and by email.' : 'They read your answer in the chat, and by email when they have left the page.';
}
