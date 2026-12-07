import { useCallback, useEffect, useState } from 'react';
import { Text } from 'react-native';
import { Button, H1, P, Screen, Skeleton, Card, Note, useTheme } from '../../ui';
import type { CheckinVisits, StayFull, StayMore } from '../../api-account';
import { account } from './store';
import { KV, Section, useNav } from './common';
import { AddToCalendar, Arriving, ArrivalPhotos, CancelStay, CheckinDetails, Charges, Claims, MonthlyCheckin, Messages, PhotoId, Problems, Review, SecondContact, Tip } from './StayParts';
import { PAYMENT_KIND, STAY_WORDS, dayClock, money, plural, staySections, stayIcs } from './logic';

// One stay for its guest (site: /account/stays/[number]). The address and the way in appear only for a signed, paid stay
// inside the check-in window; they are never kept on the phone. The database decides what is open.
export function AccountStay({ number }: { number: string }) {
  const { c } = useTheme(); const { ext, back } = useNav();
  const [s, setS] = useState<StayFull | null>(null); const [more, setMore] = useState<StayMore | null>(null); const [ci, setCi] = useState<CheckinVisits | null>(null); const [err, setErr] = useState<string | null>(null);
  const [agreement, setAgreement] = useState(false);
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([account.stay(number), account.stayMore(number)]);
    if (a.ok) { setS(a.data); setErr(null); } else setErr(a.error);
    if (b.ok) { setMore(b.data.more); setCi(b.data.checkin); }
  }, [number]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  if (!s) return <Screen>{back ? <Button title="Back" kind="quiet" onPress={back} /> : null}{err ? <Card><Note kind="bad">{err}</Note><Button title="Try again" kind="quiet" onPress={load} /></Card> : <Skeleton lines={6} />}</Screen>;
  const sec = staySections(s.status, { more: !!more, ops: !!s.ops, checkin: !!ci && ci.visits.length > 0 });
  return (
    <Screen>
      {back ? <Button title="Back" kind="quiet" onPress={back} /> : null}
      <H1>{s.listing.title}</H1>
      <P quiet>{`${s.listing.location}. ${s.check_in} to ${s.check_out}, ${plural(s.guests, 'guest')}.`}</P>
      <Text style={{ fontWeight: '700', fontSize: 16, color: c.text }}>{STAY_WORDS[s.status] ?? s.status}</Text>
      {err ? <Note kind="warn">{`${err} Showing what we had last.`}</Note> : null}
      {s.offer && sec.offer ? <Button kind="accent" title={s.status === 'offered' ? 'See the offer, sign and pay' : 'Pay to confirm'} onPress={() => ext.offer(s.offer!.token)} /> : null}
      {sec.checkin ? <><CheckinDetails s={s} /><AddToCalendar s={s} ics={stayIcs(s)} /></> : null}
      {ci && sec.visits ? <MonthlyCheckin ci={ci} number={s.number} reload={load} /> : null}
      <PhotoId s={s} reload={load} />
      {more ? <Arriving s={s} more={more} reload={load} /> : null}
      {more ? <Problems s={s} more={more} reload={load} /> : null}
      {more && sec.messages ? <Messages s={s} more={more} reload={load} /> : null}
      <ArrivalPhotos s={s} reload={load} />
      <Charges s={s} reload={load} />
      <Tip s={s} />
      {more ? <Claims s={s} more={more} reload={load} /> : null}
      {more ? <Review s={s} more={more} reload={load} /> : null}
      {s.offer ? (
        <Section title="Price and payments">
          {s.offer.quote.lines.map((l) => <KV key={l.code + l.label} k={l.label} v={money(l.amount_cents)} />)}
          <KV k="Total" v={money(s.offer.total_cents)} /><KV k="Received" v={money(s.paid_cents)} />
          {s.payments.length > 0 ? <><P>Receipts</P>{s.payments.map((p) => <KV key={p.at + p.kind} k={`${PAYMENT_KIND[p.kind] ?? p.kind}, ${dayClock(p.at)}${p.status !== 'succeeded' ? `, ${p.status}` : ''}`} v={`${p.kind === 'refund' ? '-' : ''}${money(p.amount_cents)}`} />)}</> : null}
        </Section>) : null}
      {s.agreement ? (
        <Section title="Your signed agreement"><P quiet>{`Signed by ${s.agreement.signer_name} on ${dayClock(s.agreement.signed_at)}.`}</P>
          <Button kind="quiet" title={agreement ? 'Hide it' : 'Read it'} onPress={() => setAgreement((v) => !v)} />{agreement ? <P>{s.agreement.document}</P> : null}</Section>) : null}
      {sec.secondContact ? <SecondContact s={s} reload={load} /> : null}
      {sec.cancel ? <CancelStay s={s} reload={load} /> : null}
    </Screen>
  );
}
