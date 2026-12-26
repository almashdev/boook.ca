import { useState } from 'react';
import { Button, Card, H1, P, Screen } from '../../ui';
import { flows, useGo } from './flowsApi';
import { Callout, Loaded, useLoad } from './parts';

// /pay/test/[id]: the stand-in for the provider's payment page, outside production only, so the sign-and-pay flow can be walked
// end to end before the payment account exists. In production the server answers not found and this shows the same words as a missing page.
export function FlowsPayTest({ id, offer, back, claim, hold }: { id: string; offer?: string; back?: string; claim?: string; hold?: string }) {
  const go = useGo();
  const s = useLoad(() => flows.testPage(id, { offer, back }), [id, offer, back]);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  async function run(outcome: 'paid' | 'fail') {
    setBusy(true); setMsg('');
    const r = await flows.testPay(id, { offer, back }, outcome);
    setBusy(false);
    if (!r.ok) { setMsg(r.error); return; }
    if (r.data.paid) go(claim ? `${back}?paid=1` : back ? `${back}?${hold ? 'held' : 'tipped'}=1` : `/offer/${offer}?paid=1`, 'return'); else setMsg('Card refused (test). Nothing was charged.');
  }
  return (
    <Loaded s={s}>{() => (
      <Screen>
        <H1>Test payment page</H1>
        <P>No card is charged here. This page stands in for the payment provider until the payment account is connected.</P>
        <Card>
          {msg ? <Callout kind="bad" text={msg} /> : null}
          <Button busy={busy} title="Pay (test)" onPress={() => run('paid')} />
          <Button kind="quiet" disabled={busy} title="Card refused (test)" onPress={() => run('fail')} />
        </Card>
      </Screen>)}
    </Loaded>
  );
}
