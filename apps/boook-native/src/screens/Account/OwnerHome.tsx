import { Text, View } from 'react-native';
import { Badge, Button, H1, P, Thumb, useTheme } from '../../ui';
import { space } from '../../theme';
import { dayRange, torontoToday } from '../Flows/logic';
import { account } from './store';
import { Performance } from './OwnerTools';
import { KV, PullList, Section, useLoad, useNav } from './common';
import { OWNER_WORDS, PULL, money, parseAccountLink, plural } from './logic';

// The owner's home (site: /owner): the money first, then what needs them now (sign, finish a property, set up payouts), their properties, the stays ahead.
export function OwnerHome({ at }: { at?: string }) {
  const { c } = useTheme(); const { go, ext } = useNav();
  const l = useLoad(() => account.ownerHome());
  const open = (url: string) => { const t = parseAccountLink(url); if (t) go(t); else ext.open(url); };
  const h = l.data;
  return (
    <PullList rows={h ? h.properties : null} loading={l.loading} keyOf={(p) => p.id} text={(p) => `${p.title} ${p.location}`} actions={PULL.properties} onAction={(id) => id === 'new' && go({ portal: 'owner', screen: 'new' })} onRefresh={async () => { await l.reload(); }}
      emptyTitle="No properties yet" emptyBody="Add your first property. Start with its address."
      header={<View style={{ gap: space.m }}>
        <H1>{`Hello${h?.name ? `, ${h.name.split(' ')[0]}` : ''}`}</H1>
        {l.err ? <><P>{l.err}</P><Button title="Try again" kind="quiet" onPress={l.reload} /></> : null}
        {h ? <P quiet>{`Signed in as ${h.email}. Your management fee is ${h.fee_words ?? `${h.fee_pct}% of nightly revenue`}.`}</P> : null}
        {h?.upcoming ? <Section title="Your money"><KV k="Earned this month so far" v={money(h.month_cents)} /><KV k="On its way to you" v={money(h.coming_cents)} /><KV k={`Paid to you in ${torontoToday().slice(0, 4)}`} v={money(h.paid_year_cents)} />
          <Button kind="quiet" title="Payouts" onPress={() => go({ portal: 'owner', screen: 'payouts' })} /></Section> : null}
        {h && at === 'performance' ? <Performance start /> : null}
        {h && h.todo?.length ? (
          <Section title="To do">{h.todo.map((t) => <View key={t.key} style={{ gap: space.xs }}><P>{t.title}</P><P quiet>{t.body}</P><Button kind={t.first ? 'accent' : 'quiet'} title={t.button} onPress={() => open(t.url)} /></View>)}</Section>) : null}
        {h ? <>{h.upcoming ? <><Section title={`Stays ahead (${h.upcoming.length})`}>
            {h.upcoming.length === 0 ? <P quiet>No stays booked yet. We tell you by email the moment one is.</P> : h.upcoming.map((s) => <View key={s.number} style={{ flexDirection: 'row', gap: space.m }}><Thumb uri={s.image} alt={s.listing} /><View style={{ flex: 1 }}><KV k={`${s.listing}: ${dayRange(s.check_in, s.check_out)}, ${plural(s.guests, 'guest')}${s.own ? ' (your own stay)' : ''}`} v={s.own ? '$0' : `Your share ${money(s.split.owner_cents)}`} /></View></View>)}
          </Section>{at === 'performance' ? null : <Performance />}</> : <P quiet>Your stays ahead and your money show here with a signal.</P>}<Text style={{ fontSize: 20, fontWeight: '600', color: c.text }}>Your properties</Text></> : null}
      </View>}
      render={(p) => (
        <Section>
          <Thumb uri={p.image} alt={p.title} />
          <Text style={{ fontSize: 17, fontWeight: '700', color: c.text }}>{p.title}</Text><P quiet>{`${p.location}. ${OWNER_WORDS[p.status === 'live' ? 'live' : p.review] ?? p.review}`}</P>
          {p.status !== 'live' && p.blockers.length > 0 ? <P quiet>{`Before it can go live: ${p.blockers.join('; ')}.`}</P> : null}
          {p.status === 'live' ? <Badge kind="ok">Live</Badge> : null}
          <Button kind="quiet" title="Open" onPress={() => go({ portal: 'owner', screen: 'property', id: p.id })} />
        </Section>)} />
  );
}
