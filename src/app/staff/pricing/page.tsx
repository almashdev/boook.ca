import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Badge, btn, btn2, Card, Empty, Flash, Head, input } from '@/features/portal/ui';
import { KINDS, ruleValue, whyNight, type Day, type Pricing, type Rule, type RuleKind } from '@/lib/pricing-rules';
import { dollars } from '@/lib/money';
import { pricingApply, pricingRuleRemove, pricingRuleSave, pricingSwitch } from '@/server/actions/backoffice';
import { door, requireStaff } from '@/server/session';

const chip = (on: boolean) => `px-3 py-1.5 text-sm border ${on ? 'bg-[var(--black)] text-[var(--white)] border-[var(--black)]' : 'bg-[var(--bg)] border-[var(--grey-300)]'}`;
const dayOf = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const monthOf = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function RuleForm({ kind, rule, listing, back }: { kind: RuleKind; rule?: Rule; listing: { id: string; title: string } | null; back: string }) {
  const k = KINDS[kind];
  return (<form action={pricingRuleSave} className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
    <input type="hidden" name="back" value={back} /><input type="hidden" name="kind" value={kind} />{rule && <input type="hidden" name="id" value={rule.id} />}
    <p className="col-span-2 md:col-span-4 text-sm text-[var(--text-2)]">{k.hint}</p>
    <label className="text-sm col-span-2">Name (guests read it beside the price)<input name="name" required minLength={2} maxLength={60} defaultValue={rule?.name ?? k.name} className={input} /></label>
    {rule ? <p className="text-sm col-span-2">For {rule.listing ?? 'every place'}</p> : <label className="text-sm col-span-2">For<select name="listing_id" defaultValue={listing?.id ?? ''} className={input}><option value="">Every place</option>{listing && <option value={listing.id}>{listing.title}</option>}</select></label>}
    {k.fields.map((x) => x.kind === 'switch'
      ? <label key={x.name} className="text-sm flex items-center gap-2 min-h-11"><input type="checkbox" role="switch" className="switch" name={x.name} defaultChecked={rule ? ruleValue(rule, x.name) === 'true' : false} /> {x.label}</label>
      : <label key={x.name} className="text-sm">{x.label}<input name={x.name} type={x.kind} {...(x.kind === 'number' ? { inputMode: 'decimal' as const, min: x.min, max: x.max, step: x.step } : {})} required={x.required} defaultValue={rule ? ruleValue(rule, x.name) : ''} className={input} /></label>)}
    <label className="text-sm flex items-center gap-2 min-h-11"><input type="checkbox" role="switch" className="switch" name="active" defaultChecked={rule?.active ?? false} /> On</label>
    <div className="col-span-2 md:col-span-4"><button className={btn2}>{rule ? 'Save' : 'Add the rule'}</button></div>
  </form>);
}

function Nights({ days }: { days: Day[] }) {
  const months = [...new Set(days.map((d) => d.night.slice(0, 7)))];
  return (<>{months.map((m, i) => { const of = days.filter((d) => d.night.startsWith(m)); return (
    <details key={m} open={i === 0} className="mb-3 border border-[var(--line)]"><summary className="p-3 font-semibold cursor-pointer">{monthOf(`${m}-01`)} <span className="font-normal text-sm text-[var(--text-2)]">{of.filter((d) => d.state === 'free').length} of {of.length} nights free</span></summary>
      <ul>{of.map((d) => (<li key={d.night} className="grid grid-cols-[1fr_auto] md:grid-cols-[9rem_7rem_7rem_1fr] gap-x-3 border-t border-[var(--line)] p-3 text-sm">
        <span>{dayOf(d.night)} {d.state !== 'free' && <Badge>{d.state === 'stay' ? 'booked' : 'blocked'}</Badge>}</span><span className="font-semibold tabular-nums">{dollars(d.cents, true)}</span>
        <span className="text-[var(--text-2)] max-md:order-last max-md:col-span-2">{d.min_nights} {d.min_nights === 1 ? 'night' : 'nights'} at least</span><span className="max-md:col-span-2">{whyNight(d)}</span></li>))}</ul></details>); })}</>);
}

