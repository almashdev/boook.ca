import { useState } from 'react';
import type { AdminProps } from './kit';
import { Badge, Button, Choice, H2, ListPage, P, Say, Section, T, useAct } from './kit';
import type { Incident, Heal } from '../../api-admin';
import { crawlerVerdict, healCounts, healSections, matches, when } from './logic';

export function SelfHealing({ api }: AdminProps) {
  return (
    <ListPage title="Self-healing" lead="The site fixes its own problems from this library of fixes. What it cannot fix is listed first, with what was tried. Money is never fixed automatically." searchable load={api.heal}
      header={(d) => <P>{healCounts(d.counts)}</P>}
      build={(d, q, reload) => {
        const { needs, fixing, fixed } = healSections(d.incidents);
        const m = (i: Incident) => matches(q, i.title, i.detail, String(i.number));
        return [
          { key: 'h-needs', node: <Section title="Needs you">{needs.length === 0 ? <P quiet>Nothing. Every problem this week cleared by itself or with a fix.</P> : null}</Section> },
          ...needs.filter(m).map((i) => ({ key: `n${i.id}`, node: <Needs api={api} i={i} h={d} reload={reload} /> })),
          { key: 'fixing', node: <Section title="Being fixed">{fixing.length === 0 ? <P quiet>Nothing right now.</P> : fixing.filter(m).map((i) => <P key={i.id}>{`#${i.number} ${i.title} (${i.attempts} tried, last seen ${when(i.last_seen)})`}</P>)}</Section> },
          { key: 'fixed', node: <Section title="Fixed in the last 7 days">{fixed.length === 0 ? <P quiet>Nothing needed fixing.</P> : fixed.filter(m).map((i) => <P key={i.id}>{`#${i.number} ${i.title} (${i.healed_by === 'playbook' ? 'by a fix' : i.healed_by === 'staff' ? `by an Admin: ${i.resolution_note ?? ''}` : 'cleared by itself'}, ${when(i.healed_at)})`}</P>)}</Section> },
          { key: 'h-lib', node: <H2>Fix library</H2> },
          ...d.playbooks.filter((p) => matches(q, p.title, p.action_label)).map((p) => ({ key: `p${p.id}`, node: <Playbook api={api} p={p} reload={reload} /> })),
          ...(d.crawlers ? [{ key: 'crawlers', node: (
            <Section title="Search engine crawlers (24 hours)"><P>{crawlerVerdict(d.crawlers.day)}</P>
              {d.crawlers.day.map((x) => <P key={x.engine}>{`${x.engine === 'google' ? 'Googlebot' : 'Bingbot'}: ${x.hits} visits, ${x.avg_ms} ms on average, ${x.e5xx} server errors, ${x.slow} slow`}</P>)}
              {d.crawlers.failing.map((f) => <P key={`${f.status} ${f.path}`}>{`${f.path}: ${f.count} answers ${f.status}, last ${when(f.last)}`}</P>)}
              {d.crawlers.days.length ? <P quiet>{`Googlebot by day: ${d.crawlers.days.map((x) => `${x.day} ${x.hits} visits, ${x.e5xx} errors`).join('; ')}`}</P> : null}
              <P quiet>Counted at the server for crawlers verified by their address. Answers Cloudflare served from its cache do not reach the server.</P></Section>) }] : []),
          { key: 'server', node: <Section title="The server">{d.server.reported_at ? <P>{`Last report ${when(d.server.reported_at)}: build ${d.server.web_tag ?? 'unknown'}, ${d.server.web_health ?? 'health unknown'}, disk ${d.server.disk_pct ?? '?'}% used, certificate ${d.server.cert_days ?? '?'} days left.`}</P> : <P quiet>The heal agent on the server has not reported yet. Server fixes wait until it does.</P>}<P quiet>{d.note}</P></Section> }
        ];
      }} />
  );
}

function Needs({ api, i, h, reload }: { api: AdminProps['api']; i: Incident; h: Heal; reload: () => Promise<void> }) {
  const [note, setNote] = useState(''); const [action, setAction] = useState(''); const a = useAct(reload);
  return (
    <Section title={`#${i.number} ${i.title}`}>
      {i.money ? <Badge kind="warn">money</Badge> : null}
      <P>{i.escalation_reason ?? ''}</P>{i.detail ? <P quiet>{i.detail}</P> : null}
      {i.tried.length === 0 ? <P quiet>Nothing tried yet.</P> : i.tried.map((t, n) => <P key={n} quiet>{`${when(t.at)}: ${t.playbook ?? t.action} (${t.verified ? 'cleared' : t.verified === false ? 'did not clear' : t.result})`}</P>)}
      <T label="What fixed it" value={note} onChangeText={setNote} autoCapitalize="sentences" maxLength={1000} />
      <Button kind="quiet" title="Resolve" busy={a.busy} disabled={note.trim().length < 3} onPress={() => a.run(() => api.healResolve(i.id, note.trim()), 'Resolved.')} />
      {i.money ? null : (<>
        <Choice label="Fix to run next time" value={action} options={h.actions.map((x): [string, string] => [x.key, x.label])} onChange={setAction} />
        <Button title="Save as fix" busy={a.busy} disabled={!action} onPress={() => a.run(() => api.healSaveFix(i.id, action), 'Saved to the fix library and resolved.')} />
      </>)}
      <Say m={a.msg} />
    </Section>
  );
}

function Playbook({ api, p, reload }: { api: AdminProps['api']; p: Heal['playbooks'][number]; reload: () => Promise<void> }) {
  const a = useAct(reload);
  return (<Section><P>{`${p.title} (${p.action_label}; ${p.successes} fixed, ${p.failures} failed${p.disabled_reason ? `; ${p.disabled_reason}` : ''})`}</P>
    <Button kind="quiet" title={p.enabled ? 'Switch off' : 'Switch on'} busy={a.busy} onPress={() => a.run(() => api.healToggle(p.id, !p.enabled), p.enabled ? 'Switched off.' : 'Switched on.')} /><Say m={a.msg} /></Section>);
}
