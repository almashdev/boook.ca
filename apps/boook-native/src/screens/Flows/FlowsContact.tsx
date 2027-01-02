import { useState } from 'react';
import { Text, View } from 'react-native';
import { openOutside } from '../../links';
import { Done, FormVoice, Button, Card, Field, H1, Note, P, Screen, success, useTheme } from '../../ui';
import { space } from '../../theme';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';
import { captureSent, captureTyped } from './leads';
import { flows } from './flowsApi';
import { LineButtons, Pills, useLoad } from './parts';
import { CONTACT_ROLES, applyMissing, stillNeededAnd } from './logic';

const SPOKEN = [{ id: 'fullName', label: 'Full name', kind: 'text' }, { id: 'email', label: 'Email', kind: 'email' }, { id: 'phone', label: 'Phone', kind: 'text' }, { id: 'city', label: 'City or town', kind: 'text' },
  { id: 'userType', label: 'I am a', kind: 'select', options: CONTACT_ROLES.map(([label]) => ({ value: label, label })) }, { id: 'message', label: 'Message', kind: 'long' }];

// /contact: the ways to reach us and the contact form (same fields as the site; what was typed stays if sending fails).
export function FlowsContact(p: { role?: string; city?: string; message?: string }) {
  const { c } = useTheme();
  const site = useLoad(() => flows.site());
  const [f, setF] = useState({ fullName: '', email: '', phone: '', userType: CONTACT_ROLES.some(([l]) => l === p.role) ? p.role! : '', city: p.city ?? '', message: p.message ?? '' });
  const [state, setState] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [problem, setProblem] = useState(''); const [tried, setTried] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const left = () => captureTyped('contact', { name: f.fullName, email: f.email, phone: f.phone }, '/contact');
  const missing = applyMissing({ name: f.fullName, email: f.email });
  const email = site.data?.contact_email ?? 'hello@boook.ca';
  const promise = site.data?.reply_promise ? `${site.data.reply_promise}.` : null;
  async function send() {
    setTried(true);
    if (missing.length) return;
    setState('loading');
    const role = CONTACT_ROLES.find(([label]) => label === f.userType)?.[1] ?? '';
    const r = await flows.send('contact', { name: f.fullName, email: f.email, phone: f.phone, role, market: f.city, message: f.message, consent_marketing: false, path: '/contact' });
    if (r.ok) { captureSent('contact'); setState('success'); success(); } else { setProblem(r.code === 'offline' ? 'We could not reach BOOOK. Check your connection and try again. What you typed is still here.' : r.error); setState('error'); }
  }
  return (
    <Screen>
      <H1>Contact BOOOK</H1>
      <P>Ask about a stay, a car, a boat, a jet ski, a chauffeur, or a place you own. A person reads every message.</P>
      <Text accessibilityRole="link" onPress={() => { openOutside(`mailto:${email}`); }} style={{ color: c.text, fontSize: 18, fontWeight: '500', textDecorationLine: 'underline', minHeight: 44, paddingVertical: space.s }}>{email}</Text>
      <LineButtons phone={site.data?.phone ?? null} whatsapp={site.data?.whatsapp} />
      {promise ? <P quiet>{promise}</P> : null}
      {state === 'success' ? (
        <Card><Done tap={false}>Message sent!</Done><P quiet>{promise ?? 'We reply by email.'}</P></Card>
      ) : (
        <View style={{ gap: space.m }}>
          <FormVoice fields={SPOKEN} values={f} onFill={(got) => setF((x) => ({ ...x, ...got }))} />
          <Field label="Full Name" value={f.fullName} onChangeText={set('fullName')} onBlur={left} placeholder="Jane Smith" autoComplete="name" textContentType="name" autoCapitalize="words" error={tried && !f.fullName.trim() ? 'Type your full name.' : undefined} />
          <Field label="Email" value={f.email} onChangeText={set('email')} onBlur={left} placeholder="jane@example.com" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" inputMode="email" error={tried && missing.includes('an email address') ? 'Type an email address we can reply to.' : undefined} />
          {isAppleRelay(f.email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
          <Field label="Phone" value={f.phone} onChangeText={set('phone')} onBlur={left} placeholder="+1 (416) 555-0100" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
          <Pills label="I am a" value={f.userType} onChange={(v) => set('userType')(f.userType === v ? '' : v)} options={CONTACT_ROLES.map(([label]) => ({ value: label, label }))} />
          <Field label="City or town" value={f.city} onChangeText={set('city')} placeholder="For example Toronto or Barrie" />
          <Field label="Message" value={f.message} onChangeText={set('message')} placeholder="How can we help you?" multiline numberOfLines={4} style={{ minHeight: 100, textAlignVertical: 'top' }} />
          {state === 'error' ? <Note kind="bad">{problem}</Note> : tried && missing.length ? <P quiet>{stillNeededAnd(missing)}</P> : null}
          <Button busy={state === 'loading'} title={state === 'loading' ? 'Sending...' : 'Send Message'} onPress={send} />
        </View>)}
    </Screen>
  );
}
