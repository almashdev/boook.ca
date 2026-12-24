import { Text, View } from 'react-native';
import { Badge, Button, P, useTheme } from '../../ui';
import { space } from '../../theme';
import { api } from '../../session';
import { account } from './store';
import { DataChecks, type DataCheck } from './AccountNotices';
import { KV, PullList, Section, useLoad, useNav } from './common';
import { OWNER_WORDS, PULL, day, money, plural } from './logic';

// The owner's home (site: /owner): what needs them now (sign, finish a property, set up payouts), their properties, the stays ahead.
export function OwnerHome() {
  const { c } = useTheme(); const { go, ext } = useNav();
  const l = useLoad(() => account.ownerHome()); const checks = useLoad(async () => { const r = await api.me(); return r.ok ? { ok: true as const, data: r.data.data_checks as DataCheck[] } : r; });
  const h = l.data;
  return (
    <PullList rows={h ? h.properties : null} loading={l.loading} keyOf={(p) => p.id} text={(p) => `${p.title} ${p.location}`} actions={PULL.properties} onAction={(id) => id === 'new' && go({ portal: 'owner', screen: 'new' })} onRefresh={async () => { await Promise.all([l.reload(), checks.reload()]); }}
      emptyTitle="No properties yet" emptyBody="Add your first property. Start with its address."
      header={<View style={{ gap: space.m }}>
        <Text accessibilityRole="header" style={{ fontSize: 26, fontWeight: '700', color: c.text }}>{`Hello${h?.name ? `, ${h.name.split(' ')[0]}` : ''}`}</Text>
        {l.err ? <><P>{l.err}</P><Button title="Try again" kind="quiet" onPress={l.reload} /></> : null}
        {h ? <P quiet>{`Signed in as ${h.email}. Your management fee is ${h.fee_pct}% of nightly revenue.`}</P> : null}
        {checks.data ? <DataChecks checks={checks.data.filter((x) => x.code !== 'agreement' && x.code !== 'payout_account') /* both are under To do */} done={checks.reload} /> : null}
        {h && (h.to_sign.length > 0 || !h.payouts_ready || h.properties.length === 0) ? (
          <Section title="To do">
            {h.to_sign.map((a) => <View key={a.token} style={{ gap: space.xs }}><P>{`Sign the ${a.title.toLowerCase()}${a.listing ? ` for ${a.listing}` : ''}`}</P><Button kind="accent" title="Read and sign" onPress={() => ext.open(`/owner/agreements/${a.token}`)} /></View>)}
            {h.properties.length === 0 ? <><P>Add your first property. Start with its address.</P><Button kind="accent" title="Add a property" onPress={() => go({ portal: 'owner', screen: 'new' })} /></> : null}
            {!h.payouts_ready ? <><P>Add your bank account so statements are paid to you.</P><Button kind="quiet" title="Set up payouts" onPress={() => go({ portal: 'owner', screen: 'payouts' })} /></> : null}
          </Section>) : null}
        {h ? <><Section><KV k="Earned this month so far" v={money(h.month_cents)} /><KV k="Stays ahead" v={String(h.upcoming.length)} /></Section>
          <Section title="Stays ahead">
            {h.upcoming.length === 0 ? <P quiet>No stays booked yet. We tell you by email the moment one is.</P> : h.upcoming.map((s) => <KV key={s.number} k={`${s.listing}: ${day(s.check_in)} to ${day(s.check_out)}, ${plural(s.guests, 'guest')}${s.own ? ' (your own stay)' : ''}`} v={s.own ? '$0' : `Your share ${money(s.split.owner_cents)}`} />)}
          </Section><Text style={{ fontSize: 20, fontWeight: '600', color: c.text }}>Your properties</Text></> : null}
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
