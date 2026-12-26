import { runGreetings, type GreetingDeps } from '@almash/kit/greetings/model';

/** What the database says before a holiday greeting (0203): our mailing address, and how many emails greetings may still use today. */
export interface GreetingReady { address: string | null; room: number }

/** The minute job of the holiday greetings (REQ-132). First, every minute of every day: a greeting left in the outbox never goes
 *  after its day. Without our mailing address or a signed unsubscribe link nothing is opened and nothing is sent; without room in
 *  the day's emails the greeting waits. */
export async function greetGuests(d: { late(): Promise<unknown>; ready(): Promise<GreetingReady>; signed: boolean; deps(address: string): GreetingDeps }): Promise<{ queued: number; failed: number }> {
  await d.late();
  const { address, room } = await d.ready();
  if (!address || !d.signed) return { queued: 0, failed: 0 };
  const deps = d.deps(address);
  if (room < 1) { await deps.open(); return { queued: 0, failed: 0 }; }
  return runGreetings(deps, Math.min(room, 25));
}
