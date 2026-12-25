import { useState } from 'react';
import { Text, View } from 'react-native';
import { openOutside } from '../../links';
import { Button, Card, Field, H1, H2, Note, P, Screen, success, useTheme } from '../../ui';
import { space } from '../../theme';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';
import { flows } from './flowsApi';
import { LineButtons, Pills, useLoad } from './parts';
import { CONTACT_ROLES, applyMissing, stillNeededAnd } from './logic';

const VALUES = [
  { label: 'Transparent', desc: 'No hidden fees, no surprises.' }, { label: 'Systems-Driven', desc: 'Repeatable processes at every step.' },
  { label: 'Owner-First', desc: 'Your income is our priority.' }, { label: 'Guest-Obsessed', desc: '5-star experiences every time.' }
];
const STATS = [{ value: '7+ Years', label: 'Property Rental' }, { value: '9+ Years', label: 'Property Maintenance' }, { value: '5+ Years', label: 'Vehicle Rental' }];

// /contact: who we are, the ways to reach us, and the contact form (same fields as the site; what was typed stays if sending fails).
export function FlowsContact(p: { role?: string; city?: string; message?: string }) {
  const { c } = useTheme();
  const site = useLoad(() => flows.site());
  const [f, setF] = useState({ fullName: '', email: '', phone: '', userType: CONTACT_ROLES.some(([l]) => l === p.role) ? p.role! : '', city: p.city ?? '', message: p.message ?? '' });
  const [state, setState] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [problem, setProblem] = useState(''); const [tried, setTried] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const missing = applyMissing({ name: f.fullName, email: f.email });
  const email = site.data?.contact_email ?? 'hello@boook.ca';
  async function send() {
    setTried(true);
    if (missing.length) return;
    setState('loading');
    const role = CONTACT_ROLES.find(([label]) => label === f.userType)?.[1] ?? '';
    const r = await flows.send('contact', { name: f.fullName, email: f.email, phone: f.phone, role, market: f.city, message: f.message, consent_marketing: false, path: '/contact' });
    if (r.ok) { setState('success'); success(); } else { setProblem(r.code === 'offline' ? 'We could not reach BOOOK. Check your connection and try again. What you typed is still here.' : r.error); setState('error'); }
  }
  return (
    <Screen>
      <H1>Built by operators, for operators.</H1>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xl }}>
        {STATS.map((s) => <View key={s.label}><Text style={{ color: c.accentInk, fontSize: 24, fontWeight: '700' }}>{s.value}</Text><Text style={{ color: c.text2, fontSize: 14 }}>{s.label}</Text></View>)}
      </View>
      <P>BOOOK was built in Toronto by people who have managed properties and vehicles firsthand across the GTA and US markets. No outsourced ops, no middlemen.</P>
      <View style={{ gap: space.s }}>{VALUES.map((v) => <Card key={v.label}><Text style={{ color: c.text, fontWeight: '600', fontSize: 16 }}>{v.label}</Text><P quiet>{v.desc}</P></Card>)}</View>
      <H2>{"Let's talk."}</H2>
      <Text accessibilityRole="link" onPress={() => { openOutside(`mailto:${email}`); }} style={{ color: c.text, fontSize: 18, fontWeight: '500', textDecorationLine: 'underline', minHeight: 44, paddingVertical: space.s }}>{email}</Text>
      <LineButtons phone={site.data?.phone ?? null} />
      <P quiet>We respond within 2 hours during business hours.</P>
      {state === 'success' ? (
        <Card><H2>Message sent!</H2><P quiet>{"We'll be in touch within 2 hours."}</P></Card>
      ) : (
        <View style={{ gap: space.m }}>
          <Field label="Full Name" value={f.fullName} onChangeText={set('fullName')} placeholder="Jane Smith" autoComplete="name" textContentType="name" autoCapitalize="words" error={tried && !f.fullName.trim() ? 'Type your full name.' : undefined} />
          <Field label="Email" value={f.email} onChangeText={set('email')} placeholder="jane@example.com" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" inputMode="email" error={tried && missing.includes('an email address') ? 'Type an email address we can reply to.' : undefined} />
          {isAppleRelay(f.email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
          <Field label="Phone" value={f.phone} onChangeText={set('phone')} placeholder="+1 (416) 555-0100" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
          <Pills label="I am a" value={f.userType} onChange={(v) => set('userType')(f.userType === v ? '' : v)} options={CONTACT_ROLES.map(([label]) => ({ value: label, label }))} />
          <Field label="City / Market" value={f.city} onChangeText={set('city')} placeholder="e.g., Toronto, GTA, Miami" />
          <Field label="Message" value={f.message} onChangeText={set('message')} placeholder="How can we help you?" multiline numberOfLines={4} style={{ minHeight: 100, textAlignVertical: 'top' }} />
          {state === 'error' ? <Note kind="bad">{problem}</Note> : tried && missing.length ? <P quiet>{stillNeededAnd(missing)}</P> : null}
          <Button busy={state === 'loading'} title={state === 'loading' ? 'Sending...' : 'Send Message'} onPress={send} />
        </View>)}
    </Screen>
  );
}
