import { mayDo } from '@/server/mobile/staff/actions';
import { redirect } from 'next/navigation';
import { btn, Card, Flash, Head, input } from '@/features/portal/ui';
import { bookingCreate } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type L = { id: string; title: string; is_sample: boolean; status: string };
// A booking taken on the phone: the same rules as the site's form. The offer is sent from the request page after.
export default async function NewRequestPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; lead?: string }> }) {
  const staff = await requireStaff('/staff/requests/new');
  if (!mayDo(staff.role, 'booking_create')) redirect('/staff/requests');
  const sp = await searchParams, lead = /^[0-9a-f-]{36}$/.test(sp.lead ?? '') ? sp.lead! : null;
  const [all, from] = await Promise.all([door<L[]>(staff, 'staff_read', 'listings'), lead ? door<{ id: string; name: string | null; email: string | null; phone: string | null } | null>(staff, 'staff_read', 'lead', { id: lead }) : null]);
  const listings = all.filter((l) => !l.is_sample && l.status === 'live');
  return (<>
    <Head title="New request by phone" lead={from ? 'The lead fills in what we know. The request stays tied to it.' : "Take the guest's details on the call. You send the offer on the next page."} />
    <Flash sp={sp} />
    <Card><form action={bookingCreate} className="grid md:grid-cols-2 gap-3 max-w-3xl"><input type="hidden" name="back" value={`/staff/requests/new${from ? `?lead=${from.id}` : ''}`} />{from && <input type="hidden" name="lead_id" value={from.id} />}
      <label className="text-sm md:col-span-2">Place<select name="listing_id" required className={input}><option value="">Choose a listing</option>{listings.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</select></label>
      <label className="text-sm">Check-in<input name="check_in" type="date" required className={input} /></label><label className="text-sm">Check-out<input name="check_out" type="date" required className={input} /></label>
      <label className="text-sm">Guests<input name="guests" type="number" inputMode="numeric" min="1" defaultValue="1" required className={input} /></label><label className="text-sm">Guest name<input name="name" required maxLength={120} defaultValue={from?.name ?? undefined} className={input} /></label>
      <label className="text-sm">Email<input name="email" type="email" required defaultValue={from?.email ?? undefined} className={input} /></label><label className="text-sm">Phone<input name="phone" type="tel" defaultValue={from?.phone ?? undefined} className={input} /></label>
      <label className="text-sm md:col-span-2">Note from the call<textarea name="message" rows={2} maxLength={4000} className={input} /></label>
      <div className="md:col-span-2"><button className={btn}>Make the request</button></div></form></Card>
  </>);
}
