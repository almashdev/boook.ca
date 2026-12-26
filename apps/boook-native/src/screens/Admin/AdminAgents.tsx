import { useState } from 'react';
import { agentState, SOURCE_WORDS, STATUS_WORDS, type AgentChange, type AgentItem, type AgentRole } from './agents-model';
import type { AdminProps } from './kit';
import { Badge, Button, Choice, H2, ListPage, P, Say, Section, M, T, useAct } from './kit';
import { matches, when } from './logic';

// REQ-050: the site's Admin > Agents, natively: the same rows, words and buttons as the web page (kit agents model).
type Part = { api: AdminProps['api']; reload: () => Promise<void> };
export function Agents({ api }: AdminProps) {
  return (
    <ListPage title="Agents" lead="One agent for every staff role. Each does the desk work of its role and gives a person what a person must decide." searchable load={api.agents}
      build={(d, q, reload) => {
        const on = d.roles.filter((r) => r.enabled);
        return [
          { key: 'ask', node: on.length ? <Ask api={api} on={on} reload={reload} /> : <Section><P quiet>No agent is switched on. Switch one on below when it has passed its academy.</P></Section> },
          ...d.roles.filter((r) => matches(q, r.label)).map((r) => ({ key: r.role, node: <One api={api} r={r} reload={reload} /> })),
          { key: 'h-did', node: <H2>What the agents did</H2> },
          ...(d.items.length ? d.items.filter((i) => matches(q, i.title, i.number, i.outcome ?? '')).map((i) => ({ key: i.id, node: <Item api={api} i={i} reload={reload} /> })) : [{ key: 'none', node: <Section><P quiet>Nothing yet.</P></Section> }]),
          ...(d.changes ? [{ key: 'h-changed', node: <H2>What the agents changed</H2> }] : []),
          ...(d.changes?.length === 0 ? [{ key: 'none-changed', node: <Section><P quiet>No changes yet.</P></Section> }] : []),
          ...(d.changes ?? []).filter((c) => matches(q, c.what, c.label ?? '', c.meta)).map((c) => ({ key: `c-${c.id}`, node: <Change api={api} c={c} reload={reload} /> }))
        ];
      }} />
  );
}

function Ask({ api, on, reload }: Part & { on: AgentRole[] }) {
  const [role, setRole] = useState(on[0]!.role); const [title, setTitle] = useState(''); const [detail, setDetail] = useState(''); const a = useAct(reload);
  return (
    <Section title="Ask an agent">
      <Choice label="Agent" value={role} options={on.map((r): [string, string] => [r.role, r.label])} onChange={setRole} />
      <T label="What should it do" value={title} onChangeText={setTitle} autoCapitalize="sentences" maxLength={200} />
      <M label="Details (optional)" value={detail} onChangeText={setDetail} autoCapitalize="sentences" maxLength={4000} />
      <Button title="Ask" busy={a.busy} disabled={title.trim().length < 3} onPress={async () => { if (await a.run(() => api.agentAct({ action: 'ask', role, title: title.trim(), detail }), 'The agent has your request.')) { setTitle(''); setDetail(''); } }} />
      <Say m={a.msg} />
    </Section>
  );
}

function One({ api, r, reload }: Part & { r: AgentRole }) {
  const [note, setNote] = useState(r.note ?? ''); const a = useAct(reload);
  return (
    <Section title={r.label}>
      <P>{agentState(r)}</P>
      <P quiet>{`Last 7 days: ${r.done_7d} done, ${r.handed_back_7d} given to a person, ${r.failed_7d} failed. Waiting now: ${r.waiting ?? 0}.${r.preview_only ? ' It prepares changes and never makes them.' : ''}`}</P>
      <Button kind="quiet" title={r.enabled ? 'Switch off' : 'Switch on'} busy={a.busy} disabled={!r.enabled && !(r.has_key && r.academy.trained)} onPress={() => a.run(() => api.agentAct({ action: 'switch', role: r.role, on: String(!r.enabled) }), r.enabled ? 'Switched off.' : 'Switched on.')} />
      <M label={`Extra instructions for the ${r.label} agent`} value={note} onChangeText={setNote} autoCapitalize="sentences" maxLength={2000} />
      <Button kind="quiet" title="Save" busy={a.busy} disabled={note === (r.note ?? '')} onPress={() => a.run(() => api.agentAct({ action: 'note', role: r.role, note }), 'Saved.')} />
      <Say m={a.msg} />
    </Section>
  );
}

function Change({ api, c, reload }: Part & { c: AgentChange }) {
  const a = useAct(reload);
  return (
    <Section title={c.label ? `${c.what}: ${c.label}` : c.what}>
      {c.lines.map((x) => <P key={x}>{x}</P>)}
      <P quiet>{c.end ? `${c.meta}. ${c.end}` : c.meta}</P>
      {c.undo ? <Button kind="quiet" title="Undo" busy={a.busy} onPress={() => a.run(() => api.agentAct({ action: 'undo', id: c.id }), 'Put back.')} /> : null}
      <Say m={a.msg} />
    </Section>
  );
}

function Item({ api, i, reload }: Part & { i: AgentItem }) {
  const a = useAct(reload); const open = i.status === 'queued' || i.status === 'running', stopped = i.status === 'failed' || i.status === 'handed_back';
  return (
    <Section title={i.title}>
      <Badge kind={i.status === 'done' ? 'ok' : stopped ? 'warn' : 'accent'}>{STATUS_WORDS[i.status]}</Badge>
      {i.outcome ? <P>{i.outcome}</P> : null}
      <P quiet>{`${i.number}, ${SOURCE_WORDS[i.source]}${i.asked_by ? ` (${i.asked_by})` : ''}, ${when(i.finished_at ?? i.created_at)}`}</P>
      {open ? <Button kind="quiet" title="Cancel" busy={a.busy} onPress={() => a.run(() => api.agentAct({ action: 'cancel', id: i.id }), 'Cancelled.')} /> : null}
      {stopped ? <Button kind="quiet" title="Run again" busy={a.busy} onPress={() => a.run(() => api.agentAct({ action: 'retry', id: i.id }), 'It runs again.')} /> : null}
      <Say m={a.msg} />
    </Section>
  );
}
