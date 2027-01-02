import { useState } from 'react';
import { View } from 'react-native';
import { Button, Field, Note } from '../../ui';
import { space } from '../../theme';
import type { DateRange } from '../../api-flows';
import { captureSent, captureTyped } from './leads';
import { flows } from './flowsApi';
import { Callout } from './parts';
import { EMAIL, dayRange } from './logic';

/** The chosen nights are taken: the next available dates of the same length, and "Tell me when these dates open". */
export function DatesOpen({ slug, from, to, open, onPick }: { slug: string; from: string; to: string; open: DateRange[]; onPick: (r: DateRange) => void }) {
  const [email, setEmail] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [done, setDone] = useState('');
  const send = async () => {
    if (!EMAIL.test(email.trim())) { setNote('Type your email address.'); return; }
    setBusy(true); setNote('');
    const r = await flows.dateWatch(slug, from, to, email);
    setBusy(false);
    if (r.ok) { captureSent('dates_open'); setDone(`${from}/${to}`); } else setNote(r.code === 'offline' ? 'We could not reach BOOOK. Check your connection and try again.' : r.error);
  };
  return (
    <View style={{ gap: space.m }}>
      <Callout title="Some of these nights are taken." text={open.length ? 'Available for the same number of nights:' : 'Pick other dates, or leave your email and we tell you if they open.'} />
      {open.map((o) => <Button key={o.from} kind="quiet" title={dayRange(o.from, o.to)} onPress={() => onPick(o)} />)}
      {done === `${from}/${to}` ? <Note kind="ok">{`Done. We email you once if ${dayRange(from, to)} opens. One click in that email stops it.`}</Note> : (
        <>
          <Field label="Tell me when these dates open: your email" value={email} onChangeText={setEmail} onBlur={() => captureTyped('dates_open', { email }, `/book/${slug}`)} keyboardType="email-address" inputMode="email" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" />
          {note ? <Note kind="bad">{note}</Note> : null}
          <Button kind="quiet" busy={busy} title="Tell me" onPress={send} />
        </>)}
    </View>
  );
}
