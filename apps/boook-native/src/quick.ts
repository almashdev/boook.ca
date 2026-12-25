import type { QuickAction } from '@almash/kit/native-app/glance';
// The app icon's long-press menu, for the first of the person's roles in this list. glance.test.ts checks that every path is a screen of the app.
const a = (id: string, title: string, symbol: string, path: string): QuickAction => ({ id, title, symbol, path });
const day = a('day', 'My day', 'checklist', '/staff/daily'), requests = a('requests', 'Requests', 'tray.full', '/staff/requests'), inbox = a('inbox', 'Inbox', 'bubble.left.fill', '/staff/inbox');
const turnovers = a('turnovers', 'Turnovers', 'briefcase.fill', '/staff/turnovers'), checkins = a('checkins', 'Check-ins', 'checkmark.circle', '/staff/checkins'), problems = a('problems', 'Problems', 'exclamationmark.triangle', '/staff/issues'), payouts = a('payouts', 'Payouts', 'dollarsign.circle', '/staff/payouts');
export const QUICK: ReadonlyArray<readonly [string, readonly QuickAction[]]> = [
  ['admin', [day, requests, inbox, a('calendar', 'Calendar', 'calendar', '/staff/calendar')]],
  ['sales', [day, a('leads', 'Leads', 'person.fill', '/staff/leads'), requests, inbox]],
  ['guest_support', [day, requests, inbox, problems]],
  ['operations', [a('now', 'Now', 'clock', '/staff/now'), turnovers, checkins, problems]],
  ['finance', [day, a('money', 'Money', 'creditcard', '/staff/money'), a('statements', 'Statements', 'doc.text', '/staff/statements'), payouts]],
  ['crew', [turnovers, checkins, a('plan', 'Crew plan', 'calendar', '/staff/crew-plan'), day]],
  ['owner', [a('places', 'Your places', 'house.fill', '/owner'), a('stays', 'Stays', 'calendar', '/owner/stays'), a('statements', 'Statements', 'doc.text', '/owner/statements'), a('updates', 'Updates', 'bell', '/owner/updates')]],
  ['guest', [a('stays', 'Your stays', 'bed.double.fill', '/account'), a('book', 'Find a place', 'magnifyingglass', '/book'), a('saved', 'Saved places', 'heart', '/saved'), a('updates', 'Updates', 'bell', '/account/updates')]],
  ['public', [a('book', 'Find a place', 'magnifyingglass', '/book'), a('saved', 'Saved places', 'heart', '/saved'), a('contact', 'Contact us', 'phone', '/contact')]]
];
export const quickRoles = (p: { staff: { role: string } | null; owner: boolean; signedIn: boolean }): string[] => [...(p.staff ? [p.staff.role] : []), ...(p.owner ? ['owner'] : []), ...(p.signedIn ? ['guest'] : [])];
/** The writes that start or end a card: I have arrived, I have left, and a turnover started or done. */
export function changesGlance(url: string, body: unknown): boolean {
  if (/\/stays\/[^/]+\/self-check$/.test(url)) return true;
  return /\/staff\/act$/.test(url) && typeof body === 'string' && /"do":"turnover_(start|done)"/.test(body);
}
