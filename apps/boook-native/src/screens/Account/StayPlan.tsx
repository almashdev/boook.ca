import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Field, H2, P, useTheme, Strong } from '../../ui';
import { space } from '../../theme';
import { LAST_PART } from '../../../../../src/lib/pay-plan.ts';
import type { ExtendQuote, GuestGuide, OwedRow, StayAsk, StayMoreView } from '../../api-account';
import { account } from './store';
import { shareFile } from './media';
import { Chips, KV, Section, useAction, useMsg, useNav } from './common';
import { day, money, nextNights, plural } from './logic';

// The top of a stay, the same as the site: where it is, the one next thing, what to have ready, and the changes a guest
// may ask for. The steps and the words come from the server, so the site and the app always agree.
type Reload = () => unknown;
export function StepLine({ v }: { v: StayMoreView }) {
  const { c } = useTheme(); if (!v.steps.length) return null;
  const at = v.steps.findIndex((s) => s.state === 'now'), label = at < 0 ? 'Every step is done.' : `Step ${at + 1} of ${v.steps.length}: ${v.steps[at]!.label}`;
  return (
    <View accessible accessibilityLabel={label} style={{ gap: space.xs }}>
      <P quiet>{label}</P>
      <View style={{ flexDirection: 'row', gap: 4 }}>{v.steps.map((s) => <View key={s.key} style={{ flex: 1, height: 6, backgroundColor: s.state === 'done' ? c.ink : s.state === 'now' ? c.accent : c.line }} />)}</View>
    </View>);
}
/** The one next thing. Steps done on this screen (ID, arriving, a review) are the first card below, so only leaving ones get a button. */
export function NextThing({ v, number, reload }: { v: StayMoreView; number: string; reload: Reload }) {
  const { ext } = useNav(); const [msg, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg); const n = v.next; if (!n) return null;
  const token = v.plan?.offer_token ?? v.plan?.ended_token ?? null, listed = !!v.owed?.length;   // the Pay button is on its row in Still to pay
  return (
    <Card>
      <H2>{n.title}</H2><P>{n.body}</P>
      {n.go === 'offer' && token && n.button && !listed ? <Button kind="accent" title={n.button} onPress={() => ext.offer(token)} /> : null}
      {n.go === 'browse' && n.button ? <Button kind="accent" title={n.button} onPress={() => ext.find()} /> : null}
      {n.go === 'arrive' && n.button ? <Button kind="accent" title={n.button} busy={busy} onPress={() => run(() => account.selfCheck(number, 'in'), 'Thank you. We know you arrived safely.', reload)} /> : null}
      {msg ? note : null}
    </Card>);
}
/** Still to pay: every open amount with its own Pay button, and the total when there are two or more. The server asks the amount again when Pay is pressed. */
export function Owed({ rows }: { rows: OwedRow[] | undefined }) {
  const { ext } = useNav(); const [msg, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg);
  if (!rows?.length) return null;
  return (
    <Section title="Still to pay">
      {rows.length > 1 ? <Strong>{`Total ${money(rows.reduce((n, r) => n + r.cents, 0))}`}</Strong> : null}
      {rows.map((r) => (
        <Card key={r.key}>
          <Strong>{`${r.title}: ${money(r.cents)}`}</Strong>{r.note ? <P quiet>{r.note}</P> : null}
          {r.dueOn ? <P>{r.overdue ? `Overdue since ${day(r.dueOn)}` : `Due ${day(r.dueOn)}`}</P> : null}
          {r.how ? <P>{r.how}</P> : <Button kind="accent" title={`Pay ${money(r.cents)}`} busy={busy} onPress={async () => { const x = await run(() => account.payOwed(r.key), 'The payment page opens next.'); if (x.ok) ext.open(x.data.url); }} />}
        </Card>))}
      {msg ? note : null}
    </Section>);
}
export function Ready({ v }: { v: StayMoreView }) {
  if (!v.ready.length) return null;
  return <Section title="Before you arrive">{v.ready.map((i) => <KV key={i.label} k={i.label} v={i.done ? 'Done' : i.need ? 'Needed' : 'To do'} />)}</Section>;
}

