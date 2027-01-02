// The words of a change of sign-in email (0291), the same on the site and in the app.
export interface EmailChange { email: string; old_done: boolean; new_done: boolean; until: string }
export const EMAIL_HOW = 'We send a link to the address you have now and one to the new address. Press the button behind both within a day. Then every device is signed out and you sign in with the new address.';
export const EMAIL_SENT = 'We sent two emails. Press the button in both.';
export const emailWaits = (c: EmailChange): string => `Waiting to change to ${c.email}. ${c.old_done ? 'The link sent to your address now is confirmed. Open the one sent to the new address.' : c.new_done ? 'The link sent to the new address is confirmed. Open the one sent to your address now.' : 'Open the link in both emails.'}`;
export const EMAIL_DONE: Record<'wait_old' | 'wait_new' | 'done' | 'merge', [string, string]> = {
  wait_old: ['One more link', 'This address is confirmed. Now open the email we sent to the address you sign in with today, and press its button.'],
  wait_new: ['One more link', 'This address is confirmed. Now open the email we sent to the new address, and press its button.'],
  done: ['Your sign-in email is changed', 'Every device is signed out. Sign in with the new address.'],
  merge: ['Both addresses are yours', 'The new address already has a BOOOK record. A person on our team joins the two and emails both addresses. Until then you sign in as before.']
};
