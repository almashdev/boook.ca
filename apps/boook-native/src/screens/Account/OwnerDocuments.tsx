import { useState } from 'react';
import { Text } from 'react-native';
import { Card, H1, P, useTheme } from '../../ui';
import { account } from './store';
import { PullList, useLoad, useNav } from './common';
import { OWNER_WORDS, PULL, day } from './logic';

// Your agreements with BOOOK. A signed agreement is kept exactly as you signed it; a tap reads it (and signs it when it is waiting).
export function OwnerDocuments() {
  const { c } = useTheme(); const { ext } = useNav(); const l = useLoad(() => account.ownerDocuments()); const [toSign, setToSign] = useState(false);
  const rows = l.data && toSign ? l.data.filter((d) => d.status === 'sent') : l.data;
  return (
    <PullList rows={rows} loading={l.loading} keyOf={(d) => d.token} text={(d) => `${d.title} ${d.listing ?? ''}`} actions={PULL.documents} on={toSign ? 'filter' : undefined} onAction={(id) => id === 'filter' && setToSign((v) => !v)} onRefresh={l.reload}
      emptyTitle="No documents yet" emptyBody="Your agreements with BOOOK show here."
      header={<><H1>Documents</H1><P quiet>Your agreements with BOOOK. A signed agreement is kept exactly as you signed it.</P>{l.err ? <P>{l.err}</P> : null}</>}
      render={(d) => (
        <Card onPress={() => ext.open(`/owner/agreements/${d.token}`)}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: c.text }}>{`${d.title}${d.listing ? `, ${d.listing}` : ''}`}</Text>
          <P quiet>{`${d.status === 'sent' ? 'Waiting for your signature' : OWNER_WORDS[d.status] ?? d.status}${d.signed_at ? ` ${day(d.signed_at)}` : `, sent ${day(d.sent_at)}`}`}</P>
        </Card>)} />
  );
}
