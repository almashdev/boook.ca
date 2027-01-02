import Link from 'next/link';
import { btn2, Card, Empty, Flash, Head } from '@/features/portal/ui';
import { myDayEmail } from '@/server/actions/backoffice';
import { timesInWords } from '@/lib/clock';
import { clock12 } from '@/lib/dates';
import { DAY_MAIL_TITLE, dayMailButton, dayMailWords, type DayMail } from '@/lib/my-day';
import { door, requireStaff } from '@/server/session';

type Data = { parts: Array<{ title: string; url: string; count: number; items: Array<[string, string]> }>; email_on: boolean; hour: number; all_on: boolean; emails: DayMail[] };
// The daily summary (0148) on a page: the same parts, by role, as the morning email, always up to date.
export default async function MyDayPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/daily');
  const [sp, d] = await Promise.all([searchParams, door<Data>(staff, 'staff_read', 'my_day')]);
  return (<>
    <Head title="My day" lead="What needs you today, for your role. The same list goes out as a morning email." />
    <Flash sp={sp} />
    {d.parts.length === 0 ? <Empty>Nothing is waiting for you today.</Empty> : <div className="grid md:grid-cols-2 gap-x-4">{d.parts.map((p) => (
      <Card key={p.title} title={`${p.title} (${p.count})`}><ul className="grid gap-1 text-sm">{p.items.map(([t, u], i) => <li key={i}><Link href={u} className="underline inline-block py-1">{timesInWords(t)}</Link></li>)}</ul>
        {p.count > p.items.length && <p className="text-sm mt-2"><Link href={p.url} className="underline inline-block py-1">See all {p.count}</Link></p>}</Card>))}</div>}
    <Card title="Morning email"><p className="text-sm mb-3">{!d.all_on ? 'The morning email is off for everyone. An Admin can switch it on in Settings.' : d.email_on ? `You get this list by email once a day, from ${clock12(`${d.hour}:00`)} A day with nothing in it sends nothing.` : 'You do not get the morning email.'}</p>
      {d.all_on && <form action={myDayEmail}><input type="hidden" name="back" value="/staff/daily" /><input type="hidden" name="on" value={String(!d.email_on)} /><button className={btn2}>{d.email_on ? 'Stop the email' : 'Send me the email'}</button></form>}</Card>
    {d.emails.map((m) => <Card key={m.which} title={DAY_MAIL_TITLE[m.which]}><p className="text-sm mb-3">{dayMailWords(m)}</p>
      {m.all_on && <form action={myDayEmail}><input type="hidden" name="back" value="/staff/daily" /><input type="hidden" name="which" value={m.which} /><input type="hidden" name="on" value={String(!m.mine)} /><button className={btn2}>{dayMailButton(m)}</button></form>}</Card>)}
  </>);
}
