import { Text } from 'react-native';
import { PullActionsList } from '@almash/kit/native-app/PullActions';
import { Button, Card, Empty, Enter, H1, H2, P, Skeleton, Note, useTheme } from '../../ui';
import { space } from '../../theme';
import type { Role } from '../../api-flows';
import { Callout, linkOut, useLoad } from './parts';
import { flows, useGo } from './flowsApi';

// /careers: the open roles from the central Almash feed. Apply opens the role's own application on almash.ca (no applicant data is kept here).
export function FlowsCareers() {
  const { c } = useTheme();
  const go = useGo();
  const s = useLoad(() => flows.careers());
  const d = s.data;
  const header = (
    <>
      <H1>Careers at BOOOK</H1>
      <P quiet>We look after guests, owners and the places between them. If you like clear systems and happy guests, read on.</P>
      <H2>Open roles</H2>
      {s.loading && !d ? <Skeleton lines={5} /> : null}
      {s.error && !d ? <Note kind="bad">{s.error.code === 'offline' ? 'You are offline. Pull down to try again.' : s.error.text}</Note> : null}
    </>);
  const footer = d ? (
    <>
      {d.roles.length === 0 ? <Callout>Roles for BOOOK and the shared customer service, operations and sales roles are posted on the central careers page. Applications are read by a person.</Callout> : null}
      <Button title="See every open role at Almash" onPress={() => linkOut(d.central)} />
      <Button kind="quiet" title="Contact BOOOK" onPress={() => go('/contact')} />
    </>) : null;
  return (
    <PullActionsList<Role>
      data={d?.roles ?? []} keyExtractor={(r) => r.id} contentContainerStyle={{ padding: space.l, gap: space.m }} header={header} ListFooterComponent={footer}
      actions={[{ id: 'contact', label: 'Contact BOOOK' }]} onAction={() => go('/contact')} onRefresh={s.load}
      ListEmptyComponent={d ? <Empty title="No open roles right now" body="Check the central careers page below." /> : null}
      renderItem={({ item, index }) => (
        <Enter i={index}>
          <Card>
            <Text accessibilityRole="header" style={{ color: c.text, fontSize: 20, fontWeight: '600' }}>{item.title}</Text>
            <P quiet>{[item.type, item.location].filter(Boolean).join(' · ')}</P>
            {item.summary ? <P>{item.summary}</P> : null}
            <Button kind="accent" title={`Apply for ${item.title}`} onPress={() => linkOut(item.applyUrl)} />
          </Card>
        </Enter>)} />
  );
}
