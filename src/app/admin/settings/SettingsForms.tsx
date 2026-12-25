'use client';
import { startTransition, useActionState, useState } from 'react';
import { Chips } from '@/features/portal/Chips';
import { btn2, input } from '@/features/portal/styles';
import type { Control, SettingAnswer, SettingForm } from '@/lib/settings-form';
import { settingSave } from '@/server/actions/staff';

const Unit = ({ children }: { children?: string }) => (children ? <span className="text-sm text-[var(--text-2)] whitespace-nowrap">{children}</span> : null);

function SettingBox({ c, bare }: { c: Control; bare: boolean }) {
  const name = c.name, value = String(c.value ?? '');
  if (c.kind === 'switch') return <label className="flex items-center gap-3 min-h-11 text-sm"><input type="checkbox" role="switch" className="switch" name={name} defaultChecked={c.value === true} aria-label={bare ? c.label : undefined} /> {bare ? 'On' : c.label}</label>;
  if (c.kind === 'checks') return (
    <fieldset><legend className={bare ? 'sr-only' : 'text-sm'}>{c.label}</legend><div className="flex flex-wrap gap-x-5">{c.options!.map((o) => (
      <label key={o.value} className="flex items-center gap-2 min-h-11 text-sm"><input type="checkbox" name={name} value={o.value} defaultChecked={(c.value as string[]).includes(o.value)} className="size-5 accent-[var(--black)]" /> {o.label}</label>))}</div></fieldset>);
  const field = c.kind === 'select' ? <select name={name} defaultValue={value} className={`${input} max-w-md`}>{(c.empty || !value) && <option value="">Choose</option>}{c.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
    : c.kind === 'lines' || c.kind === 'long' ? <textarea name={name} rows={c.kind === 'long' ? 3 : Math.min(10, Math.max(3, value.split('\n').length + 1))} defaultValue={value} className={input} />
      : c.kind === 'time' ? <input type="time" name={name} defaultValue={value} className={`${input} w-40!`} />
        : c.kind === 'money' || c.kind === 'number' ? <span className="flex items-center gap-2">{c.unit === '$' && <Unit>$</Unit>}<input name={name} inputMode={c.kind === 'money' || c.dec || (c.min ?? 0) < 0 ? 'decimal' : 'numeric'} autoComplete="off" defaultValue={value} className={`${input} w-28!`} />{c.unit !== '$' && <Unit>{c.unit}</Unit>}</span>
          : <input name={name} defaultValue={value} autoComplete="off" className={`${input} max-w-xl`} />;
  return <label className="block text-sm">{<span className={bare ? 'sr-only' : 'block mb-1'}>{c.label}</span>}{field}</label>;
}
/** Controls that belong together (a part of the calculator, one line of a list) share a frame with its name. */
function SettingBoxes({ controls }: { controls: Control[] }) {
  const parts: Array<{ title?: string; row?: number; list: Control[] }> = [];
  for (const c of controls) { const last = parts[parts.length - 1]; if (last && last.title === c.group && last.row === c.row) last.list.push(c); else parts.push({ title: c.group, row: c.row, list: [c] }); }
  return <div className="grid gap-3">{parts.map((p, i) => {
    const list = <div className={p.list.length > 1 ? 'flex flex-wrap items-end gap-x-5 gap-y-3 [&>label:has(textarea)]:w-full' : ''}>{p.list.map((c) => <SettingBox key={c.name} c={c} bare={controls.length === 1} />)}</div>;
    return p.title ? <fieldset key={i} className="border border-[var(--line)] p-3"><legend className="px-1 text-sm font-medium">{p.title}</legend>{list}</fieldset> : <div key={i}>{list}</div>;
  })}</div>;
}
function One({ s }: { s: SettingForm }) {
  const [said, save, busy] = useActionState<SettingAnswer, FormData>(settingSave, null);
  return (
    // sent by hand so the browser keeps what was typed when the answer is a refusal; without JavaScript the action runs as it is
    <form action={save} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => save(f)); }} className="bg-[var(--bg)] border border-[var(--line)] p-4" data-setting={s.key}>
      <input type="hidden" name="key" value={s.key} />
      <h3 className="font-semibold">{s.label}</h3>
      {(s.help || s.shown) && <p className="text-sm text-[var(--text-2)]">{[s.help, s.shown && 'Shown on the site.'].filter(Boolean).join(' ')}</p>}
      {s.locked ? <p className="mt-2 text-sm">{String(s.controls[0]?.value || 'Not set yet')}</p> : (
        <div className="mt-3 grid gap-3"><SettingBoxes key={JSON.stringify(s.controls)} controls={s.controls} />
          <div className="flex flex-wrap items-center gap-3"><button className={btn2} disabled={busy} aria-busy={busy} aria-label={`Save ${s.label}`}>{busy ? 'Saving' : 'Save'}</button>
            {said?.ok && !busy && <p role="status" className="text-sm font-medium">{said.ok}</p>}{said?.error && !busy && <p role="alert" className="text-sm font-medium text-[var(--destructive)]">{said.error}</p>}</div></div>)}
    </form>);
}
/** One topic at a time, or everything that matches the find box. */
export function SettingsForms({ forms, topics, topic }: { forms: SettingForm[]; topics: string[]; topic: string }) {
  const [q, setQ] = useState('');
  const word = q.trim().toLowerCase();
  const shown = forms.filter((f) => (word ? `${f.label} ${f.help} ${f.topic} ${f.key.replace(/_/g, ' ')} ${f.controls.map((c) => c.label).join(' ')}`.toLowerCase().includes(word) : f.topic === topic));
  return (<>
    <label className="block max-w-xl mb-4 text-sm">Find a setting<input type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" placeholder="Deposit, check-in, chat" className={`${input} mt-1`} /></label>
    <Chips label="Topics" onPick={() => setQ('')} items={topics.map((t) => ({ href: `/admin/settings?topic=${encodeURIComponent(t)}`, label: t, on: !word && t === topic }))} />
    <h2 className="text-lg font-bold mb-3" aria-live="polite">{word ? `${shown.length} ${shown.length === 1 ? 'setting' : 'settings'} for "${q.trim()}"` : topic}</h2>
    {shown.length === 0 && <p className="text-sm">No setting has that word. Try another one, or pick a topic.</p>}
    <div className="grid lg:grid-cols-2 gap-3 items-start">{shown.map((s) => <One key={s.key} s={s} />)}</div>
  </>);
}
