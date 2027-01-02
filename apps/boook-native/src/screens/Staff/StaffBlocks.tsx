import { useEffect, useRef, useState } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import type { Act, Badge as B, Block, Field, Item } from '../../../../../src/server/mobile/staff/doc.ts';
import type { Answer } from '../../api';
import { DateField, MonthDays, RangeDays, ShareButton, StepList } from '../Flows/parts';
import { PhotoGallery } from '../Flows/PhotoGallery';
import { StepHead } from '../../steps';
import { torontoToday } from '../Flows/logic';
import { Badge, Button, Card, Choose, Field as Input, H2, Note, P, Row, Sheet, Pressy, Strong, useTheme } from '../../ui';
import { HIT, space } from '../../theme';
import { nice } from '../../words';
import { shareFile } from '../Account/media';
import { CELL, firstError, goTarget, initialValues, isUpload, type UploadKind, type Values } from './logic';
import { pickPhotos, photosAvailable } from './photos';
import { openPdf } from '../Account/media';
import { MultiPhoto } from '@almash/kit/native-app/upload-parts';
import { useUploads } from '@almash/kit/uploads';
import { MB, own, uploads as box } from '../../uploads';
import { LiveMap } from '@almash/kit/native-app/LiveMap';
import { askMap, type Look } from '../../api-staff';
import { siteOrigin } from '../../session';

export type Run = { open: (path: string) => void; act: (a: Act, v: Values) => Promise<string | null>; /** what a button would send; nothing is saved */ look?: (a: Act, v: Values) => Promise<Look | string>; refresh: () => unknown;
  /** A person left a field of a form (public pages only), and the page the photos are of. */ left?: (a: Act, v: Values) => void; about?: string } & Files;
type Picture = { uri: string; headers?: Record<string, string> };
/** Where pictures come from: the staff API, or the account's own for a person's listing. `claimDoc` sends the one photo of a claim's document. */
export type Files = { claimDoc?: (id: string, file: { uri: string; name: string; type: string }) => Promise<Answer<{ added: number }>>; picture: (id: string, base: FileBase) => Promise<Picture> };
type FileBase = Extract<Block, { t: 'files' }>['base'];
export const kind = (t?: string) => (t === 'warn' ? 'warn' : t === 'gold' ? 'accent' : t === 'dark' ? 'ok' : 'plain') as 'warn' | 'accent' | 'ok' | 'plain';

function Badges({ items }: { items?: B[] }) {
  if (!items?.length) return null;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{items.map((b, i) => <Badge key={i} kind={kind(b.tone)}>{b.t}</Badge>)}</View>;
}

/** One field: text, number, date (a calendar), select (tap a choice), switch, or checks. */
function FieldInput({ f, v, set, error, onLeft }: { f: Field; v: Values[string]; set: (x: Values[string]) => void; error?: string | null; onLeft?: () => void }) {
  const { c } = useTheme();
  if (f.kind === 'switch') return <Pressy role="button" label={f.label} onPress={() => set(!(v === true))}><View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center', minHeight: HIT }}><View style={{ width: 26, height: 26, borderWidth: 2, borderColor: c.ink, backgroundColor: v === true ? c.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{v === true ? <Text style={{ color: c.onInk, fontSize: 16, lineHeight: 20, fontWeight: '700' }}>✓</Text> : null}</View><Text style={{ color: c.text, flex: 1 }}>{f.label}</Text></View></Pressy>;
  if (f.kind === 'date') return <View style={{ gap: space.xs }}><DateField label={f.label} value={String(v ?? '')} onChange={set} />{v && !f.required && f.value === undefined ? <Button title="No date" kind="quiet" onPress={() => set('')} /> : null}{error ? <Note kind="bad">{error}</Note> : null}</View>;
  if (f.kind === 'select') return <View style={{ gap: space.s }}><Text style={{ color: c.text2 }}>{f.label}</Text><Choose label={f.label} value={String(v ?? '')} options={f.options!.map((o): [string, string] => [o.value, o.label])} onChange={set} />{error ? <Note kind="bad">{error}</Note> : null}</View>;
  if (f.kind === 'checks') {
    const sel = Array.isArray(v) ? v : [String(v ?? '')];
    return (
      <View style={{ gap: space.s }}>
        <Text style={{ color: c.text2 }}>{f.label}</Text>
        {(f.options ?? []).map((o) => { const on = sel.includes(o.value); return (
          <Pressy key={o.value} role="button" label={o.label} onPress={() => set(on ? sel.filter((x) => x !== o.value) : [...sel, o.value])}>
            <View style={{ minHeight: HIT, justifyContent: 'center', paddingHorizontal: space.m, borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.surface : c.card }}><Text style={{ color: c.text }}>{on ? '✓ ' : ''}{o.label}</Text></View>
          </Pressy>); })}
        {error ? <Note kind="bad">{error}</Note> : null}
      </View>
    );
  }
  const keyboard = f.kind === 'number' ? ((f.min ?? 0) < 0 ? 'numbers-and-punctuation' : 'decimal-pad') : f.kind === 'email' ? 'email-address' : f.kind === 'phone' ? 'phone-pad' : f.kind === 'url' ? 'url' : undefined;
  return <Input label={f.label} value={String(v ?? '')} onChangeText={set} onBlur={onLeft} keyboardType={keyboard} multiline={f.kind === 'long'} autoCapitalize={f.kind === 'text' || f.kind === 'long' ? 'sentences' : 'none'} placeholder={f.hint} maxLength={f.max && f.kind !== 'number' ? f.max : undefined} error={error ?? undefined} />;
}

