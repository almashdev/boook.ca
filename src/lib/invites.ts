import { icsAttachment, buildIcs, type IcsEvent } from '@almash/kit/calendar';
import type { MailFile } from './mail-files.ts';

/** What one person's calendar should show (app.calendar_due, app.calendar_file). */
export interface InviteRow { token: string; sequence: number; method: 'REQUEST' | 'CANCEL'; kind: 'stay' | 'visit' | 'meeting'; uid: string; to_address: string; to_name: string | null; is_staff: boolean; starts_at: string; ends_at: string; summary: string; place: string; note: string; path: string }

export const inviteFileUrl = (token: string): string => `/api/invite/${token}`;
export function inviteEvent(r: InviteRow, o: { origin: string; desk: string; method?: IcsEvent['method'] }): IcsEvent {
  return { method: o.method ?? r.method, uid: r.uid, sequence: r.sequence, start: new Date(r.starts_at), end: new Date(r.ends_at), summary: r.summary, description: [r.note, `${o.origin}${r.path}`].filter(Boolean).join('\n'),
    ...(r.place ? { location: r.place } : {}), organizer: { name: 'BOOOK', email: o.desk }, attendee: { name: r.to_name ?? undefined, email: r.to_address }, prodId: '-//BOOOK//Invites//EN' };
}
export const inviteFile = (r: InviteRow, o: { origin: string; desk: string }): MailFile => icsAttachment(inviteEvent(r, o));
/** The file behind the link in the email: a plain event, or the cancellation. */
export const inviteText = (r: InviteRow, o: { origin: string; desk: string }): string => buildIcs(inviteEvent(r, { ...o, method: r.method === 'CANCEL' ? 'CANCEL' : 'PUBLISH' }));
export const inviteMode = (r: Pick<InviteRow, 'method' | 'sequence'>): 'new' | 'changed' | 'cancelled' => (r.method === 'CANCEL' ? 'cancelled' : r.sequence === 0 ? 'new' : 'changed');

/** A calendar that says "Accepted" to one of our invites is a machine, not a person who waits for an answer. "Declined" stays: somebody may not come. */
export const calendarAnswer = (p: Record<string, unknown>): Record<string, unknown> =>
  /^\s*(accepted|tentative|tentatively accepted)\s*:\s*(invite:|changed:|invitation:|updated invitation:)?\s*(booo?k\b|stay:|check-in visit:)/i.test(String(p.subject ?? '')) ? { ...p, automated: true, why: 'automatic' } : p;
