// The Email campaigns page (0285) in words: the site's page and the app's screen read the same ones. Pure.
export type Count = { people: number; lately: number };
export type Campaign = { id: string; kind: 'campaign' | 'newsletter' | 'win_back' | 'new_places'; audience: string; subject: string; heading: string; body: string; button_label: string | null; button_path: string | null; version: number; status: 'draft' | 'sending' | 'sent' | 'stopped'; address: string | null; places: Array<{ title: string; location: string; path: string; price: string }> };
export type CampaignRow = Omit<Campaign, 'address'> & { created_at: string; approved_at: string | null; by: string | null; approved_by: string | null; waiting: number; queued: number; skipped: number; sent: number };
export type Campaigns = { on: boolean; daily: number; gap_days: number; quiet_days: number; block: string | null; admin: boolean; counts: Record<string, Count>; rows: CampaignRow[] };
export type Switch = { key: string; on: boolean; people: number; more: number };

export const KIND_WORD = { campaign: 'Campaign', newsletter: 'Newsletter', win_back: 'Win-back', new_places: 'New places' } as const;
export const AUDIENCES: ReadonlyArray<readonly [string, string]> = [['everyone', 'Everyone who said yes to our emails'], ['guests', 'Guests who stayed with us'], ['owners', 'Property owners'], ['quiet', 'Guests we have not seen for a while']];
export const STATUS_WORD = { draft: 'draft', sending: 'being sent', sent: 'sent', stopped: 'stopped' } as const;
/** The first words of each kind; the person changes them. */
export const START: Record<'campaign' | 'newsletter' | 'win_back', { subject: string; heading: string; body: string; button_label: string; button_path: string; audience: string }> = {
  campaign: { subject: '', heading: '', body: '', button_label: 'See every place', button_path: '/book', audience: 'everyone' },
  newsletter: { subject: 'What is new at BOOOK', heading: 'What is new', body: '', button_label: 'See every place', button_path: '/book', audience: 'everyone' },
  win_back: { subject: 'Plan your next stay with BOOOK', heading: 'Where to next?', body: 'It has been a while since your last stay with us. Pick your dates and see the price before you ask.\n\nWould you like a person to help? Reply to this email.', button_label: 'Pick my dates', button_path: '/book', audience: 'quiet' }
};
const n = (x: number, one: string, many = `${one}s`) => `${x.toLocaleString('en-CA')} ${x === 1 ? one : many}`;
const people = (x: number) => n(x, 'person', 'people');
/** Who gets it now, and who is left out because of an email a few days ago. */
export const countWords = (c: Count, gap: number): string => `${people(c.people)} would get it now.${c.lately ? ` ${people(c.lately)} had an email from us in the last ${n(gap, 'day')} and ${c.lately === 1 ? 'is' : 'are'} left out.` : ''}`;
export const doneWords = (r: CampaignRow): string => [r.sent ? `${n(r.sent, 'email')} sent` : '', r.queued > r.sent ? `${r.queued - r.sent} on the way or stopped` : '', r.waiting ? `${r.waiting} waiting` : '', r.skipped ? `${r.skipped} left out` : ''].filter(Boolean).join(', ') || 'Nobody yet';
export const SWITCHES: Record<string, { title: string; what: string; who: (s: Switch) => string }> = {
  marketing_sends: { title: 'Email campaigns', what: 'Lets an Admin approve a campaign, a newsletter or a win-back email. Nothing goes out without that approval.', who: (s) => `${people(s.people)} said yes to our emails.` },
  new_places_digest: { title: 'New places, once a week', what: 'One email to past guests and subscribers who said yes, only when a new place is live and complete.', who: (s) => `${people(s.people)} would get it. ${n(s.more, 'new place')} ${s.more === 1 ? 'waits' : 'wait'} for it.` },
  staff_digest_evening: { title: 'End of day email for staff', what: 'What was done, what is left and what comes tomorrow, by role.', who: (s) => `${people(s.people)} on the team would get it. Each can switch theirs off on My day.` },
  staff_digest_weekly: { title: 'Weekly email for staff', what: 'The last 7 days and the next 7, by role.', who: (s) => `${people(s.people)} on the team would get it. Each can switch theirs off on My day.` },
  calendar_invites: { title: 'Calendar invites', what: 'A confirmed stay, a check-in visit and a staff meeting go to the calendar of the people in it. A change or a cancellation follows.', who: (s) => `${people(s.people)} would get one at once, for what is already booked.` }
};
export const LEAD = 'Emails to people who said yes to ours. Write one, look at it, and an Admin approves it.';
