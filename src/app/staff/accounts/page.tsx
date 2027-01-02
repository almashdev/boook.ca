import Link from 'next/link';
import { Badge, btn, btn2, Card, Empty, Flash, Head, when, Rows } from '@/features/portal/ui';
import { AccountSearch } from '@/features/look/AccountSearch';
import { LookButton } from '@/features/look/LookButton';
import { alsoLine, contactAfter, KIND, LOOK_WHAT, MERGE_WHAT, movesIn, nameOf, type Accounts, type Merge, type MergeSide } from '@/lib/accounts';
import { day } from '@/lib/dates';
import { phoneWords } from '@/lib/phone';
import { customerMerge } from '@/server/actions/accounts';
import { door, requireStaff, ROLE_LABEL, type Role } from '@/server/session';

const UUID = /^[0-9a-f-]{36}$/, ROLES: Role[] = ['sales', 'guest_support', 'operations', 'finance', 'crew'];
const Side = ({ title, m }: { title: string; m: MergeSide }) => (<div className="min-w-0 border border-[var(--line)] p-3 text-sm break-words"><p className="text-xs text-[var(--text-2)]">{title}</p><p className="font-semibold">{nameOf(m)}</p>
  <p>{[m.email ?? 'No email', m.proven && 'proven', m.phone && phoneWords(m.phone), alsoLine(m, phoneWords)].filter(Boolean).join(', ')}</p><p>{KIND[m.kind]} since {day(m.since)}</p><p className="mt-1">{movesIn(m)}</p></div>);

// Accounts (0290, 0291): an Admin sees an account or the portal as somebody else sees it, read only, and joins two records of one person.
export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ id?: string; partner?: string; with?: string; error?: string; ok?: string }> }) {
  const sp = await searchParams, id = UUID.test(sp.id ?? '') ? sp.id! : '', partner = UUID.test(sp.partner ?? '') ? sp.partner! : '', other = id && UUID.test(sp.with ?? '') ? sp.with! : '';
  const staff = await requireStaff('/staff/accounts');
  const [d, m] = await Promise.all([door<Accounts>(staff, 'admin_read', 'accounts', { id, partner }), other ? door<Merge>(staff, 'admin_read', 'customer_merge', { keep: id, drop: other }) : null]);
  const a = id ? d.people[0] : undefined, x = partner ? d.partners[0] : undefined;
  return (<>
    <Head title="Accounts" lead="See an account as its owner sees it, and join two records of one person.">{(id || partner) && <Link href="/staff/accounts" className={btn2}>All accounts</Link>}</Head>
    <Flash sp={sp} />
    {(id || partner) && !a && !x && <Empty>That account was not found. It may be deleted.</Empty>}
    {a && <Card title={nameOf(a)}>
      <p className="mb-3 text-sm break-words">{[KIND[a.kind], a.email, a.phone && phoneWords(a.phone), alsoLine(a, phoneWords), `since ${day(a.since)}`, `${a.stays} ${a.stays === 1 ? 'stay' : 'stays'}`].filter(Boolean).join(', ')}</p>
      <div className="flex flex-wrap items-center gap-3"><LookButton customer={a.id} label="View as this person" />{a.owner_id && <Link href={`/staff/owners/${a.owner_id}`} className="underline">Owner record</Link>}{a.last_id && <Link href={`/staff/requests/${a.last_id}`} className="underline">Last stay</Link>}</div>
      <p className="mt-3 text-sm text-[var(--text-2)]">{LOOK_WHAT(d.minutes)}</p></Card>}
    {x && <Card title={x.name}><p className="mb-3 text-sm break-words">{['Referral partner', x.email, x.status].join(', ')}</p><LookButton partner={x.id} label="View their partner page" /><p className="mt-3 text-sm text-[var(--text-2)]">{LOOK_WHAT(d.minutes)}</p></Card>}
    {m && <Card title="Join these two records?" warn={!!m.stop}>
      {m.keep && m.drop && <div className="mb-3 grid gap-3 sm:grid-cols-2"><Side title="Kept" m={m.keep} /><Side title="Moves into it, then closes" m={m.drop} /></div>}
      {m.stop ? <p role="alert" className="text-sm"><strong>They cannot be joined.</strong> {m.stop}</p> : <>
        {m.contact && <ul className="mb-3 list-disc pl-5 text-sm break-words">{contactAfter(m.contact, phoneWords).map((t) => <li key={t}>{t}</li>)}</ul>}
        <p className="mb-3 text-sm">{MERGE_WHAT}</p>
        <div className="flex flex-wrap gap-3"><form action={customerMerge}><input type="hidden" name="keep" value={id} /><input type="hidden" name="drop" value={other} /><input type="hidden" name="back" value={`/staff/accounts?id=${id}&with=${other}`} /><button className={btn}>Join the two records</button></form>
          <Link href={`/staff/accounts?id=${other}&with=${id}`} className={btn2}>Keep the other one</Link></div></>}</Card>}
    {a && !m && <Card title="The same person has another record?"><p className="mb-3 text-sm">Find it and compare the two. Nothing changes before you press Join.</p><AccountSearch first={null} keep={a.id} /></Card>}
    {!id && !partner && <>
      <Card title="Find an account"><AccountSearch first={d} /></Card>
      <Card title="See the portal as another role"><p className="mb-3 text-sm">The same pages and menu that role gets, read only. Your own sign-in stays as it is.</p><div className="flex flex-wrap gap-2">{ROLES.map((r) => <LookButton key={r} role={r} label={ROLE_LABEL[r]} />)}</div></Card>
      <Card title="Who looked lately">{d.looks.length === 0 ? <Empty>Nobody yet.</Empty> : <Rows id="looks" className="divide-y divide-[var(--line)] text-sm">{d.looks.map((l, i) => <li key={i} className="py-2">{l.by ?? 'An Admin'} looked at {l.what}, {when(l.at)} {l.open && <Badge tone="gold">open now</Badge>}</li>)}</Rows>}</Card></>}
  </>);
}
