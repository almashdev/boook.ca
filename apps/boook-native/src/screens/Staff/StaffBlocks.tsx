import { useEffect, useState } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import type { Act, Badge as B, Block, Field, Item } from '../../../../../src/server/mobile/staff/doc.ts';
import type { Answer } from '../../api';
import { DateField, MonthDays, RangeDays, ShareButton, StepList } from '../Flows/parts';
import { PhotoGallery } from '../Flows/PhotoGallery';
import { torontoToday } from '../Flows/logic';
import { Badge, Button, Card, Choose, Field as Input, H2, Note, P, Row, Sheet, Pressy, useTheme } from '../../ui';
import { HIT, space } from '../../theme';
import { nice } from '../../words';
import { shareFile } from '../Account/media';
import { CELL, firstError, goTarget, initialValues, isUpload, type UploadKind, type Values } from './logic';
import { pickPhotos, photosAvailable } from './photos';

export type Run = { open: (path: string) => void; act: (a: Act, v: Values) => Promise<string | null>; refresh: () => void } & Files;
type Picture = { uri: string; headers?: Record<string, string> };
/** Where photos go and come from: the staff API, or the account's own for a person's listing. */
export type Files = { upload: (kind: UploadKind, id: string, files: Array<{ uri: string; name: string; type: string }>, damage?: boolean) => Promise<Answer<{ added: number }>>; picture: (id: string, base: FileBase) => Promise<Picture> };
type FileBase = Extract<Block, { t: 'files' }>['base'];
const kind = (t?: string) => (t === 'warn' ? 'warn' : t === 'gold' ? 'accent' : t === 'dark' ? 'ok' : 'accent') as 'warn' | 'accent' | 'ok';

function Badges({ items }: { items?: B[] }) {
  if (!items?.length) return null;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{items.map((b, i) => <Badge key={i} kind={kind(b.tone)}>{b.t}</Badge>)}</View>;
}

