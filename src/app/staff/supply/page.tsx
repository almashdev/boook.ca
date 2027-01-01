import { Badge, btn, btn2, Card, Empty, Flash, Head, input, Table, when, words, Rows } from '@/features/portal/ui';
import { placeText, priceText, styleWord } from '@/features/supply/words';
import { CLAIM_WORDS, claimActs, claimLine, type ClaimRow } from '@almash/kit/claim';
import { supplyBusiness, supplyClaim, supplyItem } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

interface Desk { counts: Record<string, number | Record<string, number> | null>; invites_on: boolean; mail_ready: boolean; claims: ClaimRow[];
  review: Array<{ id: string; kind: string; title: string; description: string | null; business: string; town: string | null; region: string; website: string | null; price_cents: number | null; price_unit: string | null; at: string; photos: string[] }>;
  requests: Array<{ id: string; number: string; kind: string; /** the guest picked a kind, we picked the listing */ pick: string | null; from_date: string; to_date: string; guests: number | null; status: string; created_at: string; asked: number; business: string | null }>;
  found: Array<{ id: string; slug: string; name: string; style: string; town: string | null; region: string; status: string; website: string | null; source: string; claimed: boolean; invited_at: string | null; no_solicit: boolean; site_state: string | null; site_photos: number; photos_off: boolean }> }

const COUNT: Record<string, string> = { listed: 'On the site', claimed: 'Claimed by the business', priced: 'With a price', photos: 'With photos', photos_n: 'Photos in all', photos_off: 'Photos switched off', with_facts: 'With facts from their site', rich: 'With a full page', registry: 'In a public register', registry_only: 'Only from a register', proved: 'Checked and added', asked: 'Waiting for a check', held: 'Held back', removed: 'Removed',
  site_read: 'Websites read', site_waiting: 'Websites to read', email_published: 'With a public email', mailable: 'May be invited', invited: 'Invited' };