/** A PDF of a record, opened in the phone's share sheet. */
function PdfButton({ name, from }: { name: string; from: () => Promise<Picture> }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  return <><Button kind="quiet" title={`Open the PDF: ${name}`} busy={busy} onPress={async () => { setBusy(true); setErr(await openPdf(name, await from())); setBusy(false); }} />{err ? <Note kind="bad">{err}</Note> : null}</>;
}
/** A field of two days: the live calendar of the thing chosen above it. */
function Range({ f, values, set }: { f: Field; values: Values; set: (x: Values) => void }) {
  const { c } = useTheme(), of = String((f.by && values[f.by]) ?? ''), to = f.to ?? `${f.name}_to`;
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ color: c.text2 }}>{f.label}</Text>
      <RangeDays key={of} label={f.label} from={String(values[f.name] ?? '')} to={String(values[to] ?? '')} taken={f.taken?.[of]} days={f.days} onChange={(a, b) => set({ [f.name]: a, [to]: b })} />
      {f.notes?.[of] ? <P quiet>{f.notes[of]}</P> : null}
    </View>
  );
}

/**
 * Photos of a turnover, a check-in visit, a property or a person's own listing: many at once, and the person goes on while they
 * are sent. Those of a visit are on it as they arrive, and its finish waits for them (StaffScreen).
 */
function Photos({ kind, id, label, run }: { kind: Exclude<UploadKind, 'claim'>; id: string; label: string; run: Run }) {
  useUploads(box);
  const visit = kind === 'turnover' || kind === 'checkin', group = own(kind === 'supply' ? 'account' : 'staff', `${kind}:${id}`);
  const [damage, setDamage] = useState(false), asked = useRef('');
  useEffect(() => {
    if (!visit) return;
    // all in: the page shows them, and they leave the picker
    const jobs = box.group(group), done = jobs.filter((j) => j.state === 'done'), now = done.map((j) => j.id).join();
    if (!now || now === asked.current || jobs.some((j) => j.state === 'waiting' || j.state === 'sending')) return;
    asked.current = now; Promise.resolve(run.refresh()).then(() => { for (const j of done) box.remove(j.id); });
  });
  return (
    <View style={{ gap: space.s }}>
      {kind === 'turnover' ? <FieldInput f={{ name: 'damage', label: 'The next photos show damage', kind: 'switch' }} v={damage} set={(x) => setDamage(x === true)} /> : null}
      <MultiPhoto box={box} group={group} sender={kind} args={{ id, ...(damage ? { kind: 'damage_photo' } : {}) }} label={label} max={visit ? 60 : kind === 'expense' ? 1 : 20} maxMb={MB} alone={!visit} />
    </View>
  );
}

