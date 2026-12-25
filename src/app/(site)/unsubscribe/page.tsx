import Link from 'next/link';
import { STOP_ASK, STOP_DONE } from '@/features/site/stop-words';

export const metadata = { title: 'Unsubscribe | BOOOK', robots: { index: false, follow: false } };
// The stop links of the emails land here to be confirmed (src/server/stop-link.ts), and again with what happened.
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ done?: string; ask?: string; e?: string; t?: string }> }) {
  const { done, ask, e, t } = await searchParams, asking = !done && typeof t === 'string' && (ask === 'dates' || (ask === '1' && typeof e === 'string'));
  const w = asking ? STOP_ASK[ask === 'dates' ? 'dates' : 'offers'] : STOP_DONE[done === 'dates' ? 'dates' : done === '1' ? 'yes' : 'no'];
  const to = `/api/${ask === 'dates' ? 'date-watch/stop' : 'unsubscribe'}?${new URLSearchParams({ ...(ask === 'dates' || !e ? {} : { e: String(e) }), t: String(t) })}`;
  return (
    <div className="min-h-dvh bg-white pt-28 pb-16"><div className="container mx-auto px-6 max-w-xl">
      <h1 className="text-3xl font-bold text-[#0A0A0A] mb-3">{w[0]}</h1>
      <p className="text-lg text-gray-700 mb-8">{w[1]}</p>
      <div className="flex flex-wrap gap-3">
        {asking && <form method="post" action={to}><input type="hidden" name="page" value="1" /><button className="px-6 py-3 bg-[#C9A84C] text-[#0A0A0A] font-bold">{w[2]}</button></form>}
        <Link href="/" className="px-6 py-3 bg-[#0A0A0A] text-white font-medium">{asking ? 'Keep them' : 'Back to BOOOK'}</Link>
      </div>
    </div></div>
  );
}
