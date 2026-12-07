import { useState } from 'react';
import { Text } from 'react-native';
import { Button, Card, P, useTheme } from '../../ui';
import { account } from './store';
import { PullList, useLoad, useNav } from './common';
import { PULL, day } from './logic';

// Every notice we send is kept here as well as emailed. Urgent ones are also texted to the phone in your profile.
export function OwnerUpdates() {
  const { c } = useTheme(); const { ext } = useNav(); const l = useLoad(() => account.ownerUpdates()); const [unread, setUnread] = useState(false);
  const rows = l.data && unread ? l.data.filter((n) => !n.read) : l.data; const anyUnread = !!l.data?.some((n) => !n.read);
  return (
    <PullList rows={rows} loading={l.loading} keyOf={(n) => String(n.id)} text={(n) => `${n.title} ${n.body}`} actions={PULL.updates} onAction={(id) => id === 'unread' && setUnread((v) => !v)} onRefresh={l.reload}
      emptyTitle="No updates yet" emptyBody="Everything we told you shows here, newest first."
      header={<><Text accessibilityRole="header" style={{ fontSize: 26, fontWeight: '700', color: c.text }}>Updates</Text><P quiet>Everything we told you, newest first. We email every update; the urgent ones also come by text.</P>
        {anyUnread ? <Button kind="quiet" title="Mark all as read" onPress={async () => { await account.ownerRead(); await l.reload(); }} /> : null}{l.err ? <P>{l.err}</P> : null}</>}
      render={(n) => (
        <Card onPress={n.url ? () => ext.open(n.url!) : undefined}>
          <Text style={{ fontSize: 16, fontWeight: n.read ? '500' : '700', color: c.text }}>{`${n.title}${n.urgent ? ' (urgent)' : ''}`}</Text><P quiet>{n.body}</P><P quiet>{day(n.at)}</P>
        </Card>)} />
  );
}
