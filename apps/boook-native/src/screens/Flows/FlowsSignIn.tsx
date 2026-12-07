import { useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { Button, Card, Field, H1, P, Screen } from '../../ui';
import { Callout } from './parts';
import { api } from '../../session';

// /account/sign-in: type the email address, get a link that signs you in. No password. The words are the site's.
export function FlowsSignIn({ next, deleted, error }: { next?: string; deleted?: string; error?: string }) {
  const owner = (next ?? '').startsWith('/owner');
  const [email, setEmail] = useState(''); const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false); const [problem, setProblem] = useState(error ?? '');
  async function go() {
    if (!email.trim()) { setProblem('Type the email address you used for your stay.'); return; }
    setBusy(true); setProblem('');
    const r = await api.start(email.trim());
    setBusy(false);
    if (r.ok) setSent(true); else setProblem(r.error);
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <H1>{owner ? 'Your owner account' : 'Your stays'}</H1>
        <P quiet>{owner ? 'Type the email address of your owner account. We send you a link that signs you in. No password.' : 'Type the email address you used for your stay. We send you a link that signs you in. No password.'}</P>
        {problem ? <Callout kind="bad">{problem}</Callout> : null}
        {deleted ? <Callout>Your account is deleted.</Callout> : null}
        {sent ? <Callout>If that address has an account with us, a sign-in link is on its way. It works once, for 30 minutes.</Callout> : (
          <Card>
            <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" inputMode="email" enterKeyHint="send" onSubmitEditing={go} />
            <Button busy={busy} title="Email me a sign-in link" onPress={go} />
          </Card>)}
      </Screen>
    </KeyboardAvoidingView>
  );
}
