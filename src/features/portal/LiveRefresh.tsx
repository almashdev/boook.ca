'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AlertSound } from '@almash/kit/fx';
import { poller } from '@almash/kit/live';

// Lists and detail pages update without a reload: every 10 seconds (once a minute when idle, never in a hidden tab)
// the page asks for one short stamp of the live topics and refreshes its data only when the stamp changed. A form
// being typed in is never refreshed away. The same answer carries how many requests, chats and leads wait for this person:
// a soft sound plays when that goes up (the sound button in the header turns it off for this browser).
export function LiveRefresh() {
  const router = useRouter(), visitors = usePathname() === '/staff/visitors';   // only that page asks about visits
  const last = useRef<string | null>(null);
  const [waiting, setWaiting] = useState<number | null>(null);
  useEffect(() => {
    last.current = null;
    const due = poller(10_000);
    const id = window.setInterval(async () => {
      if (!due()) return;
      try {
        const r = await fetch(visitors ? '/api/live?on=visitors' : '/api/live', { cache: 'no-store' });
        if (!r.ok || document.querySelector('[data-testid="error-panel"]')) return; // a failing page is not sent back to a busy server every turn
        const { state, waiting: n } = (await r.json()) as { state: string; waiting: number | null };
        if (typeof n === 'number') setWaiting(n);
        const el = document.activeElement;
        if (el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return; // the change is read again on the next turn
        if (last.current !== null && last.current !== state) router.refresh();
        last.current = state;
      } catch { /* offline: the next turn tries again */ }
    }, 5_000);
    return () => window.clearInterval(id);
  }, [router, visitors]);
  return waiting === null ? null : <AlertSound count={waiting} />;
}