// Local businesses (REQ-119): listings people posted wait here for a yes; then the requests, the counts, and any one business.
export default async function SupplyPage({ searchParams }: { searchParams: Promise<{ q?: string; ok?: string; error?: string }> }) {
  const staff = await requireStaff('/staff/supply'), sp = await searchParams;
  const d = await door<Desk>(staff, 'staff_read', 'supply', { q: sp.q ?? '' });
  const can = ['admin', 'sales', 'operations'].includes(staff.role), back = <input type="hidden" name="back" value={`/staff/supply${sp.q ? `?q=${encodeURIComponent(sp.q)}` : ''}`} />;
  const counts = Object.entries(d.counts).filter((e): e is [string, number] => typeof e[1] === 'number' && e[0] in COUNT);
  return (<>
    <Head title="Local businesses" lead={`Stays, boats, jet skis and chauffeurs from other businesses. Invitations are ${d.invites_on ? (d.mail_ready ? 'on' : 'on, and wait for our mailing address in Settings') : 'off'}.`} />
    <Flash sp={sp} />
    <Card title={`To review (${d.review.length})`} warn={d.review.length > 0}>
      {d.review.length === 0 ? <Empty>Nothing waits. A listing someone posts shows here first.</Empty> : <Rows id="supply-review" className="grid gap-4">{d.review.map((r) => (
        <li key={r.id} className="border border-[var(--line)] p-3"><p className="font-semibold">{r.title} <Badge>{words(r.kind)}</Badge></p><p className="text-sm text-[var(--text-2)]">{r.business}, {placeText(r.town, r.region)}, {when(r.at)}{priceText(r.price_cents, r.price_unit) ? `. ${priceText(r.price_cents, r.price_unit)}` : ''}</p>
          {r.website && <p className="text-sm"><a className="underline" href={r.website} target="_blank" rel="noopener noreferrer nofollow">Their website</a></p>}
          {r.description && <p className="text-sm whitespace-pre-line mt-2">{r.description}</p>}
          {r.photos.length > 0 && <div className="flex flex-wrap gap-2 mt-2">{r.photos.map((p, n) => (
          // eslint-disable-next-line @next/next/no-img-element -- a private photo served by our own route
          <img key={p} src={p} referrerPolicy="strict-origin-when-cross-origin" alt={`Photo ${n + 1} of ${r.title}`} width={150} height={100} loading="lazy" className="w-36 aspect-[3/2] object-cover" />))}</div>}
          {can && <form action={supplyItem} className="grid gap-2 mt-3 sm:grid-cols-[1fr_auto_auto] sm:items-end"><input type="hidden" name="id" value={r.id} />{back}<label className="text-sm">Note to the owner (needed when it must change)<input name="note" maxLength={500} className={input} /></label><button name="do" value="publish" className={btn}>{r.kind === 'car' ? 'Sent to the car partner' : 'Publish'}</button><button name="do" value="decline" className={btn2}>Ask for a change</button></form>}</li>))}</Rows>}
    </Card>
    <div id="claims" className="scroll-mt-24"><Card title={`Claims (${d.claims.length})`} warn={d.claims.some((c) => c.status === 'check')}>
      <p className="text-sm text-[var(--text-2)] mb-3">{d.claims.length ? 'A business takes over its page. Most prove it with a link to the address on their own website. For the others: find the phone number on the website of the business, call it, and ask. Never use a number the person gives you.' : 'No claim yet. "Claim this business" on a business page starts one.'}</p>
      <Rows id="supply-claims" className="grid gap-3">{d.claims.map((c) => (
        <li key={c.id} className="border border-[var(--line)] p-3" data-testid="claim-row" data-status={c.status}><p className="font-semibold"><a className="underline" href={`/find/b/${c.slug}`}>{c.business}</a> <Badge tone={c.status === 'check' ? 'warn' : c.status === 'done' ? 'dark' : 'gold'}>{CLAIM_WORDS[c.status]}</Badge></p>
          <p className="text-sm text-[var(--text-2)]">{[c.place, when(c.created_at)].filter(Boolean).join(', ')}</p><p className="text-sm mt-1 [overflow-wrap:anywhere]">{claimLine(c)}</p>
          <p className="text-sm flex flex-wrap gap-4 mt-1">{c.website && <a className="underline" href={c.website} target="_blank" rel="noopener noreferrer nofollow">Its website</a>}{can && c.docs.map((x, i) => <a key={x.id} className="underline" href={`/api/files/${x.id}`} target="_blank" rel="noopener">{c.docs.length === 1 ? 'Open the document' : `Open document ${c.docs.length - i}`}, {when(x.at)}</a>)}</p>
          {can && claimActs(c, staff.role === 'admin').map((a) => (
            <details key={a.do} className="mt-2"><summary className="cursor-pointer underline text-sm py-2">{a.label}</summary><form action={supplyClaim} className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end"><input type="hidden" name="id" value={c.id} /><input type="hidden" name="back" value="/staff/supply" />
              {a.confirm && <p className="text-sm sm:col-span-2">{a.confirm}</p>}<label className="text-sm">{a.note}<input name="note" required minLength={5} maxLength={500} className={input} /></label><button name="do" value={a.do} className={a.quiet ? btn2 : btn}>{a.label}</button></form></details>))}</li>))}</Rows>
    </Card></div>
    <Card title="Find a business">
      <form className="flex flex-wrap gap-2 mb-3"><label className="grow text-sm">Name<input name="q" defaultValue={sp.q ?? ''} className={input} /></label><button className={`${btn2} self-end`}>Search</button></form>
      {d.found.length === 0 ? <Empty>{sp.q ? 'No business with that name.' : 'No business has claimed its page yet. Search by name to see any of them.'}</Empty> : <Table head={['Business', 'Place', 'State', 'Actions']} list={{ find: false }}>{d.found.map((b) => (
        <tr key={b.id} className="border-b border-[var(--line)] align-top"><td className="p-3">{b.status === 'listed' && b.source !== 'ajar' ? <a className="underline" href={`/find/b/${b.slug}`}>{b.name}</a> : b.name}<br /><span className="text-[var(--text-2)]">{styleWord(b.style)}</span>{b.website && <><br /><a className="underline" href={b.website} target="_blank" rel="noopener noreferrer nofollow">Website</a></>}</td>
          <td className="p-3">{placeText(b.town, b.region)}</td><td className="p-3">{[words(b.status), b.claimed ? 'claimed' : b.invited_at ? `invited ${when(b.invited_at)}` : 'not invited', b.no_solicit ? 'asks for no emails' : '', b.photos_off ? 'website photos off' : b.site_photos ? `${b.site_photos} website photos` : ''].filter(Boolean).join(', ')}</td>
          <td className="p-3">{can && b.source !== 'ajar' && <form action={supplyBusiness} className="grid gap-2 min-w-52"><input type="hidden" name="id" value={b.id} />{back}{!b.claimed && b.status !== 'removed' && <><label className="text-xs">Email they gave you on the phone<input name="email" type="email" className={input} /></label><label className="text-xs">Who answered, at which number from its website<input name="note" maxLength={500} className={input} /></label><button name="do" value="link" className={btn2}>Send the page link</button></>}<span className="flex flex-wrap gap-2">{b.status === 'listed' ? <button name="do" value="hide" className={btn2}>Hide</button> : <button name="do" value="show" className={btn2}>Show</button>}{!b.photos_off && b.status !== 'removed' && <button name="do" value="photos_off" className={btn2}>Website photos off</button>}{b.status !== 'removed' && <button name="do" value="remove" className={btn2}>Remove for good</button>}</span></form>}</td></tr>))}</Table>}
    </Card>
    <Card title="Latest requests">{d.requests.length === 0 ? <Empty>No requests yet.</Empty> : <Table head={['Request', 'Dates', 'Asked now', 'Asked so far', 'State']}>{d.requests.map((r) => (<tr key={r.id} className="border-b border-[var(--line)]"><td className="p-3">{r.number}<br /><span className="text-[var(--text-2)]">{r.pick ? `Our pick for ${r.pick}` : words(r.kind)}, {when(r.created_at)}</span></td><td className="p-3">{r.from_date} to {r.to_date}</td><td className="p-3">{r.business}</td><td className="p-3">{r.asked}</td><td className="p-3"><Badge tone={r.status === 'none' ? 'warn' : r.status === 'accepted' ? 'dark' : 'gold'}>{r.status === 'none' ? 'nobody could' : words(r.status)}</Badge></td></tr>))}</Table>}</Card>
    <Card title="Numbers"><dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">{counts.map(([k, n]) => <div key={k}><dt className="text-sm text-[var(--text-2)]">{COUNT[k]}</dt><dd className="text-xl font-bold">{n.toLocaleString('en-CA')}</dd></div>)}</dl></Card>
  </>);
}
