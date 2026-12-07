import { Text, View } from 'react-native';
import { Button, Card, H1, H2, P, Screen, useTheme } from '../../ui';
import { space } from '../../theme';
import { flows, useGo } from './flowsApi';
import { Loaded, useLoad } from './parts';
import { gridBoard } from './logic';

// /manage and /manage/...: the guide pages built from the site's tables. Sections, a table, the questions and links to the next pages.
export function FlowsManage({ slug }: { slug?: string[] }) {
  const { c } = useTheme();
  const go = useGo();
  const path = `/manage${slug && slug.length ? `/${slug.join('/')}` : ''}`;
  const s = useLoad(() => flows.grid(path), [path]);
  return (
    <Loaded s={s} lines={8}>{(p) => (
      <Screen>
        <Text style={{ color: c.text2, fontSize: 13 }}>{p.trail.map(([n]) => n).join(' / ')}</Text>
        <H1>{p.h1}</H1>
        <P quiet>{p.lead}</P>
        <Button title={p.cta.label} onPress={() => go(p.cta.href)} />
        {p.table ? (
          <Card>
            <H2>{p.table.caption}</H2>
            <View style={{ flexDirection: 'row', gap: space.s }}>{p.table.head.map((h) => <Text key={h} style={{ flex: 1, color: c.text, fontWeight: '700', fontSize: 14 }}>{h}</Text>)}</View>
            {p.table.rows.map((r, i) => <View key={i} style={{ flexDirection: 'row', gap: space.s, paddingTop: space.s }}>{r.map((cell, j) => <Text key={j} style={{ flex: 1, color: c.text, fontSize: 14 }}>{cell}</Text>)}</View>)}
          </Card>) : null}
        {gridBoard(p).map((sec) => (
          <Card key={sec.heading}>
            <H2>{sec.heading}</H2>
            {sec.stats.map((x) => <View key={x.value}><Text style={{ color: c.text, fontSize: 28, fontWeight: '700' }}>{x.value}</Text><P quiet>{x.label}</P></View>)}
            {sec.paras.map((t, i) => <P key={i}>{t}</P>)}
          </Card>))}
        {p.faqs.length > 0 ? <H2>Questions</H2> : null}
        {p.faqs.map((q) => <Card key={q.question}><Text accessibilityRole="header" style={{ color: c.text, fontWeight: '600', fontSize: 16 }}>{q.question}</Text><P quiet>{q.answer}</P></Card>)}
        {p.links.map((g, i) => (
          <View key={`${g.title}${i}`} style={{ gap: space.s }}>
            {g.title ? <H2>{g.title}</H2> : null}
            {g.links.map((l) => <Button key={l.href} kind="quiet" title={l.label} onPress={() => go(l.href)} />)}
          </View>))}
        {p.credit ? <P quiet>{p.credit}</P> : null}
      </Screen>)}
    </Loaded>
  );
}
