import { Button, H1, P, Screen, Skeleton } from '../../ui';
import { Section } from './common';
import { shownKinds } from './logic';
import { useInvestor } from './InvestorData';
import { DocRow } from './InvestorDocuments';
import { Feed } from './InvestorUpdates';
import { account, setInvestorToken } from './store';

// The investor's dashboard: the latest documents and what the last releases added.
export function InvestorHome({ signedOut, open }: { signedOut: () => void; open: (screen: 'documents' | 'updates') => void }) {
  const d = useInvestor(signedOut);
  if (!d.data) return <Screen>{d.err ? <P>{d.err}</P> : <Skeleton lines={5} />}{d.err ? <Button title="Try again" kind="quiet" onPress={d.reload} /> : null}</Screen>;
  const latest = shownKinds(d.data.library.kinds).flatMap((k) => k.items).slice(0, 4);
  return (
    <Screen>
      <H1>{`Hello ${d.data.me.name.split(/\s+/)[0]}`}</H1>
      <P quiet>Your BOOOK documents and what each release added.</P>
      {d.err ? <P>{d.offline ? `${d.err} Showing what we had last.` : d.err}</P> : null}
      <Section title="Latest documents">
        {latest.length === 0 ? <P quiet>The documents are being prepared. Each one is emailed to you as it is added.</P> : latest.map((i) => <DocRow key={i.id} i={i} />)}
        <Button kind="quiet" title="Every document" onPress={() => open('documents')} />
      </Section>
      <Feed feed={d.data.feed.slice(0, 3)} compact />
      <Button kind="quiet" title="Every update" onPress={() => open('updates')} />
      <Button kind="quiet" title="Sign out" onPress={async () => { await account.investorSignOut(); await setInvestorToken(null); signedOut(); }} />
    </Screen>
  );
}