type FormProps = { fields: Field[]; act: Act; look?: Act; run: Run; onDone?: () => void; hint?: string; steps?: Extract<Block, { t: 'form' }>['steps'] };
/** A form starts again when the saved values change (after a save), and keeps what is typed when the page only refreshes. */
const FormBody = (p: FormProps) => <FormFields key={JSON.stringify(p.fields.map((f) => [f.name, f.value]))} {...p} />;
/** The fields of a form, a sheet or an inline form, with its own busy and error state. */
function FormFields({ fields, act, look, run, onDone, hint, steps }: FormProps) {
  const [at, setAt] = useState(0);
  const cut = steps ? fields.findIndex((f) => f.name === steps.from) : -1;
  const shown = cut < 0 ? fields : at === 0 ? fields.slice(0, cut) : fields.slice(cut), first = cut >= 0 && at === 0;
  const [values, setValues] = useState<Values>(() => initialValues(fields));
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const [picked, setPicked] = useState(false);
  const [seen, setSeen] = useState<Look | null>(null);
  const up = isUpload(act);
  async function preview() {
    const bad = firstError(fields, values); if (bad) return setErr(bad);
    setBusy(true); setErr(null); const r = await run.look!(look!, values); setBusy(false);
    if (typeof r === 'string') setErr(r); else setSeen(r);
  }
  async function send() {
    const bad = up ? null : firstError(fields, values);
    if (bad) return setErr(bad);
    setBusy(true); setErr(null);
    const go = goTarget(act, values);
    if (go) { setBusy(false); run.open(go); return; }
    const e = await run.act(act, values);
    setBusy(false);
    if (e) setErr(e); else { setValues(initialValues(fields)); onDone?.(); }
  }
  function next() {
    const bad = firstError(shown, values);
    if (bad) return setErr(bad);
    setErr(null); setAt(1);
  }
  async function photos(camera: boolean) {
    if (up !== 'claim') return;
    const files = await pickPhotos(camera);
    if (files === null) return setErr('Photos need the camera on this phone. Update BOOOK to the newest build and try again.');
    if (!files.length) return;
    setBusy(true); setErr(null);
    const r = await run.claimDoc?.(String(act.p?.id ?? ''), files[0]!);
    setBusy(false);
    if (!r || !r.ok) setErr(r?.error ?? 'That did not go through. Please try again.'); else { setPicked(true); run.refresh(); }
  }
  return (
    <View style={{ gap: space.m }}>
      {hint ? <P quiet>{hint}</P> : null}
      {cut >= 0 ? <StepHead at={at} title={steps!.titles[at]!} /> : null}
      {up && up !== 'claim' ? <Photos kind={up} id={String(act.p?.id ?? '')} label={fields[0]?.label ?? act.label} run={run} /> : up ? (<View style={{ gap: space.s }}>
        <Button title="Take a photo" onPress={() => photos(true)} busy={busy} disabled={!photosAvailable()} />
        <Button title="Choose from your photos" kind="quiet" onPress={() => photos(false)} busy={busy} disabled={!photosAvailable()} />
        {picked ? <Note kind="ok">The photo is in.</Note> : null}
        {!photosAvailable() ? <Note kind="warn">Photos need the camera on this phone. Update BOOOK to the newest build.</Note> : null}
      </View>) : shown.map((f) => f.kind === 'range' ? <Range key={f.name} f={f} values={values} set={(x) => setValues({ ...values, ...x })} /> : <FieldInput key={f.name} f={f} v={values[f.name]} set={(x) => setValues({ ...values, [f.name]: x })} onLeft={run.left ? () => run.left!(act, values) : undefined} />)}
      {err ? <Note kind="bad">{err}</Note> : null}
      {cut >= 0 && at === 1 ? <Button title="Back" kind="quiet" onPress={() => { setErr(null); setAt(0); }} /> : null}
      {look && run.look && !first ? <Button title={look.label} kind="quiet" onPress={preview} busy={busy} /> : null}
      <Sheet open={!!seen} onClose={() => setSeen(null)} title="What the guest gets">{seen ? <View style={{ gap: space.m }}><Strong>{seen.title}</Strong><P>{seen.text}</P><P quiet>Nothing is sent yet.</P><Button title={act.label} onPress={() => { setSeen(null); void send(); }} busy={busy} /></View> : null}</Sheet>
      {up ? null : first ? <Button title="Continue" onPress={next} /> : <Button title={act.label} kind={act.tone === 'quiet' ? 'quiet' : 'primary'} onPress={send} busy={busy} />}
    </View>
  );
}

