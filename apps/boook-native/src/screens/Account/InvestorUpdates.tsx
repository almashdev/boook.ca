import { useEffect } from 'react';
import { Badge, Button, H1, H2, P, Screen, Skeleton } from '../../ui';
import type { InvestorPortal } from '../../api-account';
import { account } from './store';
import { Section } from './common';
import { longDate } from './logic';
import { useInvestor } from './InvestorData';
import { openInvestorDocument } from './InvestorDocuments';

/** What's new at BOOOK: what each release added, in plain words, newest first. */
export function Feed({ feed, compact = false }: { feed: InvestorPortal['feed']; compact?: boolean }) {
  if (!feed.length) return <Section title="What's new at BOOOK"><P quiet>The first release notes appear here as they are written.</P></Section>;
  return (
    <Section title="What's new at BOOOK">
      {!compact ? <P quiet>What each release of the BOOOK platform added, in plain words, newest first.</P> : null}
      {feed.map((f) => <Section key={f.id}><H2>{f.title}</H2><P quiet>{f.date ? longDate(f.date) : 'built, going live soon'}</P>{f.points.slice(0, compact ? 3 : undefined).map((p) => <P key={p}>{`• ${p}`}</P>)}</Section>)}
    </Section>
  );
}
// Updates: document notices (marked read when opened) and what's new.
export function InvestorUpdates({ signedOut }: { signedOut: () => void }) {
  const d = useInvestor(signedOut);
  useEffect(() => { if (d.data && d.data.me.unread > 0) account.investorRead().catch(() => {}); }, [d.data]);
  if (!d.data) return <Screen>{d.err ? <P>{d.err}</P> : <Skeleton lines={5} />}</Screen>;
  return (
    <Screen>
      <H1>Updates</H1>
      {d.data.me.notices.length ? (
        <Section title="Document notices">
          {d.data.me.notices.map((n) => (
            <Section key={`${n.item}-${n.version}`}>{n.read ? null : <Badge kind="ok">New</Badge>}<P>{`${n.title}, version ${n.version}`}</P><P quiet>{longDate(n.at)}</P><Button kind="quiet" title="Open" onPress={() => openInvestorDocument(n.item)} /></Section>))}
        </Section>) : null}
      <Feed feed={d.data.feed} />
    </Screen>
  );
}
