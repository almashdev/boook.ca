import { useState } from 'react';
import { Linking, Text } from 'react-native';
import { Button, Card, P, useTheme } from '../../ui';
import type { InvestorItem } from '../../api-account';
import { account } from './store';
import { PullList, useMsg } from './common';
import { PULL, fileSize, shownKinds, versionLine } from './logic';
import { useInvestor } from './InvestorData';

/** Opens one library document: a PDF through a private link that works for 5 minutes, a deck by its own link. */
export async function openInvestorDocument(id: string): Promise<string | null> {
  const r = await account.investorDocument(id); if (!r.ok) return r.error;
  try { await Linking.openURL(r.data.url); return null; } catch { return 'This phone could not open the document.'; }
}
export function DocRow({ i }: { i: InvestorItem }) {
  const { c } = useTheme(); const [m, setM, note] = useMsg();
  return (
    <Card>
      <Text style={{ fontSize: 16, fontWeight: '700', color: c.text }}>{i.title}</Text><P quiet>{`${versionLine(i)}${i.size_bytes ? `, ${fileSize(i.size_bytes)}` : ''}`}</P>{m ? note : null}
      <Button kind="accent" title={i.file_kind === 'link' ? 'Open deck' : 'Open PDF'} onPress={async () => { const e = await openInvestorDocument(i.id); setM(e ? { kind: 'bad', text: e } : null); }} />
    </Card>
  );
}
// Documents: the business plan, the financial forecast, the pitch deck and the feature decks, at their latest version.
export function InvestorDocuments({ signedOut }: { signedOut: () => void }) {
  const { c } = useTheme(); const d = useInvestor(signedOut);
  const items = d.data ? shownKinds(d.data.library.kinds).flatMap((k) => k.items.map((i) => ({ ...i, section: k.label }))) : null;
  return (
    <PullList rows={items} loading={!d.data && !d.err} keyOf={(i) => i.id} text={(i) => `${i.title} ${i.section}`} actions={PULL.investorDocs} onRefresh={d.reload}
      emptyTitle="The documents are being prepared" emptyBody="Each one is emailed to you as it is added."
      header={<><Text accessibilityRole="header" style={{ fontSize: 26, fontWeight: '700', color: c.text }}>Documents</Text><P quiet>The business plan, the financial forecast, the pitch deck and the feature decks, at their latest version. A PDF opens through a private link that works for 5 minutes.</P>{d.err ? <P>{d.offline ? `${d.err} Showing what we had last.` : d.err}</P> : null}</>}
      render={(i) => <><P quiet>{i.section}</P><DocRow i={i} /></>} />
  );
}
