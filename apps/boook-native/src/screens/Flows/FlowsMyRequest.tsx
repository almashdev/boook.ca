import { openOutside } from '../../links';
import { Button, Card, H1, H2, P, Screen } from '../../ui';
import { flows, useGo } from './flowsApi';
import { Callout, Fact, Loaded, useLoad } from './parts';
import { dollars, requestWords } from './logic';

// /my-request/[token]: the guest's own view of a request, by the private link in the email. No sign-in, no staff notes, no exact address.
export function FlowsMyRequest({ token }: { token: string }) {
  const go = useGo();
  const s = useLoad(() => flows.request(token), [token]);
  return (
    <Loaded s={s}>{(r) => {
      const { title, line } = requestWords(r.status, r.reply_promise, r.past);
      const rows: Array<[string, string]> = [['Place', r.listing.title], ['Area', r.listing.location], ['Check-in', r.check_in], ['Check-out', r.check_out], ['Guests', String(r.guests)], ['requested', 'needs_info', 'declined'].includes(r.status) ? ['Estimate', `${dollars(r.estimate_cents)} before taxes and fees`] : ['Total', dollars(r.estimate_cents)]];
      return (
        <Screen>
          <P quiet>{`Stay request ${r.number}`}</P>
          <H1>{title}</H1>
          <P>{line}</P>
          {r.staff_reply ? <Callout title="Message from our team" text={r.staff_reply} /> : null}
          {r.offer_token && ['offered', 'accepted'].includes(r.status) ? <Button kind="accent" title={r.status === 'offered' ? 'See the offer, sign and pay' : 'Pay to confirm'} onPress={() => go(`/offer/${r.offer_token}`)} /> : null}
          {['confirmed', 'checked_in'].includes(r.status) ? <Button title="See your stay" onPress={() => go(`/account/stays/${r.number}`)} /> : null}
          <H2>Your request</H2>
          <Card>{rows.map(([k, v]) => <Fact key={k} k={k} v={v} />)}</Card>
          <Button title="See the place" onPress={() => go(`/book/${r.listing.slug}`)} />
          <Button kind="quiet" title="Email us about it" onPress={() => { openOutside(`mailto:${r.contact_email}?subject=${encodeURIComponent(`Stay request ${r.number}`)}`); }} />
        </Screen>);
    }}</Loaded>
  );
}
