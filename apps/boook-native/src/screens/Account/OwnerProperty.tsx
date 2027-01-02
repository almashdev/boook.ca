import { torontoToday } from '../Flows/logic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Image, Text, View } from 'react-native';
import { useFresh } from '../../nav/fresh';
import { actionWords, progressWords, STATE_WORDS, waitsOn, type Track } from '@almash/kit/steps';
import { Badge, Button, Card, Field, H2, Note, H1, P, Screen, Skeleton, useTheme } from '../../ui';
import { space } from '../../theme';
import type { PropertyForm, PropertyView } from '../../api-account';
import { DateField } from '../Flows/parts';
import { account } from './store';
import { MultiPhoto } from '@almash/kit/native-app/upload-parts';
import { MB, own as ownGroup, uploads } from '../../uploads';
import { GuideEditor, MonthView } from './OwnerTools';
import { KV, Section, useAction, useMsg, useNav } from './common';
import { OWNER_WORDS, checkDates, checkOffline, checkPrices, day, money, propertyEditable, propertyForm, propertyPayload } from './logic';

// the same edits as the site (src/lib/photo-edit.ts)
const EDITS = [['left', 'Turn left'], ['right', 'Turn right'], ['light', 'Brighten'], ['crop_start', 'Crop, keep top or left'], ['crop_centre', 'Crop, keep centre'], ['crop_end', 'Crop, keep bottom or right']] as const;
function PropertyPhoto({ id, alt, edit }: { id: string; alt: string; edit?: string | null }) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => { account.photo(id).then((r) => { if (r.ok) setUri(`data:${r.data.content_type ?? 'image/jpeg'};base64,${r.data.b64}`); }); }, [id, edit]);
  const { c } = useTheme();
  return <View style={{ aspectRatio: 4 / 3, backgroundColor: c.surface, borderRadius: 0, overflow: 'hidden' }}>{uri ? <Image source={{ uri }} accessibilityLabel={alt} alt={alt} style={{ flex: 1 }} resizeMode="cover" /> : null}</View>;
}
function Steps({ t }: { t: Track }) {
  const cur = t.stages.find((s) => s.state === 'current'); const action = actionWords(cur, 'owner');
  return (
    <Section title="Your steps to go live">
      <P><Text style={{ fontWeight: '700' }}>{waitsOn(t.actor, 'owner', 'BOOOK')}</Text>{`. ${progressWords(t)}${cur && t.days_in_stage > 0 ? `, ${t.days_in_stage} day${t.days_in_stage === 1 ? '' : 's'} at this step` : ''}.`}</P>
      {action ? <P>{[action, t.actor === 'owner' && cur?.where ? `Where: ${cur.where}` : '', cur?.expected ? `Time: ${cur.expected.toLowerCase()}` : ''].filter(Boolean).map((x) => `${x.replace(/\.$/, '')}.`).join(' ')}</P> : null}
      {cur?.why && t.actor === 'owner' ? <P quiet>{`Why: ${cur.why}`}</P> : null}
      {cur && cur.blockers.length > 0 ? cur.blockers.map((b) => <P key={b} quiet>{`• ${b}`}</P>) : null}
      {t.stages.map((s, i) => <KV key={s.code} k={`${i + 1}. ${s.label}`} v={`${STATE_WORDS[s.state]}${s.override ? ` (${s.override.note})` : ''}`} />)}
    </Section>
  );
}

