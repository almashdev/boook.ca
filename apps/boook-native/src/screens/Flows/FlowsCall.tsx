import { useState } from 'react';
import { View } from 'react-native';
import { openOutside } from '../../links';
import { Button, Card, Choose, Field, H1, H2, Note, P, Screen, success } from '../../ui';
import { space } from '../../theme';
import type { CallBooking } from '../../api-flows';
import type { Answer } from '@almash/kit/native-app/api-core';
import { flows } from './flowsApi';
import { Loaded, useLoad } from './parts';

// /call/[token]: an owner or a partner picks when we call them, as on the site's page. By the private link, no sign-in.
export function FlowsCall({ token }: { token: string }) {
  const s = useLoad(() => flows.call(token), [token]);
  const [day, setDay] = useState(''), [phone, setPhone] = useState(''), [busy, setBusy] = useState(''), [note, setNote] = useState('');
  const act = async (key: string, fn: () => Promise<Answer<CallBooking>>) => {
    setBusy(key); setNote('');
    const r = await fn();
    setBusy('');
    if (r.ok) { s.set(r.data); success(); } else setNote(r.code === 'offline' ? 'We could not reach BOOOK. Check your connection and try again.' : r.error);
  };
  return (
    <Loaded s={s}>{(v) => {
      const on = v.days.find((d) => d.day === day) ?? v.days[0];
      return (
        <Screen>
          <H1>{v.title}</H1>
          <P>{v.line}</P>
          {note ? <Note kind="bad">{note}</Note> : null}
          {v.booked ? <><Button title="Add to my calendar" onPress={() => { openOutside(v.ics_url); }} /><Button kind="quiet" title="Cancel the call" busy={busy === 'cancel'} onPress={() => act('cancel', () => flows.cancelCall(token))} /></> : null}
          {v.note ? <P>{v.note}</P> : null}
          {on ? <Card>
            <H2>{v.booked ? 'Move it to another time' : 'Open times'}</H2>
            <Choose label="Days" options={v.days.map((d): [string, string] => [d.day, d.label])} value={on.day} onChange={setDay} />
            {v.ask_phone ? <Field label="The phone number we call" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={40} /> : null}
            <P quiet>{`${on.label}, Toronto time. Press a time to book it.`}</P>
            <View style={{ gap: space.s }}>{on.times.map((t) => <Button key={t.at} kind="quiet" title={t.label} busy={busy === t.at} disabled={v.ask_phone && !phone.trim()} onPress={() => act(t.at, () => flows.bookCall(token, t.at, phone))} />)}</View>
          </Card> : null}
        </Screen>);
    }}</Loaded>
  );
}
