import { useCallback, useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { money, type Stay as StayT } from '../api';
import { api } from '../session';
import { Button, Card, Field, H1, Note, P, Screen, Skeleton, success } from '../ui';
import { SITE } from '../theme';

// One stay: the check-in details when they are open (never kept on the phone), charges after the stay with the
// answer form, and the tip for the cleaner (paid on the site's checkout page).
export function Stay({ number }: { number: string }) {
  const [s, setS] = useState<StayT | null>(null); const [err, setErr] = useState<string | null>(null);
  const [answer, setAnswer] = useState(''); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const load = useCallback(async () => { const r = await api.stay(number); if (r.ok) setS(r.data); else setErr(r.error); }, [number]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  if (err) return <Screen><Note kind="bad">{err}</Note></Screen>;
  if (!s) return <Screen><Skeleton rows={4} height={64} /></Screen>;
  const open = s.ops?.charges.filter((c) => c.status === 'proposed' && !c.answered_at) ?? [];
  async function send(charge: string, agree: boolean) {
    if (!agree && answer.trim().length < 20) { setMsg({ kind: 'bad', text: 'Say in a few sentences why the charge is not right (at least 20 characters).' }); return; }
    setBusy(true);
    const r = await api.answerCharge(charge, agree, answer.trim());
    setBusy(false);
    setMsg(r.ok ? { kind: 'ok', text: 'Thank you. Your answer is with our Finance team.' } : { kind: 'bad', text: r.error });
    if (r.ok) { success(); setAnswer(''); load(); }
  }
  return (
    <ScrollView><Screen>
      <H1>{s.listing}</H1>
      <P quiet>{`${s.number}: ${s.check_in} to ${s.check_out}, ${s.guests} guest${s.guests === 1 ? '' : 's'}, ${money(s.total_cents)}`}</P>
      {s.checkin ? <Card><P>{`Address: ${s.checkin.address ?? ''}`}</P>{s.checkin.access_code ? <P>{`Access code: ${s.checkin.access_code}`}</P> : null}{s.checkin.access_notes ? <P quiet>{s.checkin.access_notes}</P> : null}
        <P quiet>{`Check-in from ${s.checkin.check_in_time}, check-out by ${s.checkin.check_out_time}.`}</P></Card> : null}
      {(s.ops?.charges ?? []).map((c) => <Card key={c.number}>
        <P>{`${c.number} ${c.kind_label}: ${c.amount_cents ? money(c.amount_cents) : 'amount to come'}`}</P><P quiet>{c.reason}</P>
        <Button kind="quiet" title="See the evidence" onPress={() => WebBrowser.openBrowserAsync(`${SITE}/account/stays/${s.number}#charges`)} />
      </Card>)}
      {open.length > 0 ? <Card>
        <P>{`Answer charge ${open[0]!.number}`}</P>
        <Field label="Why it is not right (if you do not agree)" value={answer} onChangeText={setAnswer} multiline maxLength={2000} />
        <Button title="I agree" kind="quiet" busy={busy} onPress={() => send(open[0]!.number, true)} />
        <Button title="I do not agree" busy={busy} onPress={() => send(open[0]!.number, false)} />
      </Card> : null}
      {s.ops?.tip?.open ? <Button title="Thank your cleaner with a tip" onPress={() => WebBrowser.openBrowserAsync(`${SITE}/account/stays/${s.number}#tip`)} /> : null}
      {msg ? <Note kind={msg.kind}>{msg.text}</Note> : null}
      <Button kind="quiet" title="Open the full stay page" onPress={() => WebBrowser.openBrowserAsync(`${SITE}/account/stays/${s.number}`)} />
    </Screen></ScrollView>
  );
}