// One property (site: /owner/properties/[id]): steps to go live, the details form, photos, calendar, own stays, take offline.
export function OwnerProperty({ id, at: start }: { id: string; at?: string }) {
  const { go, ext, back } = useNav();
  const [v, setV] = useState<PropertyView | null>(null); const [err, setErr] = useState<string | null>(null); const [f, setF] = useState<PropertyForm | null>(null);
  const [m, setM, note] = useMsg(); const { busy, run: act } = useAction(setM);
  // the answer shows in the section whose button was pressed: the page is long and its top is far away
  const [spot, setSpot] = useState<'top' | 'details' | 'photos' | 'stay' | 'offline'>('top'); const at = (x: typeof spot) => (m && spot === x ? note : null);
  const from = (x: typeof spot) => { const run: typeof act = (...a) => { setSpot(x); return act(...a); }; return { run, bad: (text: string) => { setSpot(x); setM({ kind: 'bad', text }); } }; };
  const top = from('top'), details = from('details'), photos = from('photos'), stay = from('stay'), offline = from('offline');
  const [editing, setEditing] = useState<string | null>(null); const [own, setOwn] = useState({ check_in: '', check_out: '', guests: '1', reason: '' }); const [off, setOff] = useState({ from: '', to: '', reason: '' });
  // a copy from this phone is only read: the form fills again when the site answers
  const copied = useRef(false), [copy, setCopy] = useState(false);
  const load = useCallback(async () => { const r = await account.property(id); if (r.ok) { setV(r.data); setErr(null); const now = propertyForm(r.data.property), was = copied.current; copied.current = !!r.savedAt; setCopy(!!r.savedAt); setF((x) => (x && !was ? x : now)); } else setErr(r.error); }, [id]);
  useFresh(load);
  if (!v || !f) return <Screen>{back ? <Button title="Back" kind="quiet" onPress={back} /> : null}{err ? <Card><Note kind="bad">{err}</Note><Button title="Try again" kind="quiet" onPress={load} /></Card> : <Skeleton lines={6} />}</Screen>;
  const p = v.property, editable = propertyEditable(p), today = torontoToday();
  const set = (k: keyof PropertyForm) => (x: string) => setF({ ...f, [k]: x });
  const refresh = async () => { await load(); };
  async function save() {
    const pr = checkPrices(f!.owner_min, f!.owner_max); if (!pr.ok) return details.bad(pr.error);
    await details.run(() => account.saveProperty(id, propertyPayload(p, f!)), 'Saved.', refresh);
  }
  return (
    <Screen>
      {back ? <Button title="Back" kind="quiet" onPress={back} /> : null}
      <H1>{p.title}</H1>
      <P quiet>{`${p.address}. ${OWNER_WORDS[p.status === 'live' ? 'live' : p.review] ?? p.review}.`}</P>
      {err ? <Note kind="warn">{`${err} Showing what we had last.`}</Note> : null}
      {at('top')}{copy ? <P quiet>Changes need a signal.</P> : null}
      {start === 'guide' ? <GuideEditor id={id} start /> : null}
      {p.review === 'changes' && p.review_note ? <Card><P>{`Our team asked for changes: ${p.review_note}`}</P></Card> : null}
      {v.steps && v.steps.stage ? <Steps t={v.steps as unknown as Track} /> : null}
      {p.status !== 'live' ? (
        <Section title="Before it goes live">
          {p.blockers.length === 0 ? <P>{`Everything is in. ${p.review === 'submitted' ? 'Our team is reviewing it now.' : 'Send it for review.'}`}</P> : p.blockers.map((b) => <P key={b}>{`• ${b}`}</P>)}
          {editable ? <Button kind="accent" title="Send for review" busy={busy} disabled={copy} onPress={() => top.run(() => account.submitProperty(id), 'Sent. Our team is reviewing it now.', refresh)} /> : null}
          {p.agreement?.status === 'sent' ? <Button kind="quiet" title="Read and sign the agreement" onPress={() => ext.open(`/owner/agreements/${p.agreement!.token}`)} /> : null}
        </Section>) : null}
      {p.status === 'live' ? (
        <Section title="Guest QR code">
          <P quiet>Every guest can scan your property&apos;s code to add a car, a boat or jet ski, or a chauffeur to their stay. It is on your listing page. Print the sign for the property or show it on a screen.</P>
          <Button kind="quiet" title="Open the printable sign" onPress={() => go({ portal: 'owner', screen: 'sign', id })} />
          {v.referrals ? <P quiet>{`Scans: ${v.referrals.scans30} in the last 30 days, ${v.referrals.scans} in all. Choices opened: ${['cars:Car rentals', 'boats:Boat and jet ski rentals', 'chauffeur:Chauffeur service'].map((x) => { const [k, t] = x.split(':'); return `${t!.toLowerCase()} ${v.referrals!.clicks[k!] ?? 0}`; }).join(', ')}.`}</P> : null}
        </Section>) : null}
      <Section title="Details">
        {!editable ? <P quiet>The property is with our team or live, so the words and rooms change through us: email us what to change. Your price limits change here at any time.</P> : null}
        {editable ? <>
          <Field label="Title" value={f.title} onChangeText={set('title')} maxLength={120} />
          <Field label="Description (what guests read, 80 characters or more)" value={f.description} onChangeText={set('description')} multiline maxLength={4000} />
          <Field label="Bedrooms" value={f.bedrooms} onChangeText={set('bedrooms')} keyboardType="number-pad" /><Field label="Beds" value={f.beds} onChangeText={set('beds')} keyboardType="number-pad" />
          <Field label="Bathrooms" value={f.baths} onChangeText={set('baths')} keyboardType="decimal-pad" /><Field label="Sleeps" value={f.max_guests} onChangeText={set('max_guests')} keyboardType="number-pad" />
          <Field label="Amenities, separated by commas" value={f.amenities} onChangeText={set('amenities')} />
          <Field label="House rules" value={f.house_rules} onChangeText={set('house_rules')} multiline maxLength={4000} />
          <Field label="Nightly price you suggest ($)" value={f.price} onChangeText={set('price')} keyboardType="decimal-pad" /></> : null}
        <Field label="Lowest nightly price ($)" value={f.owner_min} onChangeText={set('owner_min')} keyboardType="decimal-pad" /><Field label="Highest nightly price ($)" value={f.owner_max} onChangeText={set('owner_max')} keyboardType="decimal-pad" />
        <P quiet>We set the nightly rate for each date between your lowest and highest price. Leave them empty to let us set it.</P>
        <Button title="Save details" busy={busy} disabled={copy} onPress={save} />{at('details')}
      </Section>
      <Section title="Photos">
        <P quiet>{`Real photos of this property only, at least ${p.min_photos}. The cover photo is the first guests see: a bright main room or the outside works best. JPG or PNG, up to 12 MB each.`}</P>
        {p.photos.length > 1 ? (p.cover_auto ? <P quiet>We picked the cover by shape, size, sharpness and light. Make another photo the cover and your choice stays.</P>
          : <Button kind="quiet" title="Pick the cover for me" onPress={() => photos.run(() => account.photoChange(id, p.photos[0]!.id, 'best'), 'Saved.', refresh)} />) : null}
        {p.photos.map((ph, i) => (
          <View key={ph.id} style={{ gap: space.s }}>
            <PropertyPhoto id={ph.id} edit={ph.edit} alt={`${p.title}, photo ${i + 1}${ph.cover ? ', the cover' : ''}`} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s, alignItems: 'center' }}>
              {ph.cover ? <Badge>Cover</Badge> : <Button kind="quiet" title="Make cover" onPress={() => photos.run(() => account.photoChange(id, ph.id, 'cover'), 'Saved.', refresh)} />}
              {i > 0 ? <Button kind="quiet" title="Earlier" onPress={() => photos.run(() => account.photoChange(id, ph.id, 'up'), 'Saved.', refresh)} /> : null}{i < p.photos.length - 1 ? <Button kind="quiet" title="Later" onPress={() => photos.run(() => account.photoChange(id, ph.id, 'down'), 'Saved.', refresh)} /> : null}
              <Button kind="quiet" title="Remove" onPress={() => Alert.alert('Remove this photo?', 'It is taken off the property and cannot be brought back.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => { photos.run(() => account.photoChange(id, ph.id, 'remove'), 'Removed.', refresh); } }])} />
              <Button kind="quiet" title="Edit" onPress={() => setEditing(editing === ph.id ? null : ph.id)} />
              {ph.edit ? <Button kind="quiet" title="Undo edit" onPress={() => photos.run(() => account.photoChange(id, ph.id, 'undo'), 'Saved.', refresh)} /> : null}
              {editing === ph.id ? EDITS.map(([op, label]) => <Button key={op} kind="quiet" title={label} busy={busy} onPress={() => photos.run(() => account.photoEdit(id, ph.id, op), 'Saved.', refresh)} />) : null}
            </View>
          </View>))}
        <MultiPhoto box={uploads} group={ownGroup('account', `place:${id}`)} sender="place" args={{ listing: id }} label="Add photos" hint="They are saved as they arrive. You can carry on with the rest." maxMb={MB} alone />{at('photos')}
      </Section>
      {start === 'guide' ? null : <GuideEditor id={id} />}
      {p.status === 'live' ? <MonthView id={id} tick={v} /> : null}
      <Section title="Calendar">
        {p.calendar.length === 0 ? <P quiet>Nothing booked or blocked ahead.</P> : p.calendar.map((e, i) => (
          <View key={i} style={{ gap: space.xs }}><P>{`${day(e.from)} to ${day(e.to)}: ${e.what}`}</P>
            {e.mine && e.id && e.from > today ? <Button kind="quiet" title="Open these nights" onPress={() => stay.run(() => account.ownStayCancel(id, e.id!), 'Saved.', refresh)} /> : null}</View>))}
        {p.status === 'live' ? <>
          <H2>Block nights for yourself</H2><P quiet>Your own nights cost nothing and are not on your statement. Pick nights that are available. Our team sees them on the calendar.</P>
          <View style={{ flexDirection: 'row', gap: space.m }}><DateField label="First night" value={own.check_in} min={today} onChange={(x) => setOwn({ ...own, check_in: x })} />
          <DateField label="Day you leave" value={own.check_out} min={own.check_in || today} onChange={(x) => setOwn({ ...own, check_out: x })} /></View>
          <Field label="Guests" value={own.guests} onChangeText={(x) => setOwn({ ...own, guests: x })} keyboardType="number-pad" /><Field label="Reason (optional)" value={own.reason} onChangeText={(x) => setOwn({ ...own, reason: x })} maxLength={200} />
          <Button kind="quiet" title="Block these nights" busy={busy} onPress={() => { const d = checkDates(own.check_in, own.check_out); return d.ok ? stay.run(() => account.ownStay(id, { ...own, guests: Number(own.guests) || 1 }), 'Saved.', refresh) : stay.bad(d.error); }} /></> : null}{at('stay')}
      </Section>
      {p.status === 'live' ? (
        <Section title="Take the property offline">
          <P quiet>For repairs, a sale or a break. An Admin answers within one business day. Stays already booked on those dates are moved to a similar place or cancelled with a full refund to the guest, and we tell you each one.</P>
          {p.offline.map((o, i) => <P key={i} quiet>{`${day(o.from)} to ${o.to ? day(o.to) : 'further notice'}: ${OWNER_WORDS[o.status] ?? o.status}${o.note ? `. ${o.note}` : ''}`}</P>)}
          <View style={{ flexDirection: 'row', gap: space.m }}><DateField label="From" value={off.from} min={today} onChange={(x) => setOff({ ...off, from: x })} /><DateField label="Until (or leave open)" value={off.to} min={off.from || today} onChange={(x) => setOff({ ...off, to: x })} /></View>
          <Field label="Why" value={off.reason} onChangeText={(x) => setOff({ ...off, reason: x })} maxLength={1000} />
          <Button kind="quiet" title="Ask to take it offline" busy={busy} onPress={() => { const d = checkOffline(off.from, off.to, off.reason); return d.ok ? offline.run(() => account.offline(id, off), 'Asked. An Admin answers within one business day.', async () => { setOff({ from: '', to: '', reason: '' }); await refresh(); }) : offline.bad(d.error); }} />{at('offline')}
        </Section>) : null}
      <P quiet>{`Nightly price now: ${p.price_cents > 0 ? money(p.price_cents) : 'not set'}.`}</P>
    </Screen>
  );
}
