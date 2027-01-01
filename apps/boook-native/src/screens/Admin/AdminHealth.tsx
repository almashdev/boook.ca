import { View } from 'react-native';
import type { AdminProps } from './kit';
import { Badge, Button, H2, Line, ListPage, P, Say, Section, Strong, useAct } from './kit';
import { healthFacts, matches, stuckLead, when } from './logic';
import { space } from '../../theme';

export function Health({ api }: AdminProps) {
  return (
    <ListPage title="Site health" lead="What the site checks about itself. Trouble here also raises an alert for Admins." load={api.health} searchable
      header={(d, reload) => (<View style={{ gap: space.m }}>
        <Section title="Now">{healthFacts(d.health, d.cache).map(([k, v, good]) => <Line key={k} k={k} v={v} badge={good ? 'Good' : 'Look'} tone={good ? 'ok' : 'warn'} />)}</Section>
        <Section title="Scheduled jobs">{d.health.jobs.length === 0 ? <P quiet>No job has run yet. Jobs start within a minute of the server.</P> : d.health.jobs.map((j) => <Line key={j.name} k={j.name} v={`Last good run: ${when(j.last_ok_at) || 'Never'}. Last did something: ${j.last_did_at ? `${when(j.last_did_at)}, ${j.last_did}` : 'nothing yet'}. Last error: ${j.last_error ? `${j.last_error} (${when(j.last_error_at)})` : 'None'}`} />)}</Section>
        <Section title="Owner steps">{d.health.owner_steps.map((s) => <OwnerStep key={s.code} api={api} s={s} reload={reload} />)}</Section>
        <Section title="Where people got stuck (30 days)"><P quiet>{stuckLead(d.stuck.settings)}</P>
          {d.stuck.routes.length === 0 ? <P quiet>Nobody got stuck.</P> : d.stuck.routes.map((r) => <Line key={r.portal + r.route} k={r.route} v={`Offered ${r.shown}, opened the guide ${r.guide}, not now ${r.snooze}. Why (busy, errors, back and forth): ${r.idle}, ${r.errors}, ${r.loop}. Last ${when(r.last)}`} />)}</Section>
        <H2>Problems reported by staff</H2>{d.health.bugs.length === 0 ? <P quiet>No reports.</P> : null}
      </View>)}
      build={(d, q, reload) => [
        ...d.health.bugs.filter((b) => matches(q, b.body, b.page, b.by)).map((b) => ({ key: `b${b.id}`, node: <Bug api={api} b={b} reload={reload} /> })),
        { key: 'errs', node: <Section title="Errors in visitors' browsers (30 days)">{d.health.client_errors.length === 0 ? <P quiet>None recorded.</P> : d.health.client_errors.filter((e) => matches(q, e.path, e.message)).map((e) => <Line key={e.at + e.path + e.message} k={`${when(e.at)}, ${e.path}`} v={`${e.message} (${e.count} times that day)`} />)}</Section> }
      ]} />
  );
}

function OwnerStep({ api, s, reload }: { api: AdminProps['api']; s: { code: string; title: string; detail: string; done_at: string | null }; reload: () => Promise<void> }) {
  const a = useAct(reload);
  return (<View style={{ gap: space.xs }}><Strong>{s.title}</Strong><P quiet>{s.detail}</P><Badge kind={s.done_at ? 'ok' : 'accent'}>{s.done_at ? `Done ${when(s.done_at)}` : 'Open'}</Badge>
    <Button kind="quiet" title={s.done_at ? 'Reopen' : 'Mark done'} busy={a.busy} onPress={() => a.run(() => api.ownerStep(s.code, !s.done_at), 'Saved.')} /><Say m={a.msg} /></View>);
}

function Bug({ api, b, reload }: { api: AdminProps['api']; b: { id: string; page: string; body: string; status: string; created_at: string; by: string | null }; reload: () => Promise<void> }) {
  const a = useAct(reload);
  return (<Section><P>{b.body}</P><P quiet>{`${b.by ?? 'Staff'}, ${when(b.created_at)}, on ${b.page}`}</P><Badge>{b.status}</Badge>
    {b.status === 'open' ? <View style={{ flexDirection: 'row', gap: space.s }}><View style={{ flex: 1 }}><Button kind="quiet" title="Fixed" busy={a.busy} onPress={() => a.run(() => api.bugClose(b.id, 'fixed'), 'Saved.')} /></View><View style={{ flex: 1 }}><Button kind="quiet" title="Close" busy={a.busy} onPress={() => a.run(() => api.bugClose(b.id, 'closed'), 'Saved.')} /></View></View> : null}<Say m={a.msg} /></Section>);
}
