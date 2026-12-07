import { useState } from 'react';
import { View } from 'react-native';
import type { AdminProps } from './kit';
import { Badge, Choice, Line, ListPage, Section } from './kit';
import { matches, when } from './logic';
import { space } from '../../theme';

export function EmailLog({ api }: AdminProps) {
  const [only, setOnly] = useState('all');
  return (
    <ListPage title="Email log" lead="Every email is queued here in BOOOK's own design, then sent by the minute job. Addresses and bodies are not shown." searchable load={api.email} emptyTitle="No email has been queued yet."
      actions={[{ id: 'all', label: 'All' }, { id: 'failed', label: 'Failed' }, { id: 'sent', label: 'Sent' }]} onAction={setOnly}
      controls={<Choice label="Show" value={only} options={[['all', 'All'], ['failed', 'Failed'], ['sent', 'Sent']]} onChange={setOnly} />}
      build={(rows, q) => rows.filter((o) => (only === 'all' || o.status === only) && matches(q, o.subject, o.category, o.status, o.provider)).map((o) => ({ key: o.id, node: (
        <Section title={o.subject}>
          <View style={{ flexDirection: 'row', gap: space.s }}><Badge kind={o.status === 'sent' ? 'ok' : o.status === 'failed' ? 'warn' : 'accent'}>{o.status}</Badge></View>
          <Line k="Kind" v={o.category} /><Line k="Tries" v={String(o.attempts)} />{o.provider ? <Line k="Sent by" v={o.provider} /> : null}
          <Line k="Queued" v={when(o.created_at)} />{o.sent_at ? <Line k="Sent" v={when(o.sent_at)} /> : null}{o.last_error ? <Line k="Last problem" v={o.last_error} /> : null}
        </Section>) }))} />
  );
}
