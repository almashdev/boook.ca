'use client';
import { useState } from 'react';
import { recoverInBrowser } from '@/lib/client-error/recover.ts';
import { REFUSED_DIGEST } from '@/lib/db/refused';

// The panel a portal page shows when it could not be drawn: the menu stays, so the person can go on. A page the database
// refused for this role is not a crash and says so in plain words.
export function PortalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const refused = error.digest === REFUSED_DIGEST;
  const [reloading] = useState(() => !refused && recoverInBrowser(error));
  if (refused) return (
    <section data-testid="refused-panel" className="bg-[var(--bg)] border border-[var(--line)] p-6 max-w-xl">
      <h1 className="text-2xl font-bold mb-2">This page is not open to you</h1>
      <p className="text-sm">Your role does not open it, or your sign-in needs its second step again. Pick another page from the menu, or ask an Admin.</p>
    </section>);
  return (
    <section data-testid="error-panel" className="bg-[var(--bg)] border border-[var(--line)] p-6 max-w-xl">
      <div role={reloading ? 'status' : 'alert'}>
        <h1 className="text-2xl font-bold mb-2">{reloading ? 'Loading the latest version' : 'This page did not load'}</h1>
        <p className="text-sm mb-4">{reloading ? 'One moment, the page reloads by itself.' : 'It is not something you did, and our team has been told. Try again; the menu still works. If it happens twice, press Report a bug at the top.'}</p>
        {reloading ? null : <button onClick={reset} className="btn btn--primary rounded-none! px-4 py-2 min-h-11 bg-[var(--black)] text-[var(--white)] text-sm font-medium">Try again</button>}
      </div>
    </section>
  );
}
