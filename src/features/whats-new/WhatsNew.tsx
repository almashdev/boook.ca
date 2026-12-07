import { pickRelease } from '@almash/kit/whatsnew';
import { WhatsNew as Popup } from '@almash/kit/whatsnew/widget';
import '@almash/kit/whatsnew/whatsnew.css';
import { currentStaff, door } from '@/server/session';
import { markReleaseSeen } from './actions';
import { STAFF_NOTES } from './notes';

// The "What's new" link in the staff header; the pop-up opens by itself once after a release this person has not seen.
export async function WhatsNew() {
  const s = await currentStaff();
  const r = s ? await door<{ seen: string[] }>(s, 'staff_read', 'release_seen').catch(() => null) : null;
  const pick = r ? pickRelease(STAFF_NOTES, r.seen) : null;
  if (!pick) return null;
  return <Popup {...pick.latest} autoOpen={pick.autoOpen} onSeen={markReleaseSeen} className="text-sm text-white/80 underline" />;
}
