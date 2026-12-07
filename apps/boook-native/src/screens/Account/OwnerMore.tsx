import { Button, H1, Screen } from '../../ui';
import { api, setToken } from '../../session';
import { Section, useNav } from './common';

// The owner portal's "More": documents, updates, profile, a new property, sign out.
export function OwnerMore({ unread = 0 }: { unread?: number }) {
  const { go, ext } = useNav();
  return (
    <Screen>
      <H1>Owner account</H1>
      <Section>
        <Button kind="quiet" title="Documents" onPress={() => go({ portal: 'owner', screen: 'documents' })} />
        <Button kind="quiet" title={`Updates${unread > 0 ? ` (${unread})` : ''}`} onPress={() => go({ portal: 'owner', screen: 'updates' })} />
        <Button kind="quiet" title="Profile" onPress={() => go({ portal: 'owner', screen: 'profile' })} />
        <Button kind="quiet" title="Add a property" onPress={() => go({ portal: 'owner', screen: 'new' })} />
        <Button kind="quiet" title="Your stays as a guest" onPress={() => go({ portal: 'guest', screen: 'stays' })} />
        <Button kind="quiet" title="Sign out" onPress={async () => { await api.signOut(); await setToken(null); ext.signOut(); }} />
      </Section>
    </Screen>
  );
}
