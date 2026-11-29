'use client';
import { useState } from 'react';
import { recoverInBrowser } from '@/lib/client-error/recover.ts';

// The error page says whose problem it is: ours. What the visitor typed in a form on the page before is not lost by
// going back. A page of an older deploy or a busy server reloads once by itself (the reference platform's Release 46).
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [reloading] = useState(() => recoverInBrowser(error));
  return (
    <main data-testid="error-panel" className="min-h-[60vh] grid place-items-center p-6 text-center">
      <div role={reloading ? 'status' : undefined}>
        <h1 className="text-3xl font-bold mb-2">{reloading ? 'Loading the latest version' : 'Something went wrong on our side'}</h1>
        <p className="text-gray-600 mb-6">{reloading ? 'One moment, the page reloads by itself.' : 'It is not something you did. Try again, and if it happens twice, write to us and we will sort it out.'}</p>
        {reloading ? null : <button onClick={reset} className="px-6 py-3 bg-[#0A0A0A] text-white font-medium">Try again</button>}
      </div>
    </main>
  );
}
