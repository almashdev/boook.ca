import { runGreetings, type GreetingDeps } from '@almash/kit/greetings/model';

/** What the database says before a holiday greeting (0200): our mailing address, and how many emails greetings may still use today. */
export interface GreetingReady { address: string | null; room: number }

/** The minute job of the holiday greetings (REQ-132). Without our mailing address, a signed unsubscribe link or room in the day's
 *  emails nothing is opened and nothing is sent. */
export async function greetGuests(d: { ready(): Promise<GreetingReady>; signed: boolean; deps(address: string): GreetingDeps }): Promise<{ queued: number; failed: number }> {
  const { address, room } = await d.ready();
  if (!address || !d.signed || room < 1) return { queued: 0, failed: 0 };
  return runGreetings(d.deps(address), Math.min(room, 25));
}
