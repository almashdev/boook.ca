import { useState } from 'react';
import { WebBrowserResultType, openAuthSessionAsync } from 'expo-web-browser';
import { staffApi, setStaffToken } from '../../api-staff';
import { Button, H1, Note, P, Screen } from '../../ui';
import { callback } from './logic';

// Staff sign-in (docs/apps/staff-signin.md). The hub sign-in and the second step happen on the site, in the phone's own
// sign-in window, exactly as on a computer. The site then hands this app a one-time code; the app trades it, with a
// verifier that never left this phone, for a staff session kept in the Keychain. The sign-in window (not a plain link)
// matters on Android: a plain boook.ca link would open this app again instead of the browser.
export function StaffSignIn({ onDone, onBack, again = false }: { onDone: () => void; onBack?: () => void; again?: boolean }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  async function start() {
    setBusy(true); setErr(null);
    const stop = (words: string | null) => { setBusy(false); setErr(words); };
    const r = await staffApi.start();
    if (!r.ok) return stop(r.error);
    try {
      const w = await openAuthSessionAsync(again ? r.data.fresh_url : r.data.url, 'boook://staff-signin');
      if (w.type !== 'success') return stop(w.type === WebBrowserResultType.CANCEL || w.type === WebBrowserResultType.DISMISS ? null : 'The sign-in page could not open. Try again.');
      const cb = callback(w.url, r.data.state);
      if (!cb) return stop('That sign-in did not match this phone. Start again.');
      const s = await staffApi.redeem(cb.code, r.data.verifier);
      if (!s.ok) return stop(s.error);
      await setStaffToken(s.data.token); onDone();
    } catch { stop('The sign-in page could not open. Try again.'); }
  }
  return (
    <Screen>
      <H1>BOOOK staff</H1>
      <P>Staff sign in with the Almash hub and two-step sign-in, exactly as on the website. There is no password here. A sign-in window opens, you sign in, and you come back to this app.</P>
      {err ? <Note kind="bad">{err}</Note> : null}
      <Button title={again ? 'Sign in again' : 'Sign in as staff'} onPress={start} busy={busy} />
      {onBack ? <Button title="Back" kind="quiet" onPress={onBack} /> : null}
    </Screen>
  );
}
