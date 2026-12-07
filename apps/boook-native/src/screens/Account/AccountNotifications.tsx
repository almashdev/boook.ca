import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../../session';
import { Button, P, Skeleton, useTheme } from '../../ui';
import { space } from '../../theme';
import { Chips, Page, Section, Toggle, useAction, useMsg } from './common';

type T = { code: string; label: string; help?: string; locked: boolean; email: boolean; push: boolean; text: boolean };
type Prefs = { types: T[]; frequency: string; quiet_on: boolean; quiet_from: string; quiet_until: string; has_phone?: boolean; has_app?: boolean };
// "How we keep you posted": each kind by email, phone alert and text, quiet hours, at once or as a daily or weekly summary.
export function AccountNotifications() {
  const { c } = useTheme();
  const [p, setP] = useState<Prefs | null>(null); const [err, setErr] = useState<string | null>(null);
  const [, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg);
  const load = () => api.notifications().then((r) => { if (r.ok) setP(r.data as Prefs); else setErr(r.error); });
  useEffect(() => { Promise.resolve().then(load); }, []);
  const flip = (code: string, ch: 'email' | 'push' | 'text', v: boolean) => setP((x) => x && { ...x, types: x.types.map((t) => (t.code === code && !t.locked ? { ...t, [ch]: v } : t)) });
  const time = (v: string) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) || v === '' ? v : v);
  return (
    <Page title="How we keep you posted" lead="Choose how each kind of message reaches you. Locked kinds always come, at once, so you never miss a payment, a booking or a sign-in.">
      {err && !p ? <P>{err}</P> : null}
      {p === null ? <Skeleton lines={5} /> : <>
        <Section title="What and where">
          {p.types.map((t) => (
            <View key={t.code} style={{ gap: space.xs }}>
              <Text style={{ fontSize: 16, fontWeight: '600', color: c.text }}>{t.label}{t.locked ? ' (always on)' : ''}</Text>{t.help ? <P quiet>{t.help}</P> : null}
              <Toggle label="Email" value={t.email} disabled={t.locked} onChange={(v) => flip(t.code, 'email', v)} />
              <Toggle label="Phone alert" value={t.push} disabled={t.locked} onChange={(v) => flip(t.code, 'push', v)} />
              <Toggle label="Text" value={t.text} disabled={t.locked} onChange={(v) => flip(t.code, 'text', v)} />
            </View>))}
          {p.has_phone === false ? <P quiet>Texts need a phone number on your account.</P> : null}
          {p.has_app === false ? <P quiet>Phone alerts need the BOOOK app with alerts turned on.</P> : null}
        </Section>
        <Section title="When">
          <P>How often (for the kinds that are not locked)</P>
          <Chips label="How often" value={p.frequency} options={[['instant', 'At once'], ['daily', 'One summary a day'], ['weekly', 'One summary a week, on Monday']]} onChange={(v) => setP({ ...p, frequency: v })} />
          <Toggle label="Quiet hours: hold emails and alerts, and send no texts" value={p.quiet_on} onChange={(v) => setP({ ...p, quiet_on: v })} />
          {p.quiet_on ? <><TimeBox label="From (24 hour, like 22:00)" value={p.quiet_from} onChange={(v) => setP({ ...p, quiet_from: time(v) })} /><TimeBox label="Until (like 07:00)" value={p.quiet_until} onChange={(v) => setP({ ...p, quiet_until: time(v) })} /></> : null}
        </Section>
        {note}
        <Button title="Save my choices" busy={busy} onPress={() => run(() => api.saveNotifications({ types: Object.fromEntries(p.types.map((t) => [t.code, { email: t.email, push: t.push, text: t.text }])), frequency: p.frequency, quiet_on: p.quiet_on, quiet_from: p.quiet_from, quiet_until: p.quiet_until }), 'Saved. Receipts, charges, bookings, agreements and sign-in notices always come at once.')} />
      </>}
    </Page>
  );
}
import { Field } from '../../ui';
const TimeBox = ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => <Field label={label} value={value} onChangeText={onChange} placeholder="22:00" keyboardType="numbers-and-punctuation" maxLength={5} />;
