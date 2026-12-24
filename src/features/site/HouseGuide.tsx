import type { ReactNode } from 'react';
import { clock12 } from '@/lib/dates';

// The house guide as the guest reads it, and the form the owner and our team fill in. The words live once here.
export interface Guide { wifi_name: string | null; wifi_password: string | null; parking: string | null; heating: string | null; garbage: string | null; appliances: string | null; shutoffs: string | null; nearby: string | null; updated_at: string; updated_by: string }
export interface GuideView { listing: string; listing_id: string; status: string; guide: Guide | null }
export interface GuestGuideView { number: string; listing: string; check_out: string; checkin: { address: string | null; access_code: string | null; access_notes: string | null; check_in_time: string; check_out_time: string }; guide: Guide | null }
type Key = Exclude<keyof Guide, 'updated_at' | 'updated_by' | 'wifi_name' | 'wifi_password'>;
export const GUIDE_FIELDS: Array<{ key: Key; label: string; help: string; max: number }> = [
  { key: 'parking', label: 'Parking', help: 'The spot, the pass, where visitors park.', max: 2000 },
  { key: 'heating', label: 'Heating and cooling', help: 'Where the thermostat is and how to set it.', max: 2000 },
  { key: 'garbage', label: 'Garbage day', help: 'The day, what goes in which bin, where the bins go.', max: 2000 },
  { key: 'appliances', label: 'Appliances', help: 'Washer, dryer, dishwasher, stove, coffee maker, TV.', max: 4000 },
  { key: 'shutoffs', label: 'Emergency shut-offs', help: 'Water, gas and the breaker panel; the fire extinguisher.', max: 2000 },
  { key: 'nearby', label: 'Nearby', help: 'Groceries, coffee, transit, a place you like.', max: 4000 }];
const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className="border-t border-gray-300 py-4 break-inside-avoid"><h2 className="text-lg font-bold mb-1">{title}</h2>{children}</section>;

export function GuestGuideBody({ g }: { g: GuestGuideView }) {
  const v = g.guide;
  return (<div data-private="checkin">
    <Part title="Getting in"><dl className="text-sm grid gap-1">{([['Address', g.checkin.address], ['Access code', g.checkin.access_code], ['Getting in', g.checkin.access_notes], ['Check-out by', clock12(g.checkin.check_out_time)]] as Array<[string, string | null]>).filter(([, x]) => x).map(([k, x]) => <div key={k}><dt className="inline text-gray-600">{k}: </dt><dd className="inline font-medium whitespace-pre-line">{x}</dd></div>)}</dl></Part>
    {(v?.wifi_name || v?.wifi_password) && <Part title="Wifi"><dl className="grid gap-1">{v.wifi_name && <div><dt className="inline text-sm text-gray-600">Network: </dt><dd className="inline font-semibold break-all">{v.wifi_name}</dd></div>}{v.wifi_password && <div><dt className="inline text-sm text-gray-600">Password: </dt><dd className="inline font-mono font-semibold break-all select-all">{v.wifi_password}</dd></div>}</dl></Part>}
    {GUIDE_FIELDS.map((f) => v?.[f.key] ? <Part key={f.key} title={f.label}><p className="whitespace-pre-line text-gray-800">{v[f.key]}</p></Part> : null)}
    <Part title="In an emergency"><p>Fire, a gas smell or someone hurt: leave if you need to and call 911 first. Then tell us from your stay page.</p></Part>
  </div>);
}

export function GuideForm({ g, action, back, field, button }: { g: GuideView; action: (f: FormData) => Promise<never>; back: string; field: string; button: string }) {
  const v = g.guide;
  return (<form action={action} className="grid gap-4"><input type="hidden" name="listing_id" value={g.listing_id} /><input type="hidden" name="back" value={back} />
    <div className="grid sm:grid-cols-2 gap-3"><label className="text-sm font-medium">Wifi name<input name="wifi_name" defaultValue={v?.wifi_name ?? ''} maxLength={100} autoComplete="off" className={field} /></label>
      <label className="text-sm font-medium">Wifi password<input name="wifi_password" defaultValue={v?.wifi_password ?? ''} maxLength={100} autoComplete="off" autoCapitalize="none" spellCheck={false} className={field} /></label></div>
    {GUIDE_FIELDS.map((f) => <label key={f.key} className="text-sm font-medium">{f.label} <span className="font-normal text-gray-600">{f.help}</span><textarea name={f.key} defaultValue={v?.[f.key] ?? ''} rows={3} maxLength={f.max} className={field} /></label>)}
    <div><button className={button}>Save the house guide</button></div></form>);
}
