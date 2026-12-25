import { Badge, Empty, Head, Table, when } from '@/features/portal/ui';
import { door, requireAdmin } from '@/server/session';

type O = { id: string; subject: string; category: string; status: string; attempts: number; provider: string | null; created_at: string; sent_at: string | null; last_error: string | null };
// why an email was held on purpose, as the sender writes it (0057)
const HELD: Record<string, string> = { 'admin digest': 'Held for the daily summary', 'admin off': 'Switched off in Settings' };
export default async function EmailLog() {
  const staff = await requireAdmin('/admin/email');
  const rows = await door<O[]>(staff, 'admin_read', 'outbox');
  return (<>
    <Head title="Email log" lead="Every email is queued here in BOOOK's own design, then sent by the minute job. Addresses and bodies are not shown." />
    {rows.length === 0 ? <Empty>No email has been queued yet.</Empty> : (
      <Table head={['Subject', 'Kind', 'State', 'Tries', 'Sent by', 'Queued', 'Sent', 'Last problem']}>{rows.map((o) => (
        <tr key={o.id} className="border-b border-gray-100"><td className="p-3">{o.subject}</td><td className="p-3">{o.category}</td><td className="p-3"><Badge tone={o.status === 'sent' ? 'dark' : o.status === 'failed' ? 'warn' : 'gold'}>{o.status}</Badge></td><td className="p-3">{o.attempts}</td>
          <td className="p-3">{o.provider ?? ''}</td><td className="p-3 whitespace-nowrap">{when(o.created_at)}</td><td className="p-3 whitespace-nowrap">{when(o.sent_at)}</td><td className="p-3">{HELD[o.last_error ?? ''] ?? o.last_error ?? ''}</td></tr>))}</Table>)}
  </>);
}
