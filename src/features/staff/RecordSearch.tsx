'use client';
import { useActionState } from 'react';
import Link from 'next/link';
import { dayClock } from '@/lib/clock';
import { day, dayRange } from '@/lib/dates';
import { dollars } from '@/lib/money';
import { STATUSES, type Found, type RecordKind, type Records, type Row } from '@/lib/records';
import { recordsFind } from '@/server/actions/backoffice';

const btn = 'btn btn--ghost rounded-none! px-4 py-2 border border-[var(--black)] text-sm font-medium bg-[var(--bg)]';
const input = 'border border-[var(--grey-300)] p-2 text-sm bg-[var(--bg)] w-full';
const t = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const w = (v: unknown) => t(v).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const HEAD: Record<RecordKind, string[]> = { stays: ['Stay', 'Guest', 'Dates', 'Total', 'Received', 'Status'], payments: ['Date', 'Stay', 'Guest', 'Type', 'Amount', 'Status'], guests: ['Guest', 'Contact', 'Stays', 'Last check-out', 'Paid'] };
function cells(kind: RecordKind, r: Row): React.ReactNode[] {
  const c = (k: string) => { const n = Number(r[k] ?? 0); return `${n < 0 ? '-' : ''}${dollars(Math.abs(n), true)}`; };
  if (kind === 'stays') return [<><Link key="l" className="underline font-medium whitespace-nowrap" href={`/staff/requests/${t(r.id)}`}>{t(r.number)}</Link><span key="p" className="block text-xs text-[var(--text-2)]">{t(r.place)}</span></>, t(r.guest), <span key="d" className="whitespace-nowrap">{dayRange(t(r.check_in), t(r.check_out))}</span>, c('total_cents'), c('received_cents'), w(r.status)];
  if (kind === 'payments') return [<span key="a" className="whitespace-nowrap">{r.at ? dayClock(t(r.at)) : ''}</span>, <><Link key="l" className="underline font-medium whitespace-nowrap" href={`/staff/requests/${t(r.id)}`}>{t(r.number)}</Link><span key="p" className="block text-xs text-[var(--text-2)]">{t(r.place)}</span></>, t(r.guest), `${w(r.kind)}, ${t(r.method).replace(/_/g, ' ')}`, c('amount_cents'), w(r.status)];
  return [r.latest_id ? <Link key="l" className="underline font-medium" href={`/staff/requests/${t(r.latest_id)}`}>{t(r.name) || 'Guest'}</Link> : t(r.name) || 'Guest', <span key="c">{[t(r.email), t(r.phone)].filter(Boolean).join(', ')}</span>, t(r.stays), day(t(r.last_out)), c('spent_cents')];
}
export function RecordSearch({ kind, first }: { kind: RecordKind; first: Records }) {
  const [found, find, busy] = useActionState<Found | null, FormData>(recordsFind, null);
  const ask = found?.ask ?? { q: '', status: '', from: '', to: '', page: '1' }, d = found ? found.data : first, page = Number(ask.page) || 1;
  const keep = <><input type="hidden" name="kind" value={kind} />{(['q', 'status', 'from', 'to'] as const).map((k) => <input key={k} type="hidden" name={k} value={ask[k]} />)}</>;
  return (<>
    <form action={find} key={JSON.stringify(ask)} className="bg-[var(--bg)] border border-[var(--line)] p-4 mb-4 grid grid-cols-2 md:grid-cols-6 gap-3 items-end"><input type="hidden" name="kind" value={kind} />
      <label className="text-sm col-span-2">{kind === 'guests' ? 'Name, email or the end of a phone number' : 'Stay number, place, name or email'}<input name="q" type="search" maxLength={80} defaultValue={ask.q} autoComplete="off" className={input} /></label>
      {STATUSES[kind].length > 0 && <label className="text-sm col-span-2 md:col-span-1">Status<select name="status" defaultValue={ask.status} className={input}><option value="">Any</option>{STATUSES[kind].map((s) => <option key={s} value={s}>{w(s)}</option>)}</select></label>}
      <label className="text-sm">{kind === 'stays' ? 'In the house from' : 'From'}<input name="from" type="date" defaultValue={ask.from} className={input} /></label><label className="text-sm">To<input name="to" type="date" defaultValue={ask.to} className={input} /></label>
      <button className={btn} disabled={busy}>{busy ? 'Searching' : 'Search'}</button></form>
    {found?.error && <p role="alert" className="mb-4 border-l-4 border-[var(--destructive)] bg-[var(--bg)] p-3 text-sm">{found.error}</p>}
    {d && <><div className="flex flex-wrap items-center justify-between gap-3 mb-3"><p className="text-sm" role="status">{d.total === 0 ? 'Nothing found.' : `${d.total} found${d.total > 50 ? `, page ${page} of ${Math.ceil(d.total / 50)}` : ''}.`}</p>
      {first.may_export && d.total > 0 && <form action="/api/staff/export" method="post">{keep}<button className={btn}>Take this list as a file (CSV)</button></form>}</div>
      {d.rows.length > 0 && <div className="overflow-x-auto bg-[var(--bg)] border border-[var(--line)]"><table role="table" className="pt"><thead><tr role="row" className="text-left border-b border-[var(--line)] bg-[var(--grey-50)]">{HEAD[kind].map((h) => <th key={h} role="columnheader" scope="col" className="p-3 font-semibold whitespace-nowrap">{h}</th>)}</tr></thead>
        <tbody>{d.rows.map((r) => <tr key={t(r.payment_id ?? r.id)} role="row" className="border-b border-[var(--line)] align-top">{cells(kind, r).map((c, i) => <td key={i} role="cell" data-label={HEAD[kind][i]} data-empty={c === '' ? '' : undefined}><span className="pt__v">{c}</span></td>)}</tr>)}</tbody></table></div>}
      {d.total > 50 && <div className="flex gap-2 mt-3">{page > 1 && <form action={find}>{keep}<input type="hidden" name="page" value={page - 1} /><button className={btn} disabled={busy}>Newer</button></form>}{page * 50 < d.total && <form action={find}>{keep}<input type="hidden" name="page" value={page + 1} /><button className={btn} disabled={busy}>Older</button></form>}</div>}</>}
  </>);
}
