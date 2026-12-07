import { Button, H1, P, Screen } from '../../ui';
import { useNav } from './common';

// A guest who is not an owner is told how to become one (site: /owner/not-yet).
export function OwnerNotYet({ email }: { email?: string }) {
  const { ext } = useNav();
  return (
    <Screen>
      <H1>No owner account for this address</H1>
      <P>{`${email ? `You are signed in as ${email}, which is not an owner account yet.` : 'You are not signed in.'} Owner accounts are made by our team after a short call about your property.`}</P>
      <P>Apply on list your property, or sign in with the email address we made your owner account with.</P>
      <Button kind="accent" title="List your property" onPress={() => ext.open('/list-your-property')} />
      <Button kind="quiet" title="Sign out" onPress={ext.signOut} />
    </Screen>
  );
}
