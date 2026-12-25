import Link from 'next/link';
import { GuestGuide } from '@/features/guide-me/Help';
import { dollars } from '@/lib/money';
import { dayRange } from '@/lib/dates';
import { rpc } from '@/lib/db/repo';
import { DeleteAccountForm, SignOut } from '@/features/uploads/parts';
import { requireGuest } from '@/server/guest';
import { AppUnlockCard } from '@/features/app-shell/AppUnlockCard';
import { STATUS_WORDS } from '@/features/site/stay-words';
import { OwedList } from '@/features/site/OwedList';
import { owedFor } from '@/server/owed';

export const metadata = { title: 'Your stays', robots: { index: false, follow: false } };
type Stay = { number: string; status: string; check_in: string; check_out: string; guests: number; total_cents: number; listing: string; slug: string; offer_token: string | null };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const g = await requireGuest('/account');
  const [stays, saved, owed] = await Promise.all([rpc<Stay[]>('account_stays', { p_session: g.session }), rpc<string[]>('account_saved', { p_session: g.session }).catch(() => []), owedFor(g.session)]);
  const { error } = await searchParams;
  return (
    <div className="min-h-dvh bg-[#F5F3F0] pt-24 pb-16"><div className="container mx-auto px-4 max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div><h1 className="text-3xl font-bold text-[#0A0A0A]">Your stays</h1><p className="text-sm text-gray-600">Signed in as {g.email}</p></div>
        <div className="flex flex-wrap gap-2"><Link href="/account/updates" className="px-4 py-2 border border-[#0A0A0A] text-sm font-medium bg-white">Updates</Link><Link href="/account/listings" className="px-4 py-2 border border-[#0A0A0A] text-sm font-medium bg-white">Your listings</Link><Link href="/account/profile" className="px-4 py-2 border border-[#0A0A0A] text-sm font-medium bg-white">Profile</Link><Link href="/account/notifications" className="px-4 py-2 border border-[#0A0A0A] text-sm font-medium bg-white">Notifications</Link><Link href="/account/rewards" className="px-4 py-2 border border-[#0A0A0A] text-sm font-medium bg-white">Rewards</Link><GuestGuide />{g.kind === 'owner' && <Link href="/owner" className="px-4 py-2 border border-[#0A0A0A] text-sm font-medium bg-white">Owner account</Link>}<SignOut queue="account" className="px-4 py-2 border border-[#0A0A0A] text-sm font-medium bg-white" /></div>
      </div>
      {error && <p role="alert" className="mb-4 border-l-4 border-red-600 bg-white p-3 text-sm">{error}</p>}
      <OwedList rows={owed} back="/account" />
      {stays.length === 0 ? <p className="bg-white border border-dashed border-gray-300 p-6 text-center text-gray-600">No stays yet. <Link href="/book" className="underline">Find a place</Link>.</p> : (
        <ul className="grid gap-3">{stays.map((s) => (
          <li key={s.number} className="bg-white border border-gray-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div><p className="font-semibold"><Link href={`/account/stays/${s.number}`} className="underline" data-guide="stay-open">{s.listing}</Link></p>
              <p className="text-sm text-gray-600">{dayRange(s.check_in, s.check_out)}, {s.guests} guest{s.guests === 1 ? '' : 's'}, {dollars(s.total_cents, true)}</p>
              <p className="text-sm font-medium mt-1">{STATUS_WORDS[s.status] ?? s.status}</p></div>
            {s.offer_token && s.status === 'offered' ? <Link href={`/offer/${s.offer_token}`} className="px-4 py-2 bg-[#C9A84C] text-[#0A0A0A] font-bold text-sm">Sign and pay</Link>
              : <Link href={`/account/stays/${s.number}`} className="px-4 py-2 border border-[#0A0A0A] text-sm font-medium">Open</Link>}
          </li>))}</ul>)}
      <p className="mt-6"><Link href="/saved" className="inline-flex items-center min-h-11 px-4 bg-white border border-[#0A0A0A] text-sm font-medium">Your saved places{saved.length ? ` (${saved.length})` : ''}</Link></p>
      <AppUnlockCard />
      <details className="mt-10 bg-white border border-gray-200 p-4"><summary className="font-medium cursor-pointer">Delete my account</summary>
        <p className="text-sm text-gray-700 mt-3">This removes your name, email and phone from BOOOK. Signed agreements and payment records are kept as the law requires, without your contact details. It cannot be undone, and it is refused while a stay is in progress.</p>
        <DeleteAccountForm className="mt-3 flex flex-wrap gap-2 items-end"><label className="text-sm" htmlFor="confirm">Type the word delete to confirm<input id="confirm" name="confirm" required className="block border border-gray-300 p-2 mt-1" autoComplete="off" /></label>
          <button className="px-4 py-2 border border-red-600 text-red-700 text-sm font-medium">Delete my account</button></DeleteAccountForm>
      </details>
    </div></div>
  );
}
