import Link from 'next/link';
import { EMAIL_DONE } from '@/lib/email-change';
import { rpc } from '@/lib/db/repo';
import { emailConfirm } from '@/server/actions/account';

export const metadata = { title: 'Confirm your email | BOOOK', robots: { index: false, follow: false }, referrer: 'no-referrer' as const };
export const dynamic = 'force-dynamic';
// The link of a change of sign-in email (0291). Opening it changes nothing (mail programs open links by themselves): the button confirms.
export default async function EmailChangePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ state?: string; error?: string }> }) {
  const { token } = await params, sp = await searchParams, known = Object.hasOwn(EMAIL_DONE, sp.state ?? '') ? EMAIL_DONE[sp.state as keyof typeof EMAIL_DONE] : null;
  const x = !known && /^[a-f0-9]{64}$/.test(token) ? await rpc<{ side: 'old' | 'new'; email: string; done: boolean } | null>('email_change_look', { p_token: token }).catch(() => null) : null;
  const w = known ?? (!x ? ['This link has ended', 'It works for one day and once. Ask for a new one on your profile.'] : x.done ? EMAIL_DONE[x.side === 'old' ? 'wait_new' : 'wait_old'] : x.side === 'old' ? ['Change your sign-in email?', `You asked to sign in with ${x.email} from now on. If that was not you, close this page: nothing changes.`] : ['Is this your address?', `Confirm that you want to sign in to BOOOK with ${x.email}. If that was not you, close this page: nothing changes.`]);
  return (<div className="min-h-dvh bg-white pt-28 pb-16"><div className="container mx-auto max-w-xl px-6">
    <h1 className="mb-3 text-3xl font-bold text-[#0A0A0A]">{w[0]}</h1><p className="mb-8 text-lg break-words text-gray-700">{w[1]}</p>
    {sp.error && <p role="alert" className="mb-4 border-l-4 border-red-600 p-3 text-sm">{sp.error}</p>}
    {x && !x.done ? <form action={emailConfirm}><input type="hidden" name="token" value={token} /><button className="min-h-11 bg-[#C9A84C] px-6 py-3 font-bold text-[#0A0A0A]">Yes, confirm</button></form>
      : <Link href="/account/profile" className="inline-block bg-[#0A0A0A] px-6 py-3 font-medium text-white">{sp.state === 'done' ? 'Sign in' : 'Your profile'}</Link>}
  </div></div>);
}
