import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AlmashSignInButton } from '@almash/kit/customer-login/button';
import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { signInLink } from '@/server/actions/guest';
import { almashLoginOn, almashNotice } from '@/server/almash-login';
import { currentGuest } from '@/server/guest';

export const metadata = { title: 'Sign in to your stays', robots: { index: false, follow: false } };
export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string; sent?: string; next?: string; deleted?: string; almash?: string }> }) {
  const sp = await searchParams;
  const owner = (sp.next ?? '').startsWith('/owner');
  if (await currentGuest()) redirect(owner ? sp.next! : '/account');
  const notice = almashNotice(sp.almash), almash = !sp.sent && (await almashLoginOn());
  return (
    <div className="min-h-dvh bg-[#F5F3F0] pt-24 pb-16"><div className="container mx-auto px-4 max-w-md">
      <h1 className="text-3xl font-bold text-[#0A0A0A] mb-2">{owner ? 'Your owner account' : 'Your stays'}</h1>
      <p className="text-gray-700 mb-6">{owner ? 'Type the email address of your owner account. We send you a link that signs you in. No password.' : 'Type the email address you used for your stay. We send you a link that signs you in. No password.'}</p>
      {sp.error && <p role="alert" className="mb-4 border-l-4 border-red-600 bg-white p-3 text-sm">{sp.error}</p>}
      {notice && <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-white p-3 text-sm">{notice}</p>}
      {sp.deleted && <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-white p-3 text-sm">Your account is deleted.</p>}
      {sp.sent ? <div role="status" className="border-l-4 border-[#C9A84C] bg-white p-4"><p>If that address has an account with us, a sign-in link is on its way. It works once, for 30 minutes.</p>
        <p className="mt-2 text-sm">Nothing after a few minutes? Look in spam, or <Link href={`/account/sign-in${sp.next ? `?next=${encodeURIComponent(sp.next)}` : ''}`} className="underline">type the address again</Link>.</p></div> : (
        <form action={signInLink} className="grid gap-3 bg-white border border-gray-200 p-5">
          <input type="hidden" name="next" value={sp.next ?? ''} />
          <label className="text-sm font-medium" htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" className="border border-gray-300 p-3" />
          <AppleRelayNote inputId="email" className="text-sm text-gray-600" />
          <button className="py-3 bg-[#0A0A0A] text-white font-medium">Email me a sign-in link</button>
        </form>)}
      {almash && <div className="mt-5 border-t border-gray-300 pt-5">
        <AlmashSignInButton next={sp.next} className="flex min-h-12 items-center justify-center border border-[#0A0A0A] bg-white px-4 text-center font-medium text-[#0A0A0A]" />
        <p className="mt-2 text-sm text-gray-700">One login for every Almash brand. BOOOK gets your email address and nothing else.</p>
      </div>}
    </div></div>
  );
}
