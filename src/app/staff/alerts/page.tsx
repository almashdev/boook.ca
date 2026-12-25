import { btn2, Flash, Head } from '@/features/portal/ui';
import { groupPerson } from '@almash/kit/alerts';
import { AlertList } from '@almash/kit/alerts/list';
import { OpenedSeen } from '@almash/kit/alerts/seen';
import '@almash/kit/alerts/alert-list.css';
import { datesInWords } from '@/lib/clock';
import { seeAlerts } from '@/server/actions/alert-seen';
import { alertsRead } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

type A = { id: string; code: string; tier: string; title: string; body: string | null; url: string; created_at: string; read_at: string | null };
export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff('/staff/alerts');
  const rows = await door<A[]>(staff, 'staff_read', 'alerts');
  return (<>
    <Head title="Alerts" lead="Yours, newest first."><form action={alertsRead}><input type="hidden" name="back" value="/staff/alerts" /><button className={btn2}>Mark all read</button></form></Head>
    <Flash sp={await searchParams} />
    <OpenedSeen cards={groupPerson(rows).map((g) => g.lines.map((l) => l.id))} seen={seeAlerts}><AlertList items={rows.map((a) => ({ ...a, title: datesInWords(a.title), body: a.body && datesInWords(a.body) }))} empty="No alerts yet." /></OpenedSeen>
  </>);
}
