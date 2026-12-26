import { useState } from 'react';
import { Button, Card, H1, P, Screen, success } from '../../ui';
import { flows, useGo } from './flowsApi';
import { Callout, Loaded, useLoad } from './parts';
import { payWithSheet } from './cardSheet';
import { dollars } from './logic';

// /pay/card/[id]: a stay from its offer, a damage claim, a tip or a damage deposit hold from the guest's stay. The server made the Airwallex payment for the amount
// the database set; Airwallex's native sheet takes the card, then the server reads the payment again before anything is recorded.
export function FlowsPayCard({ id, offer, back, claim, hold }: { id: string; offer?: string; back?: string; claim?: string; hold?: string }) {
  const go = useGo();
  const s = useLoad(() => flows.cardPay(id, { offer, back, claim, hold }), [id, offer, back, claim, hold]);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const to = claim ? `${back}?paid=1` : back ? `${back}?${hold ? 'held' : 'tipped'}=1` : `/offer/${offer}?paid=1`;
  return (
    <Loaded s={s}>{(p) => {
      async function pay() {
        if (!p.sheet) return;
        setBusy(true); setMsg('');
        const r = await payWithSheet({ ...p, sheet: p.sheet });
        if (r.status === 'cancelled') { setBusy(false); setMsg('The payment window was closed. Nothing was charged.'); return; }
        if (r.status === 'error') { setBusy(false); setMsg(r.message); return; }
        const done = await flows.settle(id);
        setBusy(false);
        if (done.ok) { success(); go(to, 'return'); } else setMsg(done.error);
      }
      return (
        <Screen>
          <H1>{p.kind === 'claim' ? 'Pay the damage claim' : p.kind === 'hold' ? 'Hold your damage deposit' : p.kind === 'tip' ? 'Tip the cleaning team' : 'Pay for your stay'}</H1>
          <P>{p.kind === 'hold' ? `${dollars(p.amount_cents, true)} is held on your card and not charged. It goes back after your stay.` : `Total ${dollars(p.amount_cents, true)}.`}</P>
          <Card>
            {p.sheet && !p.done ? (
              <>
                <P>Your card details open in our payment provider&apos;s secure window when you press the button. We never see your card number.</P>
                {msg ? <Callout kind="bad" text={msg} /> : null}
                <Button busy={busy} title={p.kind === 'hold' ? (busy ? 'Holding' : `Hold ${dollars(p.amount_cents, true)}`) : busy ? 'Paying' : `Pay ${dollars(p.amount_cents, true)}`} onPress={pay} />
              </>
            ) : (
              <>
                <Callout text={p.kind === 'hold' ? 'The hold is on your card.' : 'This payment is done.'} />
                <Button kind="quiet" title="Go back" onPress={() => go(to, 'return')} />
              </>)}
          </Card>
        </Screen>);
    }}</Loaded>
  );
}
