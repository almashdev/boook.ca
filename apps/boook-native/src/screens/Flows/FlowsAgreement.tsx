import { useState } from 'react';
import { Image, Share, View } from 'react-native';
import { Button, Card, Field, H1, H2, P, Screen, success } from '../../ui';
import type { Stroke } from '../../api-flows';
import { flows } from './flowsApi';
import { Callout, Loaded, SignaturePad, Tick, useLoad } from './parts';
import { calendarDay } from './logic';

const STATUS: Record<string, string> = { draft: 'Draft', live: 'Live on BOOOK', hidden: 'Offline', submitted: 'With our team for review', changes: 'Changes asked', approved: 'Approved',
  confirmed: 'Confirmed', checked_in: 'Guests in', checked_out: 'Ended', completed: 'Ended', cancelled: 'Cancelled', pending: 'Waiting', held: 'On hold', sending: 'Sending', sent: 'Sent', failed: 'Failed',
  canceled: 'Cancelled', reversed: 'Returned', signed: 'Signed', superseded: 'Replaced', void: 'Withdrawn', asked: 'Asked', declined: 'Declined', earned: 'Earned, being checked' };
// /owner/agreements/[token]: read the whole text, tick, type your full name, draw your signature, sign. The signature is accepted only for the exact text shown.
export function FlowsAgreement({ token }: { token: string }) {
  const s = useLoad(() => flows.agreement(token), [token]);
  const [agree, setAgree] = useState(false); const [name, setName] = useState<string | null>(null); const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  return (
    <Loaded s={s} lines={8}>{(a) => {
      const typed = name ?? a.owner_name ?? '';
      async function sign() {
        setBusy(true); setError('');
        const r = await flows.signAgreement(token, { name: typed, agree, strokes, sha256: a.sha256 });
        setBusy(false);
        if (r.ok) { success(); s.load(); } else setError(r.error);
      }
      return (
        <Screen>
          <H1>{a.title}</H1>
          <P quiet>{`${a.listing ?? 'All your properties'}. ${STATUS[a.status] ?? a.status}${a.signed_at ? ` on ${calendarDay(a.signed_at)} by ${a.signer_name}` : ''}.`}</P>
          {a.status === 'signed' && a.signed_at ? <Callout text="Signed. Your copy is kept under Documents and we emailed you a note." /> : null}
          <Card>
            <P exact>{a.document}</P>
            {a.drawn_png && a.signer_name ? <View accessible accessibilityLabel={`Signature of ${a.signer_name}`}><Image alt={`Signature of ${a.signer_name}`} source={{ uri: a.drawn_png }} style={{ width: 300, height: 90 }} resizeMode="contain" /><P quiet>{`Signed by ${a.signer_name}${a.signed_at ? ` on ${calendarDay(a.signed_at)}` : ''}`}</P></View> : null}
            <P quiet>{`Document fingerprint: ${a.sha256.slice(0, 16)}`}</P>
            <Button kind="quiet" title="Share or save a copy" onPress={() => Share.share({ title: a.title, message: a.document })} />
          </Card>
          {a.status === 'sent' ? (
            <Card>
              <H2>Sign</H2>
              {error ? <Callout kind="bad" text={error} /> : null}
              <Tick on={agree} onChange={setAgree}>I have read this agreement and I agree to it.</Tick>
              <Field label="Your full name" value={typed} onChangeText={setName} autoComplete="name" textContentType="name" autoCapitalize="words" maxLength={120} />
              <SignaturePad value={strokes} onChange={setStrokes} />
              <Button busy={busy} title="Sign the agreement" onPress={sign} />
            </Card>) : null}
        </Screen>);
    }}</Loaded>
  );
}
