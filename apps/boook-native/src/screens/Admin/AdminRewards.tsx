import { useState } from 'react';
import { Text, View } from 'react-native';
import type { AdminProps } from './kit';
import { Button, Flag, Line, ListPage, N, Note, P, Say, Section, T, M, useAct, useForm } from './kit';
import { adjustOk, matches, when, words } from './logic';
import { space } from '../../theme';

export function Rewards({ api }: AdminProps) {
  return (
    <ListPage title="Rewards" lead="Guests earn points on the nights of completed stays and turn them into codes. Rewards discounts come out of our share, never the owner's. Points per dollar, code value, expiry and the holiday dates are the rewards setting." searchable load={api.rewards}
      header={(d, reload) => (<View style={{ gap: space.m }}>
        <Section title="Tiers and perks">{d.tiers.map((t) => <TierForm key={t.code} api={api} t={t} reload={reload} />)}</Section>
        <Section title="Ways to earn">{d.actions.map((x) => <ActionForm key={x.code} api={api} x={x} reload={reload} />)}</Section>
        <Adjust api={api} reload={reload} />
        <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '600' }}>Members</Text>
        {d.members.length === 0 ? <P quiet>No member has points yet.</P> : null}
      </View>)}
      build={(d, q) => [
        ...d.members.filter((m) => matches(q, m.name, m.email, m.tier)).map((m) => ({ key: `m${m.id}`, node: <Section title={m.name ?? m.email ?? 'Guest'}><P>{`${m.tier}, earned in 12 months ${m.points_12m}, to use ${m.balance}`}</P></Section> })),
        ...d.recent.filter((r) => matches(q, r.name, r.label, r.kind)).map((r) => ({ key: `r${r.id}`, node: <Section title="Latest movements"><P>{`${r.name}: ${r.points > 0 ? '+' : ''}${r.points} (${words(r.kind)}), ${r.label}${r.by ? `, by ${r.by}` : ''}`}</P><P quiet>{when(r.at)}</P></Section> }))
      ]} />
  );
}

function TierForm({ api, t, reload }: { api: AdminProps['api']; t: { code: string; name: string; min_points: number; occasion_pct: number; perks: string[] }; reload: () => Promise<void> }) {
  const { v, set } = useForm({ name: t.name, min_points: String(t.min_points), occasion_pct: String(t.occasion_pct), perks: t.perks.join('\n') }); const a = useAct(reload);
  return (
    <View style={{ gap: space.s }}>
      <T label="Name" value={v.name} onChangeText={set('name')} autoCapitalize="words" />
      {t.code === 'member' ? <Line k="Points in 12 months" v={v.min_points} /> : <N label="Points in 12 months" value={v.min_points} onChangeText={set('min_points')} />}
      <N label="Birthday and holiday %" value={v.occasion_pct} onChangeText={set('occasion_pct')} />
      <M label="Perks, one a line" value={v.perks} onChangeText={set('perks')} rows={2} />
      <Button kind="quiet" title="Save the tier" busy={a.busy} onPress={() => a.run(() => api.saveTier({ code: t.code, ...v }), 'Saved.')} /><Say m={a.msg} />
    </View>
  );
}

function ActionForm({ api, x, reload }: { api: AdminProps['api']; x: { code: string; label: string; points: number; on_off: boolean }; reload: () => Promise<void> }) {
  const [pts, setPts] = useState(String(x.points)); const [on, setOn] = useState(x.on_off); const a = useAct(reload);
  return (
    <View style={{ gap: space.s }}>
      <P>{x.label}</P><N label="Points" value={pts} onChangeText={setPts} /><Flag label="On" value={on} onChange={setOn} />
      <Button kind="quiet" title="Save" busy={a.busy} onPress={() => a.run(() => api.saveAction(x.code, pts, on), 'Saved.')} /><Say m={a.msg} />
    </View>
  );
}

function Adjust({ api, reload }: { api: AdminProps['api']; reload: () => Promise<void> }) {
  const { v, set, reset } = useForm({ email: '', points: '', reason: '' }); const a = useAct(reload);
  return (
    <Section title="Add or take points">
      <T label="Guest email" value={v.email} onChangeText={set('email')} keyboardType="email-address" />
      <T label="Points (minus to take)" value={v.points} onChangeText={set('points')} keyboardType="numbers-and-punctuation" />
      <T label="Reason (the guest reads it)" value={v.reason} onChangeText={set('reason')} autoCapitalize="sentences" maxLength={160} />
      {!adjustOk(v) && (v.email || v.points || v.reason) ? <Note kind="warn">Needs a guest email, whole points and a reason of at least 5 letters.</Note> : null}
      <Button title="Save" busy={a.busy} disabled={!adjustOk(v)} onPress={async () => { if (await a.run(() => api.adjustPoints(v.email, v.points, v.reason), 'Saved.')) reset(); }} /><Say m={a.msg} />
    </Section>
  );
}
