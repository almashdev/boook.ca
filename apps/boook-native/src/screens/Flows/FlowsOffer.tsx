import { useEffect, useState } from 'react';
import { openOutside } from '../../links';
import { Button, Card, Field, H1, H2, P, Screen, success } from '../../ui';
import type { PayStep, Stroke } from '../../api-flows';
import { flows, useGo } from './flowsApi';
import { Callout, Fact, Loaded, Section, SignaturePad, Tick, useLoad } from './parts';
import { dollars, offerAction, offerEnded, offerLead, offerTitle, signed } from './logic';

// /offer/[token]: the price line by line, the stay agreement with the house rules, and one form to sign and pay.
export function FlowsOffer({ token, paid, pay }: { token: string; paid?: string; pay?: string }) {
  const go = useGo();
  const s = useLoad(() => flows.offer(token, pay === 'etransfer' ? 'etransfer' : undefined), [token, pay]);
  const [agree, setAgree] = useState(false); const [name, setName] = useState<string | null>(null); const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const next = (step: PayStep) => {
    if (step.kind === 'card') go(`/pay/card/${step.payment_id}?offer=${token}`);
    else if (step.kind === 'test') go(`/pay/test/${step.payment_id}?offer=${token}`);
    else s.load();
  };
  // an older link: the newest offer, never the old amount
  const newest = s.data?.next_token;
  useEffect(() => { if (newest) go(`/offer/${newest}`, 'return'); }, [newest]); // eslint-disable-line react-hooks/exhaustive-deps -- once for each newer offer
  async function askAgain() {
    setBusy(true); setError('');
    const r = await flows.askAgain(token);
    setBusy(false);
    if (r.ok) s.load(); else setError(r.error);
  }
  async function signAndPay(typed: string) {
    setBusy(true); setError('');
    const r = await flows.sign(token, { name: typed, agree, strokes });
    setBusy(false);
    if (r.ok) { success(); next(r.data.pay); } else { setError(r.error); if (r.code === 'refused') s.load(); }
  }
  async function payAgain() {
    setBusy(true); setError('');
    const r = await flows.pay(token);
    setBusy(false);
    if (r.ok) next(r.data.pay); else setError(r.error);
  }
  return (
    <Loaded s={s} lines={8}>{(o) => {
      const typed = name ?? o.guest_name ?? '';
      const done = o.paid && o.signed && o.due_cents <= 0, due = o.signed && o.due_cents > 0 ? o.due_cents : o.total_cents, action = offerAction(o);
      return (
        <Screen>
          <P quiet>{`Stay ${o.number}`}</P>
          <H1>{offerTitle(o)}</H1>
          <P>{offerLead(o)}</P>
          {paid && !o.paid ? <Callout text="Your payment is being confirmed. This page updates in a moment: pull down to reload it, and we will email your receipt." /> : null}
          {done ? (
            <Callout title="Signed and paid. Thank you.">
              <P>The address and how to get in arrive by email before check-in.</P>
              <Button kind="quiet" title="See your stay" onPress={() => go(`/account/stays/${o.number}`)} />
              <Button kind="quiet" title="Add it to your calendar" onPress={() => { openOutside(o.ics_url); }} />
            </Callout>) : null}
          {o.credit_cents ? <Callout text={`${dollars(o.credit_cents, true)} comes back to you. A person on our team checks it and sends it.`} /> : null}
          {offerEnded(o) ? (
            <Callout kind="bad" title={o.asked_again ? 'We have your request for a new offer.' : 'This offer has ended.'}>
              <P>{o.asked_again ? 'It comes by email. Nothing was charged.' : `Nothing was charged.${o.shut ? ` ${o.shut}` : ''}`}</P>
              {error ? <P>{error}</P> : null}
              {o.asked_again ? null : o.can_ask_again ? <Button busy={busy} title="Ask for a new offer" onPress={askAgain} /> : <Button kind="quiet" title="Pick other dates" onPress={() => go(`/book/${o.listing.slug}`)} />}
            </Callout>) : null}
          {o.shut && !offerEnded(o) && !done ? (
            <Callout kind="bad" title={o.shut}><P>{o.signed ? 'You owe nothing for them. Reply to our email and we find you another place or other dates.' : 'Nothing was charged. Pick other dates and ask again.'}</P></Callout>) : null}
          <Section title="The price">
            {o.message ? <Callout text={o.message} /> : null}
            <Card>
              {o.quote.lines.map((l) => <Fact key={l.code + l.label} k={l.label} v={signed(l.amount_cents)} />)}
              <Fact k="Total" v={dollars(o.total_cents, true)} strong />
            </Card>
            {o.deposit_cents > 0 ? <P quiet>{`Damage deposit: a hold of ${dollars(o.deposit_cents, true)} is placed on your card before check-in. It is not a charge and is released after check-out.`}</P> : null}
            {!o.signed && !offerEnded(o) ? <P quiet>{`This offer is open until ${o.expires_label}`}</P> : null}
          </Section>
          <Section title="Stay agreement and house rules"><Card><P exact>{o.agreement}</P></Card></Section>
          {action === 'sign' ? (
            <Card>
              <H2>Sign and pay</H2>
              <Tick on={agree} onChange={setAgree}>I have read and agree to the stay agreement and the house rules above.</Tick>
              <Field label="Your full name" value={typed} onChangeText={setName} autoComplete="name" textContentType="name" autoCapitalize="words" maxLength={120} />
              <SignaturePad value={strokes} onChange={setStrokes} />
              {error ? <Callout kind="bad" text={error} /> : null}
              <Button busy={busy} title={`Sign and pay ${dollars(o.total_cents, true)}`} onPress={() => signAndPay(typed)} />
              <P quiet>You pay on our payment provider&apos;s secure sheet. We never see your card number.</P>
            </Card>) : null}
          {action === 'etransfer' && o.etransfer ? (
            <Card>
              <H2>Pay by Interac e-Transfer</H2>
              <P>Card payments are paused for a short while. Your agreement is signed and the dates are held for you while the payment arrives.</P>
              {o.etransfer.steps ? o.etransfer.steps.map((x, i) => <P key={x}>{`${i + 1}. ${x}`}</P>)
                : <P>{`Write to ${o.etransfer.help} with ${o.number} and we will send you a way to pay. Nothing has been charged.`}</P>}
            </Card>) : null}
          {action === 'pay' ? (
            <Card>
              <H2>Pay to confirm</H2>
              <P>{due < o.total_cents ? 'This is what is left for your stay.' : 'Your agreement is signed. Pay the total to confirm the stay.'}</P>
              {error ? <Callout kind="bad" text={error} /> : null}
              <Button busy={busy} title={`Pay ${dollars(due, true)}`} onPress={payAgain} />
            </Card>) : null}
        </Screen>);
    }}</Loaded>
  );
}
