import { clock } from '../../words';
import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { Button, Card, Field, H2, P, Photo, useTheme } from '../../ui';
import { space } from '../../theme';
import type { StayCharge, StayFull, StayMore, CheckinVisits } from '../../api-account';
import { account } from './store';
import { addFile, pickPhotos, shareFile, type Picked } from './media';
import { Chips, KV, Section, Stars, Toggle, useAction, useMsg, useNav } from './common';
import { CLAIM_WORDS, EVIDENCE_WORDS, ISSUE_KINDS, answerWords, checkChargeAnswer, checkClaimAnswer, checkIssue, checkPhone, checkReview, dayClock, isPhoto, money, plural, tipAmount } from './logic';

type Reload = () => unknown;
const Said = ({ node }: { node: React.ReactNode }) => <>{node}</>;

/** Photos chosen on the phone: a thumbnail strip, with the buttons to take or choose more. */
export function PhotoPicker({ files, setFiles, many = true, label = 'Add photos' }: { files: Picked[]; setFiles: (f: Picked[]) => void; many?: boolean; label?: string }) {
  const [err, setErr] = useState<string | null>(null);
  async function add(camera: boolean) { const r = await pickPhotos({ camera, many }); if (!r.ok) return setErr(r.error); setErr(null); setFiles(many ? [...files, ...r.files].slice(0, 20) : r.files.slice(0, 1)); }
  return (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{files.map((f, i) => <Image key={i} source={{ uri: f.uri }} accessibilityLabel={`Photo ${i + 1}`} alt={`Photo ${i + 1}`} style={{ width: 72, height: 72, borderRadius: 0 }} />)}</View>
      {err ? <P>{err}</P> : null}
      <Button kind="quiet" title={`${label}: take a photo`} onPress={() => add(true)} /><Button kind="quiet" title={`${label}: choose from my library`} onPress={() => add(false)} />
      {files.length ? <Button kind="quiet" title="Clear" onPress={() => setFiles([])} /> : null}
    </View>
  );
}
const form = (kv: Record<string, string>, files: Array<[string, Picked]>) => { const f = new FormData(); for (const [k, v] of Object.entries(kv)) f.append(k, v); for (const [k, p] of files) addFile(f, k, p); return f; };

export function CheckinDetails({ s }: { s: StayFull }) {
  const [m, , note] = useMsg();
  const rows: Array<[string, string | null | undefined]> = s.checkin ? [['Address', s.checkin.address], ['Access code', s.checkin.access_code], ['Getting in', s.checkin.access_notes], ['Check-in from', s.checkin.check_in_time && clock(s.checkin.check_in_time)], ['Check-out by', s.checkin.check_out_time && clock(s.checkin.check_out_time)]] : [];
  return (
    <Section title="Check-in details">
      {s.checkin ? rows.filter(([, v]) => v).map(([k, v]) => <KV key={k} k={k} v={v!} />) : <P quiet>{`The address and how to get in appear here and arrive by email ${new Date(s.checkin_opens_at) <= new Date() ? 'once the steps above are done' : `from ${dayClock(s.checkin_opens_at)}`}`}</P>}
      <Said node={m ? note : null} />
    </Section>
  );
}
export function AddToCalendar({ s, ics }: { s: StayFull; ics: string }) {
  const [m, setM, note] = useMsg();
  return <><Button kind="quiet" title="Add the stay to my calendar" onPress={async () => { const e = await shareFile(`${s.number}.ics`, btoa(ics), 'text/calendar'); setM(e ? { kind: 'bad', text: e } : null); }} />{m ? note : null}</>;
}

