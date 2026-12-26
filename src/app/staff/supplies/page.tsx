import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Badge, btn2, Card, Empty, Flash, Head, input, when, Rows } from '@/features/portal/ui';
import { supplyCount, supplyRemove, supplySave } from '@/server/actions/backoffice';
import { door, requireStaff } from '@/server/session';

type Item = { id: string; listing_id: string | null; place: string; name: string; unit: string; count: number; low_at: number; buy_note: string | null; low: boolean; counted_at: string | null; counted_by: string | null };
type Data = { may_edit: boolean; places: Array<{ id: string; title: string }>; items: Item[] };
const back = '/staff/supplies';
function Fields({ i }: { i?: Item }) {
  return (<><label className="text-sm col-span-2">Item<input name="name" required minLength={2} maxLength={80} defaultValue={i?.name} placeholder="Hand soap" className={input} /></label>
    <label className="text-sm">Counted in<input name="unit" maxLength={30} defaultValue={i?.unit ?? 'pieces'} className={input} /></label>
    {!i && <label className="text-sm">Count now<input name="count" type="number" inputMode="numeric" min="0" max="99999" step="1" required className={input} /></label>}
    <label className="text-sm">Low level<input name="low_at" type="number" inputMode="numeric" min="0" max="99999" step="1" required defaultValue={i?.low_at} className={input} /></label>
    <label className="text-sm col-span-2">Where to buy (optional)<input name="buy_note" maxLength={300} defaultValue={i?.buy_note ?? ''} className={input} /></label></>);
}
// Supplies (0149): what each place and the store room hold. At or under its low level an item opens one reorder To do for Operations.
export default async function SuppliesPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireStaff(back);
  if (!['admin', 'operations', 'guest_support', 'crew'].includes(staff.role)) redirect('/staff');
  const [sp, d] = await Promise.all([searchParams, door<Data>(staff, 'staff_read', 'supplies')]);
  const places = [...new Set(d.items.map((i) => i.place))].sort();
  return (<>
    <Head title="Supplies" lead="Count what is left. At the low level, Operations get a To do to reorder." />
    <Flash sp={sp} />
    {d.items.length === 0 && <Empty>No supplies are listed yet.</Empty>}
    {places.map((p) => (<Card key={p} title={p}><Rows id="supplies" className="grid gap-4">{d.items.filter((i) => i.place === p).map((i) => (<li key={i.id} className="border-b border-[var(--line)] pb-4">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="flex flex-wrap items-center gap-2"><strong>{i.name}</strong>{i.low && <Badge tone="warn">Reorder</Badge>}</p><p className="text-sm">{i.count} {i.unit}, low at {i.low_at}{i.buy_note ? `. ${i.buy_note}` : ''}</p>{i.counted_at && <p className="text-xs text-[var(--text-2)]">Counted {when(i.counted_at)}{i.counted_by ? ` by ${i.counted_by}` : ''}</p>}</div>
        <form action={supplyCount} className="flex items-end gap-2"><input type="hidden" name="back" value={back} /><input type="hidden" name="id" value={i.id} /><label className="text-xs">Count now<input name="count" type="number" inputMode="numeric" min="0" max="99999" step="1" required defaultValue={i.count} className={`${input} max-w-28`} /></label><button className={btn2}>Save the count</button></form></div>
      {['admin', 'operations'].includes(staff.role) && <Link href={`/staff/supplier-prices?stock=${i.id}`} className="text-sm underline inline-flex min-h-11 items-center">Compare prices</Link>}
      {d.may_edit && <details className="mt-2"><summary className="text-sm underline cursor-pointer min-h-11 content-center">Change</summary><form action={supplySave} className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end mt-2"><input type="hidden" name="back" value={back} /><input type="hidden" name="id" value={i.id} /><Fields i={i} /><div className="col-span-2 md:col-span-4"><button className={btn2}>Save</button></div></form>
        <form action={supplyRemove} className="mt-2"><input type="hidden" name="back" value={back} /><input type="hidden" name="id" value={i.id} /><button className="text-sm underline min-h-11">Remove this item</button></form></details>}</li>))}</Rows></Card>))}
    {d.may_edit && <Card title="Add an item"><form action={supplySave} className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end"><input type="hidden" name="back" value={back} />
      <label className="text-sm col-span-2">Kept at<select name="listing_id" className={input}><option value="">Store room</option>{d.places.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label><Fields /><div className="col-span-2 md:col-span-4"><button className={btn2}>Add</button></div></form></Card>}
  </>);
}
