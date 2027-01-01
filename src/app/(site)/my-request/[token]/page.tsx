import Link from 'next/link';
import { notFound } from 'next/navigation';
import { dollars } from '@/lib/money';
import { day } from '@/lib/dates';
import { torontoToday } from '@/lib/toronto-day';
import { datesPassed, estimateWords, PASSED } from '@/features/site/stay-words';
import { myRequest, settings } from '@/server/public';

export const metadata = { title: 'My stay request | BOOOK', robots: { index: false, follow: false } };
const WORDS: Record<string, [string, string]> = {
  requested: ['We are checking the calendar', 'Nothing is charged at this step. We reply by email.'],
  needs_info: ['We need one more thing from you', 'Reply to our email with the answer and we carry on.'],
  offered: ['Your offer is ready', 'Read the price, sign the stay agreement and pay on one page.'],
  accepted: ['Signed: payment is next', 'Pay the total to confirm your stay.'],
  confirmed: ['Your stay is confirmed', 'The address and how to get in arrive by email before check-in.'],
  checked_in: ['You are checked in', 'Enjoy your stay. Write or call if you need anything.'],
  checked_out: ['You have checked out', 'Thank you for staying with us.'],
  declined: ['These dates are taken', 'Reply with other dates, or browse similar places.'],
  cancelled: ['This request is cancelled', 'Nothing was charged. You are welcome back any time.'],
  completed: ['This stay is complete', 'Thank you for staying with us.']
};
type Req = { number: string; status: string; check_in: string; check_out: string; guests: number; estimate_cents: number; staff_reply: string | null; offer_token: string | null; listing: { title: string; slug: string; location: string } };

// The guest's own view of a request, by the private link in the email. No sign-in, no staff notes, no exact address.
export default async function MyRequestPage({ params }: { params: Promise<{ token: string }> }) {
  const r = (await myRequest((await params).token).catch(() => null)) as Req | null;
  if (!r) notFound();
  const s = await settings();
  const past = datesPassed(r, torontoToday());
  const [title, line] = past ? [PASSED.title, r.status === 'accepted' ? PASSED.signed : PASSED.open] : WORDS[r.status] ?? WORDS.requested!;
  return (
    <div className="min-h-dvh bg-white pt-28 pb-16">
      <div className="container mx-auto px-6 max-w-2xl">
        <p className="text-sm text-gray-500 mb-2">Stay request {r.number}</p>
        <h1 className="text-3xl md:text-4xl font-bold text-[#0A0A0A] mb-3">{title}</h1>
        <p className="text-lg text-gray-700 mb-8">{line} {r.status === 'requested' && s.reply_promise ? `${s.reply_promise}.` : ''}</p>
        {r.staff_reply && <div className="mb-8 bg-[#F5F3F0] border-l-4 border-[#C9A84C] p-4"><h2 className="font-semibold mb-1">Message from our team</h2><p className="whitespace-pre-line text-gray-700">{r.staff_reply}</p></div>}
        {r.offer_token && !past && ['offered', 'accepted'].includes(r.status) && <p className="mb-8"><Link href={`/offer/${r.offer_token}`} className="inline-block px-6 py-3 bg-[#C9A84C] text-[#0A0A0A] font-bold">{r.status === 'offered' ? 'See the offer, sign and pay' : 'Pay to confirm'}</Link></p>}
        {['confirmed', 'checked_in'].includes(r.status) && <p className="mb-8"><Link href="/account/sign-in" className="inline-block px-6 py-3 bg-[#0A0A0A] text-white font-medium">Sign in to see your stay</Link></p>}
        <h2 className="text-xl font-bold text-[#0A0A0A] mb-3">Your request</h2>
        <dl className="border-t border-gray-200 mb-8">
          {([['Place', r.listing.title], ['Area', r.listing.location], ['Check-in', day(r.check_in)], ['Check-out', day(r.check_out)], ['Guests', String(r.guests)], estimateWords(r.status, dollars(r.estimate_cents))] as Array<[string, string]>)
            .map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-gray-200 py-3"><dt className="text-gray-500">{k}</dt><dd className="font-medium text-right">{v}</dd></div>)}
        </dl>
        <p className="flex flex-wrap gap-3"><Link href={`/book/${r.listing.slug}`} className="px-6 py-3 bg-[#0A0A0A] text-white font-medium">See the place</Link><a href={`mailto:${s.contact_email}?subject=${encodeURIComponent(`Stay request ${r.number}`)}`} className="px-6 py-3 border border-[#0A0A0A] font-medium">Email us about it</a></p>
      </div>
    </div>
  );
}