export function MonthlyCheckin({ ci, number, reload }: { ci: CheckinVisits; number: string; reload: Reload }) {
  const [msg, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg);
  const n = ci.next; const [at, setAt] = useState(n?.slot_at ?? n?.slots[0] ?? '');
  if (!ci.visits.length) return null;
  return (
    <Section title="Monthly check-in">
      <P quiet>{`You are with us a while, so our team looks in about every ${ci.settings.interval_days} days to check all is well and fix anything that needs it. It takes about 15 minutes and costs nothing.`}</P>
      {n ? (n.slot_at ? <P>{`Booked: ${dayClock(n.slot_at)} (you can change it below)`}</P> : <P>{`Your next check-in is due around ${n.due_on}. Pick a time that suits you.`}</P>) : null}
      {n && n.slots.length > 0 ? <><Chips label="A time" value={at} options={n.slots.map((t) => [t, dayClock(t)] as [string, string])} onChange={setAt} />{msg ? note : null}
        <Button title={n.slot_at ? 'Change the time' : 'Book this time'} busy={busy} onPress={() => run(() => account.checkinPick(number, n.id, at), 'Saved.', reload)} /></> : null}
      {n && n.slots.length === 0 ? <P quiet>Times open five days before the visit is due. Reply to our email if you would like another day.</P> : null}
      {ci.visits.some((v) => v.status === 'done') ? <P quiet>{`Done: ${ci.visits.filter((v) => v.status === 'done').map((v) => dayClock(v.done_at)).join(', ')}.`}</P> : null}
    </Section>
  );
}

export function PhotoId({ s, reload }: { s: StayFull; reload: Reload }) {
  const [front, setFront] = useState<Picked[]>([]); const [back, setBack] = useState<Picked[]>([]); const [msg, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg);
  const ops = s.ops;
  if (!ops || !ops.id_required || ops.id_status === 'approved') return null;
  if (ops.id_status === 'submitted') return <Section title="Your photo ID"><P>We have your ID and check it shortly. The address and how to get in open here once it is approved.</P></Section>;
  return (
    <Section title="Your photo ID">
      <P quiet>Before we share the address and how to get in, we check the photo ID of the guest who booked. Add a photo of your driver&apos;s licence, passport or other government ID. We delete it after your stay.</P>
      {ops.id_status === 'rejected' && ops.id_reason ? <P>{`We could not accept the last one: ${ops.id_reason}`}</P> : null}
      <H2>Front</H2><PhotoPicker files={front} setFiles={setFront} many={false} label="Front" /><H2>Back (if it has one)</H2><PhotoPicker files={back} setFiles={setBack} many={false} label="Back" />
      {msg ? note : null}
      <Button title="Send my ID" busy={busy} onPress={() => (front[0] ? run(() => account.guestId(s.number, form({}, [['front', front[0]!], ...(back[0] ? [['back', back[0]] as [string, Picked]] : [])])), 'We have your ID and check it shortly.', reload) : setMsg({ kind: 'bad', text: 'Add a photo of the front of your ID.' }))} />
    </Section>
  );
}

export function Arriving({ s, more, reload }: { s: StayFull; more: StayMore; reload: Reload }) {
  const [note_, setNote] = useState(''); const [msg, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg);
  if (!more.self_check || !(more.can_arrive || more.can_leave)) return null;
  return (
    <Section title={more.can_leave ? 'Leaving' : 'Arriving'}>
      {more.can_arrive ? <><P quiet>When you are inside, press the button so we know you arrived safely. If anything is not right when you walk in, report it below before you unpack: it keeps your deposit safe.</P>
        <Button kind="accent" title="I have arrived" busy={busy} onPress={() => run(() => account.selfCheck(s.number, 'in'), 'Thank you. We know you arrived safely.', reload)} /></> : null}
      {more.can_leave ? <><P quiet>Leaving? Close the windows, leave the keys as you found them, lock the door, then press the button. Our crew checks the place next and the deposit hold is let go after that.</P>
        <Field label="Anything we should know (optional)" value={note_} onChangeText={setNote} maxLength={200} />
        <Button kind="accent" title="I have left" busy={busy} onPress={() => run(() => account.selfCheck(s.number, 'out', note_), 'Thank you. Our crew checks the place next.', reload)} /></> : null}
      {msg ? note : null}
    </Section>
  );
}

