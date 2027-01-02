import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Box, btn, btnLine, field, Note } from '@/features/owner/ui';
import { callBook, callCancel } from '@/server/actions/call';
import { readCall } from '@/server/calls';

export const metadata = { title: 'Pick a time for your call | BOOOK', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

// An owner or a partner picks when we call them: a day, then a time. By the private link of the email, no sign-in.
export default async function CallPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ day?: string; error?: string }> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const v = await readCall(token);
  if (!v) notFound();
  const day = v.days.find((d) => d.day === sp.day) ?? v.days[0];
  return (
    <div className="min-h-dvh bg-[#F5F3F0] pt-28 pb-16"><div className="container mx-auto px-4 max-w-2xl">
      <h1 className="text-3xl font-bold text-[#0A0A0A] mb-2">{v.title}</h1>
      <p className="text-gray-700 mb-6" data-testid="call-line">{v.line}</p>
      <Note sp={sp} />
      {v.booked && <div className="flex flex-wrap gap-3 mb-6"><a href={`/api/call-ics/${token}`} className={btn}>Add to my calendar</a>
        <form action={callCancel}><input type="hidden" name="token" value={token} /><button className={btnLine}>Cancel the call</button></form></div>}
      {v.note && <p className="text-gray-700">{v.note}</p>}
      {day && <Box title={v.booked ? 'Move it to another time' : 'Open times'} id="times">
        <nav aria-label="Days" className="flex flex-wrap gap-2 mb-5">{v.days.map((d) => <Link key={d.day} href={`/call/${token}?day=${d.day}#times`} scroll={false} aria-current={d.day === day.day ? 'true' : undefined}
          className={`inline-flex items-center min-h-11 px-3 border text-sm ${d.day === day.day ? 'bg-[#0A0A0A] border-[#0A0A0A] text-white font-semibold' : 'bg-white border-gray-300 text-[#0A0A0A]'}`}>{d.label}</Link>)}</nav>
        <form action={callBook}><input type="hidden" name="token" value={token} /><input type="hidden" name="day" value={day.day} />
          {v.ask_phone && <label className="block text-sm font-medium mb-4">The phone number we call<input name="phone" type="tel" required autoComplete="tel" maxLength={40} className={field} /></label>}
          <p className="text-sm text-gray-700 mb-2">{day.label}, Toronto time. Press a time to book it.</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{day.times.map((t) => <button key={t.at} name="slot" value={t.at} className={btnLine}>{t.label}</button>)}</div></form>
      </Box>}
    </div></div>
  );
}
