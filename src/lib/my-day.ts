import { clock12 } from './dates.ts';

/** The other emails of My day (0286): the site's page and the app's screen read the same words. Pure. */
export type DayMail = { which: 'evening' | 'weekly' | 'visits'; all_on: boolean; mine: boolean; hour?: number; weekday?: number };
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const DAY_MAIL_TITLE = { evening: 'End of day email', weekly: 'Weekly email', visits: 'Calendar invites for check-in visits' } as const;
export const dayMailWords = (m: DayMail): string => {
  if (!m.all_on) return m.which === 'visits' ? 'Calendar invites are off for everyone. An Admin can switch them on.' : `The ${m.which === 'evening' ? 'end of day' : 'weekly'} email is off for everyone. An Admin can switch it on.`;
  if (!m.mine) return 'You do not get it.';
  return m.which === 'visits' ? 'Each booked visit goes to your calendar. A change or a cancellation follows.' : m.which === 'evening' ? `What was done, what is left and what comes tomorrow, from ${clock12(`${m.hour}:00`)}` : `The last 7 days and the next 7, on ${DAYS[(m.weekday ?? 1) - 1]} from ${clock12(`${m.hour}:00`)}`;
};
export const dayMailButton = (m: DayMail): string => (m.which === 'visits' ? (m.mine ? 'Stop the invites' : 'Send me the invites') : m.mine ? 'Stop the email' : 'Send me the email');
