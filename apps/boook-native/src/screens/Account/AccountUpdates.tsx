import { useState } from 'react';
import { Text } from 'react-native';
import { account } from './store';
import { Card, P, useTheme } from '../../ui';
import { PullList, useLoad, useNav } from './common';
import { PULL, day } from './logic';

// "Your updates": every email we send about a stay is kept here too. Urgent ones also come by text.
export function AccountUpdates() {
  const { c } = useTheme(); const { go, ext } = useNav();
  const l = useLoad(() => account.updates()); const [unread, setUnread] = useState(false);
  const rows = l.data && unread ? l.data.filter((n) => !n.read) : l.data;
  return (
    <PullList rows={rows} loading={l.loading} keyOf={(n) => String(n.id)} text={(n) => `${n.title} ${n.body}`} actions={PULL.updates} onAction={(id) => id === 'unread' && setUnread((v) => !v)} onRefresh={l.reload}
      emptyTitle="No updates yet" emptyBody="Offers, bookings, check-in details and payouts show here as they happen."
      header={<><Text accessibilityRole="header" style={{ fontSize: 26, fontWeight: '700', color: c.text }}>Your updates</Text><P quiet>Everything we told you about your stays, newest first. Urgent ones, like a payment that did not go through, also come by text.</P>{l.err ? <P>{l.err}</P> : null}</>}
      render={(n) => (
        <Card onPress={() => { const m = /\/account\/stays\/(BK-\d{4,9})/.exec(n.url ?? ''); if (m) go({ portal: 'guest', screen: 'stay', number: m[1]! }); else if (n.url) ext.open(n.url); }}>
          <Text style={{ fontSize: 16, fontWeight: n.read ? '500' : '700', color: c.text }}>{n.title}</Text>{n.body ? <P quiet>{n.body}</P> : null}<P quiet>{day(n.at)}</P>
        </Card>)} />
  );
}
