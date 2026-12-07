import type { AdminProps } from './kit';
import { Badge, Button, Choice, ListPage, N, P, Say, Section, T, sure, useAct, useForm } from './kit';
import type { PayTerm, PayTerms } from '../../api-admin';
import { matches, payLead, payTermLine, when, words } from './logic';

export function Staff({ api }: AdminProps) {
  return (
    <ListPage title="Staff" lead="People and roles are managed in the Almash hub. Ending someone there ends their access here at once." searchable load={api.staff} emptyTitle="Nobody has signed in yet."
      header={(d) => <Section title="Pay terms"><P quiet>{payLead(d.terms)}</P></Section>}
      build={(d, q, reload) => [
        ...d.staff.filter((s) => matches(q, s.name, s.role)).map((s) => ({ key: `s${s.id}`, node: <Section title={`${s.name}${s.owner ? ' (owner)' : ''}`}><P>{words(s.role)}</P><Badge kind={s.active ? 'ok' : 'accent'}>{s.active ? 'Active' : 'Ended'}</Badge><P quiet>{`Last sign-in ${when(s.last_sign_in_at) || 'never'}`}</P></Section> })),
        ...(d.terms.people.length === 0 ? [{ key: 'nopay', node: <P quiet>Nobody to pay yet.</P> }] : d.terms.people.filter((p) => matches(q, p.name, p.role)).map((p) => ({ key: `p${p.id}`, node: <Pay api={api} p={p} t={d.terms} reload={reload} /> })))
      ]} />
  );
}

function Pay({ api, p, t, reload }: { api: AdminProps['api']; p: PayTerm; t: PayTerms; reload: () => Promise<void> }) {
  const { v, set } = useForm({ salary: p.salary_cents ? String(p.salary_cents / 100) : '', hourly: p.hourly_cents ? String(p.hourly_cents / 100) : '', currency: p.currency ?? '', commission_pct: p.commission_bps !== null ? String(p.commission_bps / 100) : '', reason: '' }); const a = useAct(reload);
  return (
    <Section title="Pay terms"><P>{payTermLine(p)}</P>
      <N label="Monthly salary" value={v.salary} onChangeText={set('salary')} /><N label="Hourly rate" value={v.hourly} onChangeText={set('hourly')} />
      <Choice label="Currency" value={v.currency} options={[['', `${t.currency} (default)`], ['USD', 'USD'], ['CAD', 'CAD']]} onChange={set('currency')} />
      {p.role === 'sales' ? <N label="Own commission %" value={v.commission_pct} onChangeText={set('commission_pct')} /> : null}
      <T label="Reason" value={v.reason} onChangeText={set('reason')} autoCapitalize="sentences" maxLength={300} />
      <Button kind="quiet" title="Save" busy={a.busy} disabled={v.reason.trim().length < 5} onPress={async () => { if (await sure('Save pay terms?', `${p.name}: this changes what they are paid. The reason is logged.`, 'Save')) a.run(() => api.savePay({ staff_id: p.id, ...v }), 'Saved.'); }} /><Say m={a.msg} /></Section>
  );
}