/** A button: runs at once, asks first (confirm sheet), or opens a sheet for its fields. Money buttons say so. */
function ActButton({ a, run, about }: { a: Act; run: Run; about?: string }) {
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const needSheet = !!a.fields?.length || !!a.confirm;
  async function go() {
    if (needSheet) return setOpen(true);
    const nav = goTarget(a, {}); if (nav) return run.open(nav);
    setBusy(true); const e = await run.act(a, {}); setBusy(false); if (e) setErr(e);
  }
  async function confirm() { setBusy(true); const e = await run.act(a, {}); setBusy(false); if (e) setErr(e); else setOpen(false); }
  return (
    <View style={{ gap: space.xs }}>
      <Button title={a.label} label={about ? `${a.label}: ${about}` : undefined} kind={a.tone === 'quiet' ? 'quiet' : 'primary'} onPress={go} busy={busy} />
      {err && !open ? <Note kind="bad">{err}</Note> : null}
      <Sheet open={open} onClose={() => { setOpen(false); setErr(null); }} title={a.label}>
        {a.fields?.length ? <FormBody fields={a.fields} act={a} run={run} onDone={() => setOpen(false)} hint={a.confirm} /> : (
          <View style={{ gap: space.m }}>{a.confirm ? <P>{a.confirm}</P> : null}{err ? <Note kind="bad">{err}</Note> : null}<Button title={a.label} onPress={confirm} busy={busy} /><Button title="Not now" kind="quiet" onPress={() => setOpen(false)} /></View>
        )}
      </Sheet>
    </View>
  );
}

function ItemRow({ it, run }: { it: Item; run: Run }) {
  return (
    <View style={{ gap: space.s }}>
      <Row title={it.title} detail={it.sub} trailing={it.meta} image={it.image} below={it.badges?.length ? <Badges items={it.badges} /> : undefined} onPress={it.go ? () => run.open(it.go!) : undefined} />
      {it.acts?.length ? <View style={{ gap: space.s, ...(it.acts.length > 1 ? { flexDirection: 'row', flexWrap: 'wrap' } : {}) }}>{it.acts.map((a, i) => <ActButton key={i} a={a} run={run} about={it.title} />)}</View> : null}
    </View>
  );
}

function Pictures({ ids, alt, base, picture }: { ids: string[]; alt: string; base: FileBase; picture: Files['picture'] }) {
  const { c } = useTheme();
  const [src, setSrc] = useState<Record<string, Picture>>({});
  useEffect(() => { let live = true; Promise.all(ids.map(async (id) => [id, await picture(id, base)] as const)).then((e) => { if (live) setSrc(Object.fromEntries(e)); }); return () => { live = false; }; }, [ids, base, picture]);
  return <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }}>{ids.map((id, i) => src[id] ? <Image key={id} source={src[id]} accessibilityLabel={`${alt} ${i + 1}`} alt={`${alt} ${i + 1}`} style={{ width: 160, height: 160, backgroundColor: c.line }} /> : <View key={id} style={{ width: 160, height: 160, backgroundColor: c.line }} />)}</ScrollView>;
}

/** Makes the file on the phone and opens the share sheet. */
function FileButton({ b }: { b: Extract<Block, { t: 'file' }> }) {
  const [err, setErr] = useState<string | null>(null);
  // the byte order mark tells a spreadsheet that the letters are UTF-8
  const bytes = () => btoa(Array.from(new TextEncoder().encode(`\uFEFF${b.text}`), (x) => String.fromCharCode(x)).join(''));
  return <View style={{ gap: space.xs }}><Button title={b.label} kind="quiet" onPress={async () => setErr(await shareFile(b.name, bytes(), 'text/csv'))} />{err ? <Note kind="bad">{err}</Note> : null}</View>;
}

