import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import * as Linking from 'expo-linking';
import { Button, Field, H1, Note, P, Screen, success } from '../ui';
import { api, goNext, setToken } from '../session';

// Sign-in is the same as on the site: an emailed link. On this phone the link opens the app (a universal link on
// boook.ca/account-link/...), which trades it for a session kept in the Keychain or Keystore.
export function SignIn({ onDone, link }: { onDone: () => void; link?: string | null }) {
  const [email, setEmail] = useState(''); const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  async function use(url: string) {
    setBusy(true);
    const r = await api.link(url);
    setBusy(false);
    if (!r.ok) { setMsg({ kind: 'bad', text: r.error }); return; }
    const next = Linking.parse(url).queryParams?.next;
    goNext(typeof next === 'string' ? next : null);
    await setToken(r.data.token); success(); onDone();
  }
  useEffect(() => {
    if (link) Promise.resolve().then(() => use(link));
    const s = Linking.addEventListener('url', ({ url }) => { if (url.includes('/account-link/')) use(url); });
    return () => s.remove();
  }, [link]); // eslint-disable-line react-hooks/exhaustive-deps
  async function go() {
    if (!email.trim()) { setMsg({ kind: 'bad', text: 'Add the email address you used for your stay.' }); return; }
    setBusy(true); setMsg(null);
    const r = await api.start(email.trim());
    setBusy(false);
    setMsg(r.ok ? { kind: 'ok', text: 'Check your email and tap the link on this phone. It works once, for 30 minutes.' } : { kind: 'bad', text: r.error });
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <H1>Sign in to BOOOK</H1>
        <P quiet>Your stays, check-in details and messages, or your property and payouts if you are an owner.</P>
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" inputMode="email" enterKeyHint="send" onSubmitEditing={go} />
        {msg ? <Note kind={msg.kind}>{msg.text}</Note> : null}
        <Button title="Email me a sign-in link" onPress={go} busy={busy} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
