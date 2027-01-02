import { notFound } from 'next/navigation';
import { invoiceLead, invoiceRows, invoiceTitle, SAID } from '@/lib/invoice';
import { invoiceSaid } from '@/server/actions/guest';
import { invoicePage } from '@/server/invoices';

export const metadata = { title: 'Your BOOOK invoice', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

// An invoice or a gift card order, by its private link (0280): what it is for, and how to pay what is open. Finance records the money.
export default async function InvoicePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string; ordered?: string }> }) {
  const { token } = await params, sp = await searchParams, v = await invoicePage(token);
  if (!v) notFound();
  return (
    <div className="min-h-dvh bg-[#F5F3F0] pt-24 pb-16"><div className="container mx-auto px-4 max-w-3xl">
      <p className="text-sm text-gray-600 mb-1">{v.number}</p>
      <h1 className="text-3xl md:text-4xl font-bold text-[#0A0A0A] mb-2">{invoiceTitle(v)}</h1>
      <p className="text-gray-700 mb-6">{invoiceLead(v)}</p>
      {sp.error && <p role="alert" className="mb-4 border-l-4 border-red-600 bg-white p-3 text-sm">{sp.error}</p>}
      {sp.ordered && v.open_cents > 0 && <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-white p-3 text-sm"><strong>Your gift card is ordered.</strong> It starts to work when your payment is in. We sent this page to your email too.</p>}
      <section className="bg-white border border-gray-200 p-5 mb-6" aria-labelledby="lines">
        <h2 id="lines" className="text-xl font-bold mb-3">What it is for</h2>
        <dl className="text-sm divide-y divide-gray-100">{invoiceRows(v).map(([k, a], i) => <div key={`${k}${i}`} className="py-2 flex justify-between gap-4"><dt className={`min-w-0 break-words ${i >= v.lines.length ? 'font-bold' : ''}`}>{k}</dt><dd className="font-medium whitespace-nowrap">{a}</dd></div>)}</dl>
        {v.note && <p className="mt-3 bg-[#F5F3F0] border-l-4 border-[#C9A84C] p-3 text-sm whitespace-pre-line">{v.note}</p>}
      </section>
      {v.open_cents > 0 && <section className="bg-white border border-[#0A0A0A] p-5 grid gap-3" aria-labelledby="pay-h" data-testid="invoice-pay">
        <h2 id="pay-h" className="text-xl font-bold">Pay by Interac e-Transfer</h2>
        {v.steps ? <><ol className="list-decimal pl-5 text-sm grid gap-1">{v.steps.map((x) => <li key={x}>{x}</li>)}</ol>
          {v.said_at ? <p className="text-sm font-medium" role="status">{SAID}</p>
            : <form action={invoiceSaid}><input type="hidden" name="token" value={token} /><button className="px-6 py-3 min-h-11 bg-[#0A0A0A] text-white font-medium">I sent the e-Transfer</button></form>}</>
          : <p className="text-sm">Write to <a className="underline" href={`mailto:${v.help}`}>{v.help}</a> with {v.number} and we will send you a way to pay.</p>}
      </section>}
      <p className="text-sm text-gray-600 mt-6">Is something not right? Write to <a className="underline" href={`mailto:${v.help}`}>{v.help}</a>.</p>
    </div></div>
  );
}