export function Problems({ s, more, reload }: { s: StayFull; more: StayMore; reload: Reload }) {
  const [cat, setCat] = useState(''); const [body, setBody] = useState(''); const [urgent, setUrgent] = useState(false); const [arrival, setArrival] = useState(false); const [files, setFiles] = useState<Picked[]>([]);
  const [msg, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg);
  if (!more.can_report && more.issues.length === 0) return null;
  async function send() {
    const v = checkIssue(cat, body); if (!v.ok) return setMsg({ kind: 'bad', text: v.error });
    const r = await run(() => account.issue(s.number, form({ category: cat, body, ...(urgent ? { urgent: 'on' } : {}), ...(arrival ? { on_arrival: 'on' } : {}) }, files.map((f) => ['photos', f] as [string, Picked]))), 'We have your report. A person on our team answers here and by email.', reload);
    if (r.ok) { setBody(''); setFiles([]); setCat(''); setUrgent(false); setArrival(false); }
  }
  return (
    <Section title="Report a problem">
      {more.issues.map((i) => (
        <View key={i.id} style={{ gap: 2 }}>
          <P>{`${i.label}${i.urgent ? ' (urgent)' : ''}: ${i.status === 'resolved' ? 'fixed' : i.status === 'working' ? 'we are on it' : 'sent'}`}</P><P quiet>{i.body}</P>{i.reply ? <P>{`BOOOK: ${i.reply}`}</P> : null}<P quiet>{dayClock(i.at)}</P>
        </View>))}
      {more.can_report ? <>
        <P>What is it about</P><Chips label="What it is about" value={cat} options={ISSUE_KINDS} onChange={setCat} />
        <Field label="What is wrong" value={body} onChangeText={setBody} multiline maxLength={2000} />
        <PhotoPicker files={files} setFiles={setFiles} label="Photos (up to 6, optional)" />
        <Toggle label="It was like this when I arrived" value={arrival} onChange={setArrival} /><Toggle label="It is urgent: I cannot stay like this" value={urgent} onChange={setUrgent} />
        <P quiet>Someone is hurt or there is a fire or a gas smell? Call 911 first, then tell us.</P>{msg ? note : null}
        <Button title="Send the report" busy={busy} onPress={send} /></> : null}
    </Section>
  );
}

export function Messages({ s, more, reload }: { s: StayFull; more: StayMore; reload: Reload }) {
  const { c } = useTheme(); const [body, setBody] = useState(''); const [msg, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg);
  return (
    <Section title="Messages">
      <P quiet>Write to our team about this stay. We answer here and by email.</P>
      {(more.chat?.messages ?? []).map((m, i) => (
        <View key={i} style={{ alignItems: m.author === 'guest' ? 'flex-end' : 'flex-start' }}>
          <View style={{ maxWidth: '85%', padding: space.m, borderRadius: 0, backgroundColor: m.author === 'guest' ? c.surface : c.ink }}><Text style={{ color: m.author === 'guest' ? c.text : c.onInk }}>{m.body}</Text></View>
          <P quiet>{`${m.author === 'staff' ? `${m.by ?? 'BOOOK'}, ` : ''}${dayClock(m.at)}`}</P>
        </View>))}
      <Field label="Your message" value={body} onChangeText={setBody} multiline maxLength={2000} />{msg ? note : null}
      <Button title="Send" busy={busy} onPress={async () => { if (!body.trim()) return setMsg({ kind: 'bad', text: 'Write your message first.' }); const r = await run(() => account.chat(s.number, body.trim()), 'Sent. We answer shortly.', reload); if (r.ok) setBody(''); }} />
    </Section>
  );
}

