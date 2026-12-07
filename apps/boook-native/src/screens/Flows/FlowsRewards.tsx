import { Text, View } from 'react-native';
import { Button, Card, H1, H2, P, Screen, useTheme } from '../../ui';
import { space } from '../../theme';
import { flows, useGo } from './flowsApi';
import { Loaded, useLoad } from './parts';
import { DEFAULT_RULES, dollars, rewardsFaq } from './logic';

const n = (v: number) => v.toLocaleString('en-CA');
// /rewards: how BOOOK Rewards works, the ways to earn, the tiers and perks, and the questions, with the numbers from the database.
export function FlowsRewards() {
  const { c } = useTheme();
  const go = useGo();
  const s = useLoad(async () => { const r = await flows.rewards(); return r.ok ? { ok: true as const, data: { d: r.data } } : r; });
  return (
    <Loaded s={s}>{({ d }) => {
      const r = d?.rules ?? DEFAULT_RULES;
      return (
        <Screen>
          <H1>BOOOK Rewards</H1>
          <P quiet>Points on every stay, money off the next one, and more the more you stay with us.</P>
          {d && !d.on ? <P>BOOOK Rewards is paused for now. Your points are kept.</P> : null}
          <H2>How it works</H2>
          <P>1. Request a stay on any place on BOOOK.</P>
          <P>2. After your stay, your points arrive in your account with an email.</P>
          <P>3. Turn points into a code and write it in your next stay request.</P>
          <H2>Ways to earn</H2>
          <P>{`• ${r.points_per_dollar} point for every dollar of the nights of a completed stay`}</P>
          {(d?.ways ?? []).map((w) => <P key={w.label}>{`• ${w.label}: ${n(w.points)} points`}</P>)}
          <H2>Tiers and perks</H2>
          <P>Your tier comes from the points you earned in the last 12 months. Each tier keeps the perks of the ones below it.</P>
          {(d?.ladder ?? []).map((t) => (
            <Card key={t.name}>
              <Text accessibilityRole="header" style={{ color: c.text, fontSize: 20, fontWeight: '600' }}>{t.name}</Text>
              <P quiet>{t.min_points === 0 ? 'From your first stay' : `From ${n(t.min_points)} points in 12 months`}</P>
              {t.perks.map((p) => <P key={p}>{`• ${p}`}</P>)}
            </Card>))}
          {r.black_credit_cents > 0 ? <P>{`Black members also get a yearly stay credit of ${dollars(r.black_credit_cents)}.`}</P> : null}
          <P>Birthday and holiday savings apply to the nights of a stay that includes your birthday or a holiday on our list, and are added to your offer by themselves. Add your date of birth in your account to use them.</P>
          <H2>Questions about Rewards</H2>
          {rewardsFaq(r).map((q) => <View key={q.question} style={{ gap: space.xs }}><Text accessibilityRole="header" style={{ color: c.text, fontWeight: '600', fontSize: 16 }}>{q.question}</Text><P quiet>{q.answer}</P></View>)}
          <Button title="See my points" onPress={() => go('/account/rewards')} />
          <Button kind="quiet" title="Read the guest guide" onPress={() => go('/guide')} />
        </Screen>);
    }}</Loaded>
  );
}