export function BlockView({ b, run }: { b: Block; run: Run }) {
  const { c } = useTheme();
  switch (b.t) {
    case 'card': return <Card><View style={{ gap: space.m }}>{b.title ? <H2>{b.title}</H2> : null}{b.warn ? <Badge kind="warn">needs a look</Badge> : null}{b.body.map((x, i) => <BlockView key={i} b={x} run={run} />)}</View></Card>;
    case 'text': return <P quiet={b.quiet}>{b.text}</P>;
    case 'kv': return <View style={{ gap: space.s }}>{b.rows.map(([k, v]) => (k.length + v.length < 42 || v.length < 14 // a long label wraps beside its amount
      ? <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}><Text style={{ color: c.text2, fontSize: 14, flexShrink: 1 }}>{k}</Text><Text style={{ color: c.text, fontSize: 15, fontWeight: '600', flexShrink: v.length < 14 ? 0 : 1, textAlign: 'right' }}>{v}</Text></View>
      : <View key={k} style={{ gap: 2 }}><Text style={{ color: c.text2, fontSize: 14 }}>{k}</Text><Text style={{ color: c.text, fontSize: 16 }}>{v}</Text></View>))}</View>;
    case 'stats': return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>{b.items.map((s) => <View key={s.k} style={{ flexGrow: 1, flexBasis: 130 }}><Pressy onPress={s.go ? () => run.open(s.go!) : undefined} label={`${s.k}: ${s.v}`}><Card><Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 28, fontWeight: '700', color: c.text }}>{s.v}</Text><Text style={{ color: c.text2 }}>{s.k}</Text></Card></Pressy></View>)}</View>;
    case 'list': return b.items.length === 0 ? (b.empty ? <P quiet>{b.empty}</P> : null) : <View style={{ gap: space.m }}>{b.items.map((it) => <ItemRow key={it.key} it={it} run={run} />)}</View>;
    case 'chips': return <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }}>{b.items.map((x) => <Pressy key={x.label} role="tab" label={x.label} onPress={() => run.open(x.go)}><View style={{ minHeight: HIT, minWidth: HIT, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.l, borderWidth: 1, borderColor: x.on ? c.ink : c.line, backgroundColor: x.on ? c.ink : c.card }}><Text style={{ color: x.on ? c.bg : c.text }}>{x.label.charAt(0).toUpperCase() + x.label.slice(1)}</Text></View></Pressy>)}</ScrollView>;
    case 'form': return <View style={{ gap: space.s }}>{b.title ? <H2>{b.title}</H2> : null}<FormBody key={JSON.stringify([b.act.p, b.fields.map((x) => x.value)])} fields={b.fields} act={b.act} look={b.look} run={run} steps={b.steps} /></View>;
    case 'acts': return <View style={{ gap: space.s }}>{b.items.map((a, i) => <ActButton key={i} a={a} run={run} />)}</View>;
    case 'files': return b.pdf ? <>{b.ids.map((id) => <PdfButton key={id} name={b.alt} from={() => run.picture(id, b.base)} />)}</> : <Pictures ids={b.ids} alt={b.alt} base={b.base} picture={run.picture} />;
    case 'file': return <FileButton b={b} />;
    case 'gallery': return <PhotoGallery urls={b.urls} alt={(i) => `${b.alt}, photo ${i + 1}`} icon={b.icon} empty={b.empty} inset={0} credit={b.credit} onCredit={b.go ? () => run.open(b.go!) : undefined} about={run.about} />;
    case 'livemap': return <LiveMap site={siteOrigin} data={b.data} ask={b.live ? askMap(b.live.ask) : undefined} area="Ontario" words={{ lead: 'Lead', order: 'Stay' }} onOpen={run.open} />;
    case 'month': return <View style={{ gap: space.xs }}><MonthDays label={b.label} from="" min={torontoToday()} taken={b.taken} /><P quiet>{b.note}</P></View>;
    case 'steps': return <StepList items={b.items} />;
    case 'share': return <ShareButton label={b.label} title={b.title} url={b.url} />;
    case 'link': return <Button title={b.label} kind="quiet" onPress={() => run.open(b.go)} />;
    case 'chat': return <View style={{ gap: space.m }}>{b.items.map((m) => <View key={m.key} style={{ alignItems: m.mine ? 'flex-end' : 'flex-start' }}><View style={{ maxWidth: '85%', padding: space.m, backgroundColor: m.mine ? c.ink : c.surface }}><Text style={{ color: m.mine ? c.bg : c.text }}>{m.body}</Text></View><Text style={{ color: c.text2, fontSize: 12 }}>{m.who}, {m.at}</Text></View>)}</View>;
    case 'nights': return (
      <View style={{ gap: space.s }}>
        {b.rows.map((r) => (
          <View key={r.key} accessibilityLabel={r.title} style={{ gap: 4 }}>
            <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator>
              <View style={{ flexDirection: 'row', gap: 1 }}>{b.days.map((d, i) => { const k = r.cells[i] ?? ''; const bg = k === 'confirmed' ? '#0A0A0A' : k === 'stay' ? '#C9A84C' : k === 'block' ? '#8A8A8A' : c.surface; return <View key={d} accessibilityLabel={`${nice(d)}: ${CELL[k]}`} style={{ width: 34, height: 40, backgroundColor: bg, borderWidth: k === 'clash' ? 2 : k === 'confirmed' ? 1 : 0, borderColor: k === 'clash' ? '#C62828' : c.text, justifyContent: 'flex-end', alignItems: 'center' }}><Text style={{ fontSize: 10, textAlign: 'center', color: k === 'confirmed' || k === 'block' ? '#fff' : k === 'stay' ? '#0A0A0A' : c.text }}>{i === 0 || d.endsWith('-01') ? nice(d).split(' ')[0] : ''}{i === 0 || d.endsWith('-01') ? '\n' : ''}{d.slice(8)}</Text></View>; })}</View>
            </ScrollView>
          </View>))}
      </View>);
  }
}
