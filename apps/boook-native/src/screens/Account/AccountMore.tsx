import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { api, biometricOn, setBiometric, setToken } from '../../session';
import { turnOffAlerts, turnOnAlerts } from '../../push';
import { Button, P, Screen, H1, useTheme } from '../../ui';
import { space } from '../../theme';
import { Section, useMsg, useNav } from './common';

// The account's "More": your profile, notifications, rewards, phone alerts, unlock and sign out.
export function AccountMore() {
  const { c } = useTheme(); const { go, ext } = useNav(); const [bio, setBio] = useState(false); const [m, setM, note] = useMsg();
  useEffect(() => { biometricOn().then(setBio); }, []);
  return (
    <Screen>
      <H1>Your account</H1>
      <Section>
        <Button kind="quiet" title="Your profile" onPress={() => go({ portal: 'guest', screen: 'profile' })} />
        <Button kind="quiet" title="How we keep you posted" onPress={() => go({ portal: 'guest', screen: 'notifications' })} />
        <Button kind="quiet" title="Your rewards" onPress={() => go({ portal: 'guest', screen: 'rewards' })} />
        <Button kind="quiet" title="Your listings" onPress={() => ext.open('/account/listings')} />
        <Button kind="quiet" title="Investor portal" onPress={() => go({ portal: 'investor', screen: 'home' })} />
      </Section>
      <Section title="Phone alerts">
        <Button title="Turn alerts on" onPress={async () => { const r = await turnOnAlerts(); setM({ kind: r.ok ? 'ok' : 'bad', text: r.message }); }} />
        <Button kind="quiet" title="Stop alerts on this phone" onPress={async () => { await turnOffAlerts(); setM({ kind: 'ok', text: 'Alerts are off for this phone.' }); }} />
        {m ? note : null}
      </Section>
      <Section>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
          <Text style={{ flex: 1, fontSize: 16, color: c.text }}>Unlock with Face ID or fingerprint</Text>
          <Switch value={bio} onValueChange={async (v) => { if (await setBiometric(v)) setBio(v); }} accessibilityLabel="Unlock with Face ID or fingerprint" />
        </View>
      </Section>
      <Section>
        <Button kind="quiet" title="Privacy" onPress={() => ext.open('/privacy')} /><Button kind="quiet" title="Terms" onPress={() => ext.open('/terms')} /><Button kind="quiet" title="Help" onPress={() => ext.open('/faq')} />
        <Button kind="quiet" title="Sign out" onPress={async () => { await api.signOut(); await setToken(null); ext.signOut(); }} />
        <P quiet>Delete my account is in Your profile.</P>
      </Section>
    </Screen>
  );
}
