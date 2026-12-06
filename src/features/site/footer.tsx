"use client"

import Link from "next/link"
import { TripleO } from "@/features/site/TripleO"

const footerLinks = {
  explore: [
    { href: "/", label: "Home" },
    { href: "/book", label: "Book" },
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
  connect: [
    { href: "mailto:hello@boook.ca", label: "hello@boook.ca" },
  ],
}

export function Footer() {
  return (
    <footer className="bg-[#0A0A0A] text-white">
      <div className="container mx-auto px-6 py-16">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-12 web-only">
          {/* Logo & Tagline */}
          <div className="col-span-2 md:col-span-1">
            <Link href="/" className="text-2xl font-bold tracking-tight mb-4 flex items-baseline">
              <span>BOO</span>
              <span className="text-[#C9A84C]">O</span>
              <span>K</span>
            </Link>
            <p className="text-white/60 text-sm leading-relaxed mt-4">
              Book with more. Premium hospitality and mobility management across the GTA and US markets.
            </p>
          </div>

          {/* Explore */}
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-white/40 mb-4">
              Explore
            </h2>
            <ul className="flex flex-col gap-3">
              {footerLinks.explore.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm text-white/70 hover:text-white transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Services */}
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-white/40 mb-4">
              Services
            </h2>
            <ul className="flex flex-col gap-3">
              {footerLinks.services.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm text-white/70 hover:text-white transition-colors">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Connect */}
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-white/40 mb-4">
              Connect
            </h2>
            <ul className="flex flex-col gap-3">
              {footerLinks.connect.map((link) => (
                <li key={link.href}>
                  {"external" in link && link.external ? (
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-white/70 hover:text-white transition-colors"
                    >
                      {link.label}
                    </a>
                  ) : (
                    <a
                      href={link.href}
                      className="text-sm text-white/70 hover:text-white transition-colors"
                    >
                      {link.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* TripleO Divider */}
        <div className="text-white/20 mb-8">
          <TripleO />
        </div>

        {/* Bottom Bar */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-sm text-white/40">
            &copy; {new Date().getFullYear()} BOOOK &middot; boook.ca
          </p>
          <div className="flex gap-6">
            <Link href="/privacy" className="text-sm text-white/40 hover:text-white/60 transition-colors">Privacy</Link>
            <Link href="/terms" className="text-sm text-white/40 hover:text-white/60 transition-colors">Terms</Link>
            <Link href="/notes" className="text-sm text-white/40 hover:text-white/60 transition-colors">Notes</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
