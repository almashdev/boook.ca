import { useState } from 'react';
import { Text, View } from 'react-native';
import type { AdminProps } from './kit';
import { Badge, Button, Choice, ListPage, P, Say, Section, T, sure, useAct, useForm } from './kit';
import type { LibItem } from '../../api-admin';
import { httpsOk, longDate, matches, versionLine } from './logic';
import { openSigned, pdfForm, pickPdf, type PickedPdf } from './media';
import { space } from '../../theme';

export function Investors({ api }: AdminProps) {
  return (
    <ListPage title="Investors" searchable load={api.investors}
      header={(d, reload) => (<View style={{ gap: space.m }}>
        <Section title="Documents" lead="A replacement is a new version: every earlier one stays here. Every active investor is emailed once per version." />
        {d.library.kinds.map((k) => (
          <Section key={k.key} title={k.label}>{k.items.length ? null : <P quiet>Nothing in this section yet.</P>}
            {k.items.map((i) => <Doc key={i.id} api={api} i={i} reload={reload} />)}</Section>))}
        <AddDocument api={api} kinds={d.library.kinds} reload={reload} />
        <Section title="People" lead="An investor signs in with a one-time link emailed to them. Pausing or ending an investor signs them out at once." />
      </View>)}
      build={(d, q, reload) => [
        ...d.investors.filter((v) => matches(q, v.name, v.email, v.status)).map((v) => ({ key: v.id, node: <Person api={api} v={v} reload={reload} /> })),
        { key: 'add', node: <AddInvestor api={api} reload={reload} /> }
      ]} />
  );
}

