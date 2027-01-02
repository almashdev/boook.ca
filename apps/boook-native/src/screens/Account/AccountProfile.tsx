import { useEffect, useState } from 'react';
import { useSavedReload } from '@almash/kit/native-app/saved-files';
import { api, deviceId, setToken } from '../../session';
import { EMAIL_HOW, EMAIL_SENT, emailWaits, type EmailChange } from '../../../../../src/lib/email-change';
import { Button, Field, P } from '../../ui';
import { refreshAlerts } from '../../push';
import { setSide } from '../../uploads';
import { account } from './store';
import { shareText } from './media';
import { Page, Section, useAction, useMsg, useNav } from './common';
import { checkDelete, checkName, checkPhone } from './logic';

// "Your profile": the name on your ID (stay agreements use it) and the phone we text about check-in; also export and delete.
export function AccountProfile() {
  const { go, ext } = useNav();
  const [email, setEmail] = useState(''); const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [word, setWord] = useState('');
  const [, setM1, n1] = useMsg(); const [, setM2, n2] = useMsg(); const [, setM3, n3] = useMsg(); const [, setM4, n4] = useMsg(); const [, setM5, n5] = useMsg();
  const a1 = useAction(setM1), a2 = useAction(setM2), a3 = useAction(setM3), a4 = useAction(setM4), a5 = useAction(setM5);
  const [, setM6, n6] = useMsg(); const a6 = useAction(setM6); const [next, setNext] = useState(''); const [change, setChange] = useState<EmailChange | null>(null);
  const waits = () => account.emailChange().then((r) => { if (r.ok) setChange(r.data.email ? r.data as EmailChange : null); });
  const [copy, setCopy] = useState(false);   // old words from this phone are read, not saved back
  const load = () => api.me().then((r) => { if (r.ok) { setCopy(!!r.savedAt); setEmail(r.data.email); setName(r.data.name ?? ''); setPhone(r.data.phone ?? ''); } });
  useEffect(() => { void load(); void waits(); }, []);
  useSavedReload(copy, load);
  return (
    <Page title="Your profile" lead={`Use your first and last name as they are on your photo ID. Your email, ${email}, is how you sign in.`}>
      {copy ? <P quiet>Changes need a signal.</P> : null}
      <Section><Field label="Your name" value={name} onChangeText={setName} autoComplete="name" />{n1}
        <Button title="Save name" busy={a1.busy} disabled={copy} onPress={() => { const v = checkName(name); return v.ok ? a1.run(() => account.fix('name', name.trim()), 'Saved.') : setM1({ kind: 'bad', text: v.error }); }} /></Section>
      <Section><Field label="Mobile phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" />
        <P quiet>We text about check-in, the way in and payment problems. Never marketing unless you choose it.</P>{n2}
        <Button title="Save phone" busy={a2.busy} disabled={copy} onPress={() => { const v = checkPhone(phone); return v.ok ? a2.run(() => account.fix('phone', phone.trim()), 'Saved.') : setM2({ kind: 'bad', text: v.error }); }} /></Section>
      <Section><Field label="New sign-in email" value={next} onChangeText={setNext} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        {change ? <P>{emailWaits(change)}</P> : null}<P quiet>{EMAIL_HOW}</P>{n6}
        <Button kind="quiet" title="Change my email" busy={a6.busy} disabled={copy || !next.trim()} onPress={() => a6.run(() => account.changeEmail(next.trim()), EMAIL_SENT, () => { setNext(''); void waits(); })} /></Section>
      <Section title="Your other devices"><P quiet>We email you when a new device signs in. Lost a phone, or used a shared computer? Sign out everywhere else. You stay signed in here.</P>{n5}
        <Button kind="quiet" title="Sign out my other devices" busy={a5.busy} onPress={() => a5.run(() => deviceId().then(account.endOthers), 'Your other devices are signed out.', () => { void refreshAlerts().catch(() => undefined); })} /></Section>
      <Section title="Also">
        <Button kind="quiet" title="How we keep you posted" onPress={() => go({ portal: 'guest', screen: 'notifications' })} />
        <Button kind="quiet" title="Your rewards" onPress={() => go({ portal: 'guest', screen: 'rewards' })} /></Section>
      <Section title="Your data"><P quiet>Everything BOOOK holds about you in one file: your details, stays, updates and rewards.</P>{n3}
        <Button kind="quiet" title="Export my data" busy={a3.busy} onPress={() => a3.run(async () => { const r = await account.exportAccount(); if (r.ok) await shareText('My BOOOK data', JSON.stringify(r.data, null, 2)); return r; }, 'Your data is ready to save or send.')} /></Section>
      <Section title="Delete my account">
        <P quiet>This removes your name, email and phone from BOOOK. Signed agreements and payment records are kept as the law requires, without your contact details. It cannot be undone, and it is refused while a stay is in progress.</P>
        <Field label="Type the word delete to confirm" value={word} onChangeText={setWord} autoCapitalize="none" autoCorrect={false} />{n4}
        <Button title="Delete my account" busy={a4.busy} onPress={() => { const v = checkDelete(word); if (!v.ok) return setM4({ kind: 'bad', text: v.error }); return a4.run(() => account.deleteAccount(word), 'Your account is deleted.', async () => { setSide('account', null); await setToken(null); ext.signOut(); }); }} /></Section>
    </Page>
  );
}
