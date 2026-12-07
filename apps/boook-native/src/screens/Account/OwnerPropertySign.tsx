import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { Button, P } from '../../ui';
import { account } from './store';
import { shareText } from './media';
import { Page, Section, State, useLoad } from './common';
import { qrRuns } from './logic';

const SERVICES = ['Car rentals', 'Boat and jet ski rentals', 'Tickets', 'Chauffeur service'];
const PAD = 4, SIZE = 280;
/** The QR code drawn natively from its module rows: one dark box per run, on white with the quiet zone. */
export function Qr({ rows }: { rows: string[] }) {
  const runs = useMemo(() => qrRuns(rows), [rows]); const dim = rows.length + PAD * 2, u = SIZE / dim;
  return (
    <View accessibilityLabel="QR code for this property" accessibilityRole="image" style={{ width: SIZE, height: SIZE, backgroundColor: '#fff', alignSelf: 'center' }}>
      {runs.map((r) => <View key={`${r.y}-${r.x}`} style={{ position: 'absolute', left: (r.x + PAD) * u, top: (r.y + PAD) * u, width: r.w * u + 0.5, height: u + 0.5, backgroundColor: '#0A0A0A' }} />)}
    </View>
  );
}
// The printable sign for one property: its QR code with the four choices. Show it on this screen at the property, or send it to print.
export function OwnerPropertySign({ id }: { id: string }) {
  const l = useLoad(() => account.sign(id), [id]);
  return (
    <Page title="Add more to your stay" lead="Scan with your phone camera.">
      <State l={l}>{(d) => <>
        {!d.live ? <P>This property is not live yet. The code works once it is.</P> : null}
        <Section><Qr rows={d.rows} /><View style={{ gap: 8 }}>{SERVICES.map((s) => <Text key={s} style={{ fontWeight: '600' }}>{s}</Text>)}</View><P quiet>{`${d.title}, with BOOOK`}</P></Section>
        <Button kind="quiet" title="Send the address to print" onPress={() => shareText(d.title, d.address)} />
      </>}</State>
    </Page>
  );
}
