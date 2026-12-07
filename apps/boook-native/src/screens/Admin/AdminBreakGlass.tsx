import { useState } from 'react';
import type { AdminApi } from '../../api-admin';
import { Button, Field, H1, Note, P, Screen, Skeleton, useLoad } from './kit';

// /break-glass: the owner's emergency sign-in, only while the Almash hub cannot be reached. The server runs the same
// checks as the site (hub down, ten tries an hour, the account lock, password and six-digit code) and records every
// use. The session it gives lasts 30 minutes.
export function BreakGlass({ api, onSignedIn, setToken, toStaffSignIn }: { api: AdminApi; onSignedIn: () => void; setToken: (t: string) => Promise<void>; toStaffSignIn: () => void }) {
  const { data, err, reload, loading } = useLoad(api.breakGlassStatus);
  const [password, setPassword] = useState(''); const [code, setCode] = useState('');
  const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true); setMsg(null);
    const r = await api.breakGlassSignIn(password, code);
    setBusy(false);
    if (!r.ok) return setMsg(r.error);
    await setToken(r.data.token); setPassword(''); setCode(''); onSignedIn();
  }
  if (loading) return <Screen><H1>Emergency sign-in</H1><Skeleton lines={3} /></Screen>;
  if (!data) return <Screen><H1>Emergency sign-in</H1><Note kind="bad">{err?.error ?? 'No connection. Check your signal and try again.'}</Note><Button kind="quiet" title="Try again" onPress={reload} /></Screen>;
  return (
    <Screen>
      <H1>Emergency sign-in</H1>
      {data.hub_up ? (<><P>The hub is working. Sign in there.</P><Button title="Staff sign-in" onPress={toStaffSignIn} /></>) : (<>
        <P quiet>For the owner, while the Almash hub cannot be reached. Every use is recorded and alerts the Admins.</P>
        {msg ? <Note kind="bad">{msg}</Note> : null}
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" autoCapitalize="none" />
        <Field label="Six-digit code" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={7} />
        <Button title="Sign in" onPress={go} busy={busy} disabled={!password || code.replace(/\s/g, '').length < 6} />
      </>)}
    </Screen>
  );
}
