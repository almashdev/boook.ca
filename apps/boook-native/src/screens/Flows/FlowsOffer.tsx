import { useEffect, useState } from 'react';
import { openOutside } from '../../links';
import { Button, Card, Field, H1, H2, P, Screen, success } from '../../ui';
import type { PayStep, Stroke } from '../../api-flows';
import { GIFT, SAID } from '../../../../../src/lib/invoice.ts';
import { offerMoney, payWords, planLines } from '../../../../../src/lib/pay-plan.ts';
import { flows, useGo } from './flowsApi';
import { Callout, Fact, Loaded, Section, SignaturePad, Tick, useLoad } from './parts';
import { dollars, offerAction, offerEnded, offerLead, offerTitle, signed } from './logic';

// /offer/[token]: the price line by line, the stay agreement with the house rules, and one form to sign and pay.
export function FlowsOffer({ token, paid, pay }: { token: string; paid?: string; pay?: string }) {
  const go = useGo();
  const s = useLoad(() => flows.offer(token, pay === 'etransfer' ? 'etransfer' : undefined), [token, pay]);
  const [agree, setAgree] = useState(false); const [name, setName] = useState<string | null>(null); const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [code, setCode] = useState(''); const [giftSaid, setGiftSaid] = useState<{ ok: boolean; text: string } | null>(null);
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
  async function etransferSaid() {
    setBusy(true); setError('');
    const r = await flows.etransferSaid(token);
    setBusy(false);
    if (r.ok) s.load(); else setError(r.error);
  }
  async function useGift() {
    setBusy(true); setGiftSaid(null);
    const r = await flows.useGift(token, code);
    setBusy(false); setGiftSaid({ ok: r.ok, text: r.ok ? r.data.said : r.error });
    if (r.ok) { success(); setCode(''); s.load(); }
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
      // paid in parts: what is asked now is the part that is next, and the stay is fine while no part is due
      const m = { ...o, plan: o.plan ?? null, pay_now_cents: o.pay_now_cents ?? (o.signed ? o.due_cents : o.total_cents), pay_due_cents: o.pay_due_cents ?? o.due_cents };
      const { now, done } = offerMoney(m), say = payWords(m), action = offerAction(o);
      const transfer = action === 'etransfer' && o.etransfer ? (
            <Card>
              <H2>Pay by Interac e-Transfer</H2>
              <P>{m.plan ? say.body : o.due_cents < o.total_cents ? 'Send the amount left with your stay number as the message. We email your receipt when it arrives.' : 'Card payments are paused for a short while. Your agreement is signed and the dates are held for you while the payment arrives.'}</P>
              {o.etransfer.steps ? o.etransfer.steps.map((x, i) => <P key={x}>{`${i + 1}. ${x}`}</P>)
                : <P>{`Write to ${o.etransfer.help} with ${o.number} and we will send you a way to pay. Nothing has been charged.`}</P>}
              {error ? <Callout kind="bad" text={error} /> : null}
              {!o.etransfer.steps ? null : o.etransfer_said_at ? <Callout text={SAID} /> : <Button busy={busy} title="I sent the e-Transfer" onPress={etransferSaid} />}
            </Card>) : null;
      return (
        <Screen>
          <P quiet>{`Stay ${o.number}`}</P>
          <H1>{offerTitle(o, done)}</H1>
          <P>{offerLead(o)}</P>
          {paid && !o.paid ? <Callout text="Your payment is being confirmed. This page updates in a moment: pull down to reload it, and we will email your receipt." /> : null}
          {done ? (
            <Callout title={o.due_cents > 0 ? 'Signed, and every part that is due is paid. Thank you.' : 'Signed and paid. Thank you.'}>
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
          {action === 'pay' ? (
            <Card>
              <H2>{say.title}</H2>
              <P>{say.body}</P>
              {error ? <Callout kind="bad" text={error} /> : null}
              <Button busy={busy} title={`Pay ${dollars(now, true)}`} onPress={payAgain} />
            </Card>) : null}
          {/* signed: paying is the one step left, so it stands above the agreement, as the card button does */}
          {o.signed ? transfer : null}
          <Section title="The price">
            {o.message ? <Callout text={o.message} /> : null}
            <Card>
              {o.quote.lines.map((l) => <Fact key={l.code + l.label} k={l.label} v={signed(l.amount_cents)} />)}
              <Fact k="Total" v={dollars(o.total_cents, true)} strong />
              {o.signed && o.due_cents > 0 && o.due_cents < o.total_cents ? <><Fact k="Received" v={dollars(o.total_cents - o.due_cents, true)} /><Fact k="Left to pay" v={dollars(o.due_cents, true)} strong /></> : null}
            </Card>
            {m.plan ? <Card><H2>Paid in parts</H2>{planLines(m.plan).map(([k, v]) => <Fact key={k} k={k} v={v} />)}</Card> : null}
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
              <Button busy={busy} title={`Sign and pay ${dollars(m.pay_now_cents, true)}`} onPress={() => signAndPay(typed)} />
              <P quiet>You pay on our payment provider&apos;s secure sheet. We never see your card number.</P>
            </Card>) : null}
          {o.signed ? null : transfer}
          {giftSaid?.ok ? <Callout text={giftSaid.text} /> : null}
          {o.gift_cards && o.signed && o.due_cents > 0 && !o.shut ? (
            <Card>
              <H2>{GIFT.use}</H2>
              <P>{GIFT.useHint}</P>
              <Field label="Code" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} maxLength={30} />
              {giftSaid && !giftSaid.ok ? <Callout kind="bad" text={giftSaid.text} /> : null}
              <Button kind="quiet" busy={busy} title="Pay with the gift card" onPress={useGift} />
            </Card>) : null}
        </Screen>);
    }}</Loaded>
  );
}
