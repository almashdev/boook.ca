import { useCallback, useState } from 'react';
import { Share } from 'react-native';
import { useFresh } from '../../nav/fresh';
import { openOutside } from '../../links';
import { Button, Card, Field, H1, Note, P, Screen, Skeleton } from '../../ui';
import type { PartnerPortalData } from '../../api-account';
import { Tick } from '../Flows/parts';
import { account } from './store';
import { KV, Section, useAction, useMsg } from './common';
import { OWNER_WORDS, checkAgreement, day, money } from './logic';

// A referral partner's private page (site: /partners/portal/[id]/[key]): the id and key from the welcome email are the sign-in.
export function PartnerPortal({ id, keyHex }: { id: string; keyHex: string }) {
  const [p, setP] = useState<PartnerPortalData | null>(null); const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState(''); const [agree, setAgree] = useState(false); const [read, setRead] = useState(false); const [m, setM, note] = useMsg(); const { busy, run } = useAction(setM); const [, setPay, payNote] = useMsg(); const pay = useAction(setPay);
  const load = useCallback(async () => { const r = await account.partner(id, keyHex); if (r.ok) { setP(r.data); setErr(null); } else setErr(r.code === 'not_found' ? 'This partner page was not found. Check the link in your welcome email.' : r.error); }, [id, keyHex]);
  useFresh(load);
  if (!p) return <Screen>{err ? <Card><Note kind="bad">{err}</Note><Button title="Try again" kind="quiet" onPress={load} /></Card> : <Skeleton lines={5} />}</Screen>;
  const link = `https://boook.ca/r/${p.code}`;
  return (
    <Screen>
      <H1>{`Hello, ${p.name.split(' ')[0]}`}</H1><P quiet>Your BOOOK partner page. Keep this link to yourself.</P>
      {err ? <Note kind="warn">{`${err} Showing what we had last.`}</Note> : null}
      <Section title="Your link">
        <P>{link}</P>
        <P quiet>{`Share it with guests and property owners. You earn ${p.guest_pct}% of the nightly revenue of each finished stay of a guest you referred, and ${money(p.owner_bounty_cents)} when an owner you referred has a first property go live.`}</P>
        <Button kind="quiet" title="Share my link" onPress={() => Share.share({ message: link })} />
      </Section>
      <Section><KV k="Referrals" v={String(p.referred.leads)} /><KV k="Stays booked" v={String(p.referred.stays)} /><KV k="Owners" v={String(p.referred.owners)} /></Section>
      {p.agreement ? (
        <Section title={p.agreement.status === 'signed' ? 'Your partner agreement' : 'Sign your partner agreement'}>
          <P quiet>{p.agreement.status === 'signed' ? `Signed ${day(p.agreement.signed_at)} by ${p.agreement.signer_name}` : 'Read the agreement'}</P>
          {p.agreement.status === 'signed' ? <Button kind="quiet" title={read ? 'Hide it' : 'Read it'} onPress={() => setRead((v) => !v)} /> : null}
          {read || p.agreement.status !== 'signed' ? <P exact>{p.agreement.document}</P> : null}
          {p.agreement.status === 'signed' && m ? note : null}
          {p.agreement.status === 'sent' ? <>
            <Tick on={agree} onChange={setAgree}>I have read this agreement and I agree to it.</Tick>
            <Field label="Your full name" value={name} onChangeText={setName} autoComplete="name" maxLength={120} />
            {m ? note : null}
            <Button kind="accent" title="Sign the agreement" busy={busy} onPress={() => { const v = checkAgreement(name, agree); return v.ok ? run(() => account.partnerSign(id, keyHex, name.trim(), true, p.agreement!.sha256), 'Signed. Thank you, your link is ready to share.', load) : setM({ kind: 'bad', text: v.error }); }} /></> : null}
        </Section>) : null}
      <Section title="Commissions">
        {p.commissions.length === 0 ? <P quiet>None yet. They appear here when a referred guest checks out or a referred owner goes live.</P> : p.commissions.map((c, i) => <KV key={i} k={`${c.kind === 'stay' ? "A referred guest's stay" : 'A referred owner'}, ${day(c.at)}`} v={`${money(c.amount_cents)}: ${c.paid ? (OWNER_WORDS[c.paid] ?? c.paid) : (OWNER_WORDS[c.status] ?? c.status)}`} />)}
      </Section>
      <Section title="Payout account">
        <P>{p.payouts_ready ? 'Ready. Approved commissions are paid to the bank account you gave our payment provider.' : "Set it up once on our payment provider's secure page. BOOOK never sees your account number."}</P>
        {!p.payouts_ready ? <Button kind="accent" title="Set up payouts" onPress={async () => { const r = await account.partnerSetup(id, keyHex); if (r.ok) await openOutside(/^https?:/.test(r.data.url) ? r.data.url : `https://boook.ca${r.data.url}`); else setPay({ kind: 'bad', text: r.error }); }} /> : null}
        <Button kind="quiet" title="Check again" onPress={() => pay.run(() => account.partnerCheck(id, keyHex), 'Checked.', load)} />{payNote}
      </Section>
      {p.updates.length > 0 ? <Section title="Updates">{p.updates.map((u, i) => <Card key={i}><P>{u.title}</P><P quiet>{u.body}</P><P quiet>{day(u.at)}</P></Card>)}</Section> : null}
    </Screen>
  );
}
