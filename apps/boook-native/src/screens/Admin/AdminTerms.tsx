import { Text } from 'react-native';
import type { AdminProps } from './kit';
import { Button, Choice, ListPage, P, Say, Section, T, M, useAct, useForm } from './kit';
import { AUDIENCES, matches, termsOk, when, words } from './logic';

export function Terms({ api }: AdminProps) {
  return (
    <ListPage title="Terms updates" lead="Tell people the terms changed. Each person sees it once and confirms with one click." searchable load={api.terms} emptyTitle="No terms updates yet." actions={[{ id: 'new', label: 'Publish' }]}
      header={(_r, reload) => <PublishTerms api={api} reload={reload} />}
      build={(rows, q) => rows.filter((r) => matches(q, r.title, r.summary, r.audience)).map((r) => ({ key: String(r.id), node: (
        <Section title="Published"><Text style={{ fontWeight: '700' }}>{r.title}</Text><P>{`For ${words(r.audience)}, ${when(r.published_at)}${r.by ? ` by ${r.by}` : ''}: ${r.acks} confirmed`}</P><P quiet>{r.summary}</P></Section>) }))} />
  );
}

function PublishTerms({ api, reload }: { api: AdminProps['api']; reload: () => Promise<void> }) {
  const { v, set, reset } = useForm({ audience: 'all', url: '/terms', title: '', summary: '' }); const a = useAct(reload);
  return (
    <Section title="Publish an update">
      <Choice label="For" value={v.audience} options={AUDIENCES} onChange={set('audience')} />
      <T label="The page with the full text" value={v.url} onChangeText={set('url')} />
      <T label="Title" value={v.title} onChangeText={set('title')} autoCapitalize="sentences" maxLength={120} />
      <M label="What changed, in plain words" value={v.summary} onChangeText={set('summary')} rows={4} maxLength={1000} autoCapitalize="sentences" />
      <Button title="Publish" busy={a.busy} disabled={!termsOk(v)} onPress={async () => { if (await a.run(() => api.publishTerms(v), 'Published.')) reset(); }} /><Say m={a.msg} />
    </Section>
  );
}
