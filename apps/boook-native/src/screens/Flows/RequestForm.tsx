import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Done, FormVoice, Button, Card, Field, Note, P, success, useTheme } from '../../ui';
import { space, type } from '../../theme';
import { stayTimes } from '../../words';
import type { Quote, Sent } from '../../api-flows';
import { captureSent, captureTyped } from './leads';
import { flows, useGo } from './flowsApi';
import { RangeDays, Fact, Pills, Tick } from './parts';
import { StepHead } from '../../steps';
import { DatesOpen } from './DatesOpen';
import { HEARD, addNightsTo, dollars, estimateCents, nightsBetween, nightsOverlap, plural, requestMissing, signed, stillNeeded, unitLabel } from './logic';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';
import type { Card as PlaceCard, PriceUnit } from '../../api-flows';

export type RequestListing = Pick<PlaceCard, 'slug' | 'title' | 'price_cents' | 'max_guests' | 'is_sample'> & { price_unit: PriceUnit; taken?: Array<[string, string]>; min_nights?: number };

const SPOKEN = [{ id: 'name', label: 'Full name', kind: 'text' }, { id: 'email', label: 'Email', kind: 'email' }, { id: 'phone', label: 'Phone', kind: 'text' }, { id: 'message', label: 'Message', kind: 'long' }];

