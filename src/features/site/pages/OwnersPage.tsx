"use client"

import Link from "next/link"
import { Calculator } from "@/features/site/Calculator"
import { WhatsApp, tierLabel, useSite } from "@/features/site/SiteContext"

const SERVICES = [
  "A listing page on BOOOK, with calendars kept in step with the listing sites you use",
  "Nightly prices within the lowest and highest price you set",
  "Guest messages, a signed stay agreement and a photo ID check",
  "A refundable damage deposit hold for every stay",
  "Cleaning and a checklist with photos after every check-out",
  "Repairs reported to you with the receipt",
  "A statement every month, checked by our Finance team, then your payout",
  "An owner account with your stays, documents and updates",
]
const DEFAULT_FEE_TIERS = [
  { from: 1, to: 1, pct: 35 }, { from: 2, to: 3, pct: 28 }, { from: 4, to: 6, pct: 22 }, { from: 7, to: 10, pct: 18 }, { from: 11, to: null, pct: 15 },
]

/** /owners: for the owner of a small stay. Every line of SERVICES is a thing the owner portal does today. */
export default function OwnersPage() {
  // the fee by number of listings is a setting (Admin, Settings, fee_tiers)
  const { feeTiers } = useSite()
  const tiers = (feeTiers.length ? feeTiers : DEFAULT_FEE_TIERS).map((t) => ({ own: `${tierLabel(t)} ${t.from === 1 && t.to === 1 ? "property" : "properties"}`, fee: `${t.pct}%` }))
  return (
    <div className="min-h-dvh bg-white pt-16">
      <section className="py-14 md:py-20 px-6">
        <div className="container mx-auto max-w-5xl">
          <h1 className="text-4xl md:text-5xl font-bold text-[#0A0A0A] mb-6 leading-tight">List your small stay with BOOOK</h1>
          <p className="text-lg text-gray-700 max-w-2xl mb-10">A studio, condo, basement apartment, townhouse, cottage or house in Toronto and the GTA. You keep the say on price; we look after the guests and the place.</p>
          <ul className="grid md:grid-cols-2 gap-4 mb-14">
            {SERVICES.map((s) => <li key={s} className="flex items-center gap-3 p-4 border border-gray-200 text-[#0A0A0A]"><span className="w-2 h-2 rounded-full bg-[#C9A84C] shrink-0" aria-hidden="true" />{s}</li>)}
          </ul>

          <h2 className="text-2xl font-semibold text-[#0A0A0A] mb-2">Our fee</h2>
          <p className="text-gray-700 mb-4">A percent of the nightly revenue of each stay, after discounts. It is written in your agreement before you sign.</p>
          <div className="border border-gray-200 mb-10">
            <table className="w-full">
              <thead><tr className="bg-[#0A0A0A] text-white"><th scope="col" className="text-left p-4 text-sm font-medium">What you list with us</th><th scope="col" className="text-right p-4 text-sm font-medium">Fee</th></tr></thead>
              <tbody>{tiers.map((t, i) => <tr key={t.own} className={i % 2 === 0 ? "bg-white" : "bg-gray-50"}><td className="p-4 text-sm text-[#0A0A0A]">{t.own}</td><td className="p-4 text-sm text-right font-semibold text-[#7A5F14]">{t.fee}</td></tr>)}</tbody>
            </table>
          </div>

          <div className="flex flex-wrap gap-4 mb-10">
            <Link href="/list-your-property#apply" className="px-6 py-3 bg-[#C9A84C] text-[#0A0A0A] font-bold hover:bg-[#C9A84C]/90 transition-colors">Apply to list your property</Link>
            <Link href="/owners/guide" className="px-6 py-3 border border-[#0A0A0A] text-[#0A0A0A] font-medium">Read the owner guide</Link>
            <WhatsApp target="_blank" rel="noopener noreferrer" className="px-6 py-3 border border-[#0A0A0A] text-[#0A0A0A] font-medium">WhatsApp us</WhatsApp>
          </div>
          <p className="text-gray-700 [&_a]:underline">Renting a home in Toronto for less than 28 days has city rules. <Link href="/guides/toronto-short-term-rental-rules">Read Toronto&apos;s short-term rental rules</Link> first. For a car, a boat, a jet ski or a chauffeur service, <Link href="/post-a-listing">post a listing for free</Link>.</p>
        </div>
      </section>
      <Calculator />
    </div>
  )
}