/** One field: text, number, date (a calendar), select (tap a choice), switch, or checks. */
function FieldInput({ f, v, set, error }: { f: Field; v: Values[string]; set: (x: Values[string]) => void; error?: string | null }) {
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
  const keyboard = f.kind === 'number' ? 'decimal-pad' : f.kind === 'email' ? 'email-address' : f.kind === 'phone' ? 'phone-pad' : f.kind === 'url' ? 'url' : 'default';
  return <Input label={f.label} value={String(v ?? '')} onChangeText={set} keyboardType={keyboard} multiline={f.kind === 'long'} autoCapitalize={f.kind === 'text' || f.kind === 'long' ? 'sentences' : 'none'} placeholder={f.hint} maxLength={f.max && f.kind !== 'number' ? f.max : undefined} error={error ?? undefined} />;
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

type FormProps = { fields: Field[]; act: Act; run: Run; onDone?: () => void; hint?: string };
/** A form starts again when the saved values change (after a save), and keeps what is typed when the page only refreshes. */
const FormBody = (p: FormProps) => <FormFields key={JSON.stringify(p.fields.map((f) => [f.name, f.value]))} {...p} />;
/** The fields of a form, a sheet or an inline form, with its own busy and error state. */
function FormFields({ fields, act, run, onDone, hint }: FormProps) {
  const [values, setValues] = useState<Values>(() => initialValues(fields));
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const [picked, setPicked] = useState(0);
  const up = isUpload(act);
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
  async function photos(camera: boolean) {
    if (!up) return;
    const files = await pickPhotos(camera);
    if (files === null) return setErr('Photos need the camera on this phone. Update BOOOK to the newest build and try again.');
    if (!files.length) return;
    setBusy(true); setErr(null);
    const r = await run.upload(up, String(act.p?.id ?? ''), files, values.damage === true);
    setBusy(false);
    if (r.ok) { setPicked((n) => n + r.data.added); run.refresh(); } else setErr(r.error);
  }
  return (
    <View style={{ gap: space.m }}>
      {hint ? <P quiet>{hint}</P> : null}
      {up ? (<View style={{ gap: space.s }}>
        <Button title="Take photos" onPress={() => photos(true)} busy={busy} disabled={!photosAvailable()} />
        <Button title="Choose from your photos" kind="quiet" onPress={() => photos(false)} busy={busy} disabled={!photosAvailable()} />
        {act.do === 'upload:turnover' ? <FieldInput f={{ name: 'damage', label: 'These show damage', kind: 'switch' }} v={values.damage} set={(x) => setValues({ ...values, damage: x })} /> : null}
        {picked ? <Note kind="ok">{`${picked} photo${picked === 1 ? '' : 's'} added.`}</Note> : null}
        {!photosAvailable() ? <Note kind="warn">Photos need the camera on this phone. Update BOOOK to the newest build.</Note> : null}
      </View>) : fields.map((f) => f.kind === 'range' ? <Range key={f.name} f={f} values={values} set={(x) => setValues({ ...values, ...x })} /> : <FieldInput key={f.name} f={f} v={values[f.name]} set={(x) => setValues({ ...values, [f.name]: x })} />)}
      {err ? <Note kind="bad">{err}</Note> : null}
      {up ? null : <Button title={act.label} kind={act.tone === 'quiet' ? 'quiet' : 'primary'} onPress={send} busy={busy} />}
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
      <Row title={it.title} detail={it.sub} trailing={it.meta} below={it.badges?.length ? <Badges items={it.badges} /> : undefined} onPress={it.go ? () => run.open(it.go!) : undefined} />
      {it.acts?.length ? <View style={{ gap: space.s, ...(it.acts.length > 1 ? { flexDirection: 'row', flexWrap: 'wrap' } : {}) }}>{it.acts.map((a, i) => <ActButton key={i} a={a} run={run} about={it.title} />)}</View> : null}
    </View>
  );
}

function Pictures({ ids, alt, base, picture }: { ids: string[]; alt: string; base: FileBase; picture: Files['picture'] }) {
  const { c } = useTheme();
  const [src, setSrc] = useState<Record<string, Picture>>({});
  useEffect(() => { let live = true; Promise.all(ids.map(async (id) => [id, await picture(id, base)] as const)).then((e) => { if (live) setSrc(Object.fromEntries(e)); }); return () => { live = false; }; }, [ids, base, picture]);
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }}>{ids.map((id, i) => src[id] ? <Image key={id} source={src[id]} accessibilityLabel={`${alt} ${i + 1}`} alt={`${alt} ${i + 1}`} style={{ width: 160, height: 160, backgroundColor: c.line }} /> : <View key={id} style={{ width: 160, height: 160, backgroundColor: c.line }} />)}</ScrollView>;
}

