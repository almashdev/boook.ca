import type { AdminProps } from './kit';
import { Button, ListPage, P, Say, Section, sure, useAct } from './kit';
import { bankLine, matches, money2, payoutLine, sendingLine } from './logic';

export function Payouts({ api }: AdminProps) {
  return (
    <ListPage title="Payouts" lead="Verify an owner's bank account, then approve each payout. Nothing is sent without your approval." searchable load={api.payouts} emptyTitle="None waiting."
      header={(d, reload) => <Sending api={api} on={d.on} reload={reload} />}
      build={(d, q, reload) => [
        { key: 'h-banks', node: <Section title="Bank accounts to verify">{d.banks.length === 0 ? <P quiet>None waiting.</P> : null}</Section> },
        ...d.banks.filter((b) => matches(q, b.owner, b.holder, b.last4)).map((b) => ({ key: `b${b.id}`, node: <Bank api={api} b={b} reload={reload} /> })),
        { key: 'h-wait', node: <Section title="Payouts to approve">{d.waiting.length === 0 ? <P quiet>None waiting.</P> : null}</Section> },
        ...d.waiting.filter((w) => matches(q, w.owner, w.reference)).map((w) => ({ key: `w${w.id}`, node: <Waiting api={api} w={w} reload={reload} /> })),
        ...(d.failed.length > 0 ? [{ key: 'h-failed', node: <Section title="Failed payouts">{d.failed.map((f) => <P key={f.id}>{`${money2(f.amount_cents)} for ${f.reference}: ${f.error ?? 'failed'}`}</P>)}</Section> }] : [])
      ]} />
  );
}

function Sending({ api, on, reload }: { api: AdminProps['api']; on: boolean; reload: () => Promise<void> }) {
  const a = useAct(reload);
  return (
    <Section title="Sending">
      <P>{sendingLine(on)}</P>
      <Button kind="quiet" title={on ? 'Turn off' : 'Turn on'} busy={a.busy} onPress={async () => { if (await sure(on ? 'Turn sending off?' : 'Turn sending on?', on ? 'Approved payouts stop being sent through Airwallex.' : 'Approved payouts will be sent through Airwallex.', on ? 'Turn off' : 'Turn on')) a.run(() => api.payoutSwitch(!on), on ? 'Sending is off.' : 'Sending is on.'); }} /><Say m={a.msg} />
    </Section>
  );
}

function Bank({ api, b, reload }: { api: AdminProps['api']; b: Parameters<typeof bankLine>[0] & { id: string }; reload: () => Promise<void> }) {
  const a = useAct(reload);
  return (
    <Section><P>{bankLine(b)}</P>
      <Button kind="quiet" title="Verified with the owner" busy={a.busy} onPress={async () => { if (await sure('Verified with the owner?', `Confirm you checked the account ending ${b.last4} with the owner.`, 'Yes, verified')) a.run(() => api.bankVerify(b.id), 'Verified.'); }} /><Say m={a.msg} /></Section>
  );
}

function Waiting({ api, w, reload }: { api: AdminProps['api']; w: { id: string; owner: string | null; reference: string; amount_cents: number; bank_verified: boolean }; reload: () => Promise<void> }) {
  const a = useAct(reload);
  return (
    <Section><P>{payoutLine(w)}</P>
      {w.bank_verified
        ? <Button title="Approve" busy={a.busy} onPress={async () => { if (await sure('Approve this payout?', `${payoutLine(w)}. The send job pays it after you approve.`, 'Approve')) a.run(() => api.payoutApprove(w.id), 'Approved.'); }} />
        : <P quiet>No verified bank account: paid by hand</P>}
      <Say m={a.msg} /></Section>
  );
}
