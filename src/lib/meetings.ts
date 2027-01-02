// The Meetings page (0286): the site's page and the app's screen read the same words. Pure.
export type Meeting = { id: string; title: string; starts_at: string; day: string; time: string; minutes: number; place: string | null; note: string | null; mine: boolean; by: string | null; people: Array<{ id: string; name: string }> };
export type Meetings = { may_add: boolean; invites_on: boolean; me: string; people: Array<{ id: string; name: string; role: string }>; rows: Meeting[] };
export const MEETINGS_LEAD = 'Meetings of the team that are still to come.';
export const invitesWords = (on: boolean): string => (on ? 'Everyone in a meeting gets a calendar invite by email. A change or a cancellation follows by itself.' : 'Calendar invites are off, so people see a meeting here and on My day. An Admin switches them on under Email campaigns.');
export const withWords = (m: Meeting): string => `${m.minutes} minutes, with ${m.people.map((p) => p.name).join(', ')}`;
