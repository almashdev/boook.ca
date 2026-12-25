import { Text, View } from 'react-native';
import { Card, P, useTheme } from '../../ui';
import { account } from './store';
import { PullList, Section, useLoad, useNav } from './common';
import { FileButton } from './StayPlan';
import { OWNER_WORDS, PULL, day, money, month, plural } from './logic';

// One statement a month, checked by our Finance team before it is sent.
export function OwnerStatements() {
  const { c } = useTheme(); const { go } = useNav(); const l = useLoad(() => account.statements());
  const years = [...new Set((l.data ?? []).map((r) => r.period.slice(0, 4)))].sort().reverse();
  return (
    <PullList rows={l.data} loading={l.loading} keyOf={(r) => r.id} text={(r) => month(r.period)} actions={PULL.statements} onRefresh={l.reload}
      emptyTitle="No statements yet" emptyBody="Your first statement arrives early in the month after your first stay ends."
      header={<><Text accessibilityRole="header" style={{ fontSize: 26, fontWeight: '700', color: c.text }}>Statements</Text><P quiet>One statement a month, checked by our Finance team before it is sent: the stays that ended, the management fee, any expenses and the amount for you.</P>{l.err ? <P>{l.err}</P> : null}
        {years.length ? <Section title="For your taxes"><P quiet>Every statement sent in the year, added up. Give it to your accountant.</P>{years.map((y) => <View key={y} style={{ gap: 8 }}><FileButton title={`${y} summary (PDF)`} get={() => account.ownerYear(y, false)} /><FileButton title={`${y} spreadsheet (CSV)`} mime="text/csv" get={() => account.ownerYear(y, true)} /></View>)}</Section> : null}</>}
      render={(r) => (
        <Card onPress={() => go({ portal: 'owner', screen: 'statement', id: r.id })}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: c.text }}>{month(r.period)}</Text>
          <P quiet>{`${plural(r.stays, 'stay')}, sent ${day(r.sent_at)}`}</P><P>{`${money(r.net_cents)}${r.payout ? `, payout ${(OWNER_WORDS[r.payout] ?? r.payout).toLowerCase()}` : ''}`}</P>
        </Card>)} />
  );
}
