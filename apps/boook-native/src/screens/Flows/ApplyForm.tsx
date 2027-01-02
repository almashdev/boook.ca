import { useState } from 'react';
import { Done, FormVoice, Button, Card, Field, Note, P, success } from '../../ui';
import { captureSent, captureTyped } from './leads';
import { flows, useGo } from './flowsApi';
import { OWNER_FIELDS, PARTNER_FIELDS, applyMissing, stillNeededAnd } from './logic';

// The owner and partner applications, the same two as the site's src/features/site/ApplyForm.tsx.
const KINDS = {
  owner: { form: 'owner_application', path: '/list-your-property', fields: OWNER_FIELDS, message: 'Tell us about the property', send: 'Apply to list my property', thanks: 'A person on our owner team calls you to talk about your property. We emailed you a copy.' },
  partner: { form: 'partner_application', path: '/partners', fields: PARTNER_FIELDS, message: 'Anything else we should know', send: 'Apply to be a partner', thanks: 'We read every application and reply by email. We emailed you a copy.' }
} as const;

export function ApplyForm({ kind }: { kind: keyof typeof KINDS }) {
  const k = KINDS[kind];
  const [f, setF] = useState<Record<string, string>>({ name: '', email: '', phone: '', message: '' });
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle'); const [problem, setProblem] = useState(''); const [call, setCall] = useState<string | null>(null); const go = useGo();
  const missing = applyMissing({ name: f.name ?? '', email: f.email ?? '' });
  const left = () => captureTyped(k.form, f, k.path);
  const set = (id: string) => (v: string) => setF((x) => ({ ...x, [id]: v }));
  const spoken = [{ id: 'name', label: 'Full name', kind: 'text' }, { id: 'email', label: 'Email', kind: 'email' }, { id: 'phone', label: 'Phone', kind: 'text' }, ...k.fields.map(([id, label]) => ({ id, label, kind: 'text' })), { id: 'message', label: k.message, kind: 'long' }];
  async function submit() {
    if (missing.length) return;
    setState('sending');
    const detail = Object.fromEntries(k.fields.map(([id]) => [id, (f[id] ?? '').slice(0, 200)]).filter(([, v]) => v));
    const r = await flows.send(k.form, { name: f.name, email: f.email, phone: f.phone || undefined, message: f.message || undefined, detail, path: k.path });
    if (r.ok) { captureSent(k.form); setCall(r.data.call_token ?? null); setState('sent'); success(); } else { setProblem(r.code === 'offline' ? 'We could not reach BOOOK. Check your connection and try again. What you typed is still here.' : r.error); setState('error'); }
  }
  if (state === 'sent') return <Card><Done tap={false}>Thank you, we have your application.</Done><P>{k.thanks}</P>{call ? <Button title="Pick a time for a call" onPress={() => go(`/call/${call}`)} /> : null}</Card>;
  return (
    <Card>
      <FormVoice fields={spoken} values={f} onFill={(got) => setF((x) => ({ ...x, ...got }))} />
      <Field label="Full name" value={f.name} onChangeText={set('name')} onBlur={left} autoComplete="name" textContentType="name" autoCapitalize="words" />
      <Field label="Email" value={f.email} onChangeText={set('email')} onBlur={left} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" inputMode="email" />
      <Field label="Phone (optional)" value={f.phone} onChangeText={set('phone')} onBlur={left} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
      {k.fields.map(([id, label]) => <Field key={id} label={label} value={f[id] ?? ''} onChangeText={set(id)} maxLength={200} />)}
      <Field label={k.message} value={f.message} onChangeText={set('message')} multiline numberOfLines={4} maxLength={4000} style={{ minHeight: 100, textAlignVertical: 'top' }} />
      {state === 'error' ? <Note kind="bad">{problem}</Note> : null}
      <Button busy={state === 'sending'} disabled={missing.length > 0} title={state === 'sending' ? 'Sending' : k.send} onPress={submit} />
      {missing.length > 0 ? <P quiet>{stillNeededAnd(missing)}</P> : null}
    </Card>
  );
}
