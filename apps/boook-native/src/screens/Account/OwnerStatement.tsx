import { Button, P } from '../../ui';
import { account } from './store';
import { shareText } from './media';
import { KV, Page, Section, State, useLoad } from './common';
import { day, money, month } from './logic';
import type { Statement } from '../../api-account';

/** The statement as plain text, to save or send from the share sheet (the site prints it). */
export function statementText(s: Statement): string {
  return [`BOOOK owner statement, ${month(s.period)}`, `${s.owner}${s.company ? `, ${s.company}` : ''}`, '',
    ...s.lines.map((l) => `${l.number} ${l.listing} ${day(l.check_in)} to ${day(l.check_out)}: revenue ${money(l.base_cents)}, fee -${money(l.fee_cents)}, damage ${money(l.damage_cents)}, yours ${money(l.owner_cents + l.damage_cents)}`),
    ...s.expenses.map((e) => `${day(e.spent_on)} ${e.listing} ${e.note}: -${money(e.amount_cents)}`), '',
    `Stay revenue for you ${money(s.stays_cents)}`, `Management fee ${money(-s.fee_cents)}`, `Damage paid by guests ${money(s.damage_cents)}`, `Expenses ${money(-s.expense_cents)}`, ...(s.carried_cents ? [`Balance from an earlier statement ${money(s.carried_cents)}`] : []),
    `${s.net_cents < 0 ? 'Carried to your next statement' : 'Amount for you'} ${money(s.net_cents)}`].join('\n');
}
// One statement: every total is from the database and ties to the cent.
export function OwnerStatement({ id }: { id: string }) {
  const l = useLoad(() => account.statement(id), [id]);
  return (
    <Page title={l.data ? `Statement for ${month(l.data.period)}` : 'Statement'}>
      <State l={l}>{(s) => {
        const partial = s.first_period && s.first_signed && s.first_signed.slice(0, 7) === s.period.slice(0, 7);
        return <>
          <P quiet>{`${s.owner}${s.company ? `, ${s.company}` : ''}${s.sent_at ? `. Sent ${day(s.sent_at)}` : ''}`}</P>
          {s.status !== 'sent' ? <P>Draft: not sent to the owner yet.</P> : null}
          {s.first_period ? <P quiet>{`Your first statement${partial ? `: it covers the stays from ${day(s.first_signed)}, the day the agreement was signed, to the end of the month` : ''}.`}</P> : null}
          <Section title="Stays that ended in the month">
            {s.lines.length === 0 ? <P quiet>None.</P> : s.lines.map((l2) => (
              <Section key={l2.number}><P>{`${l2.number}${l2.status === 'cancelled' ? ' (cancelled)' : ''}: ${l2.listing}`}</P><P quiet>{`${day(l2.check_in)} to ${day(l2.check_out)}, ${l2.nights} nights`}</P>
                <KV k="Stay revenue" v={money(l2.base_cents)} /><KV k={`Fee (${l2.fee_pct}%)`} v={`-${money(l2.fee_cents)}`} /><KV k="Damage paid" v={money(l2.damage_cents)} /><KV k="Your share" v={money(l2.owner_cents + l2.damage_cents)} /></Section>))}
          </Section>
          <Section title="Expenses charged to you">{s.expenses.length === 0 ? <P quiet>None.</P> : s.expenses.map((e, i) => <KV key={i} k={`${day(e.spent_on)}, ${e.listing}: ${e.note}`} v={`-${money(e.amount_cents)}`} />)}</Section>
          <Section>
            <KV k="Stay revenue for you" v={money(s.stays_cents)} /><KV k="Management fee" v={money(-s.fee_cents)} /><KV k="Damage paid by guests" v={money(s.damage_cents)} /><KV k="Expenses" v={money(-s.expense_cents)} />
            {s.carried_cents ? <KV k="Balance from an earlier statement" v={money(s.carried_cents)} /> : null}
            <KV k={s.net_cents < 0 ? 'Carried to your next statement' : 'Amount for you'} v={money(s.net_cents)} />
          </Section>
          {s.payout ? <P>{`Payout: ${s.payout.status === 'sent' ? `sent ${day(s.payout.sent_at)}${s.payout.manual ? ' by bank transfer' : ''}` : `due from ${day(s.payout.eligible_at)}`}.`}</P> : null}
          {s.note ? <P>{s.note}</P> : null}
          <P quiet>Taxes guests pay go to the government and are not revenue. The cleaning fee and the damage deposit are handled as your agreement says. Questions about this statement: reply to the statement email.</P>
          <Button kind="quiet" title="Save or send this statement" onPress={() => shareText(`Statement ${month(s.period)}`, statementText(s))} />
        </>;
      }}</State>
    </Page>
  );
}
