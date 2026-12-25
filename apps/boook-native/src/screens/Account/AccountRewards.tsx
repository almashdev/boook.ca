import { useState } from 'react';
import { Text, View } from 'react-native';
import { Badge, Button, Field, P, useTheme } from '../../ui';
import { space } from '../../theme';
import { account } from './store';
import { KV, Page, Section, State, useAction, useLoad, useMsg } from './common';
import { CODE_WORDS, checkBirthday, checkRedeem, day, money, points, redeemRange } from './logic';

// "Your rewards": balance, tier and what is next, codes, the birthday, and every point in and out.
export function AccountRewards() {
  const { c } = useTheme();
  const l = useLoad(() => account.rewards());
  const [pts, setPts] = useState<string | null>(null); const [bday, setBday] = useState(''); const [, setM, note] = useMsg(); const { busy, run } = useAction(setM); const [, setB, bNote] = useMsg(); const b = useAction(setB);
  return (
    <Page title="Your rewards" lead="Points on every stay, money off the next one.">
      <State l={l}>{(d) => {
        const range = redeemRange(d);
        return <>
          {!d.on ? <P>BOOOK Rewards is paused for now. Your points are kept.</P> : null}
          <Section>
            <KV k="Points to use" v={points(d.balance)} /><P quiet>{`Worth ${money(Math.floor(d.balance / 100) * d.rules.cents_per_100)}`}</P>
            <KV k="Your tier" v={d.tier.name} /><P quiet>{`${points(d.points_12m)} points earned in 12 months`}</P>
            <KV k="Next" v={d.next ? `${points(d.next.needs)} points to ${d.next.name}` : 'You are at the top tier'} />
            {d.tier.perks.map((p) => <P key={p}>{`• ${p}`}</P>)}
          </Section>
          <Section title="Use your points">
            {!range ? <P quiet>{`From ${points(d.rules.min_redeem)} points you can make a code: 100 points are ${money(d.rules.cents_per_100)}.`}</P> : <>
              <Field label="Points to use" value={pts ?? String(range.max)} onChangeText={setPts} keyboardType="number-pad" />
              <P quiet>{`The code lasts ${d.rules.code_days} days and comes off the nights of one stay. An unused code gives its points back.`}</P>
              <Button title="Make my code" kind="accent" busy={busy} onPress={async () => { const n = Number(pts ?? range.max); const v = checkRedeem(n, d); if (!v.ok) return setM({ kind: 'bad', text: v.error });
                const r = await run(() => account.redeem(n), 'Saved.', l.reload); if (r.ok) setM({ kind: 'ok', text: `Your code is ${r.data.code}. Write it in the message of your next stay request. We emailed it to you too.` }); }} /></>}
            {note}
            {d.codes.map((k) => (
              <View key={k.code} style={{ gap: space.xs }}>
                <Text style={{ color: c.text, fontWeight: '700' }}>{k.code}</Text>
                <P quiet>{`${money(k.value_cents)}${k.kind === 'credit' ? ' (yearly credit)' : ''}: ${CODE_WORDS[k.status] ?? k.status}${k.status === 'open' ? `, until ${day(k.expires_at)}` : ''}`}</P>
                {k.status === 'open' && k.kind === 'points' ? <Button kind="quiet" title="Give it back for the points" onPress={() => run(() => account.cancelCode(k.code), 'Saved.', l.reload)} /> : null}
              </View>))}
          </Section>
          <Section title="Your birthday">
            {d.birthday ? <P quiet>{`On file: ${day(d.birthday).replace(/, \d{4}$/, '')}. You get birthday points on the day${d.ladder.some((t) => t.occasion_pct > 0) ? ', and from Platinum a discount on a stay over your birthday' : ''}.`}</P> : <>
              <Field label="Date of birth (year-month-day)" value={bday} onChangeText={setBday} placeholder="1990-05-24" keyboardType="numbers-and-punctuation" maxLength={10} />
              <P quiet>Used only for your birthday points and savings. It can be set once.</P>
              <Button kind="quiet" title="Save my birthday" busy={b.busy} onPress={() => { const v = checkBirthday(bday); return v.ok ? b.run(() => account.birthday(bday), 'Saved.', l.reload) : setB({ kind: 'bad', text: v.error }); }} /></>}
            {bNote}
          </Section>
          <Section title="Points in and out">
            {d.history.length === 0 ? <P quiet>Your points arrive after your first completed stay.</P> : d.history.map((h, i) => <KV key={i} k={`${h.label} ${day(h.at)}`} v={`${h.points > 0 ? '+' : ''}${points(h.points)}`} />)}
            <P quiet>{`Points end ${d.rules.expire_months} months after your last stay or code. We email you a month before.`}</P>
          </Section>
          {d.ways.length > 0 ? <Section title="Ways to earn">{d.ways.map((w) => <KV key={w.label} k={w.label} v={`${points(w.points)} points`} />)}</Section> : null}
          <Badge>{d.tier.name}</Badge>
        </>;
      }}</State>
    </Page>
  );
}
