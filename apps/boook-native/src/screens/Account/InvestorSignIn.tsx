import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { Button, Field, H1, P, Screen } from '../../ui';
import { account, setInvestorToken } from './store';
import { useAction, useMsg } from './common';

// The investor portal's sign-in: a one-time link emailed to the address on the invitation. No password. On this phone the
// link opens the app and is traded for a 14-day session kept in the Keychain or Keystore.
export function InvestorSignIn({ link, done }: { link?: string | null; done: () => void }) {
  const [email, setEmail] = useState(''); const [m, setM, note] = useMsg(); const { busy, run } = useAction(setM);
  useEffect(() => {
    if (!link) return;
    run(async () => { const r = await account.investorLink(link); if (r.ok) await setInvestorToken(r.data.token); return r; }, 'Signed in.', done);
  }, [link]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <H1>BOOOK investor portal</H1>
        <Field label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" maxLength={254} />
        <P quiet>No password: each sign-in is a one-time link sent to the address on your invitation. It works once, for 30 minutes.</P>{note}
        <Button kind="accent" title="Email me a sign-in link" busy={busy} onPress={() => { if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setM({ kind: 'bad', text: 'Enter the email address your invitation went to.' });
          return run(() => account.investorStart(email.trim()), 'If that address belongs to an investor, a sign-in link is on its way. It works once, for 30 minutes.'); }} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
