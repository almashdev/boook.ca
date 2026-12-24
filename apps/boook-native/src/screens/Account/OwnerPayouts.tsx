import { useState } from 'react';
import { openOutside } from '../../links';
import { Button, Field, P } from '../../ui';
import { account } from './store';
import { KV, Page, Section, State, useAction, useLoad, useMsg } from './common';
import { OWNER_WORDS, checkBank, day, money } from './logic';

// The owner's bank account is kept encrypted; an Admin verifies it and approves each payout.
export function OwnerPayouts() {
  const l = useLoad(() => account.ownerPayouts());
  const [b, setB] = useState({ holder: '', institution_no: '', transit_no: '', account_no: '' }); const [, setM, note] = useMsg(); const { busy, run } = useAction(setM); const [, setUp, upNote] = useMsg(); const up = useAction(setUp);
  const set = (k: keyof typeof b) => (v: string) => setB({ ...b, [k]: v });
  return (
    <Page title="Payouts" lead="Each sent statement is paid to your payout account a few days after it is sent.">
      <State l={l}>{(d) => <>
        <Section title="Your bank account">
          <P>{d.bank ? `${d.bank.holder}, account ending ${d.bank.last4}. ${d.bank.verified ? 'Verified: payouts go here once our Finance team approves them.' : 'Our Finance team is checking it. Until then we pay you by bank transfer.'}` : 'Not added yet. Until you add a Canadian bank account our Finance team pays you by bank transfer.'}</P>
          <Field label="Name on the account" value={b.holder} onChangeText={set('holder')} autoComplete="name" maxLength={120} />
          <Field label="Institution number (3 digits)" value={b.institution_no} onChangeText={set('institution_no')} keyboardType="number-pad" maxLength={3} />
          <Field label="Transit number (5 digits)" value={b.transit_no} onChangeText={set('transit_no')} keyboardType="number-pad" maxLength={5} />
          <Field label="Account number (7 to 12 digits)" value={b.account_no} onChangeText={set('account_no')} keyboardType="number-pad" autoComplete="off" maxLength={16} secureTextEntry />
          <P quiet>We keep the number encrypted and show only the last four digits. A new account needs our Finance team to verify it before it is used.</P>{note}
          <Button kind="accent" title={d.bank ? 'Replace bank account' : 'Save bank account'} busy={busy} onPress={() => { const v = checkBank(b); if (!v.ok) return setM({ kind: 'bad', text: v.error }); return run(() => account.saveBank(b), 'Saved.', async () => { setB({ holder: '', institution_no: '', transit_no: '', account_no: '' }); await l.reload(); }); }} />
        </Section>
        <Section title="Payout account setup">
          <P quiet>Set up the payout account once on our payment provider&apos;s secure page. BOOOK never sees your account number there. Come back and tap Check again.</P>
          <Button kind="quiet" title="Set up payouts" onPress={async () => { const r = await account.payoutSetup(); if (r.ok) await openOutside(/^https?:/.test(r.data.url) ? r.data.url : `https://boook.ca${r.data.url}`); else setUp({ kind: 'bad', text: r.error }); }} />
          <Button kind="quiet" title="Check again" onPress={() => up.run(() => account.payoutCheck(), 'Checked.', l.reload)} />{upNote}
        </Section>
        <Section title="Payouts">
          {d.payouts.length === 0 ? <P quiet>No payouts yet.</P> : d.payouts.map((y, i) => <KV key={i} k={`${money(y.amount_cents)}: ${OWNER_WORDS[y.status] ?? y.status}${y.manual ? ' by bank transfer' : ''}`} v={y.sent_at ? `Sent ${day(y.sent_at)}` : `Due from ${day(y.eligible_at)}`} />)}
        </Section>
      </>}</State>
    </Page>
  );
}
