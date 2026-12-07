import { Text } from 'react-native';
import { Card, P, useTheme } from '../../ui';
import { account } from './store';
import { PullList, useLoad, useNav } from './common';
import { OWNER_WORDS, PULL, day, money, month, plural } from './logic';

// One statement a month, checked by our Finance team before it is sent.
export function OwnerStatements() {
  const { c } = useTheme(); const { go } = useNav(); const l = useLoad(() => account.statements());
  return (
    <PullList rows={l.data} loading={l.loading} keyOf={(r) => r.id} text={(r) => month(r.period)} actions={PULL.statements} onRefresh={l.reload}
      emptyTitle="No statements yet" emptyBody="Your first statement arrives early in the month after your first stay ends."
      header={<><Text accessibilityRole="header" style={{ fontSize: 26, fontWeight: '700', color: c.text }}>Statements</Text><P quiet>One statement a month, checked by our Finance team before it is sent: the stays that ended, the management fee, any expenses and the amount for you.</P>{l.err ? <P>{l.err}</P> : null}</>}
      render={(r) => (
        <Card onPress={() => go({ portal: 'owner', screen: 'statement', id: r.id })}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: c.text }}>{month(r.period)}</Text>
          <P quiet>{`${plural(r.stays, 'stay')}, sent ${day(r.sent_at)}`}</P><P>{`${money(r.net_cents)}${r.payout ? `, payout ${(OWNER_WORDS[r.payout] ?? r.payout).toLowerCase()}` : ''}`}</P>
        </Card>)} />
  );
}
