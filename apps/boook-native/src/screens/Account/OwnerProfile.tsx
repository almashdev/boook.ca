import { useEffect, useState } from 'react';
import { Button, Field, P } from '../../ui';
import { account } from './store';
import { Page, Section, useAction, useMsg } from './common';
import { checkName, checkPhone } from './logic';

// How we reach you. Urgent updates (a stay booked for tomorrow, a payout that failed) are also texted to this phone.
export function OwnerProfile() {
  const [email, setEmail] = useState(''); const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [company, setCompany] = useState('');
  const [, setM, note] = useMsg(); const { busy, run } = useAction(setM);
  useEffect(() => { account.ownerHome().then((r) => { if (r.ok) { setEmail(r.data.email); setName(r.data.name ?? ''); setPhone(r.data.phone ?? ''); setCompany(r.data.company ?? ''); } }); }, []);
  return (
    <Page title="Profile" lead="How we reach you. Urgent updates (a stay booked for tomorrow, a payout that failed) are also texted to this phone.">
      <Section>
        <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" />
        <Field label="Mobile phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" />
        <Field label="Company (if you own through one)" value={company} onChangeText={setCompany} autoComplete="organization" />
        <P quiet>{`Your email address, ${email}, is how you sign in. To change it, email us from the new address.`}</P>{note}
        <Button title="Save" busy={busy} onPress={() => { const a = checkName(name), b = checkPhone(phone, false); if (!a.ok) return setM({ kind: 'bad', text: a.error }); if (!b.ok) return setM({ kind: 'bad', text: b.error }); return run(() => account.ownerProfile({ name, phone, company }), 'Saved.'); }} />
      </Section>
    </Page>
  );
}