// Pricing rules (0147): the rules, the switch, what each of the next 90 nights costs and why, and suggestions from the place's own bookings.
// The prices come from the same database function that makes every quote. Only an Admin changes anything.
export default async function PricingPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; listing?: string; add?: string; drafts?: string }> }) {
  const staff = await requireStaff('/staff/pricing');
  if (staff.role === 'crew') redirect('/staff/turnovers');
  const sp = await searchParams, id = /^[0-9a-f-]{36}$/.test(sp.listing ?? '') ? sp.listing! : '', drafts = sp.drafts === '1';
  const d = await door<Pricing | null>(staff, 'staff_read', 'pricing', { listing_id: id, drafts: String(drafts) });
  if (!d) notFound();
  const add = d.may_edit && sp.add && sp.add in KINDS ? (sp.add as RuleKind) : null;
  const url = (o: { add?: string; drafts?: boolean }) => { const u = new URLSearchParams({ ...(id ? { listing: id } : {}), ...(o.drafts ?? drafts ? { drafts: '1' } : {}), ...(o.add ? { add: o.add } : {}) }).toString(); return `/staff/pricing${u ? `?${u}` : ''}`; };
  const back = url({}), here = d.listing;
  return (<>
    <Head title="Pricing" lead="Seasons, weekends, longer stays and short gaps. The rules start switched off, and an offer already sent keeps its price." />
    <Flash sp={sp} />
    <Card title={d.on ? 'Pricing rules are on' : 'Pricing rules are off'}>
      <p className="text-sm mb-3">{d.on ? 'New quotes on the site, in the app and in offers use the rules that are on.' : 'Every price comes from the listing alone. The preview below shows what the rules would do.'}</p>
      {d.may_edit ? <form action={pricingSwitch}><input type="hidden" name="back" value={back} /><input type="hidden" name="on" value={String(!d.on)} /><button className={d.on ? btn2 : btn}>{d.on ? 'Switch the rules off' : 'Switch the rules on'}</button></form> : <p className="text-sm text-[var(--text-2)]">An Admin switches the rules and changes them.</p>}
    </Card>
    <Card title="Place">
      <form action="/staff/pricing" className="flex flex-wrap items-end gap-2"><label className="text-sm grow max-w-md">See the prices of<select name="listing" defaultValue={id} className={input}><option value="">Pick a place</option>{d.listings.map((l) => <option key={l.id} value={l.id}>{l.title}{l.rules ? ` (${l.rules} own ${l.rules === 1 ? 'rule' : 'rules'})` : ''}</option>)}</select></label>{drafts && <input type="hidden" name="drafts" value="1" />}<button className={btn2}>Show</button></form>
      {here && <p className="text-sm mt-3 text-[var(--text-2)]">Listing price {dollars(here.price_cents, true)}{here.weekend_price_cents ? `, weekend ${dollars(here.weekend_price_cents, true)}` : ''}{Number(here.weekly_discount_pct) > 0 ? `, ${Number(here.weekly_discount_pct)}% off a week` : ''}{Number(here.monthly_discount_pct) > 0 ? `, ${Number(here.monthly_discount_pct)}% off a month` : ''}, {here.min_nights} {here.min_nights === 1 ? 'night' : 'nights'} at least{here.owner_min_cents || here.owner_max_cents ? `. The owner's range: ${here.owner_min_cents ? dollars(here.owner_min_cents, true) : 'no lowest'} to ${here.owner_max_cents ? dollars(here.owner_max_cents, true) : 'no highest'}` : ''}.</p>}
    </Card>
    {here && <Card title={`Suggestions for ${here.title}`}>
      {d.suggestions.length === 0 ? <Empty>Nothing to suggest: the prices fit the bookings of the next weeks.</Empty> : <ul className="grid gap-4">{d.suggestions.map((x) => (
        <li key={x.key} className="border-b border-[var(--line)] pb-4"><p className="font-semibold">{x.title}</p><p className="text-sm mt-1">{x.why}</p><p className="text-sm mt-1 text-[var(--text-2)]">{x.will}</p>
          {d.may_edit && <form action={pricingApply} className="mt-2"><input type="hidden" name="back" value={back} /><input type="hidden" name="listing_id" value={here.id} /><input type="hidden" name="key" value={x.key} /><button className={btn2}>Apply</button></form>}</li>))}</ul>}
      <p className="text-sm text-[var(--text-2)] mt-3">Worked out from this place&rsquo;s own bookings. Nothing changes until somebody presses Apply.</p>
    </Card>}
    <Card title={here ? `Rules for ${here.title} and for every place` : 'Rules'}>
      {d.rules.length === 0 ? <Empty>No rules yet.</Empty> : <ul className="grid gap-3">{d.rules.map((r) => (
        <li key={r.id} className="border border-[var(--line)] p-3"><p className="flex flex-wrap items-center gap-2"><strong>{r.name}</strong><Badge tone={r.active ? 'dark' : 'plain'}>{r.active ? 'on' : 'off'}</Badge><Badge>{r.listing ?? 'Every place'}</Badge></p><p className="text-sm mt-1">{r.words}.</p>
          {d.may_edit && <details className="mt-2"><summary className="text-sm underline cursor-pointer min-h-11 content-center">Change</summary><div className="mt-3 grid gap-3"><RuleForm kind={r.kind} rule={r} listing={here} back={back} />
            <form action={pricingRuleRemove}><input type="hidden" name="back" value={back} /><input type="hidden" name="id" value={r.id} /><button className="text-sm underline min-h-11">Remove this rule</button></form></div></details>}</li>))}</ul>}
      {d.may_edit && <><h3 className="font-semibold mt-5" id="add">Add a rule</h3><p className="flex flex-wrap gap-2 mt-2">{(Object.keys(KINDS) as RuleKind[]).map((k) => <Link key={k} href={`${url({ add: k })}#add`} scroll={false} aria-current={add === k ? 'true' : undefined} className={chip(add === k)}>{KINDS[k].label}</Link>)}</p>
        {add && <div className="mt-4 border-t border-[var(--line)] pt-4"><h3 className="font-semibold mb-2">New rule: {KINDS[add].label.toLowerCase()}</h3><RuleForm kind={add} listing={here} back={back} /></div>}</>}
    </Card>
    {here && <Card title="The next 90 nights">
      <p className="flex flex-wrap gap-2 mb-4"><Link href={url({ drafts: false }).replace(/([?&])drafts=1&?/, '$1').replace(/[?&]$/, '')} className={chip(!drafts)} aria-current={!drafts ? 'page' : undefined}>Rules that are on</Link><Link href={url({ drafts: true })} className={chip(drafts)} aria-current={drafts ? 'page' : undefined}>All rules, the ones that are off too</Link></p>
      <p className="text-sm mb-3 text-[var(--text-2)]">The price of one night, before the cleaning fee and taxes. A longer stay may also get its discount.</p>
      {d.days.length === 0 ? <Empty>This place is not priced by the night.</Empty> : <Nights days={d.days} />}
    </Card>}
  </>);
}
