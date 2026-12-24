import Link from 'next/link';
import { rpc } from '@/lib/db/repo';
import { requireGuest } from '@/server/guest';
import { notifySave } from '@/server/actions/account';
import { SaidOnce } from '@almash/kit/ui/said';

export const metadata = { title: 'Notifications', robots: { index: false, follow: false } };
type Prefs = { frequency: string; quiet_on: boolean; quiet_from: string; quiet_until: string; has_phone: boolean; has_app: boolean;
  types: Array<{ code: string; label: string; help: string; locked: boolean; email: boolean; push: boolean; text: boolean }> };
const gold = 'px-6 py-3 bg-[#C9A84C] text-[#0A0A0A] font-bold min-h-11 touch-manipulation transition-transform duration-150 ease-in-out active:scale-[0.98]';

// How a guest or owner hears from BOOOK: each kind by email, phone alert and text, quiet hours, and at once or as a
// daily or weekly summary. Security, agreements, money and booking notices are locked on.
export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const g = await requireGuest('/account/notifications');
  const [p, sp] = await Promise.all([rpc<Prefs | null>('account_notify_prefs', { p_session: g.session }), searchParams]);
  if (!p) return null;
  return (
    <div className="min-h-dvh bg-[#F5F3F0] pt-24 pb-16"><div className="container mx-auto px-4 max-w-3xl">
      <p className="text-sm mb-2"><Link href="/account" className="underline">Your account</Link> / Notifications</p>
      <h1 className="text-3xl font-bold mb-2">How we keep you posted</h1>
      <p className="text-gray-700 mb-6">Choose how each kind of message reaches you. Locked kinds always come, at once, so you never miss a payment, a booking or a sign-in.</p>
      {sp.ok && <SaidOnce text="Saved." params={['ok']} />}
      {sp.error && <p role="alert" className="mb-4 border-l-4 border-red-600 bg-white p-3 text-sm">{sp.error}</p>}
      <form action={notifySave} className="grid gap-6">
        <section className="bg-white border border-gray-200 p-4 sm:p-5"><h2 className="text-xl font-bold mb-3">What and where</h2>
          <table className="w-full text-sm"><thead><tr className="text-left"><th className="py-2 pr-2">Kind</th><th className="py-2 px-1 text-center w-12">Email</th><th className="py-2 px-1 text-center w-12">App</th><th className="py-2 px-1 text-center w-12">Text</th></tr></thead>
            <tbody className="divide-y divide-gray-100">{p.types.map((t) => <tr key={t.code}><td className="py-3 pr-2"><input type="hidden" name="type" value={t.code} /><span className="font-medium">{t.label}</span>{t.locked && <span className="ml-1 text-xs text-gray-600">(always on)</span>}<span className="block text-gray-600 break-words">{t.help}</span></td>
              {(['email', 'push', 'text'] as const).map((ch) => <td key={ch} className="py-3 px-1 text-center"><input type="checkbox" name={`${t.code}:${ch}`} defaultChecked={t[ch]} disabled={t.locked} aria-label={`${t.label} by ${ch === 'push' ? 'phone alert' : ch}`} className="h-5 w-5" /></td>)}</tr>)}</tbody></table>
          {!p.has_phone && <p className="text-xs text-gray-600 mt-2">Texts need a phone number on your account.</p>}
          {!p.has_app && <p className="text-xs text-gray-600 mt-1">Phone alerts need the BOOOK app with alerts turned on.</p>}</section>
        <section className="bg-white border border-gray-200 p-5"><h2 className="text-xl font-bold mb-3">When</h2>
          <fieldset className="grid gap-2 text-sm"><legend className="font-medium mb-1">How often (for the kinds that are not locked)</legend>
            {[['instant', 'At once'], ['daily', 'One summary a day'], ['weekly', 'One summary a week, on Monday']].map(([v, l]) => <label key={v} className="flex items-center gap-2"><input type="radio" name="frequency" value={v} defaultChecked={p.frequency === v} /> {l}</label>)}</fieldset>
          <label className="flex items-center gap-2 text-sm mt-4"><input type="checkbox" role="switch" className="switch" name="quiet_on" defaultChecked={p.quiet_on} /> Quiet hours: hold emails and alerts, and send no texts</label>
          <div className="flex flex-wrap gap-4 mt-2 text-sm"><label>From<input type="time" name="quiet_from" defaultValue={p.quiet_from} className="block border border-gray-300 p-2 mt-1 text-base" /></label>
            <label>Until<input type="time" name="quiet_until" defaultValue={p.quiet_until} className="block border border-gray-300 p-2 mt-1 text-base" /></label></div></section>
        <div><button className={gold}>Save my choices</button></div>
      </form></div></div>
  );
}
