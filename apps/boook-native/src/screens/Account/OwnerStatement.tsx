import { P } from '../../ui';
import { waitingWords } from '../../../../../src/lib/pay-plan.ts';
import { account } from './store';
import { FileButton } from './StayPlan';
import { KV, Page, Section, State, useLoad } from './common';
import { dayRange } from '../Flows/logic';
import { day, money, month } from './logic';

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
          <Section title="Stays on this statement">
            {s.lines.length === 0 ? <P quiet>None.</P> : s.lines.map((l2) => (
              <Section key={l2.number}><P>{`${l2.number}${l2.status === 'cancelled' ? ' (cancelled)' : ''}: ${l2.listing}`}</P><P quiet>{`${dayRange(l2.check_in, l2.check_out)}, ${l2.nights} nights`}</P>
                <KV k="Stay revenue" v={money(l2.base_cents)} /><KV k={`Fee (${l2.fee_pct}%)`} v={`-${money(l2.fee_cents)}`} /><KV k="Damage paid" v={money(l2.damage_cents)} /><KV k="Your share" v={money(l2.owner_cents + l2.damage_cents)} /></Section>))}
          </Section>
          {waitingWords(s.waiting) ? <P quiet>{waitingWords(s.waiting)}</P> : null}
          {s.monthly?.length ? <Section title="Flat amount for the month">{s.monthly.map((m) => <KV key={m.listing_id} k={m.listing} v={`-${money(m.amount_cents)}`} />)}<P quiet>It is part of the management fee below.</P></Section> : null}
          <Section title="Expenses charged to you">{s.expenses.length === 0 ? <P quiet>None.</P> : s.expenses.map((e, i) => <KV key={i} k={`${day(e.spent_on)}, ${e.listing}: ${e.note}`} v={`-${money(e.amount_cents)}`} />)}</Section>
          <Section>
            <KV k="Stay revenue for you" v={money(s.stays_cents)} /><KV k="Management fee" v={money(-s.fee_cents)} /><KV k="Damage paid by guests" v={money(s.damage_cents)} /><KV k="Expenses" v={money(-s.expense_cents)} />
            {s.carried_cents ? <KV k="Balance from an earlier statement" v={money(s.carried_cents)} /> : null}
            <KV k={s.net_cents < 0 ? 'Carried to your next statement' : 'Amount for you'} v={money(s.net_cents)} />
          </Section>
          {s.payout ? <P>{`Payout: ${s.payout.status === 'sent' ? `sent ${day(s.payout.sent_at)}${s.payout.manual ? ' by bank transfer' : ''}` : `due from ${day(s.payout.eligible_at)}`}.`}</P> : null}
          {s.note ? <P>{s.note}</P> : null}
          <P quiet>Taxes guests pay go to the government and are not revenue. The cleaning fee and the damage deposit are handled as your agreement says. Questions about this statement: reply to the statement email.</P>
          <FileButton title="Download this statement (PDF)" get={() => account.statementPdf(s.id)} />
        </>;
      }}</State>
    </Page>
  );
}