const SAID: Record<string, string> = { asked: 'Sent. Our team answers here and by email.', accepted: 'Added to your stay.', declined: 'Not possible this time.', undone: 'Taken back, because it was not paid.' };
const Lines = ({ lines, label, total }: { lines: StayAsk['lines']; label: string; total: number }) => <>{(lines ?? []).map((l) => <KV key={l.code + l.label} k={l.label} v={money(l.amount_cents)} />)}<KV k={label} v={money(total)} /></>;
export function ChangeStay({ number, checkOut, v, reload }: { number: string; checkOut: string; v: StayMoreView; reload: Reload }) {
  const { ext } = useNav(); const [msg, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg);
  const [out, setOut] = useState(''); const [q, setQ] = useState<ExtendQuote | null>(null); const [early, setEarly] = useState(''); const [late, setLate] = useState(''); const [why, setWhy] = useState('');
  const p = v.plan; if (!p || (!p.can_ask && !p.asks.length)) return null;
  const open = (k: StayAsk['kind']) => p.asks.some((a) => a.kind === k && (a.status === 'asked' || a.status === 'approved'));
  const pick = async (d: string) => { setOut(d); setQ(null); setMsg(null); const r = await account.extendQuote(number, d); if (r.ok) setQ(r.data); else setMsg({ kind: 'bad', text: r.error }); };
  const ask = async (b: { kind: StayAsk['kind']; check_out?: string; time?: string }) => { const r = await run(() => account.ask(number, { ...b, note: why.trim() }), 'Sent. Our team answers here and by email.', reload); if (r.ok && r.data.approved) setMsg({ kind: 'ok', text: 'The nights are available. Accept them above, then pay on the next screen.' }); if (r.ok) { setQ(null); setOut(''); setEarly(''); setLate(''); setWhy(''); } };
  const nights = nextNights(checkOut, p.max_out);
  return (
    <Section title="Stay longer or change the time">
      {p.asks.map((a) => (
        <Card key={a.id}>
          <Strong>{a.what}</Strong>
          {a.staff_note ? <P>{`BOOOK: ${a.staff_note}`}</P> : null}
          {a.status === 'approved' ? <>
            <Lines lines={a.lines} label="To pay" total={a.amount_cents} />
            <P quiet>{`Yes, we can do this. Accept it${a.until ? ` by ${a.until}` : ''}${a.last_part ? '.' : ' and pay on the next screen. Nothing is charged until you pay.'}${a.unpaid ? ` ${a.unpaid}` : ''}`}</P>
            <Button kind="accent" title={a.last_part ? LAST_PART.button : `Accept and pay ${money(a.amount_cents)}`} busy={busy} onPress={async () => { const r = await run(() => account.askAccept(number, a.id), 'Added to your stay.', reload); if (r.ok && r.data.offer_token && r.data.amount_cents > 0) ext.offer(r.data.offer_token); }} />
            <Button kind="quiet" title="No thank you" busy={busy} onPress={() => run(() => account.askWithdraw(number, a.id), 'Taken back.', reload)} /></>
            : <><P quiet>{a.unpaid ?? SAID[a.status] ?? a.status}</P>{a.status === 'asked' ? <Button kind="quiet" title="Take it back" busy={busy} onPress={() => run(() => account.askWithdraw(number, a.id), 'Taken back.', reload)} /> : null}</>}
        </Card>))}
      {p.can_ask && !open('extend') && nights.length > 0 ? <>
        <H2>Ask to stay longer</H2><P quiet>Pick your new check-out day to see the price.</P>
        <Chips label="Your new check-out day" value={out} options={nights} onChange={pick} />
        {q ? <><P>{`${plural(q.nights, 'more night')}, to ${day(q.check_out)}`}</P><Lines lines={q.lines} label="Total for the added nights" total={q.total_cents} />
          <P quiet>These nights are available right now. Most of the time you can accept and pay at once; if our team has to look first, we tell you here and by email. Nothing is charged now.</P>
          <Button kind="accent" title="Ask for these nights" busy={busy} onPress={() => ask({ kind: 'extend', check_out: q.check_out })} /></> : null}</> : null}
      {p.can_ask && p.can_ask_early && !open('early_check_in') && p.early.length > 0 ? <>
        <H2>Ask to check in earlier</H2><P quiet>It depends on the guests before you.</P><Chips label="Arrive from" value={early} options={p.early} onChange={setEarly} />
        {early ? <Button title="Ask for the earlier check-in" busy={busy} onPress={() => ask({ kind: 'early_check_in', time: early })} /> : null}</> : null}
      {p.can_ask && !open('late_check_out') && p.late.length > 0 ? <>
        <H2>Ask to check out later</H2><P quiet>We tell you first if there is a price.</P><Chips label="Leave by" value={late} options={p.late} onChange={setLate} />
        {late ? <Button title="Ask for the later check-out" busy={busy} onPress={() => ask({ kind: 'late_check_out', time: late })} /> : null}</> : null}
      {q || early || late ? <Field label="Anything we should know (optional)" value={why} onChangeText={setWhy} maxLength={500} /> : null}
      {msg ? note : null}
    </Section>);
}