export function ArrivalPhotos({ s, reload }: { s: StayFull; reload: Reload }) {
  const [files, setFiles] = useState<Picked[]>([]); const [msg, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg);
  const ops = s.ops; if (!ops || (!ops.can_add_checkin && !ops.checkin_photos)) return null;
  return (
    <Section title="Photos on arrival">
      <P quiet>{`Take a few photos as you arrive. If anything is already broken or dirty, they show it was not you. ${ops.checkin_photos > 0 ? `You added ${ops.checkin_photos}.` : ''}`}</P>
      {ops.can_add_checkin ? <><PhotoPicker files={files} setFiles={setFiles} label="Photos (up to 6 at a time)" />{msg ? note : null}
        <Button title="Save the photos" busy={busy} onPress={async () => { if (!files.length) return setMsg({ kind: 'bad', text: 'Choose at least one photo.' }); const r = await run(() => account.arrivalPhotos(s.number, form({}, files.slice(0, 6).map((f) => ['photos', f] as [string, Picked]))), 'Thank you, your photos are saved with the stay.', reload); if (r.ok) setFiles([]); }} /></> : null}
    </Section>
  );
}

function Evidence({ e }: { e: StayCharge['evidence'][number] }) {
  const [uri, setUri] = useState<string | null>(null); const [m, setM, note] = useMsg();
  const photo = isPhoto(e);
  return (
    <View style={{ gap: space.xs }}>
      <P>{`${EVIDENCE_WORDS[e.kind] ?? e.kind}: ${e.label}`}</P>
      {uri ? <Photo uri={uri} alt={e.label} /> : e.key ? <Button kind="quiet" title={photo ? 'Show the photo' : 'Open the file'} onPress={async () => {
        const r = await account.evidence(e.id); if (!r.ok) return setM({ kind: 'bad', text: r.error });
        if (photo) setUri(`data:${r.data.content_type ?? 'image/jpeg'};base64,${r.data.b64}`); else { const x = await shareFile(`${e.label || 'evidence'}.pdf`, r.data.b64, r.data.content_type ?? 'application/pdf'); if (x) setM({ kind: 'bad', text: x }); } }} /> : null}
      {m ? note : null}
    </View>
  );
}
export function Charges({ s, reload }: { s: StayFull; reload: Reload }) {
  const [answer, setAnswer] = useState(''); const [label, setLabel] = useState(''); const [files, setFiles] = useState<Picked[]>([]); const [msg, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg);
  const charges = s.ops?.charges ?? []; if (!charges.length) return null;
  async function send(charge: string, agree: boolean) {
    const v = checkChargeAnswer(agree, answer); if (!v.ok) return setMsg({ kind: 'bad', text: v.error });
    const r = await run(() => account.answerCharge(charge, agree, answer.trim()), 'Thank you. Your answer is with our Finance team.', reload); if (r.ok) setAnswer('');
  }
  return (
    <Section title="Charges after the stay">
      {charges.map((c) => (
        <Card key={c.id}>
          <P>{`${c.number} ${c.kind_label}: ${c.reason}`}</P><KV k="Amount" v={c.amount_cents ? money(c.amount_cents) : 'amount to come'} /><P quiet>{c.help}</P><P quiet>{answerWords(c)}</P>
          {c.evidence.map((e) => <Evidence key={e.id} e={e} />)}
          <Button kind="quiet" title="Download everything about this charge (PDF)" onPress={async () => { const r = await account.chargeKit(c.number); if (!r.ok) return setMsg({ kind: 'bad', text: r.error }); const x = await shareFile(r.data.name ?? `${c.number}.pdf`, r.data.b64, 'application/pdf'); if (x) setMsg({ kind: 'bad', text: x }); }} />
          {c.status === 'proposed' && !c.answered_at ? <>
            <Field label="Why (needed if you do not agree)" value={answer} onChangeText={setAnswer} multiline maxLength={2000} />
            <Button title="I agree" kind="quiet" busy={busy} onPress={() => send(c.number, true)} /><Button title="I do not agree" busy={busy} onPress={() => send(c.number, false)} /></> : null}
          {c.status === 'proposed' ? <>
            <H2>Add your own photo or document</H2><PhotoPicker files={files} setFiles={setFiles} many={false} label="Photo" /><Field label="What it shows" value={label} onChangeText={setLabel} maxLength={200} />
            <Button kind="quiet" title="Add it" busy={busy} onPress={async () => { if (!files[0]) return setMsg({ kind: 'bad', text: 'Choose a photo or a document.' }); const r = await run(() => account.chargeUpload(form({ charge: c.number, label }, [['file', files[0]!]])), 'Added to the charge.', reload); if (r.ok) { setFiles([]); setLabel(''); } }} /></> : null}
        </Card>))}
      {msg ? note : null}
    </Section>
  );
}

