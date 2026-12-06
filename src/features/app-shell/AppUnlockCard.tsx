'use client';
import { useEffect, useState } from 'react';
import { authenticate, biometry, haptic, prefGet, prefSet } from '@/lib/native/bridge';
import { UNLOCK_KEY } from './unlock';

// Face ID or fingerprint unlock, on the account page in the store app only: once on, the app asks for it
// when it opens and when it comes back after 5 minutes (AppShell). Hidden in a browser and on a phone without
// Face ID, Touch ID or a fingerprint set up. Turning it on asks once, so the person knows it works.
export function AppUnlockCard({ className = 'mt-6 bg-white border border-gray-200 p-4' }: { className?: string }) {
  const [bio, setBio] = useState<{ label: string } | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const b = await biometry();
      const v = await prefGet(UNLOCK_KEY);
      if (live) { setBio(b); setOn(v === '1'); }
    })();
    return () => { live = false; };
  }, []);
  if (!bio) return null;

  const toggle = async (next: boolean) => {
    setBusy(true); setMsg(null);
    try {
      if (next && !(await authenticate(`Use ${bio.label} to open BOOOK`))) { setMsg(`${bio.label} did not confirm. Unlock stays off.`); return; }
      await prefSet(UNLOCK_KEY, next ? '1' : null);
      setOn(next); haptic(next ? 'success' : 'light');
      setMsg(next ? `On. BOOOK asks for ${bio.label} when it opens.` : 'Off.');
    } finally { setBusy(false); }
  };

  return (
    <section className={`${className} app-only`} aria-labelledby="au-title" data-testid="app-unlock-card">
      <h2 className="font-medium mb-2" id="au-title">App lock</h2>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" role="switch" checked={on} disabled={busy} onChange={(e) => void toggle(e.target.checked)} data-testid="app-unlock-switch" className="switch mt-1" />
        <span><span className="font-medium block">Unlock with {bio.label}</span><span className="text-gray-600">Asked when the app opens and after 5 minutes away. On this phone only.</span></span>
      </label>
      {msg && <p className="text-sm text-gray-600 mt-2" role="status">{msg}</p>}
    </section>
  );
}
