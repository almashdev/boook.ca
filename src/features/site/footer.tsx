"use client"

import { useId, useState } from "react"
import Link from "next/link"
import { ChevronDown } from "lucide-react"
import { useSite } from "@/features/site/SiteContext"
import { TripleO } from "@/features/site/TripleO"

const footerLinks = {
  explore: [
    { href: "/", label: "Home" },
    { href: "/book", label: "Book" },
    { href: "/saved", label: "Saved places" },
    { href: "/owners", label: "For Owners" },
    { href: "/list-your-property", label: "List your property" },
    { href: "/partners", label: "Referral partners" },
    { href: "/rewards", label: "BOOOK Rewards" },
    { href: "/about", label: "About" },
    { href: "/faq", label: "FAQ" },
    { href: "/how-it-works", label: "How it works" },
    { href: "/guides", label: "Guides" },
    { href: "/cancellation-policy", label: "Cancellations" },
    { href: "/guide", label: "Guest guide" },
    { href: "/contact", label: "Contact" },
    { href: "/rentals", label: "Rentals by place" },
    { href: "/careers", label: "Careers" },
  ],
  services: [
    { href: "/owners#property-owners", label: "Property Management" },
    { href: "/owners#vehicle-owners", label: "Vehicle Management" },
    { href: "/owners#investors", label: "Investors" },
    { href: "/owners#concierge-partner", label: "Concierge" },
    { href: "/services", label: "Cars, boats and more with your stay" },
    { href: "/stays", label: "Stays by type and size" },
    { href: "/boats", label: "Boats and jet skis" },
    { href: "/cars", label: "Car rentals" },
    { href: "/car-models", label: "Cars by make and model" },
    { href: "/chauffeur", label: "Chauffeur service" },
    { href: "/tickets", label: "Tickets" },
    { href: "/host", label: "List your property, boat or car" },
    { href: "/compare", label: "Compare" },
    { href: "/for", label: "By occasion" },
    { href: "/in", label: "By place" },
    { href: "/account/sign-in?next=/owner", label: "Owner sign in" },
  ],
}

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
  const { contactEmail } = useSite()
  return (
    <footer className="bg-[#0A0A0A] text-white">
      <div className="container mx-auto px-6 py-10 md:py-16">
        <div className="grid grid-cols-1 md:grid-cols-4 md:gap-8 mb-10 web-only">
          {/* Logo & Tagline */}
          <div className="mb-6 md:mb-0">
            <Link href="/" className="text-2xl font-bold tracking-tight mb-4 flex items-baseline">
              <span>BOO</span>
              <span className="text-[#C9A84C]">O</span>
              <span>K</span>
            </Link>
            <p className="text-white/70 text-sm leading-relaxed mt-4">
              Book with more. Premium hospitality and mobility management across the GTA and US markets.
            </p>
          </div>

          <Group title="Explore" links={footerLinks.explore} />
          <Group title="Services" links={footerLinks.services} />
          <div><h2 className="text-sm font-semibold uppercase tracking-wider text-white/70 mt-4 md:mt-0 md:mb-4">Connect</h2><a href={`mailto:${contactEmail}`} className={link}>{contactEmail}</a></div>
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
          <div className="flex gap-6">
            <Link href="/privacy" className="inline-flex items-center min-h-11 text-sm text-white/70 hover:text-white transition-colors">Privacy</Link>
            <Link href="/terms" className="inline-flex items-center min-h-11 text-sm text-white/70 hover:text-white transition-colors">Terms</Link>
            <Link href="/notes" className="inline-flex items-center min-h-11 text-sm text-white/70 hover:text-white transition-colors">Notes</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
