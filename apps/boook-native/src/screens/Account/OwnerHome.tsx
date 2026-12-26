import { Text, View } from 'react-native';
import { Badge, Button, H1, P, useTheme } from '../../ui';
import { space } from '../../theme';
import { account } from './store';
import { Performance } from './OwnerTools';
import { KV, PullList, Section, useLoad, useNav } from './common';
import { OWNER_WORDS, PULL, day, money, parseAccountLink, plural } from './logic';

// The owner's home (site: /owner): what needs them now (sign, finish a property, set up payouts), their properties, the stays ahead.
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
        {h ? <P quiet>{`Signed in as ${h.email}. Your management fee is ${h.fee_pct}% of nightly revenue.`}</P> : null}
        {h && at === 'performance' ? <Performance start /> : null}
        {h && h.todo?.length ? (
          <Section title="To do">{h.todo.map((t) => <View key={t.key} style={{ gap: space.xs }}><P>{t.title}</P><P quiet>{t.body}</P><Button kind={t.first ? 'accent' : 'quiet'} title={t.button} onPress={() => open(t.url)} /></View>)}</Section>) : null}
        {h ? <>{h.upcoming ? <><Section><KV k="Earned this month so far" v={money(h.month_cents)} /><KV k="Stays ahead" v={String(h.upcoming.length)} /></Section>
          <Section title="Stays ahead">
            {h.upcoming.length === 0 ? <P quiet>No stays booked yet. We tell you by email the moment one is.</P> : h.upcoming.map((s) => <KV key={s.number} k={`${s.listing}: ${day(s.check_in)} to ${day(s.check_out)}, ${plural(s.guests, 'guest')}${s.own ? ' (your own stay)' : ''}`} v={s.own ? '$0' : `Your share ${money(s.split.owner_cents)}`} />)}
          </Section>{at === 'performance' ? null : <Performance />}</> : <P quiet>Your stays ahead and your money show here with a signal.</P>}<Text style={{ fontSize: 20, fontWeight: '600', color: c.text }}>Your properties</Text></> : null}
      </View>}
      render={(p) => (
        <Section>
          <Text style={{ fontSize: 17, fontWeight: '700', color: c.text }}>{p.title}</Text><P quiet>{`${p.location}. ${OWNER_WORDS[p.status === 'live' ? 'live' : p.review] ?? p.review}`}</P>
          {p.status !== 'live' && p.blockers.length > 0 ? <P quiet>{`Before it can go live: ${p.blockers.join('; ')}.`}</P> : null}
          {p.status === 'live' ? <Badge kind="ok">Live</Badge> : null}
          <Button kind="quiet" title="Open" onPress={() => go({ portal: 'owner', screen: 'property', id: p.id })} />
        </Section>)} />
  );
}