export const GUIDE_PARTS = [['parking', 'Parking', 'The spot, the pass, where visitors park.'], ['heating', 'Heating and cooling', 'Where the thermostat is and how to set it.'], ['garbage', 'Garbage day', 'The day, what goes in which bin, where the bins go.'],
  ['appliances', 'Appliances', 'Washer, dryer, dishwasher, stove, coffee maker, TV.'], ['shutoffs', 'Emergency shut-offs', 'Water, gas and the breaker panel; the fire extinguisher.'], ['nearby', 'Nearby', 'Groceries, coffee, transit, a place you like.']] as const;
/** The house guide, read from the server each time it is opened and never kept on the phone. */
export function HouseGuide({ number, on, start = false }: { number: string; on: boolean; start?: boolean }) {
  const [g, setG] = useState<GuestGuide | null>(null); const [msg, setMsg, note] = useMsg();
  const open = () => account.houseGuide(number).then((r) => { if (r.ok) { setG(r.data); setMsg(null); } else setMsg({ kind: 'bad', text: r.error }); });
  useEffect(() => { if (start && on) void open(); }, [start, on]); // eslint-disable-line react-hooks/exhaustive-deps -- once, for a link that names the guide
  if (!on) return null;
  const v = g?.guide;
  return (
    <Section title="House guide">
      {!g ? <><P quiet>Wifi, parking, heating, garbage day, appliances and what is nearby.</P>{msg ? note : null}<Button title="Open the house guide" onPress={open} /></> : <>
        {v?.wifi_name ? <KV k="Wifi network" v={v.wifi_name} /> : null}{v?.wifi_password ? <KV k="Wifi password" v={v.wifi_password} /> : null}
        {GUIDE_PARTS.map(([k, label]) => v?.[k] ? <View key={k} style={{ gap: 2 }}><H2>{label}</H2><P>{v[k]!}</P></View> : null)}
        <H2>In an emergency</H2><P>Fire, a gas smell or someone hurt: leave if you need to and call 911 first. Then tell us from this screen.</P>
        <Button kind="quiet" title="Close the guide" onPress={() => setG(null)} /></>}
    </Section>);
}

/** A PDF made on the server, opened in the phone's share sheet to save, print or send. */
export function FileButton({ title, get, mime = 'application/pdf' }: { title: string; get: () => ReturnType<typeof account.receipt>; mime?: string }) {
  const [msg, setMsg, note] = useMsg(); const [busy, setBusy] = useState(false);
  return <><Button kind="quiet" title={title} busy={busy} onPress={async () => { setBusy(true); setMsg(null); const r = await get(); const e = r.ok ? await shareFile(r.data.name ?? 'boook.pdf', r.data.b64, mime) : r.error; setBusy(false); if (e) setMsg({ kind: 'bad', text: e }); }} />{msg ? note : null}</>;
}