export function Tip({ s }: { s: StayFull }) {
  const { ext } = useNav(); const tip = s.ops?.tip; const [pct, setPct] = useState<string>(''); const [amount, setAmount] = useState(''); const [text, setText] = useState('');
  const [msg, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg);
  if (!tip || (!tip.open && !tip.paid_cents)) return null;
  if (tip.paid_cents) return <Section title="Thank you for your tip"><P>{`${money(tip.paid_cents)} goes in full to our team.`}</P></Section>;
  return (
    <Section title={`Thank ${tip.cleaner ?? 'your cleaner'}`}>
      <P quiet>If you liked how the place was looked after, you can leave a tip. All of it goes to the people who cleaned and looked after your stay.</P>
      <Chips label="Pick an amount" value={pct} options={[...tip.choices.map((p) => [String(p), `${p}% (${money(tipAmount(tip.base_cents, p))})`] as [string, string]), ['', 'My own amount']]} onChange={setPct} />
      {pct === '' ? <Field label="Your own amount ($)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" /> : null}
      <Field label="A note for the team (optional)" value={text} onChangeText={setText} maxLength={300} />{msg ? note : null}
      <Button kind="accent" title="Leave the tip" busy={busy} onPress={async () => {
        if (pct === '' && !(Number(amount) >= 1)) return setMsg({ kind: 'bad', text: 'Pick an amount or type your own (at least $1).' });
        const r = await run(() => account.tip(s.number, { pct: pct === '' ? null : Number(pct), amount: pct === '' ? amount : '', note: text }), 'The card page opens next.'); if (r.ok) ext.open(r.data.url); }} />
    </Section>
  );
}

export function Claims({ s, more, reload }: { s: StayFull; more: StayMore; reload: Reload }) {
  const [text, setText] = useState(''); const [msg, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg);
  if (!more.claims.length) return null;
  return (
    <Section title="Damage claims">
      {more.claims.map((c) => (
        <Card key={c.id}>
          <P>{`${money(c.amount_cents)}: ${CLAIM_WORDS[c.status] ?? c.status}`}</P><P quiet>{c.reason}</P>{c.reply ? <P>{`You wrote: ${c.reply}`}</P> : null}
          {c.status === 'sent' && !c.reply ? <>
            <P quiet>To pay, reply to the claim email or call us. Finance takes it by card or e-Transfer.</P>
            <Button kind="quiet" title="I accept the claim" busy={busy} onPress={() => run(() => account.claim(s.number, c.id, true), 'Thank you. Finance will be in touch.', reload)} />
            <Field label="Why you disagree" value={text} onChangeText={setText} multiline maxLength={2000} />
            <Button title="Send my answer" busy={busy} onPress={() => { const v = checkClaimAnswer(text); return v.ok ? run(() => account.claim(s.number, c.id, false, text.trim()), 'Thank you. Finance is looking again.', reload) : setMsg({ kind: 'bad', text: v.error }); }} /></> : null}
        </Card>))}
      {msg ? note : null}
    </Section>
  );
}

