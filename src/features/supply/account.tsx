import type { PageItem } from '@/server/supply';
import { completeWords, detailValues, minWords, monthChoices, needWord, timeChoices, type Complete } from './page-words';
import { REGIONS, UNITS } from './words';

export const field = 'block border border-gray-300 p-2.5 mt-1 text-base w-full bg-white';
export const gold = 'px-6 py-3 bg-[#C9A84C] text-[#0A0A0A] font-bold min-h-11 touch-manipulation';
export const plain = 'px-4 py-2.5 border border-[#0A0A0A] text-sm font-medium bg-white min-h-11';
export const box = 'bg-white border border-gray-200 p-5';
const label = 'text-sm font-medium';
export interface Mine { id: string; kind: string; title: string; description: string | null; price_cents: number | null; price_unit: string | null; capacity: number | null; single: boolean; status: string; partner?: string | null; details?: PageItem['details']; /** null for a car: it has no public page here */ complete?: Complete | null; photos: Array<{ id: string }>; /** photos of its own website, shown until it adds one here */ site_photos?: string[]; holds: Array<{ id: string; from: string; to: string; booked: boolean }> }
export interface MyBusiness { id: string; slug: string; name: string; town: string | null; region: string; website: string | null; about: string | null; status: string; items: Mine[]; /** people who started a request or looked for a while: never who */ interest?: Interest[] }
export interface Interest { id: string; item: string; stage: 'unfinished' | 'look'; at: string }
export interface MyRequest { ask_id: string; number: string; item: string; from: string; to: string; guests: number | null; message: string | null; asked_at: string; answer: string | null; open: boolean }
export { statusWord } from './words';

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
const Choices = ({ of }: { of: Array<[string, string]> }) => <>{of.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</>;
/** Times, shortest booking, season and house rules, for a listing that has a page here (not a car). */
export function DetailFields({ i }: { i: Mine }) {
  const v = detailValues(i.details);
  return (<>
    <div className="grid gap-4 sm:grid-cols-2">
      {i.kind === 'stay' && <><label className={label}>Check-in from<select name="checkin" defaultValue={v.checkin} className={field}><Choices of={timeChoices(v.checkin)} /></select></label>
        <label className={label}>Check-out by<select name="checkout" defaultValue={v.checkout} className={field}><Choices of={timeChoices(v.checkout)} /></select></label></>}
      <label className={label}>Season: first month<select name="season_from" defaultValue={v.season_from} className={field}><Choices of={monthChoices()} /></select></label>
      <label className={label}>Season: last month<select name="season_to" defaultValue={v.season_to} className={field}><Choices of={monthChoices()} /></select></label>
      <label className={label}>{minWords(i.kind)}<input name="min" type="number" inputMode="numeric" min={1} max={i.kind === 'stay' ? 365 : 72} defaultValue={v.min} className={field} /></label>
    </div>
    <p className="text-sm text-gray-600">Open all year? Pick January and December.</p>
    <label className={label}>House rules (optional)<textarea name="rules" rows={4} maxLength={2000} defaultValue={v.rules} placeholder="Quiet after 10 p.m. No smoking inside." className={field} /></label>
  </>);
}
/** How full the page is, and the way to each thing that is missing (app.supply_complete). */
export function PageFull({ i, business, short = false }: { i: Mine; business: string; short?: boolean }) {
  const c = i.complete;
  if (!c) return null;
  const to = (k: string) => (k === 'about' ? `/account/listings#about-${business}` : `/account/listings/${i.id}${k === 'photos' ? '#photos' : '#details'}`);
  return (<div data-testid="page-full" className={short ? 'mt-2 max-w-md' : `${box} mb-6`}>
    <p className={short ? 'text-sm font-medium' : 'font-semibold'}>{completeWords(c, i.kind)}.</p>
    <div role="progressbar" aria-label={`How complete the page of ${i.title} is`} aria-valuenow={c.pct} aria-valuemin={0} aria-valuemax={100} className="h-2 bg-gray-200 mt-2"><div className="h-2 bg-[#C9A84C]" style={{ width: `${c.pct}%` }} /></div>
    {!short && c.missing.length > 0 && <ul className="mt-3 flex flex-wrap gap-x-5">{c.missing.map((k) => { const w = needWord(k, i.kind); return <li key={k}><a href={to(k)} className="underline text-sm inline-flex items-center min-h-11">{w.charAt(0).toUpperCase() + w.slice(1)}</a></li>; })}</ul>}
  </div>);
}
export const RegionOptions = () => <>{Object.entries(REGIONS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</>;
export function Notes({ sp }: { sp: { error?: string } }) { return sp.error ? <p role="alert" className="mb-4 border-l-4 border-red-600 bg-white p-3 text-sm">{sp.error}</p> : null; }
export const Frame = ({ children }: { children: React.ReactNode }) => <div className="min-h-dvh bg-[#F5F3F0] pt-24 pb-16"><div className="container mx-auto px-4 max-w-3xl">{children}</div></div>;