/** A business's own photos, loaded from its website: it sees that our site asks, and a tap on the credit opens the page they stand on. */
function WebPictures({ b, run }: { b: Extract<Block, { t: 'web_photos' }>; run: Run }) {
  const { c } = useTheme();
  const [bad, setBad] = useState<string[]>([]);
  const shown = b.urls.filter((u) => !bad.includes(u));
  if (!shown.length) return null;
  return (
    <View style={{ gap: space.xs }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }}>{shown.map((u, i) => <Image key={u} source={{ uri: u, headers: { Referer: 'https://boook.ca/' } }} onError={() => setBad((x) => [...x, u])} accessibilityLabel={`${b.alt} ${i + 1}`} alt={`${b.alt} ${i + 1}`} style={{ width: 240, height: 160, backgroundColor: c.line }} />)}</ScrollView>
      <Button title={b.credit} kind="quiet" onPress={() => run.open(b.go)} />
    </View>
  );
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
    case 'kv': return <View style={{ gap: space.s }}>{b.rows.map(([k, v]) => (k.length + v.length < 42
      ? <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}><Text style={{ color: c.text2, fontSize: 14 }}>{k}</Text><Text style={{ color: c.text, fontSize: 15, fontWeight: '600', flexShrink: 1, textAlign: 'right' }}>{v}</Text></View>
      : <View key={k} style={{ gap: 2 }}><Text style={{ color: c.text2, fontSize: 14 }}>{k}</Text><Text style={{ color: c.text, fontSize: 16 }}>{v}</Text></View>))}</View>;
    case 'stats': return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>{b.items.map((s) => <View key={s.k} style={{ flexGrow: 1, flexBasis: 130 }}><Pressy onPress={s.go ? () => run.open(s.go!) : undefined} label={`${s.k}: ${s.v}`}><Card><Text style={{ fontSize: 28, fontWeight: '700', color: c.text }}>{s.v}</Text><Text style={{ color: c.text2 }}>{s.k}</Text></Card></Pressy></View>)}</View>;
    case 'list': return b.items.length === 0 ? (b.empty ? <P quiet>{b.empty}</P> : null) : <View style={{ gap: space.m }}>{b.items.map((it) => <ItemRow key={it.key} it={it} run={run} />)}</View>;
    case 'chips': return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }}>{b.items.map((x) => <Pressy key={x.label} role="tab" label={x.label} onPress={() => run.open(x.go)}><View style={{ minHeight: HIT, minWidth: HIT, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.l, borderWidth: 1, borderColor: x.on ? c.ink : c.line, backgroundColor: x.on ? c.ink : c.card }}><Text style={{ color: x.on ? c.bg : c.text, textTransform: 'capitalize' }}>{x.label}</Text></View></Pressy>)}</ScrollView>;
    case 'form': return <View style={{ gap: space.s }}>{b.title ? <H2>{b.title}</H2> : null}<FormBody key={JSON.stringify([b.act.p, b.fields.map((x) => x.value)])} fields={b.fields} act={b.act} run={run} /></View>;
    case 'acts': return <View style={{ gap: space.s }}>{b.items.map((a, i) => <ActButton key={i} a={a} run={run} />)}</View>;
    case 'files': return <Pictures ids={b.ids} alt={b.alt} base={b.base} picture={run.picture} />;
    case 'web_photos': return <WebPictures b={b} run={run} />;
    case 'file': return <FileButton b={b} />;
    case 'gallery': return <PhotoGallery urls={b.urls} alt={(i) => `${b.alt}, photo ${i + 1}`} icon={b.icon} empty={b.empty} inset={0} />;
    case 'month': return <View style={{ gap: space.xs }}><MonthDays label={b.label} from="" min={torontoToday()} taken={b.taken} /><P quiet>{b.note}</P></View>;
    case 'steps': return <StepList items={b.items} />;
    case 'share': return <ShareButton label={b.label} title={b.title} url={b.url} />;
    case 'link': return <Button title={b.label} kind="quiet" onPress={() => run.open(b.go)} />;
    case 'chat': return <View style={{ gap: space.m }}>{b.items.map((m) => <View key={m.key} style={{ alignItems: m.mine ? 'flex-end' : 'flex-start' }}><View style={{ maxWidth: '85%', padding: space.m, backgroundColor: m.mine ? c.ink : c.surface }}><Text style={{ color: m.mine ? c.bg : c.text }}>{m.body}</Text></View><Text style={{ color: c.text2, fontSize: 12 }}>{m.who}, {m.at}</Text></View>)}</View>;
    case 'nights': return (
      <View style={{ gap: space.s }}>
        {b.rows.map((r) => (
          <View key={r.key} accessibilityLabel={r.title} style={{ gap: 4 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator>
              <View style={{ flexDirection: 'row', gap: 1 }}>{b.days.map((d, i) => { const k = r.cells[i] ?? ''; const bg = k === 'confirmed' ? '#0A0A0A' : k === 'stay' ? '#C9A84C' : k === 'block' ? '#8A8A8A' : c.surface; return <View key={d} accessibilityLabel={`${nice(d)}: ${CELL[k]}`} style={{ width: 34, height: 40, backgroundColor: bg, borderWidth: k === 'clash' ? 2 : k === 'confirmed' ? 1 : 0, borderColor: k === 'clash' ? '#C62828' : c.text, justifyContent: 'flex-end', alignItems: 'center' }}><Text style={{ fontSize: 10, textAlign: 'center', color: k === 'confirmed' || k === 'block' ? '#fff' : k === 'stay' ? '#0A0A0A' : c.text }}>{i === 0 || d.endsWith('-01') ? nice(d).split(' ')[0] : ''}{i === 0 || d.endsWith('-01') ? '\n' : ''}{d.slice(8)}</Text></View>; })}</View>
            </ScrollView>
          </View>))}
      </View>);
  }
}
