import Link from 'next/link';
import { rpc } from '@/lib/db/repo';
import { requireGuest } from '@/server/guest';

export const metadata = { title: 'Your updates', robots: { index: false, follow: false } };
type Notice = { id: number; title: string; body: string; url: string | null; urgent: boolean; at: string; read: boolean };
// Every email we send about a stay is kept here too. Urgent ones also come by text.
export default async function GuestUpdates() {
  const g = await requireGuest('/account/updates');
  const rows = await rpc<Notice[]>('account_notices', { p_session: g.session });
  return (
    <div className="min-h-screen bg-[#F5F3F0] pt-24 pb-16"><div className="container mx-auto px-4 max-w-3xl">
      <p className="mb-2"><Link href="/account" className="underline text-sm">Your stays</Link></p>
      <h1 className="text-3xl font-bold text-[#0A0A0A] mb-1">Your updates</h1>
      <p className="text-gray-700 mb-6">Everything we told you about your stays, newest first. Urgent ones, like a payment that did not go through, also come by text.</p>
      {rows.length === 0 ? <p className="bg-white border border-dashed border-gray-300 p-6 text-center text-gray-600">No updates yet.</p> : (
        <ul className="grid gap-3 bg-white border border-gray-200 p-4">{rows.map((n) => <li key={n.id} className="border-l-4 border-[#C9A84C] pl-3">
          <p className="font-semibold">{n.url ? <Link className="underline" href={n.url}>{n.title}</Link> : n.title}</p><p className="text-sm text-gray-700">{n.body}</p>
          <p className="text-xs text-gray-500">{new Date(n.at).toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'America/Toronto' })}</p></li>)}</ul>)}
    </div></div>
  );
}
