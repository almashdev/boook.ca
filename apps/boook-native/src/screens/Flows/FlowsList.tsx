import { Text, View } from 'react-native';
import { Card, H1, H2, P, Screen, useTheme } from '../../ui';
import { space } from '../../theme';
import { ApplyForm } from './ApplyForm';
import { flows, useGo } from './flowsApi';
import { useLoad } from './parts';

const QA = [
  { question: 'What does BOOOK do for an owner?', answer: 'We list the property, set the nightly price within your own lowest and highest price, answer guests, take bookings and payments, check guests in and out, clean between stays and look after the place during each stay.' },
  { question: 'How much is the management fee?', answer: 'A percent of the nightly revenue of each stay, after discounts. The percent depends on how many properties you list with us, and it is written in your agreement before you sign.' },
  { question: 'Who pays the taxes and the cleaning?', answer: 'Guests pay the accommodation taxes and the cleaning fee on top of the nightly price. Taxes go to the government; the cleaning fee pays the crew that turns the place over between stays.' },
  { question: 'When am I paid?', answer: 'Every month you get a statement of the stays that ended, the fee, any expenses and the amount for you. Our Finance team checks it before it is sent, and the amount is paid to your payout account a few days later.' },
  { question: 'Can I stay at my own place?', answer: 'Yes. Block your own nights in your owner account when they are available. Your own stays cost nothing and are not on your statement.' },
  { question: 'Can I take the property offline?', answer: 'Yes. Ask in your owner account. An Admin answers within one business day, and any stay already booked on those dates is moved to a similar place or cancelled with a full refund to the guest.' },
  { question: 'Is my address shown on the site?', answer: 'No. Guests see the area only. The exact address and the way in are sent only to a guest whose stay is signed and paid, shortly before check-in.' }
];
const STEPS = [
  ['Apply.', 'Tell us about the property below. A person on our owner team calls you.'],
  ['Your owner account.', 'We open it for you. Add the property starting with its address, then the rooms, a description and at least five real photos.'],
  ['Sign the management agreement online.', 'It shows the fee, your lowest and highest nightly price and how statements and payouts work.'],
  ['We review and publish.', 'Our team checks the details and photos, then the property goes live and guests can book.'],
  ['Stays, statements and payouts.', 'We email you about every stay. Each month you get a statement checked by our Finance team, and the money goes to your payout account.']
];
const INCLUDED = [
  'A listing page on BOOOK and calendars kept in step with the listing sites you use.',
  'Nightly pricing within the limits you set, with weekly and monthly stay prices.',
  'Guest messages, a signed stay agreement with your house rules, a photo ID check and a refundable damage deposit hold for every stay.',
  'Cleaning and a checklist with photos after every check-out, and repairs reported to you with the receipt.',
  'An owner account with your stays, your share of each one, monthly statements, payouts, documents and updates.'
];

// /list-your-property: how it works, what is included, the fee, the questions owners ask, and the application form.
export function FlowsList() {
  const { c } = useTheme();
  const go = useGo();
  const site = useLoad(() => flows.site());
  const tiers = site.data?.fee_tiers ?? [];
  const link = (label: string, path: string) => <Text accessibilityRole="link" onPress={() => go(path)} style={{ color: c.text, textDecorationLine: 'underline' }}>{label}</Text>;
  return (
    <Screen>
      <H1>List your property with BOOOK</H1>
      <P quiet>For owners of small stays in Toronto and the GTA: a studio, condo, basement apartment, townhouse, cottage or house. You keep the say on price; we look after the guests and the place.</P>
      <H2>How it works</H2>
      {STEPS.map(([b, t], i) => <Text key={b} style={{ color: c.text, fontSize: 16, lineHeight: 23 }}>{`${i + 1}. `}<Text style={{ fontWeight: '700' }}>{b}</Text>{` ${t}`}</Text>)}
      <Text style={{ color: c.text, fontSize: 16, lineHeight: 23 }}>In the City of Toronto a stay of less than 28 days has rules of its own: read {link("Toronto's short-term rental rules", '/guides/toronto-short-term-rental-rules')} before you apply. For a car, a boat, a jet ski or a chauffeur service, {link('post a listing', '/post-a-listing')} instead.</Text>
      <H2>What is included</H2>
      {INCLUDED.map((t) => <P key={t}>{`• ${t}`}</P>)}
      <H2>The management fee</H2>
      {tiers.length > 0 ? (
        <Card>
          <View style={{ flexDirection: 'row', gap: space.l }}><Text style={{ flex: 1, color: c.text, fontWeight: '700' }}>Properties with BOOOK</Text><Text style={{ flex: 1, color: c.text, fontWeight: '700' }}>Fee on nightly revenue</Text></View>
          {tiers.map((t) => <View key={t.from} style={{ flexDirection: 'row', gap: space.l, paddingTop: space.s }}><Text style={{ flex: 1, color: c.text }}>{t.to === null ? `${t.from} or more` : t.to === t.from ? String(t.from) : `${t.from} to ${t.to}`}</Text><Text style={{ flex: 1, color: c.text }}>{`${t.pct}%`}</Text></View>)}
        </Card>
      ) : <P>The fee depends on how many properties you list with us. We tell you the exact percent on the call, and it is written in your agreement.</P>}
      <Text style={{ color: c.text, fontSize: 16 }}>Work out what your place could earn with the {link('income calculator', '/owners')}.</Text>
      <H2>Questions owners ask</H2>
      {QA.map((q) => <View key={q.question} style={{ gap: space.xs }}><Text accessibilityRole="header" style={{ color: c.text, fontWeight: '600', fontSize: 16 }}>{q.question}</Text><P quiet>{q.answer}</P></View>)}
      <H2>Apply to list your property</H2>
      <ApplyForm kind="owner" />
      <Text style={{ color: c.text, fontSize: 16, lineHeight: 23 }}>Already an owner? {link('Sign in to your owner account', '/account/sign-in?next=/owner')} or read the {link('owner guide', '/owners/guide')}. Know someone with a property? Our {link('referral partners', '/partners')} earn when they introduce owners.</Text>
    </Screen>
  );
}
