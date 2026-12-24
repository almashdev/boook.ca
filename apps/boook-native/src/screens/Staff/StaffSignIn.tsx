import { useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';
import { staffApi, setStaffToken } from '../../api-staff';
import { Button, H1, Note, P, Screen } from '../../ui';
import { callback } from './logic';

// Staff sign-in (docs/apps/staff-signin.md). The hub sign-in and the second step happen on the site, in the phone's
// browser, exactly as on a computer. The site then opens this app with a one-time code; the app trades it, with a
// verifier that never left this phone, for a staff session kept in the Keychain. On Android the hand-off address is not
// one the app opens itself (nav/android-links.ts), so it stays in the browser until the code comes back.
export function StaffSignIn({ onDone, onBack, again = false }: { onDone: () => void; onBack?: () => void; again?: boolean }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const flow = useRef<{ verifier: string; state: string } | null>(null);
  useEffect(() => {
    async function finish(url: string | null) {
      const f = flow.current;
      if (!url || !f) return;
      const cb = callback(url, f.state);
      if (!cb) return;
      flow.current = null; setBusy(true);
      const r = await staffApi.redeem(cb.code, f.verifier);
      if (r.ok) { await setStaffToken(r.data.token); onDone(); } else { setBusy(false); setErr(r.error); }
    }
    const sub = Linking.addEventListener('url', (e) => { finish(e.url); });
    return () => sub.remove();
  }, [onDone]);
  async function start() {
    setBusy(true); setErr(null);
    const r = await staffApi.start();
    if (!r.ok) { setBusy(false); return setErr(r.error); }
    flow.current = { verifier: r.data.verifier, state: r.data.state };
    const target = again ? r.data.fresh_url : r.data.url;
    try { await Linking.openURL(target); } catch { setErr('The sign-in page could not open. Try again.'); flow.current = null; }
    setBusy(false);
  }
  return (
    <Screen>
      <H1>BOOOK staff</H1>
      <P>Staff sign in with the Almash hub and two-step sign-in, exactly as on the website. There is no password here. Your browser opens, you sign in, and you come back to this app.</P>
      {err ? <Note kind="bad">{err}</Note> : null}
      <Button title={again ? 'Sign in again' : 'Sign in as staff'} onPress={start} busy={busy} />
      {onBack ? <Button title="Back" kind="quiet" onPress={onBack} /> : null}
    </Screen>
  );
}
