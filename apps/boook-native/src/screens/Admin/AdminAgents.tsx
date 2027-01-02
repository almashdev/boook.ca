import { useState } from 'react';
import { agentName, agentState, desksOf, SOURCE_WORDS, STATUS_WORDS, type AgentChange, type AgentItem, type AgentKnowledge, type AgentRole, type KnownLine } from './agents-model';
import type { AdminProps } from './kit';
import { Badge, Button, Choice, H2, ListPage, P, Say, Section, M, T, useAct } from './kit';
import { matches, when } from './logic';

// REQ-050: the site's Admin > Agents, natively: the same rows, words and buttons as the web page (kit agents model).
type Part = { api: AdminProps['api']; reload: () => Promise<void> };
export function Agents({ api }: AdminProps) {
  return (
    <ListPage title="Agents" lead="Five agents, each with its own work. Each gives a person what a person must decide." searchable load={api.agents}
      build={(d, q, reload) => {
        const on = d.roles.filter((r) => r.enabled).flatMap(desksOf), name = (role: string) => agentName(d.roles, role);
        return [
          { key: 'ask', node: on.length ? <Ask api={api} on={on} name={name} reload={reload} /> : <Section><P quiet>No agent is switched on. Switch one on below when it has passed its academy.</P></Section> },
          ...d.roles.filter((r) => matches(q, r.name ?? '', ...desksOf(r).map((k) => k.label))).map((r) => ({ key: r.role, node: <One api={api} r={r} reload={reload} /> })),
          ...(d.knowledge ? knownRows(d.knowledge, api, reload, q) : []),
          { key: 'h-did', node: <H2>What the agents did</H2> },
          ...(d.items.length ? d.items.filter((i) => matches(q, i.title, i.number, i.outcome ?? '')).map((i) => ({ key: i.id, node: <Item api={api} i={i} who={name(i.role)} reload={reload} /> })) : [{ key: 'none', node: <Section><P quiet>Nothing yet.</P></Section> }]),
          ...(d.changes ? [{ key: 'h-changed', node: <H2>What the agents changed</H2> }] : []),
          ...(d.changes?.length === 0 ? [{ key: 'none-changed', node: <Section><P quiet>No changes yet.</P></Section> }] : []),
          ...(d.changes ?? []).filter((c) => matches(q, c.what, c.label ?? '', c.meta)).map((c) => ({ key: `c-${c.id}`, node: <Change api={api} c={c} reload={reload} /> }))
        ];
      }} />
  );
}

type Send = [action: 'know_on' | 'know_off', label: string];
/** What we tell customers: two answers that differ, what waits for a Yes for the website, the lines in use, and what was taken away. */
function knownRows(k: AgentKnowledge, api: AdminProps['api'], reload: () => Promise<void>, q: string) {
  const rows = (part: KnownLine[], words: (r: KnownLine) => string, ...send: Send[]) => part.filter((r) => matches(q, r.ask, r.answer, r.topic)).map((r) => ({ key: `k-${r.id}`, node: <Known api={api} r={r} words={words(r)} send={send} reload={reload} /> }));
  return [{ key: 'h-known', node: <H2>What we tell customers</H2> },
    ...rows(k.rows.filter((r) => r.status === 'waits'), (r) => `Two answers differ. In use: ${r.instead_of ?? 'no answer now'}. Your team said: ${r.answer}`, ['know_on', 'Use the new answer'], ['know_off', 'Keep the one in use']),
    ...rows(k.rows.filter((r) => r.asks), (r) => `${r.answer} May the website say this too?`, ['know_on', 'Yes'], ['know_off', 'No, take it away']),
    ...rows(k.rows.filter((r) => r.status === 'active' && !r.asks), (r) => r.answer, ['know_off', 'Take away']),
    ...rows(k.rows.filter((r) => r.status === 'off'), (r) => `Taken away: ${r.answer}`, ['know_on', 'Put it back']),
    { key: 'known-add', node: <AddKnown api={api} k={k} reload={reload} /> }];
}
function Known({ api, r, words, send, reload }: Part & { r: KnownLine; words: string; send: Send[] }) {
  const a = useAct(reload);
  return (
    <Section title={r.ask}>
      <P>{words}</P>
      {send.map(([action, label]) => <Button key={label} kind="quiet" title={label} busy={a.busy} onPress={() => a.run(() => api.agentAct({ action, id: r.id }), 'Saved.')} />)}
      <Say m={a.msg} />
    </Section>
  );
}
function AddKnown({ api, k, reload }: Part & { k: AgentKnowledge }) {
  const [topic, setTopic] = useState(''); const [ask, setAsk] = useState(''); const [answer, setAnswer] = useState(''); const a = useAct(reload);
  return (
    <Section title="Add an answer">
      <T label="Topic" value={topic} onChangeText={setTopic} autoCapitalize="sentences" maxLength={40} />
      <T label="What a customer asks" value={ask} onChangeText={setAsk} autoCapitalize="sentences" maxLength={200} />
      <M label="What we answer" value={answer} onChangeText={setAnswer} autoCapitalize="sentences" maxLength={500} />
      {k.settings.length ? <P quiet>{`For a price write its name: ${k.settings.map((t) => `${t.write} ${t.about}`).join(', ')}.`}</P> : null}
      <Button title="Add" busy={a.busy} disabled={topic.trim().length < 3 || ask.trim().length < 8 || answer.trim().length < 12} onPress={async () => { if (await a.run(() => api.agentAct({ action: 'know_add', topic: topic.trim(), ask: ask.trim(), answer: answer.trim(), website: 'yes' }), 'The agents and the website have it.')) { setTopic(''); setAsk(''); setAnswer(''); } }} />
      <Say m={a.msg} />
    </Section>
  );
}

