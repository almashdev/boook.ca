'use client';
import { useActionState } from 'react';
import Link from 'next/link';
import { KIND, nameOf, type Accounts } from '@/lib/accounts';
import { phoneWords } from '@/lib/phone';
import { btn, input } from '@/features/portal/styles';
import { accountsFind } from '@/server/actions/accounts';
import { LookButton } from './LookButton';

/** People by name, email, phone or stay number. The words go in a form post, never in the address. With `keep`, a row is compared with that record. */
export function AccountSearch({ first, keep }: { first: Accounts | null; keep?: string }) {
  const [found, find, busy] = useActionState<{ q: string; data: Accounts | null; error: string | null } | null, FormData>(accountsFind, null);
  const d = found ? found.data : first, people = d?.people.filter((x) => x.id !== keep) ?? [];
  return (<>
    <form action={find} className="mb-4 flex flex-wrap items-end gap-2"><label className="min-w-0 grow text-sm sm:max-w-md">Name, email, phone or stay number<input key={found?.q} type="search" name="q" required maxLength={80} defaultValue={found?.q} autoComplete="off" className={input} /></label>
      <button className={btn} disabled={busy}>{busy ? 'Searching' : 'Search'}</button></form>
    {found?.error && <p role="alert" className="mb-4 border-l-4 border-[var(--destructive)] bg-[var(--bg)] p-3 text-sm">{found.error}</p>}
    {d && people.length + (keep ? 0 : d.partners.length) === 0 && <p role="status" className="text-sm">Nobody found.</p>}
    {d && <ul className="divide-y divide-[var(--line)]">
      {people.map((a) => <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0 text-sm break-words">
        {keep ? <strong>{nameOf(a)}</strong> : <Link href={`/staff/accounts?id=${a.id}`} className="font-semibold underline">{nameOf(a)}</Link>}<span className="block text-[var(--text-2)]">{[KIND[a.kind], a.email, a.phone && phoneWords(a.phone), `${a.stays} ${a.stays === 1 ? 'stay' : 'stays'}`].filter(Boolean).join(', ')}</span></div>
        {keep ? <Link href={`/staff/accounts?id=${keep}&with=${a.id}`} className="inline-flex min-h-11 items-center underline">Compare</Link> : <LookButton customer={a.id} />}</li>)}
      {!keep && d.partners.map((x) => <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0 text-sm break-words"><strong>{x.name}</strong><span className="block text-[var(--text-2)]">{['Referral partner', x.email, x.phone && phoneWords(x.phone), x.status].filter(Boolean).join(', ')}</span></div><LookButton partner={x.id} /></li>)}</ul>}
  </>);
}
