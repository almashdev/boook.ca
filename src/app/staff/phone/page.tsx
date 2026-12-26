import { Card, Head } from '@/features/portal/ui';
import { timesInWords } from '@/lib/clock';
import { door, requireStaff } from '@/server/session';

type Scripts = { scripts: Array<{ kind: 'situation' | 'faq'; code: string; title: string; body: { steps?: string[]; a?: string } }>; tokens: Record<string, unknown> };
/** Policy values come from settings tokens, never typed numbers. An empty setting reads "ask the team lead". */
const fill = (s: string, t: Record<string, unknown>) => timesInWords(s.replace(/\{\{([a-z_]+)\}\}/g, (_m, k: string) => (typeof t[k] === 'string' && t[k] ? String(t[k]) : 'ask the team lead (not set yet in Settings)')));

// The Boook tab of the call helper. The line is shared by every Almash business: greet with your own name only.
export default async function PhonePage() {
  const staff = await requireStaff('/staff/phone');
  const d = await door<Scripts>(staff, 'staff_read', 'scripts');
  return (<>
    <Head title="Phone" lead="The shared line rings everyone. Greet and sign with your own name, never a business name." />
    <Card title="Who takes what"><ul className="list-disc pl-5 text-sm space-y-1"><li><strong>Operations:</strong> calls and texts about stays in progress and the next 24 hours (check-in, access, cleaning, issues).</li><li><strong>Guest support:</strong> requests, offers, changes and cancellations.</li><li>The record of the caller opens in the hub pop-up when their number is in a Boook request or lead. A missed call becomes a lead here.</li></ul></Card>
    <div className="grid lg:grid-cols-2 gap-4">
      <div><h2 className="font-bold text-lg mb-3">Situations</h2>{d.scripts.filter((s) => s.kind === 'situation').map((s) => (
        <details key={s.code} className="bg-white border border-gray-200 mb-2"><summary className="p-3 font-medium cursor-pointer">{s.title}</summary><ol className="list-decimal pl-8 pr-3 pb-3 text-sm space-y-1">{(s.body.steps ?? []).map((x) => <li key={x}>{fill(x, d.tokens)}</li>)}</ol></details>))}</div>
      <div><h2 className="font-bold text-lg mb-3">Quick answers</h2>{d.scripts.filter((s) => s.kind === 'faq').map((s) => (
        <details key={s.code} className="bg-white border border-gray-200 mb-2"><summary className="p-3 font-medium cursor-pointer">{s.title}</summary><p className="px-3 pb-3 text-sm">{fill(s.body.a ?? '', d.tokens)}</p></details>))}</div>
    </div>
  </>);
}