function Ask({ api, on, name, reload }: Part & { on: AgentRole[]; name: (role: string) => string }) {
  const [role, setRole] = useState(on[0]!.role); const [title, setTitle] = useState(''); const [detail, setDetail] = useState(''); const a = useAct(reload);
  return (
    <Section title="Ask an agent">
      <Choice label="Agent" value={role} options={on.map((r): [string, string] => [r.role, name(r.role)])} onChange={setRole} />
      <T label="What should it do" value={title} onChangeText={setTitle} autoCapitalize="sentences" maxLength={200} />
      <M label="Details (optional)" value={detail} onChangeText={setDetail} autoCapitalize="sentences" maxLength={4000} />
      <Button title="Ask" busy={a.busy} disabled={title.trim().length < 3} onPress={async () => { if (await a.run(() => api.agentAct({ action: 'ask', role, title: title.trim(), detail }), 'The agent has your request.')) { setTitle(''); setDetail(''); } }} />
      <Say m={a.msg} />
    </Section>
  );
}

function One({ api, r, reload }: Part & { r: AgentRole }) {
  const a = useAct(reload), desks = desksOf(r);
  return (
    <Section title={r.name ? `${r.name}, ${r.label}` : r.label}>
      <P>{agentState(r)}</P>
      <P quiet>{`Last 7 days: ${r.done_7d} done, ${r.handed_back_7d} given to a person, ${r.failed_7d} failed. Waiting now: ${r.waiting ?? 0}.${r.preview_only ? ' It prepares changes and never makes them.' : ''}`}</P>
      {desks.length > 1 ? <P quiet>{`Looks after: ${desks.map((k) => k.label).join(', ')}.`}</P> : null}
      <Button kind="quiet" title={r.enabled ? 'Switch off' : 'Switch on'} busy={a.busy} disabled={!r.enabled && !(r.has_key && r.academy.trained)} onPress={() => a.run(() => api.agentAct({ action: 'switch', role: r.role, on: String(!r.enabled) }), r.enabled ? 'Switched off.' : 'Switched on.')} />
      <Say m={a.msg} />
      {desks.map((k) => <Note key={k.role} api={api} r={k} what={desks.length > 1 ? 'desk' : 'agent'} reload={reload} />)}
    </Section>
  );
}
function Note({ api, r, what, reload }: Part & { r: AgentRole; what: string }) {
  const [note, setNote] = useState(r.note ?? ''); const a = useAct(reload);
  return (<>
    <M label={`Extra instructions for the ${r.label} ${what}`} value={note} onChangeText={setNote} autoCapitalize="sentences" maxLength={2000} />
    <Button kind="quiet" title="Save" busy={a.busy} disabled={note === (r.note ?? '')} onPress={() => a.run(() => api.agentAct({ action: 'note', role: r.role, note }), 'Saved.')} />
    <Say m={a.msg} />
  </>);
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

function Item({ api, i, who, reload }: Part & { i: AgentItem; who: string }) {
  const a = useAct(reload); const open = i.status === 'queued' || i.status === 'running', stopped = i.status === 'failed' || i.status === 'handed_back';
  return (
    <Section title={i.title}>
      <Badge kind={i.status === 'done' ? 'ok' : stopped ? 'warn' : 'accent'}>{STATUS_WORDS[i.status]}</Badge>
      {i.outcome ? <P>{i.outcome}</P> : null}
      <P quiet>{`${i.number}, ${who}, ${SOURCE_WORDS[i.source]}${i.asked_by ? ` (${i.asked_by})` : ''}, ${when(i.finished_at ?? i.created_at)}`}</P>
      {open ? <Button kind="quiet" title="Cancel" busy={a.busy} onPress={() => a.run(() => api.agentAct({ action: 'cancel', id: i.id }), 'Cancelled.')} /> : null}
      {stopped ? <Button kind="quiet" title="Run again" busy={a.busy} onPress={() => a.run(() => api.agentAct({ action: 'retry', id: i.id }), 'It runs again.')} /> : null}
      <Say m={a.msg} />
    </Section>
  );
}
