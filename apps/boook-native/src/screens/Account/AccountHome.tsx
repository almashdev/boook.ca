import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useFresh } from '../../nav/fresh';
import { api } from '../../session';
import type { StayRow } from '../../api';
import type { OwedRow } from '../../api-account';
import { account } from './store';
import { Owed } from './StayPlan';
import { Badge, Button, Card, H1, P, Thumb, useTheme } from '../../ui';
import { space } from '../../theme';
import { DataChecks, TermsSheet, type DataCheck, type Terms } from './AccountNotices';
import { Section, useNav, PullList } from './common';
import { PULL, STAY_WORDS, stayLine } from './logic';

type Row = StayRow & { offer_token?: string | null };
const OPEN = ['requested', 'needs_info', 'offered', 'accepted', 'confirmed', 'checked_in'];
// "Your stays" (site: /account): every stay with its words, the offer to sign and pay, and the account notices above.
export function AccountHome() {
  const { c } = useTheme(); const { go, ext } = useNav();
  const [rows, setRows] = useState<Row[] | null>(null); const [err, setErr] = useState<string | null>(null); const [only, setOnly] = useState(false);
  const [terms, setTerms] = useState<Terms | null>(null); const [checks, setChecks] = useState<DataCheck[]>([]); const [email, setEmail] = useState(''); const [owed, setOwed] = useState<OwedRow[]>([]);
  const load = useCallback(async () => {
    const [s, me, o] = await Promise.all([api.stays(), api.me(), account.owed()]);
    if (o.ok) setOwed(o.data);
    if (s.ok) { setRows(s.data as Row[]); setErr(null); } else setErr(s.error);
    if (me.ok) { setTerms(me.data.terms_notice as Terms | null); setChecks(me.data.data_checks as DataCheck[]); setEmail(me.data.email); }
  }, []);
  useFresh(load);
  const shown = rows && only ? rows.filter((r) => OPEN.includes(r.status)) : rows;
  return (
    <>
      <PullList rows={shown} loading={rows === null && !err} keyOf={(r) => r.number} text={(r) => `${r.listing} ${r.number} ${STAY_WORDS[r.status] ?? r.status}`} actions={PULL.stays} on={only ? 'filter' : undefined}
        onAction={(id) => { if (id === 'new') ext.find(); else if (id === 'filter') setOnly((v) => !v); }} onRefresh={load}
        emptyTitle="No stays yet" emptyBody="Find a place and ask for dates. Your request and then your stay show here."
        header={<View style={{ gap: space.m }}><H1>Your stays</H1>{email ? <P quiet>{`Signed in as ${email}`}</P> : null}
          {err ? <Card><P>{err}</P><Button title="Try again" kind="quiet" onPress={load} /></Card> : null}<DataChecks checks={checks} done={load} /><Owed rows={owed} />{only ? <Badge>Open stays only</Badge> : null}</View>}
        render={(r) => (
          <Section>
            <Thumb uri={r.image ?? undefined} alt={r.listing} />
            <Text numberOfLines={2} style={{ fontSize: 17, fontWeight: '700', color: c.text }}>{r.listing}</Text>
            <P quiet>{stayLine(r)}</P><P>{STAY_WORDS[r.status] ?? r.status}</P>
            {r.offer_token && r.status === 'offered'
              ? <Button kind="accent" title="Sign and pay" onPress={() => ext.offer(r.offer_token!)} />
              : <Button kind="quiet" title="Open" onPress={() => go({ portal: 'guest', screen: 'stay', number: r.number })} />}
          </Section>)} />
      <TermsSheet terms={terms} done={load} />
    </>
  );
}
