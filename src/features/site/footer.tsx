"use client"

import { useId, useState } from "react"
import Link from "next/link"
import { ChevronDown } from "lucide-react"
import { FIVE, bookHref } from "@/lib/offer"
import { useSite } from "@/features/site/SiteContext"
import { TripleO } from "@/features/site/TripleO"

// every group has at most seven links
const GROUPS = [
  { title: "Book", links: [
    ...FIVE.map((k) => ({ href: bookHref(k.type), label: k.label })),
    { href: "/find", label: "Local businesses" },
    { href: "/saved", label: "Saved places" },
  ] },
  { title: "Browse by type", links: [
    { href: "/stays", label: "Stays by type and size" },
    { href: "/rentals", label: "Rentals by place" },
    { href: "/boats", label: "Boats and jet skis" },
    { href: "/cars", label: "Car rentals" },
    { href: "/car-models", label: "Cars by make and model" },
    { href: "/chauffeur", label: "Chauffeur service" },
    { href: "/services", label: "Car or boat with your stay" },
  ] },
  { title: "Find what fits", links: [
    { href: "/in", label: "By place" },
    { href: "/for", label: "By occasion" },
    { href: "/compare", label: "Compare" },
    { href: "/guides/boat-and-jet-ski-licence-ontario", label: "Boat and jet ski licence" },
  ] },
  { title: "Owners", links: [
    { href: "/owners", label: "For owners" },
    { href: "/list-your-property", label: "List your property" },
    { href: "/post-a-listing", label: "Post a listing" },
    { href: "/host", label: "How to list and price" },
    { href: "/guides/toronto-short-term-rental-rules", label: "Toronto rental rules" },
    { href: "/partners", label: "Referral partners" },
    { href: "/account/sign-in?next=/owner", label: "Owner sign in" },
  ] },
  { title: "Help", links: [
    { href: "/how-it-works", label: "How it works" },
    { href: "/faq", label: "FAQ" },
    { href: "/answers", label: "Answers before you book" },
    { href: "/guides", label: "Guides" },
    { href: "/guide", label: "Guest guide" },
    { href: "/cancellation-policy", label: "Cancellations" },
    { href: "/contact", label: "Contact" },
  ] },
  { title: "About", links: [
    { href: "/", label: "Home" },
    { href: "/about", label: "About" },
    { href: "/rewards", label: "BOOOK Rewards" },
    { href: "/careers", label: "Careers" },
    { href: "/notes", label: "Notes" },
    { href: "/privacy", label: "Privacy" },
    { href: "/terms", label: "Terms" },
  ] },
]

const link = "inline-flex items-center min-h-11 md:min-h-0 text-sm text-white/80 hover:text-white transition-colors"
/** A group of links: open on a wide screen, one press on a phone, so the page does not end in thirty lines of links. */
function Group({ title, links }: { title: string; links: Array<{ href: string; label: string }> }) {
  const [open, setOpen] = useState(false), id = useId()
  return (
    <div className="border-b border-white/15 md:border-0">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-white/70 md:mb-4">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={id} className="md:hidden w-full min-h-12 flex items-center justify-between uppercase tracking-wider">{title}<ChevronDown className={`w-5 h-5 transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden="true" /></button>
        <span className="hidden md:inline">{title}</span>
      </h2>
      <ul id={id} className={`${open ? "flex" : "hidden"} md:flex flex-col md:gap-3 pb-3 md:pb-0`}>{links.map((l) => <li key={l.href}><Link href={l.href} className={link}>{l.label}</Link></li>)}</ul>
    </div>
  )
}

export function Footer() {
  const { contactEmail, gifts } = useSite()
  return (
    <footer className="bg-[#0A0A0A] text-white">
      <div className="container mx-auto px-6 pt-10 pb-24 md:pt-16">
        <div className="mb-10 web-only">
          <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 mb-6 md:mb-10">
            <Link href="/" className="text-2xl font-bold tracking-tight flex items-baseline"><span>BOO</span><span className="text-[#C9A84C]">O</span><span>K</span></Link>
            <p className="text-white/70 text-sm">Cars, boats, jet skis, small stays and chauffeurs.</p>
            <a href={`mailto:${contactEmail}`} className={link}>{contactEmail}</a>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 md:gap-8">{GROUPS.map((g) => <Group key={g.title} {...g} links={gifts && g.title === "About" ? [...g.links, { href: "/gift-cards", label: "Gift cards" }] : g.links} />)}</div>
        </div>

        {/* TripleO Divider */}
        <div className="text-white/20 mb-8">
          <TripleO />
        </div>

        {/* Bottom Bar */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-sm text-white/70">
            &copy; {new Date().getFullYear()} BOOOK &middot; boook.ca
          </p>
        </div>
      </div>
    </footer>
  )
}
