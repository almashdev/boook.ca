import { stop } from '@almash/kit/time';
import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { useFresh } from '../../nav/fresh';
import { Button, H1, P, Screen, Skeleton, Card, Note, useTheme } from '../../ui';
import { planLines } from '../../../../../src/lib/pay-plan.ts';
import type { StayFull, StayMoreView } from '../../api-account';
import { account } from './store';
import { KV, Section, useNav } from './common';
import { AddToCalendar, Arriving, ArrivalPhotos, CancelStay, CheckinDetails, Charges, Claims, DepositHold, MonthlyCheckin, Messages, PhotoId, Problems, Review, SecondContact, Tip } from './StayParts';
import { ChangeStay, FileButton, HouseGuide, NextThing, Owed, Ready, StepLine } from './StayPlan';
import { dayRange } from '../Flows/logic';
import { DrawnSignature } from '../Flows/parts';
import { stayTimes } from '../../words';
import { PAYMENT_KIND, STAY_WORDS, dayClock, money, plural, staySections, stayIcs } from './logic';

// One stay for its guest (site: /account/stays/[number]). The address and the way in appear only for a signed, paid stay
// inside the check-in window; they are never kept on the phone (src/kept.ts). The database decides what is open.
export function AccountStay({ number, at }: { number: string; at?: string }) {
  const { c } = useTheme(); const { back } = useNav();
  const [s, setS] = useState<StayFull | null>(null); const [view, setView] = useState<StayMoreView | null>(null); const [err, setErr] = useState<string | null>(null);
  // the copy from this phone has no address, no second contact and no prices: nothing may be changed on it
  const [saved, setSaved] = useState(false);
  const [agreement, setAgreement] = useState(false);
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([account.stay(number), account.stayMore(number)]);
    if (a.ok) { setS(a.data); setSaved(!!a.savedAt); setErr(null); } else setErr(a.error);
    if (b.ok) setView(b.data);
  }, [number]);
  useFresh(load);
  if (!s) return <Screen>{back ? <Button title="Back" kind="quiet" onPress={back} /> : null}{err ? <Card><Note kind="bad">{err}</Note><Button title="Try again" kind="quiet" onPress={load} /></Card> : <Skeleton lines={6} />}</Screen>;
  const more = view?.more ?? null, ci = view?.checkin ?? null;
  const sec = staySections(s.status, { more: !!more, ops: !!s.ops, checkin: !!ci && ci.visits.length > 0 });
  // a change we said yes to waits for the guest: it stands right under the words that point at it
  const waiting = !!view?.plan?.asks.some((a) => a.status === 'approved'), change = view && !['checked_out', 'completed'].includes(s.status) ? <ChangeStay number={s.number} checkOut={s.check_out} v={view} reload={load} /> : null;
  const guide = <HouseGuide number={s.number} on={!!view?.plan?.guide} start={at === 'guide'} />;
  return (
    <Screen>
      {back ? <Button title="Back" kind="quiet" onPress={back} /> : null}
      <H1>{s.listing.title}</H1>
      <P quiet>{`${s.listing.location}. ${dayRange(s.check_in, s.check_out)}, ${plural(s.guests, 'guest')}.${stayTimes(s.in_time, s.out_time)}`}</P>
      <Text style={{ fontWeight: '700', fontSize: 16, color: c.text }}>{STAY_WORDS[s.status] ?? s.status}</Text>
      {err ? <Note kind="warn">{`${err} Showing what we had last.`}</Note> : null}
      {at === 'guide' ? guide : null}
      {view ? <><StepLine v={view} /><Owed rows={view.owed} />{view.plan?.credit_cents ? <Note kind="ok">{`${money(view.plan.credit_cents)} comes back to you. The price went down after you paid. A person on our team checks it and sends it.`}</Note> : null}<NextThing v={view} number={s.number} reload={load} />{waiting ? change : null}<Ready v={view} /></> : null}
      {sec.checkin ? <><CheckinDetails s={s} saved={saved} /><AddToCalendar s={s} ics={stayIcs(s)} /></> : null}
      {at === 'guide' ? null : guide}
      {ci && sec.visits ? <MonthlyCheckin ci={ci} number={s.number} reload={load} /> : null}
      <PhotoId s={s} reload={load} />
      <DepositHold s={s} reload={load} />
      {more ? <Arriving s={s} more={more} reload={load} /> : null}
      {more ? <Problems s={s} more={more} reload={load} /> : null}
      {more && sec.messages ? <Messages s={s} more={more} reload={load} /> : null}
      {waiting ? null : change}
      <ArrivalPhotos s={s} reload={load} />
      <Charges s={s} reload={load} />
      <Tip s={s} />
      {more ? <Claims s={s} more={more} reload={load} /> : null}
      {more ? <Review s={s} more={more} reload={load} /> : null}
      {s.offer ? (
        <Section title="Price and payments">
          {s.offer.quote.lines.map((l) => <KV key={l.code + l.label} k={l.label} v={money(l.amount_cents)} />)}
          <KV k="Total" v={money(s.offer.total_cents)} /><KV k="Received" v={money(s.paid_cents)} />{view?.plan?.balance_cents ? <KV k="Left to pay" v={money(view.plan.balance_cents)} /> : null}{planLines(view?.plan?.plan).map(([k, v]) => <KV key={k} k={k} v={v} />)}{view?.plan?.credit_cents ? <KV k="Coming back to you" v={money(view.plan.credit_cents)} /> : null}
          {(s.deposit_invoices ?? []).map((x) => <P key={x.number}>{`${x.taken ? 'We took' : 'We use'} ${money(x.cents)} of your deposit for invoice ${x.number}.`}</P>)}
          {s.payments.length > 0 ? <><P>Receipts</P>{s.payments.map((p) => <KV key={p.at + p.kind} k={`${PAYMENT_KIND[p.kind] ?? p.kind}, ${dayClock(p.at)}${p.status !== 'succeeded' ? `, ${p.status}` : ''}`} v={`${p.kind === 'refund' ? '-' : ''}${money(p.amount_cents)}`} />)}<FileButton title="Download my receipt (PDF)" get={() => account.receipt(s.number)} /></> : null}
        </Section>) : null}
      {s.agreement ? (
        <Section title="Your signed agreement"><P quiet>{`Signed by ${s.agreement.signer_name} on ${stop(dayClock(s.agreement.signed_at))}`}</P>
          <Button kind="quiet" title={agreement ? 'Hide it' : 'Read it'} onPress={() => setAgreement((v) => !v)} />{agreement ? <><P exact>{s.agreement.document}</P><DrawnSignature png={s.agreement.drawn_png} name={s.agreement.signer_name} on={dayClock(s.agreement.signed_at)} /></> : null}<FileButton title="Download it (PDF)" get={() => account.agreement(s.number)} /></Section>) : null}
      {sec.secondContact && !saved ? <SecondContact s={s} reload={load} /> : null}
      {sec.cancel && !saved ? <CancelStay s={s} reload={load} /> : null}
    </Screen>
  );
}
