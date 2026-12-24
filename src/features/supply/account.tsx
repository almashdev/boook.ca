import { REGIONS, UNITS } from './words';

export const field = 'block border border-gray-300 p-2.5 mt-1 text-base w-full bg-white';
export const gold = 'px-6 py-3 bg-[#C9A84C] text-[#0A0A0A] font-bold min-h-11 touch-manipulation';
export const plain = 'px-4 py-2.5 border border-[#0A0A0A] text-sm font-medium bg-white min-h-11';
export const box = 'bg-white border border-gray-200 p-5';
const label = 'text-sm font-medium';
export interface Mine { id: string; kind: string; title: string; description: string | null; price_cents: number | null; price_unit: string | null; capacity: number | null; single: boolean; status: string; photos: Array<{ id: string }>; holds: Array<{ id: string; from: string; to: string; booked: boolean }> }
export interface MyBusiness { id: string; slug: string; name: string; town: string | null; region: string; website: string | null; about: string | null; status: string; items: Mine[] }
export interface MyRequest { ask_id: string; number: string; item: string; from: string; to: string; guests: number | null; message: string | null; asked_at: string; answer: string | null; open: boolean; contact: { name: string; email: string; phone: string | null } | null }
export const statusWord = (s: string, kind: string): string => (kind === 'car' && s === 'live' ? 'With our car partner' : ({ live: 'On the site', review: 'We are checking it', hidden: 'Hidden', declined: 'Needs a change: save it and we look again', blocked: 'Taken off by our team: write to us' } as Record<string, string>)[s] ?? s);

/** What every listing has: used by the new listing form and the edit form. */
export function ListingFields({ i }: { i?: Mine }) {
  return (<>
    <label className={label}>Title<input name="title" required minLength={5} maxLength={160} defaultValue={i?.title ?? ''} placeholder="Two bedroom cottage on the lake" className={field} /></label>
    <label className={label}>Describe it<textarea name="description" rows={6} maxLength={4000} defaultValue={i?.description ?? ''} className={field} /></label>
    <div className="grid gap-4 sm:grid-cols-3">
      <label className={label}>Price in dollars (optional)<input name="price" inputMode="decimal" defaultValue={i?.price_cents ? String(i.price_cents / 100) : ''} className={field} /></label>
      <label className={label}>The price is for<select name="price_unit" defaultValue={i?.price_unit ?? ''} className={field}><option value="">Pick one</option>{UNITS.map((u) => <option key={u} value={u}>{u === 'hour' ? 'an hour' : `a ${u}`}</option>)}</select></label>
      <label className={label}>Most people (optional)<input name="capacity" type="number" inputMode="numeric" min={1} max={500} defaultValue={i?.capacity ?? ''} className={field} /></label>
    </div>
    <label className="flex gap-3 text-sm items-start"><input type="checkbox" name="single" defaultChecked={i?.single ?? true} className="mt-1 size-5" /><span>There is one of this. When you say yes to a request, those days close by themselves.</span></label>
  </>);
}
export const RegionOptions = () => <>{Object.entries(REGIONS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</>;
export function Notes({ sp }: { sp: { error?: string } }) { return sp.error ? <p role="alert" className="mb-4 border-l-4 border-red-600 bg-white p-3 text-sm">{sp.error}</p> : null; }
export const Frame = ({ children }: { children: React.ReactNode }) => <div className="min-h-dvh bg-[#F5F3F0] pt-24 pb-16"><div className="container mx-auto px-4 max-w-3xl">{children}</div></div>;
