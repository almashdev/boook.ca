import * as Crypto from 'expo-crypto';
import { useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { askedFirst } from '@almash/kit/native-app/row-first';
import { Badge, Button, Note, P } from '../../ui';
import { space } from '../../theme';
import { DateField } from '../Flows/parts';
import { pdfForm, pickPdf } from '../Admin/media';
import { pickPhotos } from '../Staff/photos';
import { account } from './store';
import { Chips, Section, State, useAction, useLoad, useMsg } from './common';
import { FileButton } from './StayPlan';
import { OWNER_FILE_KINDS, OWNER_FILE_STATUS, day } from './logic';

type Picked = { uri: string; name: string; type: string };
/** What an owner sends us to check: proof of ownership, insurance and licences, as on the site (features/owner/OwnerFilesBox). */
export function OwnerFiles() {
  const l = useLoad(() => account.ownerFiles()), [, setMsg, note] = useMsg(), { busy, run } = useAction(setMsg);
  const [kind, setKind] = useState('ownership'), [place, setPlace] = useState(''), [ends, setEnds] = useState('');
  const last = useRef<{ of: string; key: string } | null>(null);
  const send = async (f: Picked | null | undefined) => {
    if (!f) return;
    // the same file pressed twice is one file: the site answers the second try with the first one
    const of = [f.uri, kind, place, ends].join('|');
    if (last.current?.of !== of) last.current = { of, key: Crypto.randomUUID() };
    const r = await run(() => account.ownerFileAdd(pdfForm({ kind, listing_id: place, expires_on: ends }, f), last.current!.key), 'Sent. We check it and tell you here if something is missing.', l.reload);
    if (r.ok) setEnds('');
  };
  const photo = async (camera: boolean) => { const p = await pickPhotos(camera); if (p === null) setMsg({ kind: 'bad', text: 'Photos need the camera on this phone. Update BOOOK to the newest build and try again.' }); else await send(p[0]); };
  const pdf = async () => { const p = await pickPdf(); if (!p.ok) setMsg({ kind: 'bad', text: p.error }); else await send(p.file); };
  return (
    <Section title="Files we need from you">
      <P quiet>Proof that you own the place, its insurance, and a licence or permit when your city asks for one. Only you and the people who check them can open these files.</P>
      <State l={l} lines={2}>{(v) => <>
        {askedFirst(v).files.map((d) => (
          <View key={d.id} style={{ gap: space.s }}>
            <P>{`${d.label}${d.listing ? `, ${d.listing}` : ''}`}</P>
            <View style={{ flexDirection: 'row' }}><Badge kind={d.status === 'approved' && !d.ended ? 'ok' : d.status === 'waiting' ? 'accent' : 'warn'}>{OWNER_FILE_STATUS[d.status] ?? d.status}</Badge></View>
            <P quiet>{`Sent ${day(d.at)}${d.expires_on ? `. ${d.ended ? 'Ended' : 'Ends'} ${day(d.expires_on)}` : ''}`}</P>
            {d.status === 'returned' && d.reason ? <Note kind="warn">{d.reason}</Note> : null}
            <FileButton title="Open this file" mime={d.pdf ? 'application/pdf' : 'image/jpeg'} get={async () => { const r = await account.ownerFile(d.id); return r.ok ? { ok: true, data: { ...r.data, name: `boook-file.${d.pdf ? 'pdf' : r.data.content_type === 'image/png' ? 'png' : 'jpg'}` } } : r; }} />
            {d.status !== 'approved' ? <Button kind="quiet" title="Remove this file" onPress={() => Alert.alert('Remove this file?', 'You can send it again at any time.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => { run(() => account.ownerFileRemove(d.id), 'Removed.', l.reload); } }])} /> : null}
          </View>))}
        <P>What the file is</P><Chips label="What the file is" value={kind} options={OWNER_FILE_KINDS} onChange={setKind} />
        {v.places.length ? <><P>For</P><Chips label="For" value={place} options={[['', 'All my properties'], ...v.places.map((p): [string, string] => [p.id, p.title])]} onChange={setPlace} /></> : null}
        <DateField label="Day it ends (needed for insurance)" value={ends} onChange={setEnds} />
        {note}
        <Button kind="accent" title="Take a photo" busy={busy} onPress={() => photo(true)} />
        <Button kind="quiet" title="Choose a photo" busy={busy} onPress={() => photo(false)} />
        <Button kind="quiet" title="Choose a PDF" busy={busy} onPress={pdf} />
      </>}</State>
    </Section>
  );
}
