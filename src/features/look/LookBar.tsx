'use client';
import { useEffect, useState } from 'react';
import { dayClock } from '@/lib/clock';
import { LOOK_ONLY } from '@/lib/look';

// The bar of a look (0290): whose account it is, until when, and the way out. It stops a form before it is sent; the proxy and the
// database refuse the change as well. A form that only searches (method get) still works.
export function LookBar({ what, until, inPortal }: { what: string; until: string; inPortal?: boolean }) {
  const [said, setSaid] = useState(false);
  useEffect(() => {
    const stop = (e: SubmitEvent) => {
      const f = e.target as HTMLFormElement;
      if (f.dataset.look === 'close' || f.getAttribute('method')?.toLowerCase() === 'get') return;
      e.preventDefault(); e.stopImmediatePropagation(); setSaid(true);
    };
    window.addEventListener('submit', stop, true);   // on the window, before the page's own listeners
    // a full load on purpose: the router would keep the other person's pages it already holds
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    const over = setTimeout(() => location.assign('/staff/accounts'), Math.max(1000, Math.min(Date.parse(until) - Date.now() + 1000, 2 ** 31 - 1)));
    return () => { window.removeEventListener('submit', stop, true); clearTimeout(over); };
  }, [until]);
  return (<>
    {!inPortal && <div aria-hidden className="h-28" />}
    <section aria-label="You are looking" data-testid="look-bar" className={`${inPortal ? '' : 'fixed inset-x-0 bottom-0 z-[60]'} flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-y-4 border-[#C9A84C] bg-[#0A0A0A] px-4 py-3 text-sm text-white`}>
      <p className="min-w-0 break-words"><strong>You are looking at {what}, read only.</strong> It ends by itself: {dayClock(until)}{said && <span role="alert" className="block font-semibold text-[#C9A84C]">{LOOK_ONLY}</span>}</p>
      <form method="post" action="/staff/view-as" data-look="close"><input type="hidden" name="end" value="1" /><button className="min-h-11 bg-[#C9A84C] px-4 py-2 font-bold text-[#0A0A0A]">Close it</button></form>
    </section></>);
}
