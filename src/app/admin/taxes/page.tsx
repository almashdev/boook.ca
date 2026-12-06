import { btn2, Card, Flash, Head, input } from '@/features/portal/ui';
import { taxSave } from '@/server/actions/staff';
import { door, requireAdmin } from '@/server/session';

type Rule = { id: string; city_id: string | null; code: string; label: string; rate_bps: number; base: string; max_nights: number | null; active: boolean };
type Data = { rules: Rule[]; cities: Array<{ id: string; name: string }> };
// Tax rules by city. Every offer works its tax lines out from these rows, to the cent. A city's own rule replaces the
// general rule with the same code.
export default async function TaxesPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const staff = await requireAdmin('/admin/taxes');
  const d = await door<Data>(staff, 'admin_read', 'taxes');
  const city = (id: string | null) => (id ? d.cities.find((c) => c.id === id)?.name ?? id : 'Every city');
  return (<>
    <Head title="Taxes" lead="Have your accountant confirm these rates before the first paid stay. Changes apply to new offers only." />
    <Flash sp={await searchParams} />
    {d.rules.map((r) => <Card key={r.id} title={`${r.label}: ${city(r.city_id)}`}>
      <form action={taxSave} className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end"><input type="hidden" name="back" value="/admin/taxes" /><input type="hidden" name="id" value={r.id} />
        <label className="text-sm md:col-span-2">Name on the offer<input name="label" defaultValue={r.label} required className={input} /></label>
        <label className="text-sm">Rate %<input name="rate" type="number" inputMode="decimal" min="0" max="50" step="0.01" defaultValue={String(r.rate_bps / 100)} required className={input} /></label>
        <label className="text-sm">Charged on<select name="base" defaultValue={r.base} className={input}><option value="nights">Nights only</option><option value="all">Nights and fees</option></select></label>
        <label className="text-sm">Up to nights<input name="max_nights" type="number" inputMode="decimal" min="1" defaultValue={r.max_nights ?? ''} placeholder="Any" className={input} /></label>
        <label className="text-sm flex items-center gap-2"><input type="checkbox" role="switch" className="switch" name="active" defaultChecked={r.active} /> On</label>
        <div className="col-span-2 md:col-span-6"><button className={btn2}>Save</button></div></form></Card>)}
    <Card title="Add a tax"><form action={taxSave} className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end"><input type="hidden" name="back" value="/admin/taxes" />
      <label className="text-sm">City<select name="city_id" className={input}><option value="">Every city</option>{d.cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label className="text-sm">Code<input name="code" required pattern="[a-z][a-z0-9_]{1,29}" placeholder="mat" className={input} /></label>
      <label className="text-sm">Name on the offer<input name="label" required className={input} /></label>
      <label className="text-sm">Rate %<input name="rate" type="number" inputMode="decimal" min="0" max="50" step="0.01" required className={input} /></label>
      <label className="text-sm">Charged on<select name="base" className={input}><option value="nights">Nights only</option><option value="all">Nights and fees</option></select></label>
      <label className="text-sm">Up to nights<input name="max_nights" type="number" inputMode="decimal" min="1" placeholder="Any" className={input} /></label>
      <div className="col-span-2 md:col-span-6"><button className={btn2}>Add</button></div></form></Card>
  </>);
}