// The stay request form, the same fields and words as the site's: dates, guests, name, email, phone, message. It lists what is
// missing beside the send button, keeps what was typed when sending fails, and shows the real price for the dates.
export function RequestForm({ listing, dateFrom = '', dateTo = '', guests = 1, contactEmail, onDone }: { listing: RequestListing; dateFrom?: string; dateTo?: string; guests?: number; contactEmail: string; onDone?: () => void }) {
  const { c } = useTheme();
  const go = useGo();
  const [f, setF] = useState({ name: '', email: '', phone: '', message: '', check_in: dateFrom, check_out: dateTo, guests, consent: false, heard: '' });
  const [how, setHow] = useState<'instant' | 'request'>('instant');
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<Sent | null>(null);
  const [quote, setQuote] = useState<{ key: string; q: Quote } | null>(null);
  const [quoteNote, setQuoteNote] = useState('');
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const left = () => captureTyped('stay_request', f, `/book/${listing.slug}`);
  const nights = nightsBetween(f.check_in, f.check_out);
  const total = estimateCents(listing.price_cents, listing.price_unit, nights, f.guests);
  const clash = !!f.check_in && !!f.check_out && (listing.taken ?? []).some(([a, b]) => nightsOverlap(f.check_in, f.check_out, a, b));
  // the real price for these dates (nights, cleaning fee, each tax), from the same function the offer uses
  const key = `${listing.slug}|${f.check_in}|${f.check_out}|${f.guests}`;
  useEffect(() => {
    if (listing.is_sample || !f.check_in || !f.check_out || f.check_out <= f.check_in) return;
    let live = true;
    const t = setTimeout(() => { flows.quote(listing.slug, f.check_in, f.check_out, f.guests).then((r) => { if (!live) return; if (r.ok) { setQuote({ key, q: r.data }); setQuoteNote(''); } else { setQuote(null); setQuoteNote(r.code === 'offline' ? '' : r.error); } }); }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [key, listing.slug, listing.is_sample, f.check_in, f.check_out, f.guests]);
  const priced = quote && quote.key === key && !listing.is_sample && f.check_in && f.check_out > f.check_in ? quote.q : null;
  const taken = clash || priced?.free === false, least = listing.min_nights ?? 1;
  const missing = useMemo(() => requestMissing(f, listing.max_guests), [f, listing.max_guests]);

  function next() {
    const bad = [...missing.filter((m) => m !== 'Full name' && m !== 'Email address'), ...(nights > 0 && nights < least ? [`a stay of ${least} nights or more`] : [])];
    if (bad.length) { setError(`Still needed: ${bad.join(', ')}.`); return; }
    setError(''); setAt(1);
  }

  async function submit() {
    if (missing.length) { setError(`Still needed: ${missing.join(', ')}.`); return; }
    setBusy(true); setError('');
    const r = await flows.send('stay_request', { listing: listing.slug, check_in: f.check_in, check_out: f.check_out, guests: f.guests, name: f.name, email: f.email, phone: f.phone, message: f.message,
      consent_marketing: f.consent, ...(priced?.instant_book ? { how } : {}), detail: f.heard ? { heard: f.heard } : {}, path: `/book/${listing.slug}` });
    setBusy(false);
    if (r.ok) { captureSent('stay_request'); setSent(r.data); success(); } else setError(r.code === 'offline' ? 'We could not reach BOOOK. Check your connection and try again. What you typed is still here.' : r.error);
  }

  if (sent) return (
    <View accessibilityLiveRegion="polite" style={{ gap: space.m, alignItems: 'center', padding: space.l }}>
      <Done tap={false}>{sent.number ? `Request ${sent.number} sent.` : 'Message sent.'}</Done>
      <P quiet>We will email you shortly.</P>
      {sent.offer_token ? <Button kind="accent" title="These dates are available: sign and pay now" onPress={() => go(`/offer/${sent.offer_token}`)} /> : null}
      {sent.token ? <Button title="See my request" onPress={() => go(`/my-request/${sent.token}`)} /> : null}
      {onDone ? <Button kind="quiet" title="Close" onPress={onDone} /> : null}
    </View>
  );

  return (
    <View style={{ gap: space.m }}>
      <StepHead at={at} title={at === 0 ? 'Your dates' : 'Your details'} />
      {at === 0 ? <>
      <Card><RangeDays key={`${dateFrom}|${dateTo}`} label="Available and taken nights" from={f.check_in} to={f.check_out} taken={listing.taken} onChange={(check_in, check_out) => setF((x) => ({ ...x, check_in, check_out }))} /></Card>
      <Field label={`Guests (up to ${listing.max_guests})`} value={String(f.guests)} keyboardType="number-pad" inputMode="numeric" onChangeText={(t) => set('guests', Math.max(1, Number(t.replace(/\D/g, '')) || 1))} />
      {nights > 0 ? <P quiet>{`${plural(nights, 'night')}.`}</P> : null}
      {nights > 0 && nights < least ? <Note kind="warn">{`This place takes stays of ${least} nights or more.`}</Note> : null}
      {taken && !listing.is_sample ? <DatesOpen slug={listing.slug} from={f.check_in} to={f.check_out} open={priced?.open ?? []} onPick={(o) => setF((x) => ({ ...x, check_in: o.from, check_out: o.to }))} /> : null}
      {quoteNote ? <Note kind="bad">{quoteNote}</Note> : null}
      {priced ? (
        <Card>
          {priced.lines.map((l) => <Fact key={l.code + l.label} k={l.label} v={signed(l.amount_cents)} />)}
          <Fact k="Total" v={dollars(priced.total_cents, true)} strong />
          {stayTimes(priced.check_in_time, priced.check_out_time) ? <P quiet>{stayTimes(priced.check_in_time, priced.check_out_time).trim()}</P> : null}
          {priced.nudge ? <View style={{ gap: space.s, marginVertical: space.s }} accessibilityRole="summary" testID="estimate-upsell"><P>{priced.nudge.text}</P><Button title={priced.nudge.button} kind="quiet" onPress={() => set('check_out', addNightsTo(f.check_in, nights + priced.nudge!.addNights))} /></View> : null}
          {priced.deposit_cents > 0 ? <P quiet>{`Plus a damage deposit hold of ${dollars(priced.deposit_cents, true)} before check-in. It is a hold, not a charge.`}</P> : null}
          {priced.instant_book ? (
            <View style={{ gap: space.s, marginTop: space.s }}>
              <Pills label="How do you want to book?" value={how} onChange={(v) => setHow(v as 'instant' | 'request')} options={[{ value: 'instant', label: 'Book instantly' }, { value: 'request', label: 'Request to book' }]} />
              <P quiet>{how === 'instant' ? (priced.free ? 'Book instantly: these dates are available, so you sign and pay right after sending.' : 'Book instantly: some nights are taken, so it goes as a request and we suggest the closest available dates.') : 'Request to book: we answer first with an offer, nothing is charged.'}</P>
            </View>) : null}
        </Card>
      ) : (
        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.m }}>
            <Text style={{ flex: 1, color: c.text2, fontSize: 15 }}>
              {listing.price_unit === 'night' || listing.price_unit === 'day' ? `${dollars(listing.price_cents)} × ${Math.max(nights, 1)} ${unitLabel(listing.price_unit)}${Math.max(nights, 1) > 1 ? 's' : ''}`
                : listing.price_unit === 'person' ? `${dollars(listing.price_cents)} × ${f.guests} guest${f.guests > 1 ? 's' : ''}` : `${dollars(listing.price_cents)} per ${unitLabel(listing.price_unit)}`}
              {'\n'}Estimate before taxes and fees
            </Text>
            <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>{dollars(total)}</Text>
          </View>
        </Card>)}
      {error ? <Note kind="bad">{error}</Note> : null}
      <Button title="Continue" onPress={next} />
      </> : <>
      <FormVoice fields={SPOKEN} values={f} onFill={(got) => setF((x) => ({ ...x, ...got }))} />
      <Field label="Full Name *" value={f.name} onChangeText={(t) => set('name', t)} onBlur={left} autoComplete="name" textContentType="name" autoCapitalize="words" />
      <Field label="Email *" value={f.email} onChangeText={(t) => set('email', t)} onBlur={left} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" inputMode="email" />
      {isAppleRelay(f.email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
      <Field label="Phone" value={f.phone} onChangeText={(t) => set('phone', t)} onBlur={left} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
      <Field label="Message (optional)" value={f.message} onChangeText={(t) => set('message', t)} multiline numberOfLines={3} placeholder="Purpose of the stay, arrival time, a prize code..." style={{ minHeight: 80, textAlignVertical: 'top' }} />
      <Pills label="How did you hear about us? (optional)" value={f.heard} onChange={(v) => set('heard', f.heard === v ? '' : v)} options={HEARD.map((x) => ({ value: x, label: x }))} />
      <Tick on={f.consent} onChange={(v) => set('consent', v)}>Email me BOOOK offers and new places. Optional. Unsubscribe with one click at any time.</Tick>
      {error ? <Note kind="bad">{`${error} You can also write to ${contactEmail}.`}</Note> : missing.length > 0 ? <P quiet>{stillNeeded(missing)}</P> : null}
      <Button kind="quiet" title="Back" onPress={() => { setError(''); setAt(0); }} />
      <Button busy={busy} title={listing.is_sample ? 'Request one like this' : priced?.instant_book ? (how === 'instant' ? 'Book instantly' : 'Request to book') : 'Send stay request'} onPress={submit} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, alignItems: 'center' }}>
        <Text style={{ color: c.text2, fontSize: type.small, lineHeight: 22 }}>By sending you agree to our <Text accessibilityRole="link" onPress={() => go('/terms')} style={{ color: c.text, textDecorationLine: 'underline' }}>Terms of Service</Text> and <Text accessibilityRole="link" onPress={() => go('/privacy')} style={{ color: c.text, textDecorationLine: 'underline' }}>Privacy Policy</Text></Text>
      </View>
      </>}
    </View>
  );
}
