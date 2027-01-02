import { dayRange, torontoToday } from '../Flows/logic';
import { useState } from 'react';
import { Text } from 'react-native';
import { H1, P, Thumb, useTheme } from '../../ui';
import { account } from './store';
import { KV, PullList, Section, useLoad } from './common';
import { OWNER_WORDS, PULL, money } from './logic';

// Every stay at the owner's properties: dates, nights, guests and the owner's share. Never the guest's contact, the taxes,
// the cleaning fee or what the guest paid in total (owner fee privacy).
export function OwnerStays() {
  const { c } = useTheme(); const l = useLoad(() => account.ownerStays()); const [ahead, setAhead] = useState(false);
  const today = torontoToday();
  const rows = l.data && ahead ? l.data.filter((s) => s.check_out >= today) : l.data;
  return (
    <PullList rows={rows} loading={l.loading} keyOf={(s) => s.number} text={(s) => `${s.number} ${s.listing} ${s.guest}`} actions={PULL.ownerStays} on={ahead ? 'filter' : undefined} onAction={(id) => id === 'filter' && setAhead((v) => !v)} onRefresh={l.reload}
      emptyTitle="No stays yet" emptyBody="Every stay at your properties in the last year and ahead shows here."
      header={<><H1>Stays</H1><P quiet>Every stay at your properties in the last year and ahead. Your share is the nightly revenue after discounts, less the management fee.</P>{l.err ? <P>{l.err}</P> : null}</>}
      render={(s) => (
        <Section>
          <Thumb uri={s.image} alt={s.listing} />
          <Text style={{ fontSize: 16, fontWeight: '700', color: c.text }}>{`${s.number}: ${s.listing}`}</Text>
          <P quiet>{`${dayRange(s.check_in, s.check_out)}, ${s.nights} night${s.nights === 1 ? '' : 's'}. ${s.own ? 'Your own stay' : `${s.guests}, ${s.guest}`}. ${OWNER_WORDS[s.status] ?? s.status}`}</P>
          <KV k="Stay revenue" v={money(s.split.base_cents)} /><KV k="Fee" v={s.split.fee_cents ? `-${money(s.split.fee_cents)}` : money(0)} /><KV k="Your share" v={money(s.split.owner_cents)} />
        </Section>)} />
  );
}
