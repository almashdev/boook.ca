import { personOnly } from '@/server/actions/staff';
import { btn2 } from './ui';

/** "Only a person writes" (0233): the site's follow-ups, marketing and agents leave this person alone. Emails about a
 *  booking or a payment still go. The same words are in the app (server/mobile/staff/pages.ts, personOnly). */
export function PersonOnly({ id, back, on }: { id: string; back: string; on: boolean }) {
  return (<form action={personOnly} className="mt-3 text-sm"><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={back} /><input type="hidden" name="on" value={on ? 'false' : 'true'} />
    <p className="mb-2 text-[var(--text-2)]">{on ? 'Only a person writes to them. Emails about a booking or a payment still go.' : 'Our automatic follow-ups may write to them.'}</p>
    <button className={btn2}>{on ? 'Allow automatic messages again' : 'Only a person writes to them'}</button></form>);
}