function Doc({ api, i, reload }: { api: AdminProps['api']; i: LibItem; reload: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const { v, set, reset } = useForm({ link_url: '', note: '' }); const a = useAct(reload);
  const [pdf, setPdf] = useState<PickedPdf | null>(null); const [pickErr, setPickErr] = useState<string | null>(null);
  const choose = async () => { const r = await pickPdf(); if (!r.ok) { setPickErr(r.error); return; } setPickErr(null); if (r.file) setPdf(r.file); };
  return (
    <View style={{ gap: space.s }}>
      <Text style={{ fontWeight: '700', fontSize: 16 }}>{i.title}</Text>{i.archived ? <Badge>Hidden</Badge> : null}
      <P quiet>{versionLine(i)}</P>
      <Button kind="quiet" title={i.archived ? 'Show to investors' : 'Hide from investors'} busy={a.busy} onPress={() => a.run(() => api.archiveDocument(i.id, !i.archived), i.archived ? 'Shown to investors again.' : 'Hidden from investors.')} />
      <Button kind="quiet" title="Replace or see versions" onPress={() => setOpen(!open)} />
      {open ? (<>
        <Button kind="quiet" title={pdf ? 'Choose another PDF' : 'Choose a PDF (under 20 MB)'} onPress={choose} />
        {pdf ? <P quiet>PDF chosen.</P> : null}{pickErr ? <P quiet>{pickErr}</P> : null}
        <T label="Or a link to the deck (https)" placeholder="https://" value={v.link_url} onChangeText={set('link_url')} keyboardType="url" maxLength={500} />
        <T label="What changed (optional)" value={v.note} onChangeText={set('note')} autoCapitalize="sentences" maxLength={500} />
        <Button title={`Add version ${i.version + 1}`} busy={a.busy} disabled={!pdf && !httpsOk(v.link_url)}
          onPress={async () => { if (await a.run(() => (pdf ? api.uploadDocument(pdfForm({ item: i.id, note: v.note }, pdf)) : api.saveDocument({ item: i.id, ...v })), 'Saved.')) { reset(); setPdf(null); } }} />
        {(i.history ?? []).map((h) => (<View key={h.id} style={{ gap: space.xs }}>
          <P quiet>{`Version ${h.version}, ${longDate(h.created_at)}${h.uploaded_by ? `, ${h.uploaded_by}` : ''}${h.note ? `: ${h.note}` : ''}${h.file_kind === 'link' && h.link_url ? ` (${h.link_url})` : ' (PDF)'}`}</P>
          <Button kind="quiet" title="Open" onPress={async () => { const r = await api.investorVersion(h.id); const bad = r.ok ? ((await openSigned(r.data.url)) ? null : 'This phone could not open the file.') : r.error; a.say(bad ? { kind: 'bad', text: bad } : null); }} />
        </View>))}
      </>) : null}
      <Say m={a.msg} />
    </View>
  );
}

function AddDocument({ api, kinds, reload }: { api: AdminProps['api']; kinds: Array<{ key: string; label: string }>; reload: () => Promise<void> }) {
  const { v, set, reset } = useForm({ kind: kinds[0]?.key ?? '_new', kind_label: '', title: '', link_url: '' }); const a = useAct(reload);
  const [pdf, setPdf] = useState<PickedPdf | null>(null); const [pickErr, setPickErr] = useState<string | null>(null);
  const choose = async () => { const r = await pickPdf(); if (!r.ok) { setPickErr(r.error); return; } setPickErr(null); if (r.file) setPdf(r.file); };
  const ready = v.title.trim().length >= 3 && (!!pdf || httpsOk(v.link_url)) && (v.kind !== '_new' || v.kind_label.trim().length >= 2);
  return (
    <Section title="Add a document">
      <Choice label="Section" value={v.kind} options={[...kinds.map((k): [string, string] => [k.key, k.label]), ['_new', 'A new section']]} onChange={set('kind')} />
      {v.kind === '_new' ? <T label="New section name (only for a new section)" value={v.kind_label} onChangeText={set('kind_label')} autoCapitalize="sentences" maxLength={60} /> : null}
      <T label="Title" value={v.title} onChangeText={set('title')} autoCapitalize="sentences" maxLength={120} />
      <T label="Link to the deck (https)" placeholder="https://" value={v.link_url} onChangeText={set('link_url')} keyboardType="url" maxLength={500} />
      <Button kind="quiet" title={pdf ? 'Choose another PDF' : 'Choose a PDF (under 20 MB)'} onPress={choose} />
      {pdf ? <P quiet>PDF chosen.</P> : null}{pickErr ? <P quiet>{pickErr}</P> : null}
      <Button title="Add the document" busy={a.busy} disabled={!ready} onPress={async () => { if (await a.run(() => (pdf ? api.uploadDocument(pdfForm({ kind: v.kind, kind_label: v.kind_label, title: v.title }, pdf)) : api.saveDocument(v)), 'Saved.')) { reset(); setPdf(null); } }} /><Say m={a.msg} />
    </Section>
  );
}

function Person({ api, v, reload }: { api: AdminProps['api']; v: { id: string; name: string; email: string; status: string; last_seen_at: string | null }; reload: () => Promise<void> }) {
  const a = useAct(reload);
  return (
    <Section title={v.name}><Badge>{v.status}</Badge><P quiet>{`${v.email}${v.last_seen_at ? `, last seen ${longDate(v.last_seen_at)}` : ', not signed in yet'}`}</P>
      {v.status === 'active' ? <Button kind="quiet" title="Send sign-in link" busy={a.busy} onPress={() => a.run(() => api.sendInvestorLink(v.id, v.name), 'Sign-in link sent.')} /> : null}
      <Button kind="quiet" title={v.status === 'active' ? 'Pause' : 'Let in again'} busy={a.busy} onPress={async () => { if (v.status !== 'active' || await sure('Pause this investor?', `${v.name} is signed out at once.`, 'Pause')) a.run(() => api.saveInvestor({ id: v.id, status: v.status === 'active' ? 'paused' : 'active' }), 'Saved.'); }} /><Say m={a.msg} /></Section>
  );
}

function AddInvestor({ api, reload }: { api: AdminProps['api']; reload: () => Promise<void> }) {
  const { v, set, reset } = useForm({ name: '', email: '', note: '' }); const a = useAct(reload);
  return (
    <Section title="Add an investor">
      <T label="Name" value={v.name} onChangeText={set('name')} autoCapitalize="words" maxLength={120} autoComplete="off" />
      <T label="Email" value={v.email} onChangeText={set('email')} keyboardType="email-address" maxLength={254} autoComplete="off" />
      <T label="Note (optional, staff only)" value={v.note} onChangeText={set('note')} autoCapitalize="sentences" maxLength={500} />
      <Button title="Add and send the portal link" busy={a.busy} disabled={v.name.trim().length < 2 || !/^\S+@\S+\.\S+$/.test(v.email)} onPress={async () => { if (await a.run(() => api.saveInvestor(v), 'The investor was added and sent a sign-in link.')) reset(); }} /><Say m={a.msg} />
    </Section>
  );
}
