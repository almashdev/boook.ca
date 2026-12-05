import Link from 'next/link';
import { accountFix } from '@/server/actions/account';
import { requireGuest } from '@/server/guest';

export const metadata = { title: 'Your profile', robots: { index: false, follow: false } };
const gold = 'px-6 py-3 bg-[#C9A84C] text-[#0A0A0A] font-bold min-h-11 touch-manipulation transition-transform duration-150 ease-in-out active:scale-[0.98]';
const field = 'block border border-gray-300 p-2 mt-1 text-base w-full bg-white';

// Who you are on BOOOK: the name on your ID (stay agreements use it) and the phone we text about check-in. The database checks both.
export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const g = await requireGuest('/account/profile');
  const sp = await searchParams;
  return (
    <div className="min-h-dvh bg-[#F5F3F0] pt-24 pb-16"><div className="container mx-auto px-4 max-w-3xl">
      <p className="text-sm mb-2"><Link href="/account" className="underline">Your account</Link> / Profile</p>
      <h1 className="text-3xl font-bold mb-2">Your profile</h1>
      <p className="text-gray-700 mb-6">Use your first and last name as they are on your photo ID. Your email, {g.email}, is how you sign in. To change it, email us from the new address.</p>
      {sp.ok && <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-white p-3 text-sm">Saved.</p>}
      {sp.error && <p role="alert" className="mb-4 border-l-4 border-red-600 bg-white p-3 text-sm">{sp.error}</p>}
      <div className="grid gap-6">
        <form action={accountFix} className="bg-white border border-gray-200 p-5 grid gap-3 max-w-md">
          <input type="hidden" name="fix" value="name" /><input type="hidden" name="back" value="/account/profile" />
          <label className="text-sm font-medium">Your name<input name="value" required defaultValue={g.name ?? ''} autoComplete="name" className={field} /></label>
          <div><button className={gold}>Save name</button></div>
        </form>
        <form action={accountFix} className="bg-white border border-gray-200 p-5 grid gap-3 max-w-md">
          <input type="hidden" name="fix" value="phone" /><input type="hidden" name="back" value="/account/profile" />
          <label className="text-sm font-medium">Mobile phone<input name="value" type="tel" required defaultValue={g.phone ?? ''} autoComplete="tel" className={field} /></label>
          <p className="text-sm text-gray-600">We text about check-in, the way in and payment problems. Never marketing unless you choose it.</p>
          <div><button className={gold}>Save phone</button></div>
        </form>
        <p className="text-sm">Also: <Link href="/account/notifications" className="underline">how we keep you posted</Link>, <Link href="/account/rewards" className="underline">your rewards</Link>.</p>
      </div></div></div>
  );
}