export function Review({ s, more, reload }: { s: StayFull; more: StayMore; reload: Reload }) {
  const [r, setR] = useState({ rating: 0, cleanliness: 0, accuracy: 0, communication: 0, location: 0 }); const [body, setBody] = useState(''); const [google, setGoogle] = useState(false);
  const [msg, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg); const { ext } = useNav();
  if (!more.can_review && !more.review) return null;
  if (more.review) return (
    <Section title="Your review">
      <P>{`${google ? 'Thank you for your review. ' : ''}You gave ${more.review.rating} of 5 stars.`}</P>{more.review.body ? <P quiet>{more.review.body}</P> : null}{more.review.reply ? <P>{`Our reply: ${more.review.reply}`}</P> : null}
      {google && more.google_review_url ? <><P>Glad you liked it. Would you share it on Google too?</P><Button kind="quiet" title="Post it on Google" onPress={() => ext.open(more.google_review_url!)} /></> : null}
    </Section>);
  return (
    <Section title="Your review">
      <P quiet>How was your stay? Other guests read every review, and so does our team.</P>
      <Stars label="Your stay overall (1 to 5 stars)" value={r.rating} onChange={(n) => setR({ ...r, rating: n })} />
      <Stars label="Cleanliness (optional)" value={r.cleanliness} onChange={(n) => setR({ ...r, cleanliness: n })} /><Stars label="As described (optional)" value={r.accuracy} onChange={(n) => setR({ ...r, accuracy: n })} />
      <Stars label="Our team (optional)" value={r.communication} onChange={(n) => setR({ ...r, communication: n })} /><Stars label="Location (optional)" value={r.location} onChange={(n) => setR({ ...r, location: n })} />
      <Field label="A few words (optional)" value={body} onChangeText={setBody} multiline maxLength={2000} />
      <P quiet>Your review shows on the place&apos;s page with your first name and the first letter of your last name.</P>{msg ? note : null}
      <Button kind="accent" title="Post my review" busy={busy} onPress={async () => { const v = checkReview(r.rating); if (!v.ok) return setMsg({ kind: 'bad', text: v.error });
        const x = await run(() => account.review(s.number, { rating: r.rating, ...(r.cleanliness ? { cleanliness: r.cleanliness } : {}), ...(r.accuracy ? { accuracy: r.accuracy } : {}), ...(r.communication ? { communication: r.communication } : {}), ...(r.location ? { location: r.location } : {}), body }), 'Thank you for your review.', reload); if (x.ok && x.data.google) setGoogle(true); }} />
    </Section>
  );
}

export function SecondContact({ s, reload }: { s: StayFull; reload: Reload }) {
  const [name, setName] = useState(s.secondary_contact?.name ?? ''); const [phone, setPhone] = useState(s.secondary_contact?.phone ?? ''); const [msg, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg);
  return (
    <Section title="A second contact">
      <P quiet>Someone we may call about this stay if we cannot reach you. Optional.</P>
      <Field label="Name" value={name} onChangeText={setName} maxLength={120} /><Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />{msg ? note : null}
      <Button kind="quiet" title="Save" busy={busy} onPress={() => { const v = checkPhone(phone, false); return v.ok ? run(() => account.contact(s.number, name, phone), 'Saved.', reload) : setMsg({ kind: 'bad', text: v.error }); }} />
    </Section>
  );
}

export function CancelStay({ s, reload }: { s: StayFull; reload: Reload }) {
  const [reason, setReason] = useState(''); const [msg, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg);
  return (
    <Section title="Cancel this stay">
      {s.cancel_asked ? <P>We have your request to cancel. A person on our team will confirm it by email.</P> : <>
        <P quiet>{s.paid_cents > 0 ? `Check-in is ${s.cancel.days_before > 0 ? `${plural(s.cancel.days_before, 'day')} away` : 'here'}. By the cancellation rule in your agreement, ${s.cancel.refund_pct}% of the stay total comes back to you: ${money(s.cancel.refund_cents)}.` : 'Nothing has been charged. Cancelling is free.'}</P>
        <Field label="Reason (optional)" value={reason} onChangeText={setReason} maxLength={300} />{msg ? note : null}
        <Button kind="quiet" title="Ask to cancel" busy={busy} onPress={() => run(() => account.askCancel(s.number, reason), 'We have your request to cancel. A person on our team will confirm it by email.', reload)} /></>}
    </Section>
  );
}
