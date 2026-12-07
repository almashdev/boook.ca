import { useEffect, useState } from 'react';
import { Button, H1, P, Screen, Skeleton } from '../../ui';
import { flows, useGo } from './flowsApi';
import { DONE_UNSUB } from './logic';

// /unsubscribe: the link in a BOOOK email (opened in the app) is applied here; the page then says what happened, in the site's words.
// Opened without a link (or with done=1 or done=0 from the site) it shows the same two answers.
export function FlowsUnsubscribe({ e, t, done }: { e?: string; t?: string; done?: string }) {
  const go = useGo();
  const [state, setState] = useState<'working' | 'yes' | 'no'>(e && t ? 'working' : done === '1' ? 'yes' : 'no');
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!e || !t) return;
    let live = true;
    flows.unsubscribe(e, t).then((r) => { if (!live) return; if (r.ok) setState('yes'); else { setState('no'); setNote(r.code === 'offline' ? 'No connection. Check your signal and open the link again.' : ''); } });
    return () => { live = false; };
  }, [e, t]);
  if (state === 'working') return <Screen><Skeleton lines={3} /></Screen>;
  const [title, line] = DONE_UNSUB[state];
  return (
    <Screen>
      <H1>{title}</H1>
      <P>{note || line}</P>
      <Button title="Back to BOOOK" onPress={() => go('/')} />
    </Screen>
  );
}
