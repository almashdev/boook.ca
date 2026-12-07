import { useState } from 'react';
import { View } from 'react-native';
import type { AdminProps } from './kit';
import { Button, Line, ListPage, P, Section } from './kit';
import type { ScoreCard } from '../../api-admin';
import { kpiShow, kpiTarget, matches, weekBefore, words, type Kpi } from './logic';
import { space } from '../../theme';

type Card = ScoreCard & { week: string; kpis: Kpi[]; helped: number };

export function Kpis({ api }: AdminProps) {
  const [week, setWeek] = useState('');
  return (
    <ListPage title="Team KPIs" lead="Each person's week, Monday to Sunday, against their role's targets. Targets are in Settings. Helped counts every piece of work a person logged." searchable load={() => api.kpis(week)} key={week} emptyTitle="Nobody on the team has signed in yet."
      actions={[{ id: 'before', label: 'The week before' }, { id: 'this', label: 'This week' }]} onAction={(id, d) => setWeek(id === 'this' ? '' : weekBefore(d?.week ?? new Date().toISOString().slice(0, 10)))}
      header={(d) => (<View style={{ gap: space.m }}>
        <View style={{ flexDirection: 'row', gap: space.s }}><View style={{ flex: 1 }}><Button kind="quiet" title="The week before" onPress={() => setWeek(weekBefore(d.week))} /></View>{week ? <View style={{ flex: 1 }}><Button kind="quiet" title="This week" onPress={() => setWeek('')} /></View> : null}</View>
        <P quiet>{`Week of ${d.week}`}</P>
        <Section title="Sales this month">{(d.leaderboard as Array<{ name: string; nights: number; stays: number; me: boolean }>).length === 0 ? <P quiet>No Sales people yet.</P> : (d.leaderboard as Array<{ name: string; nights: number; stays: number; me: boolean }>).map((r, i) => <P key={r.name + i}>{`${i + 1}. ${r.name}${r.me ? ' (you)' : ''}: ${r.nights} nights, ${r.stays} stays`}</P>)}</Section>
      </View>)}
      build={(d, q) => (d.cards as Card[]).filter((c) => matches(q, c.name, c.role)).map((c) => ({ key: c.staff_id, node: (
        <Section title={`${c.name}, ${words(c.role)}`}>
          {c.kpis.map((k) => <Line key={k.key} k={k.label} v={kpiShow(k.value, k.unit)} badge={k.met === true ? 'met' : k.met === false ? 'below target' : undefined} tone={k.met ? 'ok' : 'warn'} />)}
          <Line k="Helped (actions logged this week)" v={`${c.helped}. Thank you.`} />
          {c.kpis.length > 0 ? <P quiet>{c.kpis.map((k) => `${k.label}: ${kpiTarget(k)}`).join('. ')}</P> : null}
        </Section>) }))} />
  );
}
