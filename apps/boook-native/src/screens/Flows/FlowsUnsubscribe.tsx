import { useState } from 'react';
import { STOP_ASK, STOP_DONE } from '../../../../../src/features/site/stop-words.ts';
import { Button, H1, P, Screen } from '../../ui';
import { flows, useGo } from './flowsApi';

// /unsubscribe: the stop link in a BOOOK email, opened in the app. As on the site, opening it asks and the button does it:
// e and t stop the offers, t alone (ask=dates) the date alerts. With done=... it shows what the site already did.
export function FlowsUnsubscribe({ e, t, ask, done }: { e?: string; t?: string; ask?: string; done?: string }) {
  const go = useGo(), dates = ask === 'dates' || done === 'dates';
  const [state, setState] = useState<'ask' | keyof typeof STOP_DONE>(!done && t && (e || dates) ? 'ask' : done === '1' ? 'yes' : done === 'dates' ? 'dates' : 'no');
  const [busy, setBusy] = useState(false), [note, setNote] = useState('');
  const stop = async () => {
    setBusy(true); setNote('');
    const r = await (dates ? flows.stopDates(t!) : flows.unsubscribe(e!, t!));
    setBusy(false);
    if (r.ok) setState(dates ? 'dates' : 'yes'); else if (r.code === 'offline') setNote('No connection. Check your signal and try again.'); else setState('no');
  };
  const w = state === 'ask' ? STOP_ASK[dates ? 'dates' : 'offers'] : STOP_DONE[state];
  return (
    <Screen>
      <H1>{w[0]}</H1>
      <P>{w[1]}</P>
      {note ? <P>{note}</P> : null}
      {state === 'ask' ? <Button kind="accent" title={w[2]} busy={busy} onPress={stop} /> : null}
      <Button kind={state === 'ask' ? 'quiet' : undefined} title={state === 'ask' ? 'Keep them' : 'Back to BOOOK'} onPress={() => go('/')} />
    </Screen>
  );
}
