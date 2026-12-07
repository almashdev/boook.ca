'use server';
import { currentStaff, door } from '@/server/session';

// The pop-up marks a release as seen the moment it opens. The database checks the name; a refusal changes nothing.
export async function markReleaseSeen(release: string): Promise<void> {
  const s = await currentStaff();
  if (s) await door(s, 'staff_do', 'release_seen_mark', { release }).catch(() => undefined);
}
