import { useState } from 'react';
import { Field, Button, Card, H2, P, Sheet } from '../../ui';
import { api } from '../../session';
import { account } from './store';
import { checkName, checkPhone } from './logic';
import { useAction, useMsg, useNav } from './common';

// Above every guest and owner screen (the site's AccountNotices): the "We've updated our terms" sheet (one tap, logged)
// and the data checks, blocking ones first, each with its fix here.
export type Terms = { id: number; title: string; summary: string; url: string };
export type DataCheck = { code: string; level: 'block' | 'warn'; title: string; body: string; fix?: 'name' | 'phone'; url?: string };

export function TermsSheet({ terms, done }: { terms: Terms | null; done: () => void }) {
  const [, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg); const { ext } = useNav();
  const [later, setLater] = useState(false);
  if (!terms || later) return null;
  return (
    <Sheet open onClose={() => setLater(true)} title="We've updated our terms">
      <P>{terms.title}</P><P quiet>{terms.summary}</P>
      <Button title="Read the full terms" kind="quiet" onPress={() => { setLater(true); ext.open('/terms'); }} />
      <P quiet>{`By tapping the button you accept the updated ${terms.title}.`}</P>
      {note}
      <Button title="Accept new terms" kind="accent" busy={busy} onPress={() => run(() => api.termsAck(terms.id), 'Thank you.', done)} />
    </Sheet>
  );
}

const GO: Record<string, string> = { id_missing: 'Send my photo ID', address_region: 'Check the address', agreement: 'Read and sign', payout_account: 'Set up payouts' };
function CheckCard({ c, done }: { c: DataCheck; done: () => void }) {
  const [value, setValue] = useState(''); const [, setMsg, note] = useMsg(); const { busy, run } = useAction(setMsg); const { ext } = useNav();
  async function save() {
    const v = c.fix === 'phone' ? checkPhone(value) : checkName(value);
    if (!v.ok) return setMsg({ kind: 'bad', text: v.error });
    await run(() => account.fix(c.fix!, value.trim()), 'Saved.', done);
  }
  return (
    <Card>
      <H2>{`${c.level === 'block' ? 'Needed: ' : ''}${c.title}`}</H2><P quiet>{c.body}</P>
      {c.fix ? <><Field label={c.fix === 'name' ? 'First and last name' : 'Phone number'} value={value} onChangeText={setValue} autoComplete={c.fix === 'name' ? 'name' : 'tel'} keyboardType={c.fix === 'phone' ? 'phone-pad' : 'default'} />
        {note}<Button title="Save" busy={busy} onPress={save} /></> : c.url ? <Button kind={c.level === 'block' ? 'primary' : 'quiet'} title={GO[c.code] ?? 'Open'} onPress={() => ext.open(c.url!)} /> : null}
    </Card>
  );
}
export function DataChecks({ checks, done }: { checks: DataCheck[]; done: () => void }) {
  const sorted = [...checks].sort((a, b) => (a.level === b.level ? 0 : a.level === 'block' ? -1 : 1));
  return <>{sorted.map((c) => <CheckCard key={c.code} c={c} done={done} />)}</>;
}
